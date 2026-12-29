"use strict";

// 正解数が各境界に届いた打鍵で、表示・音・光・背景を同時に強める。
// 曲・手・背景の5段階は共通。各段の中でもOD昇格時だけ装飾と打鍵音を強める。
function drivePlan(steps,bands,mirrors) {
  return steps.map((at,i)=>{
    const level=i+1, full=level===steps.length;
    const power=bands.filter(n=>level>=n).length;
    return {at,level,full,power,span:full ? at-steps[i-1] : steps[i+1]-at,
      intensity:i/(steps.length-1), mirrors:mirrors.filter(n=>level>=n).length,
      fireworks:full ? 3 : 0};
  });
}
// 24打のリズムを基準にする。長い島は最初の2打を固定し、残りをほぼ三等分。
// Lv.5・8が3体の交代点、Lv.6が2体の交代点。解放数でゲージは変えない。
function islandDrive(total) {
  const span=total-2;
  const steps=total===24 ? [0,2,4,7,9,12,14,16] :
    [0,2,...[1/9,2/9,1/3,1/2,7/12,2/3].map(f=>2+Math.round(span*f))];
  return drivePlan(steps,[1,2,4,6,8],[6,7,7,8,8]);
}
const practiceDrive=islandDrive(24);

// お題の完了数を実際の打鍵位置へ変換する。途中の正解はコンボとゲージだけを進める。
// 12題なら1・5・8題目で仲間が交代し、残る4題をMAXで楽しめる。
function phraseDrive(ends) {
  const n=ends.length;
  if (n<8 || ends.some((end,i)=>!Number.isInteger(end) || end<=(ends[i-1] ?? 0)))
    throw Error("昇格には8題以上の完了位置が必要です");
  const first=1, middle=Math.max(4,first+Math.round((n-first)/3));
  const peak=Math.max(middle+3,first+Math.round((n-first)*2/3));
  const thirds=(a,b)=>[a, a+Math.round((b-a)/3), a+Math.round(2*(b-a)/3)];
  const stages=[...thirds(first,middle),...thirds(middle,peak),peak];
  return drivePlan([0,...stages.map(k=>ends[k-1])],[1,2,4,6,8],[6,7,7,8,8]);
}
function lessonDrive(r) {
  if (r.endless) return bossDrive(100);
  if (r.boss) return bossDrive(r.sequence.length);
  return r.romaji ? phraseDrive(romaji.ends(r)) : islandDrive(r.sequence.length);
}
// ★で決まる演出の上限。練習中の正解数による強度とは別に扱う。
const itemSteps = {
  kiibo:[0,6,20,70], rainbow:[2], disco:[5,18,33,57,91], dragon:[8,28,60,100],
  whale:[15,42,75,105], manta:[26,50,85,110], lion:[38,65,95,117],
  confetti:[0,10,24,46,68,88], sticks:[0,13,31,54,82], fireworks:[12,36,79],
  pulse:[3,22,34,48,63,73,98,108],
  ensemble:[120,128], nova:[124], diadem:[132], aurora:[135],
};
// 単独の計算では新配分。録画再生では当時の演出に切り替える。
let activeLevels;
function itemLevel(effect,stars) {
  if (effect==="crown") return Number(itemLevel("dragon",stars)>=2);
  if (!Object.hasOwn(itemSteps,effect)) return 0;
  const rank=itemSteps[effect].filter(n=>n<=stars).length;
  return activeLevels ? activeLevels(effect,stars,rank) : rank;
}
// 練習と録画は開始時の★で決まる段階と現在のODの小さい方。最終段だけ2球加わる。
function mirrorCount(limit,od) {
  const rank=Math.min(limit,od.mirrors);
  return rank===5 ? 6 : rank;
}
// 解放順に一度ずつ。飛龍の進化で枠数と出番は変わらない。
function drivePartners(stars) {
  const team=[];
  const dragon=itemLevel("dragon",stars);
  if (dragon) team.push(dragon>=2 ? "crown" : "dragon");
  if (itemLevel("whale",stars)) team.push("whale");
  if (itemLevel("manta",stars)) team.push("manta");
  if (itemLevel("lion",stars)) team.push("lion");
  return team;
}
function driveLineup(stars,boss) {
  const team=drivePartners(stars);
  const levels=team.length===4 ? (boss ? [2,8,14,19] : [2,4,6,8]) :
    team.length===3 ? (boss ? [2,10,19] : [2,5,8]) : (boss ? [2,14] : [2,6]);
  return team.map((partner,i)=>({partner,entryLevel:levels[i]}));
}

