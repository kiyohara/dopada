"use strict";

// 銀河の庭では長い語と助詞の両方を練習してから、短文に合流する。
const gardenPaths = ["voyage-words","voyage-particles"];

// 地図と成績の通し番号は解放範囲によらず全航路の順。保存には使わない。
function islandNumber(stage) {
  let first=1;
  for (const {stages} of worlds) {
    const i=stages.indexOf(stage);
    if (i>=0) return first+i;
    first+=stages.length;
  }
  return 0;
}

// 1段の間隔は地図の窓の8割。背景の縮尺は進行度にかかわらず一定。
function ascentBands(regions) {
  return regions.flatMap(({stages,linear},w) => {
    const rows = linear ? [] : [[0],branches,[stages.length-1]];
    if (linear) stages.forEach((s,i) => {
      if (s.id===gardenPaths[1] && stages[i-1]?.id===gardenPaths[0]) rows.at(-1).push(i);
      else rows.push([i]);
    });
    return rows.map(row => row.map((i,n) => ({
      w, i, key:id(i,w), x:(n+.5)*100/row.length
    })));
  });
}

// 地図の同じ段と成績の行き先は、どちらも航路順。選択中の島には左右されない。
function routeRecommendation(row) {
  if (row.length<2) return;
  const [first,second]=row.filter(({w,i,key})=>!records[key] && onRoute(i,w));
  if (second && first.w===second.w && (gardenPaths.includes(first.key) && gardenPaths.includes(second.key) ||
      !worlds[first.w].linear && branches.includes(first.i) && branches.includes(second.i))) return first.key;
}

function drawAscent(opened) {
  const bands = ascentBands(worlds);
  const visible = bands.filter(([{i,w}]) => unlocked(i,w));
  const gap = 80;
  const height = rows => 100 + (rows.length-1)*gap;
  const span = height(visible);
  const journey = $("#journey"), roads = $("#roads"), islands = $("#islands");
  journey.style.height = span+"%";
  journey.style.setProperty("--span",span);
  // 下の2世界の縮尺は変えず、上に宇宙の空を足す。飛び地には本線の空を出さない。
  const base = height(ascentBands(worlds.slice(0,2)));
  const reached = height(visible.filter(([{i,w}]) => onRoute(i,w)));
  function sky(layer,bottom,size) {
    layer.style.bottom = bottom/span*100+"%";
    layer.style.height = size/span*100+"%";
    const hidden = size ? Math.min(1,Math.max(0,(bottom+size-reached)/size)) : 1;
    layer.style.visibility = hidden === 1 ? "hidden" : "";
    layer.style.clipPath = hidden ? "inset("+hidden*100+"% 0 0)" : "";
  }
  sky($(".ascentSky"),0,base);
  sky($(".orbitSky"),base,height(bands)-base);
  journey.classList.toggle("hasReplay",reached < span);
  journey.style.setProperty("--replay-edge",(span-reached)/span*100+"%");
  journey.classList.toggle("frontier",reached < height(bands));
  roads.setAttribute("viewBox","0 0 100 "+span);
  roads.replaceChildren();
  islands.replaceChildren();
  visible.forEach((row,band) => {
    const y = span-50-band*gap;
    const pick=routeRecommendation(row);
    for (const {w,i,key,x} of row) {
      const connected = onRoute(i,w);
      const sources = connected && band ? visible[band-1] : [];
      for (const prev of sources) {
        const path = document.createElementNS("http://www.w3.org/2000/svg","path");
        path.setAttribute("d","M"+prev.x+" "+(y+gap)+" Q"+prev.x+" "+(y+33)+" "+x+" "+y);
        path.setAttribute("vector-effect","non-scaling-stroke");
        if (records[prev.key] && records[key]) path.classList.add("lit");
        roads.append(path);
      }
      const s = worlds[w].stages[i], best = records[key];
      const node = document.createElement("button");
      node.className = "island";
      node.classList.toggle("triple",row.length===3);
      node.dataset.stage = key;
      node.dataset.band = band;
      if (connected) node.dataset.zone = w;
      node.style.left = x+"%";
      node.style.top = y/span*100+"%";
      node.classList.toggle("replayOnly",!connected);
      node.classList.toggle("cleared",!!best);
      const recommend = key===pick;
      const topic=practiceTopic(s,i,w), number=islandNumber(s);
      node.setAttribute("aria-label","第"+number+"島　"+s.name+"　"+topic+(recommend ? " おすすめ" : "")+(connected ? " " : " 再挑戦 ")+(best ? "自己最高レベル "+modeList[best-1].title : "挑戦可能"));
      node.innerHTML = '<span class="isleArt" aria-hidden="true" data-isle="'+key+'"></span>'+
        '<span class="islandNo" aria-hidden="true">'+number+'</span>'+
        '<span class="label">'+s.name+'<span class="mapTopic"></span>'+
        (best ? '<span class="mapStars" aria-hidden="true">'+levelName(best).outerHTML+'</span>' : '')+'</span>';
      node.querySelector(".mapTopic").append(...islandParts(topic));
      if (recommend) {
        const tag = document.createElement("span");
        tag.className = "mapRecommend";
        tag.textContent = "おすすめ";
        node.querySelector(".label").append(tag);
      }
      node.onclick = () => {
        if (id() === key) pickMode();
        else choose(i,w);
      };
      islands.append(node);
      if (opened.includes(key)) {
        node.classList.add("opened");
        breakLock(node,opened.indexOf(key));
      }
    }
  });
}

// 横並びの2島では未完の島を優先し、両方同じなら左のおすすめへ。
function entryIsland(row) {
  if (row.length===2) return row.find(b=>!records[b.dataset.stage]) || row[0];
  return row[Math.floor(row.length/2)];
}

