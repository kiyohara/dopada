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
// 3Dと平面表示で共通の、正解打数による演出段階。
function skyHits() {
  return round.count;
}
function skyLevel() {
  // ボス戦では仲間の登場から星空を描く。
  return round.boss && round.partner ? Math.max(3,round.lv) : round.lv;
}
const skyBreak = $("#bossBreak");
function skyPaused() {
  return document.hidden || guide.open || skyBreak?.open;
}
function mirrorStep(hits) {
  const steps = round?.boss ? bossMirrorSteps : mirrorSteps;
  for (let i=steps.length; i>0; i--) if (hits>=steps[i-1]) return i;
  return 0;
}
function fireworkStep(hits) {
  return Math.max(0,mirrorStep(hits)-2);
}
// 球ごとに左右の空き領域を先に割り当てる。単位は画面比、半径だけ高さ比。
function mirrorSlots(lanes,aspect,still) {
  return Array.from({length:6},(_,i)=>{
    const portrait=lanes.left.left>.06;
    const side=i%2 ? 1 : -1;
    const lane=still || side>0 ? lanes.right : lanes.left;
    const width=(lane.right-lane.left)*aspect, height=lane.bottom-lane.top;
    if (portrait) {
      if (still) return {x:.5+side*.43,y:lane.top+height*(Math.floor(i/2)+.5)/3,r:Math.min(.052*aspect,height*.14)};
      return {x:.5+side*(.406-.162*Math.floor(i/2)),y:lane.top+height*.5,r:Math.min(.068*aspect,height*.43)};
    }
    const stack=height>width;
    const count=still ? 6 : 3;
    const u=((still ? i : Math.floor(i/2))+.5)/count;
    const x=lane.left+(stack ? .5 : side<0 && !still ? u : 1-u)*width/aspect;
    const y=lane.top+(stack ? u : .5)*height;
    const r=Math.min(.074,.42*(stack ? width : height),.43*(stack ? height : width)/count);
    return {x,y,r};
  });
}
function mirrorFall(age) {
  return Math.max(0,1-age/.38)**3;
}

// 打鍵からの経過時間と通し番号だけを渡し、描画オブジェクトを打鍵ごとに増やさない。
const flatDrops=[];
const skyBursts = (() => {
  const launches=new Float32Array(12);
  function reset() { launches.fill(-100); flatDrops.length=0; }
  reset();
  return {launches,reset,launch(time,count,rank) {
    let i=0;
    for (let j=2;j<rank*4;j+=2) {
      if (launches[j]<launches[i] || (launches[j]===launches[i] && launches[j+1]<launches[i+1])) i=j;
    }
    launches[i]=time;
    launches[i+1]=count;
  }};
})();
let skyFrame;
function setSky(lv,use3d = !$("#show3d").hidden) {
  cancelAnimationFrame(skyFrame);
  skyCanvas.hidden = lv < 3;
  if (skyCanvas.hidden) return;
  const ctx = skyPen;
  const disco = !use3d && document.body.classList.contains("disco");
  const balls = disco ? itemLevel("disco",round.stars) : 0;
  const bursts = disco && document.body.classList.contains("fireworks") ? itemLevel("fireworks",round.stars) : 0;
  // ボス戦の星空も通算のOD昇格に合わせる。
  const accent = round?.boss && ["#82faff","#90ffc9","#c9adff","#ffadcd","#ffdc74"][round.lv-1];
  let last = -Infinity;
  function frame(now) {
    if (skyCanvas.hidden || !round || round.finished || skyPaused()) return;
    if (!reduced.matches && !finish.open) skyFrame = requestAnimationFrame(frame);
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
    const ink = accent || (gold ? "#ffe480" : lv === 4 ? "#e0abff" : "#7cfff0");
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
        ctx.strokeStyle = accent ? accent+"77" : "#ffed9277";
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
    if (balls) {
      const radius = Math.min(w*.052,h*.072);
      const x=w*.073,y=h*.43;
      const burst=Math.min(bursts,fireworkStep(skyHits()));
      if (burst && reduced.matches) fireworks(ctx,w*.15,h*.66,r*.18,.42,205);
      else for (let i=0;i<burst*2;i++) {
        const age=t-skyBursts.launches[2*i], seed=skyBursts.launches[2*i+1];
        if (age<0 || age>1.55) continue;
        const cx=w*(seed%2 ? .15 : .85),cy=h*(.27+.09*(seed%3));
        if (age<.18) sparkle(ctx,cx,cy+h*.5*(1-age/.18)**2,5);
        else fireworks(ctx,cx,cy,r*(.23+.035*burst),(age-.18)/1.38,seed*83%360);
      }
      const count=Math.min(2,balls,mirrorStep(skyHits()));
      for (let i=0;i<count;i++) {
        if (flatDrops[i]==null) flatDrops[i]=t;
        const fall=reduced.matches ? 0 : mirrorFall(t-flatDrops[i]);
        mirrorBall(ctx,i ? w-x : x,y-(y+radius)*fall,radius,t);
      }
    }
  }
  frame(performance.now());
}
function refreshSky() {
  if (round && skyLevel() >= 3 && !round.finished && !finish.open && !skyPaused()) setSky(skyLevel());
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
  shatter.addEventListener("animationend",event=>{
    if (event.animationName === "unlockFlash") shatter.remove();
  });
}

// 地図は選択済みの状態で受け取る。操作の復帰後にだけ次の画面を開く。
function travelTo(fromKey,toKey,arrive) {
  const opened=$("#islands .opened, #islands .shatter");
  const started=flyAscent(fromKey,toKey,()=>{
    $$("#islands .shatter").forEach(lock=>lock.remove());
    arrive();
  });
  if (started && !reduced.matches && !$("#skipTrip").hidden) {
    emitCue("travel",{opened:!!opened});
  }
  return started;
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
  // 進化後は進化前のカードがない。並び順に依存せず、解放済みの絵だけを交互に更新。
  const panels = $$("#showcase canvas").filter(panel=>
    prizes.some(p=>p.effect===panel.dataset.effect && total>=p.stars));
  const groups = Math.max(1,Math.ceil(panels.length/2));
  let last = -Infinity, group=0;
  function frame(now) {
    if (!$("#collection").open || $("#showPicker").open || $("#cinema").open || $("dialog[id$=Still][open]")) return;
    if (!reduced.matches && panels.length) prizeFrame = requestAnimationFrame(frame);
    if (now-last<32) return;
    panels.forEach((panel,i)=>{
      const {effect} = panel.dataset;
      if (last !== -Infinity && i%groups!==group) return;
      const t = reduced.matches ? .6 : now/1000;
      const ctx = panel.getContext("2d"), w = panel.width, h = panel.height;
      ctx.clearRect(0,0,w,h);
      if (effect==="dragon" || effect==="crown" || effect==="whale") {
        panel.classList.toggle(effect+"Still",!skyShow.preview(ctx,effect,t));
        return;
      }
      if (effect!=="rainbow" && skyShow.preview(ctx,effect,t)) return;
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