// MAXに達した後は24規定打ごとに次の仲間へ。休憩後も同じ位置から。
function driveSlot(r) {
  const {lineup,od}=r;
  if (r.endless && od.full && lineup.length) {
    const turn=Math.floor((r.count-od.at)/24);
    return {...lineup[(lineup.length-1+turn)%lineup.length],turn};
  }
  return lineup.findLast(slot=>slot.entryLevel<=od.level) || {partner:"",entryLevel:0};
}

function drawCombo(r) {
  const combo = $("#combo");
  combo.firstElementChild.textContent = r.combo;
  combo.dataset.rank = [3,7,12,16,40,100].filter(n => r.combo >= n).length;
}

function driveLabel({level,full}) {
  return "Lv."+level+(full ? " MAX" : "");
}

// 第10島。最後の一巡は上段の各キーが一度ずつ出る。星を結ぶ順序は
// 出題順やキー位置に依存させず、正解数だけから中断時の形を復元する。
const drawLightwing=(()=>{
  const points=[[46,44],[234,86],[331,162],[389,75],[475,50],
    [450,151],[592,85],[754,26],[565,215],[397,287]];
  let bird, observer;

  function build() {
    const panel=document.createElement("div");
    panel.className="skyBird";
    panel.setAttribute("aria-hidden","true");
    const stars=points.map(([x,y],i)=>{
      const [a,b]=points[i-1] || points[0];
      const link=i ? '<path class="birdLine" pathLength="1" d="M'+a+' '+b+'L'+x+' '+y+(i===9?'L331 162':'')+'"/>' : "";
      return `<g class="birdStep">${link}
        <g transform="translate(${x} ${y})">
          <circle class="birdSocket" r="11"/>
          <g class="birdStar">
            <circle r="35" fill="url(#lightwingGlow)"/>
            <path d="M0 -24L6 -6L24 0L6 6L0 24L-6 6L-24 0L-6 -6Z" fill="#fff7a1" stroke="#fff" stroke-width="3"/>
          </g>
        </g>
      </g>`;
    });
    panel.innerHTML=`<svg viewBox="0 0 800 320" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="lightwingGlow">
          <stop stop-color="#fff"/><stop offset=".34" stop-color="#ffe987"/>
          <stop offset="1" stop-color="#39deff" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="lightwingGlass" x2=".32" y2="1">
          <stop stop-color="#ffefab"/><stop offset=".23" stop-color="#56ffe8"/>
          <stop offset=".56" stop-color="#469cff"/><stop offset="1" stop-color="#976af9"/>
        </linearGradient>
      </defs>
      <g class="birdGlass">
        <path fill="url(#lightwingGlass)" d="M46 44L234 86L331 162L389 75L475 50L450 151L592 85L754 26L565 215L397 287L331 162L269 194Z"/>
        <path fill="#17449f" d="M46 44L331 162L269 194ZM450 151L754 26L554 162L397 287Z"/>
        <path fill="#aafffb" d="M234 86L46 44L303 132ZM450 151L592 85L754 26ZM331 162L450 151L397 287Z"/>
        <path fill="#fff1b6" d="M389 75L475 50L450 151L407 123Z"/>
        <path fill="#052242" d="M410 84L449 69L417 100Z"/>
        <path fill="none" stroke="#fff9c4" stroke-width="5" d="M46 44L269 194L331 162L450 151L397 287M450 151L754 26"/>
      </g>
      ${stars.join("")}
    </svg><span></span>`;
    return panel;
  }

  function clear() {
    observer.disconnect();
    bird.remove();
    bird=observer=null;
  }

  return r=>{
    // 最初の描画（再開を含む）でも、前の回の完成絵は使い回さない。
    if (bird && !r.od) clear();
    if (r.trial || r.boss || r.endless || r.playback ||
        r.count<20 || id()!=="1-4") return;
    const run=$("#run"), n=r.count-20;
    if (!bird) {
      bird=build();
      run.append(bird);
      observer=new MutationObserver(()=>{if (run.hidden) clear()});
      observer.observe(run,{attributes:true,attributeFilter:["hidden"]});
    }
    bird.classList.toggle("still",$("#quality").value==="0");
    bird.querySelectorAll(".birdStep").forEach((step,i)=>{
      step.classList.toggle("lit",i<n);
      step.classList.toggle("fresh",!!r.od && i===n-1);
    });
    bird.querySelector("span").textContent="星 "+n+" / 10";
    if (n===10) {
      // 採点やダイアログを待たせない。解放中は成績パネルごと非表示。
      bird.removeAttribute("aria-hidden");
      bird.setAttribute("role","img");
      bird.setAttribute("aria-label","10個の星で光翼の星座が完成");
      $("#resultScore").append(bird);
    }
  };
})();