// 停止位置に最も近い段を選ぶ。同じ段では明示した島を保つ。
function selectCentralIsland() {
  const map = $("#map");
  if (round || $("#world").inert) return false;
  // drawAscent の配置率と同じ座標系で比べる。停止ごとの全島の矩形測定を避ける。
  const journey = $("#journey");
  const center = (map.clientHeight+$("#mapActions").offsetHeight)/2;
  const mid = (map.scrollTop+center-journey.offsetTop)/journey.offsetHeight*100;
  let row, nearest = Infinity;
  for (const node of $$("#islands > .island:enabled")) {
    if (row && node.dataset.band===row[0].dataset.band) {
      row.push(node);
      continue;
    }
    const distance = Math.abs(parseFloat(node.style.top)-mid);
    if (distance < nearest) { nearest = distance; row = [node]; }
  }
  if (!row) return false;
  const current = row.find(b=>b.dataset.stage===id());
  const focused = document.activeElement;
  // キーボのボタン自体は選択先に同行するので、停止後もフォーカスを保つ。
  const fixed = focused.matches("#map button:not(#kiiboTap)");
  if (current) {
    // Tab で別の段の入口を見た後、手動で元の島に戻った場合。
    if (!fixed || focused.style.top===current.style.top) return false;
    current.focus({preventScroll:true});
    return true;
  }
  const button = entryIsland(row);
  const next = ascentBands(worlds).flat().find(s=>s.key===button.dataset.stage);
  if (!next || !unlocked(next.i,next.w)) return false;
  const refocus = fixed || focused.matches("#nextBand");
  choose(next.i,next.w,false);
  if (refocus) button.focus({preventScroll:true});
  return true;
}

// 上下は高度、左右は同じ段の島。
function navigateAscent(direction) {
  const active = $('.island[aria-pressed="true"]');
  // ボスのいる島では左右で寄り道できる。上下と本編の選択は変えない。
  const gate = active.dataset.stage==="twin-40" ? $("#orreryGate") :
    active.dataset.stage==="story-bells" ? $("#storyGate") :
    active.dataset.stage==="romaji-zenith" ? $("#wordGate") :
    active.dataset.stage==="extra-lower-all" ? $("#bossGate") : null;
  if (gate && !gate.hidden && (direction==="ArrowLeft" || direction==="ArrowRight")) {
    const node = document.activeElement===gate ? active : gate;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:"nearest"});
    anchorAscent();
    return;
  }
  const band = Number(active.dataset.band);
  const vertical = direction === "ArrowUp" || direction === "ArrowDown";
  const step = direction === "ArrowUp" || direction === "ArrowRight" ? 1 : -1;
  const row = $$('.island[data-band="'+(vertical ? band+step : band)+'"]');
  if (!row.length) return;
  const button = vertical ? entryIsland(row) : row[(row.indexOf(active)+step+row.length)%row.length];
  const {w,i} = ascentBands(worlds).flat().find(s => s.key === button.dataset.stage);
  choose(i,w);
  button.focus({preventScroll:true});
}

// クリア済みの島からも、いま挑戦できる未クリアの島を案内する。
function destinations() {
  if (!onRoute(selected)) return [];
  return ascentBands(worlds).flat().filter(({i,w,key}) => onRoute(i,w) && !records[key] &&
    (key!=="romaji-phrase" || records["voyage-vowels"]));
}

// 再訪・全島完走時は次の島から地図を一周。今いる島の上位挑戦は専用のボタンに任せる。
function starDestination() {
  const islands=ascentBands(worlds).flat();
  const start=islands.findIndex(s=>s.key===id());
  for (let step=1; step<islands.length; step++) {
    const s=islands[(start+step)%islands.length];
    if ([1,2].includes(records[s.key]) && unlocked(s.i,s.w)) return s;
  }
}

function updateMapLink() {
  const link = $("#nextBand");
  const choices = destinations();
  const next = choices[0];
  link.hidden = !won(selected) || !next;
  if (link.hidden) {
    link.textContent = "";
    link.onclick = null;
    return;
  }
  const same = world === next.w && (gardenPaths.includes(id()) && gardenPaths.includes(next.key) ||
    !worlds[world].linear && branches.includes(selected) && branches.includes(next.i));
  const label = choices.length === 3 ? "3島へ" : worlds[next.w].stages[next.i].name;
  // 旧順で先にクリアした島から、下の未達の島へ案内する場合もある。
  const below = next.w < world || (next.w === world && next.i < selected);
  link.textContent = (same ? "次へ　" : below ? "↓　" : "↑　")+label;
  link.setAttribute("aria-label",same ? link.textContent : "次へ　"+link.textContent);
  link.onclick = () => {
    choose(next.i,next.w);
    $('.island[aria-pressed="true"]').focus({preventScroll:true});
  };
}

// 回転で窓の寸法が変わっても、選択中の島を見失わないようにする。
// 高さだけが変わるブラウザのツールバーや飛行中のカメラには干渉しない。
let mapWidth = 0;
new ResizeObserver(([entry]) => {
  const width = entry.contentRect.width;
  if (width && mapWidth && width !== mapWidth && !$("#world").inert) centerAscent(id());
  mapWidth = width;
}).observe(document.getElementById("map"));

const atlasLink=document.getElementById("worlds");
// ポインタで開いた案内は、閉じた後に Enter で再び開かないよう、
// モーダルが記憶する復帰先を決定ボタンにする。Tab からの操作は元の場所に戻す。
for (const button of [atlasLink,document.getElementById("help")]) {
  button.addEventListener("click",event=>{
    if ((event.detail || event.pointerType) && !document.getElementById("world").hidden) {
      document.getElementById("start").focus({preventScroll:true});
    }
  },true);
}
