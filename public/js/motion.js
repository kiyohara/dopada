"use strict";
// キーの実際の配置を基準に、向きや表示サイズが変わっても軌道を合わせる。
const overlay = document.createElementNS("http://www.w3.org/2000/svg","svg");
overlay.id = "motion";
keyboard.append(overlay);
let motionFrame;
let lastMotion;

const canvas = $("#glass");
let drawGlass, pressed;
$("#quality").addEventListener("change",()=>{
  if (lastMotion?.[0]==="D") renderMotion(...lastMotion);
});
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
// 再生時だけ、打鍵の前後を左右別に割り当てる。表示を作り直しても
// 前の指が戻る途中の位置を失わず、手を動かすために再生時計を止めない。
const handTracks = new WeakMap();
function handTrack({playback,sequence}) {
  if (handTracks.has(playback)) return handTracks.get(playback);
  const track = Array.from({length:playback.events.length+1},()=>({}));
  let count=0, previous=[null,null], start=0;
  for (const [i,[ms,code]] of playback.events.entries()) {
    if (code<0) {
      previous=[null,null];
      start=ms;
      continue;
    }
    const to=code===0 ? sequence[count++] : replayCaps[code];
    const from=origin[to] || to;
    if (!from || !home.includes(from)) continue; // 指が未定義の誤打は鍵盤の印だけ
    const side=home.indexOf(from)<4 ? 0 : 1;
    const last=previous[side];
    const gap=ms-(last?.ms ?? start);
    // 同じ手では必ず一度ホームを通る。長い間隔の余りはホームで待つ。
    if (last) last.release=Math.min(150,gap*.46);
    const stroke={from,to,ms,release:150,approach:Math.min(180,last ? gap*.54 : gap)};
    previous[side]=stroke;
    track[i].hit=stroke;
  }
  // 各打の直後に必要な前後の打鍵だけを参照。中断をまたいで予備動作をしない。
  for (const [field,step] of [["before",1],["after",-1]]) {
    let pair=[null,null];
    for (let i=step===1 ? 0 : track.length-1; i>=0 && i<track.length; i+=step) {
      track[i][field]=pair;
      const at=step===1 ? i : i-1;
      if (playback.events[at]?.[1]<0) pair=[null,null];
      const hit=track[at]?.hit;
      if (hit) {
        pair=pair.slice();
        pair[home.indexOf(hit.from)<4 ? 0 : 1]=hit;
      }
    }
  }
  handTracks.set(playback,track);
  return track;
}

