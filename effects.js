"use strict";

// キーの transform に影響されない位置を使う。画面の向きが変わっても同じキーを指す。
function placeOnKey(el,cap) {
  el.style.left = (parseFloat(cap.style.left)+parseFloat(cap.style.width)/2)+"%";
  el.style.top = (parseFloat(cap.style.top)+parseFloat(cap.style.height)/2)+"%";
}
function scatter(container,count,radius) {
  for (let i=0;i<count;i++) {
    const bit = document.createElement("i");
    const angle = i*2*Math.PI/count;
    const reach = radius*(.58+Math.random()*.55);
    bit.style.setProperty("--x",Math.cos(angle)*reach+"rem");
    bit.style.setProperty("--y",Math.sin(angle)*reach+"rem");
    bit.style.setProperty("--spin",angle*180/Math.PI+"deg");
    container.append(bit);
  }
}
function strikeKey(cap,lv) {
  const ripple = document.createElement("div");
  ripple.className = "strike";
  placeOnKey(ripple,cap);
  ripple.innerHTML = '<span>'+icon("tick")+'</span>';
  if (!reduced.matches) {
    // お手本の押し下げと、実際に正解した瞬間の跳ね返りを区別する。
    cap.animate([{scale:".78",filter:"brightness(1.85)"},{scale:"1.13",offset:.52},{scale:"1"}],
      {duration:245,easing:"ease-out"});
    if (lv >= 3) scatter(ripple,lv === 5 ? 18 : 8,lv === 5 ? 8.6 : 5);
    if (lv >= 4) {
      ripple.classList.add("blast");
      // 案内の色を残し、光だけを周りのキーに伝える。
      const cx = parseFloat(ripple.style.left), cy = parseFloat(ripple.style.top);
      for (const other of keyboard.querySelectorAll(".key")) {
        if (cap === other) continue;
        const dx = parseFloat(other.style.left)+parseFloat(other.style.width)/2-cx;
        const dy = parseFloat(other.style.top)+parseFloat(other.style.height)/2-cy;
        const distance = Math.hypot(dx/6.33,dy/16);
        if (distance > (lv === 5 ? 4 : 2)) continue;
        other.animate([{borderColor:"var(--ray)", boxShadow:"inset 0 0 1rem var(--ray)"},{}],
          {duration:310,delay:distance*62,easing:"ease-out"});
      }
    }
  }
  $("#strikes").append(ripple);
  setTimeout(()=>ripple.remove(),520);
}

// 星空をキーボードの背後に描く。星の座標はレベルが変わっても保つ。
const skyCanvas = $("#starscape");
const skyPen = skyCanvas.getContext("2d");
const starPoints = Array.from({length:170},()=>[Math.random(),Math.random(),Math.random()]);
let skyFrame;
function setSky(lv) {
  cancelAnimationFrame(skyFrame);
  skyCanvas.hidden = lv < 3;
  if (skyCanvas.hidden) return;
  const ctx = skyPen;
  let last = -Infinity;
  function frame(now) {
    if (skyCanvas.hidden) return;
    if (!reduced.matches && !finish.open && !guide.open && !document.hidden) skyFrame = requestAnimationFrame(frame);
    if (now-last < 40) return;
    last = now;
    const w = skyCanvas.clientWidth, h = skyCanvas.clientHeight;
    if (skyCanvas.width !== w || skyCanvas.height !== h) {
      skyCanvas.width = w;
      skyCanvas.height = h;
    }
    const t = reduced.matches ? 0 : now/1000;
    ctx.clearRect(0,0,w,h);
    const gold = lv === 5;
    const ink = gold ? "#ffe480" : lv === 4 ? "#e0abff" : "#7cfff0";
    const r = Math.min(w,h);
    ctx.save();
    ctx.translate(w*.5,h*.55);
    // 最終段階ではキーボードの後ろに星の軌道が現れる。
    if (gold) {
      ctx.save();
      ctx.rotate(t*.085);
      const orbit = Math.min(w*.47,r*.72);
      for (const scale of [1,.96,.77]) {
        ctx.beginPath();
        ctx.arc(0,0,orbit*scale,0,2*Math.PI);
        ctx.strokeStyle = "#ffed9277";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      for(let i=0;i<120;i++) {
        ctx.rotate(Math.PI/60);
        ctx.fillStyle = i%5 ? "#fff1b599" : "#ffdf6a";
        ctx.fillRect(-1,orbit*.96,2,i%5 ? orbit*.014 : orbit*.04);
        if (!(i%10)) {
          ctx.save();
          ctx.translate(0,orbit);
          ctx.rotate(Math.PI/4);
          ctx.fillRect(-5,-5,10,10);
          ctx.restore();
        }
      }
      ctx.restore();
    }
    for (const [a,b,c] of starPoints) {
      const cycle = (b+t*(gold ? .19 : .035))%1;
      const d = gold ? .23+cycle*.78 : .12+cycle*.89;
      const x = w*.7*Math.cos(a*6.283)*d, y = h*.76*Math.sin(a*6.283)*d;
      const size = .65+c*c*2.3;
      ctx.globalAlpha = Math.min(1,cycle*7,(1-cycle)*8)*(.75+.24*Math.sin(t*3+32*c));
      ctx.fillStyle = c > .5 ? ink : "#fff";
      ctx.fillRect(x-size*.5,y-size*.5,size,size);
      if (c>.82) {
        ctx.fillRect(x-2*size,y-.55,size*4,1.1);
        ctx.fillRect(x-.55,y-2*size,1.1,size*4);
      }
      if (gold && c<.45) {
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x*.93,y*.93);
        ctx.strokeStyle = c<.22 ? "#b5fdffbb" : "#ffd67daa";ctx.stroke();
      }
    }
    ctx.restore();
  }
  frame(performance.now());
}
function refreshSky() {
  if (round?.lv >= 3 && !finish.open) setSky(round.lv);
}
window.addEventListener("resize",refreshSky);
document.addEventListener("visibilitychange",refreshSky);
reduced.addEventListener("change",refreshSky);
guide.addEventListener("close",refreshSky);