function drawDrive(r) {
  const {count,sequence} = r;
  const total = sequence.length, progress = $("#progress");
  $("#count").textContent = count;
  if (r.endless) {
    const step=count%100;
    const pending=count-step>r.paid;
    $("#remaining").textContent=count+"打　"+(pending ? "未保存" : "+"+r.earned+"ドパ");
    progress.setAttribute("aria-valuenow",step);
    progress.setAttribute("aria-valuetext","規定"+count+"打、次の100ドパまで"+(100-step)+"打");
    $("#progress i").style.width=step+"%";
  } else {
    $("#remaining").textContent = "残り "+(total-count)+"打";
    progress.setAttribute("aria-valuenow",count);
    progress.setAttribute("aria-valuetext",total+"打中"+count+"打正解、残り"+(total-count)+"打");
    $("#progress i").style.width = (count/total*100)+"%";
  }
  drawCombo(r);
  drawLightwing(r);

  const previous = r.od;
  r.od = r.plan.findLast(step=>count>=step.at);
  const {level,full,power,span,intensity} = r.od;
  const charge = full ? span : count-r.od.at;
  const drive = $("#drive"), gauge = $("#gauge");
  drive.dataset.count = count;
  $("#lv").textContent = driveLabel(r.od);
  gauge.setAttribute("aria-valuemax",span);
  gauge.setAttribute("aria-valuenow",charge);
  gauge.setAttribute("aria-valuetext",driveLabel(r.od)+(full ? "" : "、あと"+(span-charge)+"打でレベルアップ"));
  $("#gauge i").style.width = (charge/span*100)+"%";
  document.body.dataset.lv = power;
  document.body.dataset.od = level;
  if (previous && level > previous.level) {
    $("#levelUp").style.fontSize = (5.6+4.6*intensity)+"rem";
    jump(drive);
    jump($("#levelUp"));
  } else drive.classList.remove("hit");
  return power;
}

// 紙吹雪とサイリウムの紋章。解放画面は3D描画が使えない端末でも同じ絵を出す。
function festivalEmblem(effect) {
  const colors = ["#6affea","#ff70c7","#ffe768","#92c4ff"];
  const rays = Array.from({length:24},(_,i) =>
    '<path transform="rotate('+i*15+')" fill="'+colors[i%4]+'" d="M-3 -88l7 -'+(12+i%4*7)+' 4 17 -8 5Z"/>'
  ).join("");
  const emblem = effect === "sticks" ? [-32,32].map((angle,i) =>
    '<g transform="rotate('+angle+')"><rect x="-11" y="-80" width="22" height="106" rx="9" fill="'+colors[i]+'"/>'+
    '<rect x="-5" y="-75" width="10" height="94" rx="4" fill="white"/>'+
    '<path fill="#35458d" stroke="#97bdff" stroke-width="3" d="M-8 25h16v46l-8 6 -8 -6Z"/></g>'
  ).join("") : '<path fill="#ffe36c" stroke="#fff6ce" stroke-width="4" d="M0 -74L20 -22L74 -18L32 16L46 68L0 38L-46 68L-32 16L-74 -18L-20 -22Z"/>'+
    '<path fill="#ffac44" d="M0 0L0 -71L20 -22L72 -18Z M0 0L44 64L0 38L-44 64Z"/>';
  return "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -130 260 260">'+
    '<circle r="82" fill="#161c52" stroke="#bcdcff" stroke-width="2"/>'+rays+emblem+'</svg>');
}