function replayPose({before,after},side,ms) {
  const last=before[side], next=after[side];
  // 既存の指の曲げ方を使い、押下の直後から離鍵、引き戻しへ進める。
  if (last && ms-last.ms<last.release) {
    return {...last,phase:.56+.38*(ms-last.ms)/last.release};
  }
  if (next && next.ms-ms<next.approach) {
    return {...next,phase:.42*(1-(next.ms-ms)/next.approach)};
  }
}
// キーは鍵盤内の割合で固定。押下中の変形を含まない座標をサイズごとに一度だけ読む。
// 打鍵で案内を書き換えた直後に、画面全体のレイアウトを確定させない。
let handLayout;
function measureHandLayout(glass) {
  const width=keyboard.clientWidth, height=keyboard.clientHeight;
  const centers=new Map();
  for (const key of [...home,...Object.keys(origin)]) {
    const cap=keys.get(key);
    centers.set(key,[cap.offsetLeft+cap.offsetWidth/2,cap.offsetTop+cap.offsetHeight/2]);
  }
  // 記号と左右のShiftは、必要になったものだけ同じ寸法キャッシュに追加する。
  function center(key) {
    if (!centers.has(key)) {
      const cap=keys.get(key) || keyboard.querySelector('[data-side="'+key+'"]');
      centers.set(key,[cap.offsetLeft+cap.offsetWidth/2,cap.offsetTop+cap.offsetHeight/2]);
    }
    return centers.get(key);
  }
  const layout={width,height,glassHeight:glass ? canvas.clientHeight : 0,center,
    reading:document.body.classList.contains("reading")};
  if (width && height) handLayout=layout;
  return layout;
}
function animateGlass(from,to,layout,unit,chord) {
  const {width,glassHeight:height,center}=layout;
  const ratio = Math.min(2,devicePixelRatio);
  if (canvas.width !== Math.round(width*ratio)) canvas.width = Math.round(width*ratio);
  if (canvas.height !== Math.round(height*ratio)) canvas.height = Math.round(height*ratio);
  const anchors = {};
  for (const name of [...home,to,...(chord ? [chord.to] : [])]) anchors[name] = center(name).map(v => v/unit);
  // キーを覆う瞬間も、戻る場所を小さな目印で示す。
  overlay.style.display = "block";
  overlay.setAttribute("viewBox","0 0 "+width+" "+layout.height);
  const [x,y] = anchors[from], [tx,ty] = anchors[to];
  const marker = from === to ? "" :
    '<g transform="translate('+(x+(tx>x ? -.25 : .25))+' '+(y-.175)+')">'+
    '<circle r=".205" fill="#56ffe0" stroke="#052b45" stroke-width=".035"/>'+
    '<text text-anchor="middle" y=".105" font-family="Arial" font-weight="bold" font-size=".3" fill="#08182d">'+from.toLowerCase()+'</text></g>';
  overlay.innerHTML = '<g transform="scale('+unit+')">'+marker+(ty>y ? lowerLegend(to,tx,ty,1) : "")+
    '<circle id="contact" cx="'+tx+'" cy="'+(ty+.32)+'" fill="none" stroke="#fff7a3" stroke-width=".036"/></g>';
  const contact = $("#contact");
  const start = performance.now();
  const replay = round.playback && !reduced.matches;
  const interval = replay && handTrack(round)[round.playback.index];
  // 最終打の離鍵中に画面が回転しても、押下時刻を作り直さない。
  if (replay && round.finished) round.playback.releaseStart ??= start;
  if (interval) {
    for (const hit of [...interval.before,...interval.after]) {
      if (hit && !anchors[hit.to]) anchors[hit.to]=center(hit.to).map(v=>v/unit);
    }
  }
  let last = -Infinity;
  pressed = keys.get(to);
  const frame = now => {
    if (document.hidden || guide.open) return;
    const elapsed = replay ? round.time+Math.max(0,now-(round.since ?? round.playback.releaseStart ?? start)) : 0;
    const done = replay && round.finished && elapsed-round.time>=150;
    if (!reduced.matches && !done) motionFrame = requestAnimationFrame(frame);
    if (!reduced.matches && !done && now-last < perfLab.interval) return;
    last = now;
    const time = (now-start)/1000;
    let phase = reduced.matches ? .48 : (time%2.18)/2.18;
    let primary,other;
    if (replay) {
      // 処理落ちしてもゲームがまだ受け付けていない次の打鍵を追い越さない。
      const ms=Math.min(elapsed,round.playback.events[round.playback.index]?.[0] ?? Infinity);
      const left=replayPose(interval,0,ms), right=replayPose(interval,1,ms);
      if (left && right) {
        primary=Math.abs(ms-left.ms)<=Math.abs(ms-right.ms) ? left : right;
        other=primary===left ? right : left;
      } else primary=left || right;
      phase=primary?.phase ?? 0;
    }
    const target=primary?.to ?? to;
    let pose=anchors;
    if (chord) {
      // 先に反対の小指を寄せ、文字の離鍵が済むまで残す。実際の長押し中は保つ。
      const held=feedback.holding(chord.to);
      const p=held || reduced.matches ? .48 : Math.min(.48,phase*1.55,(1-phase)*2.2);
      other={...chord,phase:p};
      pose={...anchors};
      const [sx,sy]=anchors[chord.to];
      pose[chord.to]=[sx+(chord.from==="A" ? .44 : -.30),sy];
      if (chord.from===";") {
        const shift=.68*smoothHand(p/.29);
        for (const k of "JKL;") pose[k]=[anchors[k][0]+shift,anchors[k][1]];
      }
      if (ty<y-1.5) {
        const rise=smoothHand(phase/.29)-smoothHand((phase-.66)/.28);
        for (const k of chord.from==="A" ? "JKL;" : "ASDF") pose[k]=[anchors[k][0],anchors[k][1]-rise];
        pose[to]=[tx,ty-.11];
      }
    }
    const pressure = drawGlass(pose,primary?.from ?? from,target,phase,time,round.lv,width/unit,height/unit,other);
    perfLab.handFrame();
    if (pressed!==keys.get(target)) {
      pressed.classList.remove("down");
      pressed=keys.get(target);
    }
    pressed.classList.toggle("down",pressure > .5);
    if (replay) {
      const [x,y]=anchors[target];
      contact.setAttribute("cx",x);
      contact.setAttribute("cy",y+.32);
    }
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
function renderMotion(mode, from, to, chord) {
  // 計測ラボは設定に関係なく prepareGlass を呼べる。練習と再生だけ平面に切り替える。
  const off=$("#quality").value==="off";
  // 最終打にも離鍵の時間を与える。結果を確定する時刻と停止操作は変えない。
  if (mode==="A" && round?.playback && round.finished && document.body.classList.contains("replaying") &&
      lastMotion?.[0]==="D" && !off && drawGlass && !reduced.matches) {
    [mode,from,to]=lastMotion;
  }
  cancelAnimationFrame(motionFrame);
  overlay.replaceChildren();
  lastMotion = chord ? [mode,from,to,chord] : [mode,from,to];
  pressed?.classList.remove("down");
  if (mode === "D" && !off) prepareGlass();
  if (mode === "D" && (off || !drawGlass)) mode = "flat";
  canvas.hidden = mode !== "D";
  $("#compat").hidden = mode !== "flat";
  perfLab.hand(mode === "D");
  overlay.classList.toggle("above",mode === "D");
  overlay.style.display = mode === "A" ? "none" : "block";
  // 次の練習やヘルプでの表示切替は、サイズ変更通知より先に始まることがある。
  if (mode === "A") {
    handLayout=undefined;
    return;
  }
  const glass=mode==="D";
  const reuse=handLayout && (!glass || handLayout.glassHeight) &&
    handLayout.reading===document.body.classList.contains("reading");
  const layout=reuse ? handLayout : measureHandLayout(glass);
  const {center}=layout;
  const [x,y] = center(from);
  const [endX,endY] = center(to);
  const unit = y-center("R")[1];
  if (glass) return animateGlass(from,to,layout,unit,chord);
  const dx = endX-x, dy = endY-y;
  overlay.setAttribute("viewBox", "0 0 "+layout.width+" "+layout.height);

  // WebGL 非対応・喪失時は平面の手で、使う指だけを伸ばす。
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
      if (key === from || key === chord?.from) continue;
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
  if (chord) {
    const [sx,sy]=center(chord.to), x0=center(chord.from)[0];
    const path=document.createElementNS(overlay.namespaceURI,"path");
    path.id="shiftFinger";
    path.setAttribute("fill","none");
    path.setAttribute("stroke","#ffd565");
    path.setAttribute("stroke-width",.44*unit);
    path.setAttribute("stroke-linecap","round");
    path.setAttribute("d","M"+x0+" "+(y+1.28*unit)+" Q"+x0+" "+(y+.6*unit)+" "+sx+" "+(sy+.25*unit));
    overlay.append(path);
  }
  const fingerPath = $("#movingFinger"), light = $("#movingLight"), tip = $("#tip");
  const startTime = performance.now();
  function frame(time) {
    if (document.hidden || guide.open) return;
    const phase = (time-startTime)%2100 / 2100;
    const t = reduced.matches || round.playback ? 1 : (1-Math.cos(Math.PI*Math.min(1,phase*3,(1-phase)*3)))/2;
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
  handLayout=undefined;
  if (round && lastMotion) renderMotion(...lastMotion);
}).observe(keyboard);
reduced.addEventListener("change", () => { if (round && lastMotion) renderMotion(...lastMotion); });