function breakLock(button,index) {
  if (reduced.matches) return;
  const shatter = document.createElement("span");
  shatter.className = "shatter";
  shatter.setAttribute("aria-hidden","true");
  shatter.style.setProperty("--delay",(.4+index*.13)+"s");
  // 1つの錠前を左右に割り、それぞれ別の方向へ飛ばす。
  shatter.innerHTML = '<b>'+icon("lock")+'</b><b>'+icon("lock")+'</b>';
  scatter(shatter,16,9);
  button.append(shatter);
  shatter.addEventListener("animationstart",event=>{
    if (event.animationName === "unlockFlash") play([988+index*220,1976+index*220],.056,.22,"triangle");
  });
  shatter.addEventListener("animationend",event=>{
    if (event.animationName === "unlockFlash") shatter.remove();
  });
}

// 結果から直接進んでも、地図で出発地と行き先が見えるようにする。
function travelTo(destination,newIslands,crossWorld) {
  const from = selected;
  showMap(destination,newIslands);
  const map = $("#map"), scenery = $("#scenery"), skip = $("#skipTrip");
  const end = stage();
  const path = document.createElementNS("http://www.w3.org/2000/svg","path");
  const start = crossWorld ? {x:50,y:100} : worlds[world].stages[from];
  path.setAttribute("d","M"+start.x*10+" "+start.y*10+" Q"+(start.x+end.x)*5+" "+(Math.min(start.y,end.y)*10-110)+" "+end.x*10+" "+end.y*10);
  path.setAttribute("pathLength","1");
  path.id = "trail";
  $("#roads").append(path);
  const wait = reduced.matches ? 0 : newIslands.length ? 1150 : 220;
  const duration = reduced.matches ? 650 : 1350;
  document.body.classList.add("travel");
  document.body.style.setProperty("--wait",wait+"ms");
  $("header").inert = $("#world").inert = true;
  skip.hidden = false;
  skip.focus({preventScroll:true});
  const animations = [];
  if (!reduced.matches) {
    play(newIslands.length ? [494,740,988,1480] : [659,988],.07,.34,"triangle");
    // 地図と島を同じカメラで拡大する。縦画面でも座標系をそろえる。
    const x = (50-end.x)*1.28, y = (54-end.y)*1.28;
    for (const el of [map,scenery]) {
      animations.push(el.animate([
        {transform:"translate(0,0) scale(1)",offset:0},
        {transform:"translate("+x+"%,"+y+"%) scale(1.9)",offset:1}
      ],{delay:wait+280,duration:920,easing:"cubic-bezier(.5,0,.18,1)",fill:"forwards"}));
    }
  }
  const timer = setTimeout(arrive,wait+duration);
  function arrive() {
    clearTimeout(timer);
    skip.hidden = true;
    skip.onclick = null;
    $("header").inert = $("#world").inert = false;
    document.body.classList.remove("travel");
    animations.forEach(a => a.cancel());
    path.remove();
    $$(".shatter").forEach(lock => lock.remove());
    pickMode();
  }
  skip.onclick = arrive;
}
