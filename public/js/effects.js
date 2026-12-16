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
function setSky(lv,use3d = !$("#show3d").hidden) {
  cancelAnimationFrame(skyFrame);
  skyCanvas.hidden = lv < 3;
  if (skyCanvas.hidden) return;
  const ctx = skyPen;
  const disco = !use3d && document.body.classList.contains("disco");
  const finale = document.body.classList.contains("fireworks");
  const whale = document.body.classList.contains("whale");
  let last = -Infinity;
  function frame(now) {
    if (skyCanvas.hidden) return;
    if (!reduced.matches && !finish.open && !guide.open && !document.hidden) skyFrame = requestAnimationFrame(frame);
    if (now-last < (use3d?64:40)) return;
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
    if (disco) {
      const narrow = w/h <= 1.2;
      const radius = Math.min(w*.041,h*.068);
      const side = narrow && !document.body.classList.contains("dragon");
      const x = side ? w*.21 : w*.053;
      const y = side ? (w/h < .9 ? h*.17 : h*.255) : h*.43;
      if (finale && whale) {
        // 上空はクジラのために空け、足元に小さな花火を残す。
        fireworks(ctx,w*.105,h*.73,r*.085,t*.32+.23,205);
        fireworks(ctx,w*.9,h*.76,r*.08,t*.32+.73,35);
      } else if (finale) {
        fireworks(ctx,w*.105,h*.73,r*.16,t*.55+.23,285);
        fireworks(ctx,w*.86,h*.18,r*.17,t*.55+.68,165);
        fireworks(ctx,w*.9,h*.76,r*.16,t*.55,15);
        fireworks(ctx,w*.16,h*.16,r*.15,t*.55+.5,25);
      }
      mirrorBall(ctx,x,y,radius,t);
      mirrorBall(ctx,w-x,y,radius,t);
    }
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

// ごほうびの見本と練習中の空で、同じ描画を使う。
function sparkle(ctx,x,y,r) {
  ctx.fillStyle = "white";
  ctx.beginPath();
  for (let i=0;i<8;i++) {
    const a = Math.PI*i/4, d = i%2 ? r*.2 : r;
    ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
  }
  ctx.fill();
}
function mirrorBall(ctx,x,y,r,t) {
  ctx.save();
  ctx.translate(x,y);
  const halo = ctx.createRadialGradient(0,0,r*.85,0,0,r*2);
  halo.addColorStop(0,"#c7fcffbb");
  halo.addColorStop(.28,"#946cff77");
  halo.addColorStop(1,"#7200ff00");
  ctx.fillStyle = halo;
  ctx.fillRect(-r*2,-r*2,r*4,r*4);
  // 光の帯は外側に広がるほど薄く、入力中の文字にかからないようにする。
  for (let i=0;i<12;i++) {
    ctx.save();
    ctx.rotate(i*Math.PI/6+t*.36);
    const beam = ctx.createLinearGradient(0,0,r*6,0);
    const hue = (i*30+t*24)%360;
    beam.addColorStop(0,"hsla("+hue+",100%,75%,.78)");
    beam.addColorStop(1,"hsla("+hue+",100%,57%,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0,0);ctx.lineTo(6*r,-.38*r);ctx.lineTo(6*r,.38*r);ctx.fill();
    ctx.restore();
  }
  ctx.rotate(-.24);
  ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fillStyle = "#11295f";ctx.fill();
  ctx.strokeStyle = "#fff";ctx.lineWidth = r*.035;ctx.stroke();
  // 経線と緯線の交点を投影し、手前のタイルだけを描画する。
  const step = Math.PI/12;
  const offset = (t*.7)%step;
  for (let col=-1;col<12;col++) {
    const lon = Math.max(0,col*step+offset), next = Math.min(Math.PI,(col+1)*step+offset);
    const left = -Math.cos(lon), right = -Math.cos(next);
    for (let j=0;j<12;j++) {
      const top = j*step, bottom = top+step, a = (lon+next)/2;
      const h = (j*21+col*9+200+60*Math.sin(t*.43))%360;
      const shine = Math.pow(Math.max(0,Math.cos(a-1.1)*Math.cos(top-.86)),12);
      const light = 43+15*Math.cos(j*5+col*9-t*3)+45*shine;
      ctx.beginPath();
      ctx.moveTo(r*left*Math.sin(top),-r*Math.cos(top));
      ctx.lineTo(r*right*Math.sin(top),-r*Math.cos(top));
      ctx.lineTo(r*right*Math.sin(bottom),-r*Math.cos(bottom));
      ctx.lineTo(r*left*Math.sin(bottom),-r*Math.cos(bottom));
      ctx.closePath();
      ctx.fillStyle = "hsl("+h+",92%,"+Math.min(100,light)+"%)";
      ctx.fill();
      ctx.strokeStyle="#1b144799";ctx.lineWidth=r*.017;ctx.stroke();
    }
  }
  sparkle(ctx,-r*.37,-r*.54,r*.39);
  sparkle(ctx,r*.88,r*.32,r*.24);
  sparkle(ctx,r*.35,-r*.96,r*.16);
  ctx.restore();
}
function fireworks(ctx,x,y,r,t,hue) {
  const phase = t%1, distance = 1-(1-phase)**3;
  ctx.save();
  ctx.translate(x,y);
  ctx.globalAlpha = Math.sin(Math.PI*phase)**.6;
  ctx.lineWidth = Math.max(1.3,r*.025);
  ctx.lineCap = "round";
  for (let i=0;i<42;i++) {
    const a = i*Math.PI*2/42;
    const size = r*(.67+.31*Math.sin(i*7));
    const dx = Math.cos(a)*size, dy = Math.sin(a)*size;
    ctx.strokeStyle = "hsl("+((hue+i*3)%360)+",100%,73%)";
    ctx.beginPath();
    ctx.moveTo(dx*distance,dy*distance+r*phase*phase*.48);
    const tail = Math.max(0,distance-.24*(1-phase));
    ctx.lineTo(dx*tail,dy*tail+r*phase*phase*.35);
    ctx.stroke();
    if (i%4===0) sparkle(ctx,dx*distance,dy*distance+r*phase*phase*.48,r*.042);
  }
  ctx.restore();
}
function rainbowKeys(ctx,w,h,t) {
  ctx.save();
  ctx.translate(w*.5,h*.51);
  ctx.rotate(-.16);
  const unit = w*.145;
  for (let i=0;i<5;i++) {
    const hue = (i*53+t*50)%360;
    const x = (i-2.45)*unit, y = -.51*unit+Math.sin(t*2.7+i)*unit*.14;
    ctx.shadowBlur = 19;
    ctx.shadowColor = ctx.fillStyle = "hsl("+hue+",100%,65%)";
    ctx.fillRect(x,y,unit*.9,unit*1.08);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#142441";
    ctx.fillRect(x+3,y+3,unit*.9-6,unit*.95-6);
    ctx.fillStyle = "white";
    ctx.font = "900 "+unit*.48+"px Arial";
    ctx.textAlign = "center";
    ctx.fillText("ASDFG"[i],x+unit*.45,y+unit*.65);
  }
  sparkle(ctx,-w*.24,-h*.29,16);
  sparkle(ctx,w*.22,h*.27,11);
  ctx.restore();
}
let prizeFrame;
function previewPrizes(total) {
  cancelAnimationFrame(prizeFrame);
  const panels = $$("#showcase canvas");
  // 初回は全枚を描き、以後は解放済みだけを交互に更新。描画先は全カードで共有。
  const unlocked = prizes.filter(p=>total>=p.stars).length;
  const groups = Math.max(1,Math.ceil(unlocked/2));
  let last = -Infinity, group=0;
  function frame(now) {
    if (!$("#collection").open || $("#cinema").open || $("dialog[id$=Still][open]")) return;
    if (!reduced.matches && unlocked) prizeFrame = requestAnimationFrame(frame);
    if (now-last<32) return;
    panels.forEach((panel,i)=>{
      const {effect,stars} = prizes[i];
      const locked = total < stars;
      if (last !== -Infinity && (locked || i%groups!==group)) return;
      const t = locked || reduced.matches ? .6 : now/1000;
      const ctx = panel.getContext("2d"), w = panel.width, h = panel.height;
      ctx.clearRect(0,0,w,h);
      if (effect==="dragon" || effect==="crown" || effect==="whale") {
        panel.classList.toggle(effect+"Still",!locked && !skyShow.preview(ctx,effect,t));
        return;
      }
      if (!locked && effect!=="rainbow" && skyShow.preview(ctx,effect,t)) return;
      switch (effect) {
        case "rainbow": rainbowKeys(ctx,w,h,t); break;
        case "disco": mirrorBall(ctx,w*.5,h*.5,h*.36,t); break;
        case "fireworks":
          fireworks(ctx,w*.64,h*.35,h*.46,t*.57,160);
          fireworks(ctx,w*.34,h*.48,h*.48,t*.57+.35,295);
          break;
      }
    });
    last = now;
    group=(group+1)%groups;
  }
  frame(performance.now());
}
reduced.addEventListener("change",()=>{
  if ($("#collection").open) previewPrizes(starCount());
});
