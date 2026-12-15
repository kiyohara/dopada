"use strict";
// キーの実際の配置を基準に、向きや表示サイズが変わっても軌道を合わせる。
const overlay = document.createElementNS("http://www.w3.org/2000/svg","svg");
overlay.id = "motion";
keyboard.append(overlay);
let motionFrame;
let lastMotion;

function renderMotion(mode, from, to) {
  cancelAnimationFrame(motionFrame);
  overlay.replaceChildren();
  lastMotion = [mode,from,to];
  overlay.style.display = mode === "A" ? "none" : "block";
  if (mode === "A") return;
  const center = key => {
    const cap = keys.get(key);
    return [cap.offsetLeft+cap.offsetWidth/2,cap.offsetTop+cap.offsetHeight/2];
  };
  const [x,y] = center(from);
  const [endX,endY] = center(to);
  const unit = y-center("R")[1];
  const dx = endX-x, dy = endY-y;
  overlay.setAttribute("viewBox", "0 0 "+keyboard.clientWidth+" "+keyboard.clientHeight);
  if (mode === "B") {
    // 上段へは二色の矢印、ホーム段はその場で打つことを示す。
    const shape = from === to ?
      '<path d="M-.25 .95L0 .7L.25 .95 M0 .7V1.3"/>' :
      '<path d="M0 .26V.73M-.16 .57L0 .75L.16 .57" />';
    const transform = from === to ? "scale("+unit+")" :
      "rotate("+(Math.atan2(dy,dx)*180/Math.PI-90)+") scale("+Math.hypot(dx,dy)+")";
    overlay.innerHTML = '<g transform="translate('+x+' '+y+') '+transform+'" stroke-linejoin="round" stroke-linecap="round" fill="none">'+
      '<g stroke="#04152e" stroke-width=".18">'+shape+'</g><g stroke="#ffe04b" stroke-width=".095">'+shape+'</g></g>';
    return;
  }

  // C は左右の手の甲から各指の付け根までを固定し、使う指だけを伸ばす。
  // ホーム位置の文字を隠さないように、指先は印字の少し下に置く。
  const paths = [];
  for (const half of ["ASDF","JKL;"]) {
    const left = half === "ASDF";
    const start = center(half[0])[0];
    const end = center(half[3])[0];
    const width = (end-start)/3;
    const palm = 'M-.28 .97 Q1.35 .69 3.26 .97 L3.47 1.61 Q3.32 2.03 2.55 2.6 H.54 Q-.45 1.94 -.28 .97Z';
    const mirror = left ? "" : "translate(3 0) scale(-1 1)";
    paths.push('<g transform="translate('+start+' '+y+') scale('+width+' '+unit+') '+mirror+'" fill="#112e4adb" stroke="#b9e5ff" stroke-width=".045">'+
      '<path d="M2.88 1.68 Q3.72 1.67 4.25 1.43 Q4.66 1.41 4.58 1.83 Q4.21 2.29 2.7 2.35Z"/>'+
      '<path d="'+palm+'"/><path d="M.15 1.27L2.73 1.16L2.99 1.69L2.41 2.21H.74Z" fill="#285778"/></g>');
    for (const key of half) {
      if (key === from) continue;
      const x0 = center(key)[0];
      paths.push('<rect x="'+(x0-.26*width)+'" y="'+(y+.18*unit)+'" width="'+(.52*width)+'" height="'+(.99*unit)+'" rx="'+.22*width+'" fill="#25486adc" stroke="#bddbef" stroke-width="'+.045*unit+'"/>');
    }
  }
  // 動く手の上にも出発点を残し、戻るキーの文字を隠さない。
  const label = from === to ? "" :
    '<g transform="translate('+x+' '+y+')"><circle r="'+(.28*unit)+'" fill="#ffe257" stroke="#0c1a30" stroke-width="2"/>'+
    '<text text-anchor="middle" y="'+(.146*unit)+'" font-family="Arial,sans-serif" font-weight="bold" font-size="'+(.41*unit)+'" fill="#07162d">'+from+'</text></g>';
  overlay.innerHTML = '<g opacity=".62">'+paths.join("")+'</g>'+
    '<g stroke-linecap="round" fill="none">'+
    '<path id="movingFinger" stroke="#081f36" stroke-width="'+(.59*unit)+'"/>'+
    '<path id="movingLight" stroke="#57ffe1" stroke-opacity=".87" stroke-width="'+(.48*unit)+'"/>'+
    '<circle id="tip" fill="#fff" r="'+(.095*unit)+'"/></g>'+label;
  const fingerPath = $("#movingFinger"), light = $("#movingLight"), tip = $("#tip");
  const startTime = performance.now();
  function frame(time) {
    const phase = (time-startTime)%2100 / 2100;
    const t = reduced.matches ? 1 : (1-Math.cos(Math.PI*Math.min(1,phase*3,(1-phase)*3)))/2;
    const tx = x + dx*t, ty = y + .37*unit + (dy || -.045*unit)*t;
    const d = 'M'+x+' '+(y+1.15*unit)+' Q'+(x+dx*t*.28)+' '+(y+.64*unit+dy*t*.49)+' '+tx+' '+ty;
    fingerPath.setAttribute("d",d);
    light.setAttribute("d",d);
    tip.setAttribute("cx",tx);
    tip.setAttribute("cy",ty);
    if (!reduced.matches) motionFrame=requestAnimationFrame(frame);
  }
  frame(startTime);
}
new ResizeObserver(() => {
  if (round && lastMotion) renderMotion(...lastMotion);
}).observe(keyboard);
reduced.addEventListener("change", () => { if (round && lastMotion) renderMotion(...lastMotion); });
