"use strict";
// キーの実際の配置を基準に、向きや表示サイズが変わっても軌道を合わせる。
const overlay = document.createElementNS("http://www.w3.org/2000/svg","svg");
overlay.id = "motion";
keyboard.append(overlay);
let motionFrame;
let lastMotion;

const canvas = $("#glass");
let drawGlass, pressed;
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  drawGlass = null;
  if (lastMotion?.[0] === "D") renderMotion(...lastMotion);
});
canvas.addEventListener("webglcontextrestored", () => {
  drawGlass = undefined;
  if (lastMotion?.[0] === "D") renderMotion(...lastMotion);
});
// 下段は指を曲げると印字が隠れるため、指より手前に同じ文字を残す。
function lowerLegend(to,x,y,unit) {
  return '<g transform="translate('+x+' '+y+') scale('+unit+')">'+
    '<rect x="-.29" y="-.38" width=".58" height=".58" rx=".12" fill="#fff5b9" stroke="#142642" stroke-width=".032"/>'+
    '<text text-anchor="middle" y=".055" font-family="Arial" font-weight="bold" font-size=".41" fill="#08182d">'+to.toLowerCase()+'</text></g>';
}
function animateGlass(from,to,center,unit) {
  canvas.hidden = false;
  const ratio = Math.min(2,devicePixelRatio);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width*ratio)) canvas.width = Math.round(width*ratio);
  if (canvas.height !== Math.round(height*ratio)) canvas.height = Math.round(height*ratio);
  const anchors = {};
  for (const name of home+to) anchors[name] = center(name).map(v => v/unit);
  // キーを覆う瞬間も、戻る場所を小さな目印で示す。
  overlay.style.display = "block";
  overlay.setAttribute("viewBox","0 0 "+width+" "+keyboard.clientHeight);
  const [x,y] = anchors[from], [tx,ty] = anchors[to];
  const marker = from === to ? "" :
    '<g transform="translate('+(x+(tx>x ? -.25 : .25))+' '+(y-.175)+')">'+
    '<circle r=".205" fill="#56ffe0" stroke="#052b45" stroke-width=".035"/>'+
    '<text text-anchor="middle" y=".105" font-family="Arial" font-weight="bold" font-size=".3" fill="#08182d">'+from.toLowerCase()+'</text></g>';
  overlay.innerHTML = '<g transform="scale('+unit+')">'+marker+(ty>y ? lowerLegend(to,tx,ty,1) : "")+
    '<circle id="contact" cx="'+tx+'" cy="'+(ty+.32)+'" fill="none" stroke="#fff7a3" stroke-width=".036"/></g>';
  const contact = $("#contact");
  const start = performance.now();
  let last = -Infinity;
  pressed = keys.get(to);
  const frame = now => {
    if (document.hidden || guide.open) return;
    if (!reduced.matches) motionFrame = requestAnimationFrame(frame);
    if (!reduced.matches && now-last < perfLab.interval) return;
    last = now;
    const time = (now-start)/1000;
    const phase = reduced.matches ? .48 : (time%2.18)/2.18;
    const pressure = drawGlass(anchors,from,to,phase,time,round.lv,width/unit,height/unit);
    perfLab.handFrame();
    pressed.classList.toggle("down",pressure > .5);
    const ripple = (phase-.395)/.22;
    contact.setAttribute("r",.14+Math.max(0,ripple)*.46);
    contact.setAttribute("opacity",ripple >= 0 && ripple < 1 && !reduced.matches ? 1-ripple : 0);
  };
  frame(start);
}

function prepareGlass() {
  if (drawGlass === undefined) {
    try { drawGlass = createGlass(canvas); }
    catch (error) { console.warn(error); drawGlass = null; }
  }
}
function renderMotion(mode, from, to) {
  cancelAnimationFrame(motionFrame);
  overlay.replaceChildren();
  lastMotion = [mode,from,to];
  pressed?.classList.remove("down");
  canvas.hidden = true;
  $("#compat").hidden = true;
  if (mode === "D") prepareGlass();
  if (mode === "D" && !drawGlass) {
    mode = "C";
    $("#compat").hidden = false;
  }
  perfLab.hand(mode === "D");
  overlay.classList.toggle("above",mode === "D");
  overlay.style.display = mode === "A" ? "none" : "block";
  if (mode === "A") return;
  const center = key => {
    const cap = keys.get(key);
    return [cap.offsetLeft+cap.offsetWidth/2,cap.offsetTop+cap.offsetHeight/2];
  };
  const [x,y] = center(from);
  const [endX,endY] = center(to);
  const unit = y-center("R")[1];
  if (mode === "D") return animateGlass(from,to,center,unit);
  const dx = endX-x, dy = endY-y;
  overlay.setAttribute("viewBox", "0 0 "+keyboard.clientWidth+" "+keyboard.clientHeight);
  if (mode === "B") {
    // 下段は F→B のように遠くても矢印の幅と、印字までの余白を一定にする。
    const distance = Math.hypot(dx,dy);
    const shape = from === to ?
      '<path d="M-.25 .95L0 .7L.25 .95 M0 .7V1.3"/>' :
      dy>0 ? '<path d="M0 .29V'+(distance/unit-.37)+'m-.15 -.15l.15 .15 .15 -.15"/>' :
      '<path d="M0 .26V.73M-.16 .57L0 .75L.16 .57" />';
    const transform = from === to ? "scale("+unit+")" :
      "rotate("+(Math.atan2(dy,dx)*180/Math.PI-90)+") scale("+(dy>0 ? unit : distance)+")";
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
    '<text text-anchor="middle" y="'+(.146*unit)+'" font-family="Arial,sans-serif" font-weight="bold" font-size="'+(.41*unit)+'" fill="#07162d">'+from.toLowerCase()+'</text></g>';
  const lower=dy>0;
  overlay.innerHTML = '<g opacity=".62">'+paths.join("")+'</g>'+
    '<g stroke-linecap="round" fill="none">'+
    '<path id="movingFinger" stroke="#081f36" stroke-width="'+(.59*unit)+'"/>'+
    '<path id="movingLight" stroke="#57ffe1" stroke-opacity=".87" stroke-width="'+(.48*unit)+'"/>'+
    '<circle id="tip" fill="#fff" r="'+(.095*unit)+'"/></g>'+label+
    (lower ? lowerLegend(to,endX,endY,unit) : "");
  const fingerPath = $("#movingFinger"), light = $("#movingLight"), tip = $("#tip");
  const startTime = performance.now();
  function frame(time) {
    if (document.hidden || guide.open) return;
    const phase = (time-startTime)%2100 / 2100;
    const t = reduced.matches ? 1 : (1-Math.cos(Math.PI*Math.min(1,phase*3,(1-phase)*3)))/2;
    const tx = x + dx*t, ty = y + .37*unit + (lower ? dy-.05*unit : dy || -.045*unit)*t;
    // 下段へ引く指は根元も手前にずらし、手のひらの上で折り返さない。
    const baseY=y+1.15*unit+(lower ? .64*dy*t : 0);
    const d = 'M'+x+' '+baseY+' Q'+(x+dx*t*.28)+' '+(y+.64*unit+dy*t*(lower ? .94 : .49))+' '+tx+' '+ty;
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
