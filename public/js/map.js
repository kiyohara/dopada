"use strict";

// 1段の間隔は地図の窓の8割。背景の縮尺は進行度にかかわらず一定。
function ascentBands(regions) {
  return regions.flatMap(({ stages }, w) => [
    [0], branches, [stages.length-1]
  ].map(row => row.map((i,n) => ({
    w, i, key:id(i,w), x:row.length === 1 ? 50 : (n+.5)*100/row.length
  }))));
}

function drawAscent(opened) {
  const bands = ascentBands(worlds);
  const visible = bands.filter(row => unlocked(row[0].i,row[0].w));
  const gap = 80;
  const height = rows => 100 + (rows.length-1)*gap;
  const journey = $("#journey"), roads = $("#roads"), islands = $("#islands");
  journey.style.height = height(visible)+"%";
  $(".ascentSky").style.height = height(bands)/height(visible)*100+"%";
  journey.classList.toggle("frontier",visible.length < bands.length);
  roads.setAttribute("viewBox","0 0 100 "+height(visible));
  roads.replaceChildren();
  islands.replaceChildren();
  visible.forEach((row,band) => {
    const y = height(visible)-50-band*gap;
    for (const {w,i,key,x} of row) {
      for (const prev of visible[band-1] || []) {
        const path = document.createElementNS("http://www.w3.org/2000/svg","path");
        path.setAttribute("d","M"+prev.x+" "+(y+gap)+" Q"+prev.x+" "+(y+33)+" "+x+" "+y);
        path.setAttribute("vector-effect","non-scaling-stroke");
        if (records[prev.key] && records[key]) path.classList.add("lit");
        roads.append(path);
      }
      const s = worlds[w].stages[i], best = records[key];
      const node = document.createElement("button");
      node.className = "island";
      node.dataset.stage = key;
      node.dataset.band = band;
      node.style.left = x+"%";
      node.style.top = y/height(visible)*100+"%";
      node.classList.toggle("cleared",!!best);
      node.setAttribute("aria-label",s.name+" "+(best ? "星"+best+"個" : "挑戦可能"));
      node.innerHTML = '<span class="isleArt" aria-hidden="true" data-isle="'+key+'"></span>'+
        '<span class="label">'+s.name+(best ? '<span class="mapStars">'+stars(best)+'</span>' : '')+'</span>';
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

// 上下は高度、左右は同じ段の島。閲覧だけなら選択は変えない。
function navigateAscent(direction) {
  const active = $('.island[aria-pressed="true"]');
  const band = Number(active.dataset.band);
  const vertical = direction === "ArrowUp" || direction === "ArrowDown";
  const step = direction === "ArrowUp" || direction === "ArrowRight" ? 1 : -1;
  const row = $$('.island[data-band="'+(vertical ? band+step : band)+'"]');
  if (!row.length) return;
  const n = vertical ? Math.floor(row.length/2) : (row.indexOf(active)+step+row.length)%row.length;
  const [w,i] = row[n].dataset.stage.split("-").map(Number);
  choose(i,w);
  row[n].focus({preventScroll:true});
}

// クリア済みの島からも、いま挑戦できる未クリアの島を案内する。
function destinations() {
  return ascentBands(worlds).flat().filter(({i,w,key}) => unlocked(i,w) && !records[key]);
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
  const same = world === next.w && branches.includes(selected) && branches.includes(next.i);
  const label = choices.length === 3 ? "3島へ" : worlds[next.w].stages[next.i].name;
  link.textContent = (same ? "次へ　" : "↑　")+label;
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
