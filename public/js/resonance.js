"use strict";

// 星空の光と鍵盤の手前の光を、打鍵からの時刻と1本の描画予約で同期する。
(() => {
  const sky = document.getElementById("show3d");
  if (!sky) return;
  const surface = document.createElement("canvas");
  surface.id = "resonance";
  surface.hidden = true;
  surface.setAttribute("aria-hidden", "true");
  sky.before(surface);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const colors = ["#70ecff", "#60ffda", "#72b4ff", "#cb99ff", "#ffcf68"];
  let count, total, ctx, frame, timer, started, duration, level, accent, compact, final, kind;
  let w, h, unit, origin, horizon, fade, guard, phase, still;
  const board = document.getElementById("board");
  const front = document.createElement("canvas");
  front.id = "festivalFront";
  front.hidden = true;
  front.setAttribute("aria-hidden","true");
  const lane = document.createElement("div");
  lane.id = "levelLane";
  const promotion = document.getElementById("levelUp");
  lane.append(promotion);
  board.append(front,lane);
  let overlay, confetti, sticks, previousHit=-Infinity;
  const impact = {x:0,y:0,width:0,color:"",power:0,fireworks:0};
  const positions = new Map();
  const trails = Array.from({length:96}, (_,i) => ({
    angle:i*2.39996, depth:i*0.618%1, size:1+(i%5)/4,
  }));

  function clear() {
    if (surface.hidden) return;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    surface.hidden = front.hidden = true;
    if (overlay) overlay.clearRect(0,0,front.width,front.height);
    delete surface.dataset.pulse;
    delete surface.dataset.level;
    delete surface.dataset.od;
    if (ctx) ctx.clearRect(0,0,w,h);
  }

  function stroke(color, width, alpha) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width*unit;
    ctx.globalAlpha = fade*alpha;
    ctx.stroke();
  }

  // 鍵盤の上辺を起点に、打ったキーから二方向へ光が走る。かな・語には二重の軌跡。
  function strike(t) {
    const span = w*(.09+.048*level)*(1-(1-t)**3);
    for (const side of [-1,1]) {
      ctx.beginPath();
      ctx.moveTo(origin,horizon);
      ctx.quadraticCurveTo(origin+side*span*.82,horizon-4*unit,
        origin+side*span,horizon-(kind==="hit" ? 8 : 18)*unit);
      stroke(accent,12,.12);
      stroke(accent,4,.8);
      stroke("#f6ffff",1.5,1);
      if (kind!=="hit") {
        ctx.beginPath();
        ctx.moveTo(origin,horizon);
        ctx.quadraticCurveTo(origin+side*span*.55,horizon-16*unit,origin+span*side,horizon-3*unit);
        stroke("#fff5bf",2,.84);
      }
    }
    const r = unit*(1-t);
    const glow = ctx.createRadialGradient(origin,horizon,0,origin,horizon,38*r+.1);
    glow.addColorStop(0,accent);
    glow.addColorStop(1,accent+"00");
    ctx.globalAlpha = fade*.7;
    ctx.fillStyle = glow;
    ctx.fillRect(origin-39*r,horizon-39*r,78*r,39*r);
    ctx.beginPath();
    ctx.moveTo(origin-32*r,horizon);
    ctx.lineTo(origin-3*r,horizon-5*r);
    ctx.lineTo(origin,horizon-21*r);
    ctx.lineTo(origin+3*r,horizon-5*r);
    ctx.lineTo(origin+32*r,horizon);
    ctx.lineTo(origin,horizon+3*r);
    ctx.closePath();
    ctx.globalAlpha = fade;
    ctx.fillStyle = "#efffff";
    ctx.fill();
  }

  // 楕円の消失点から外周へ。段階が上がるほど航跡が伸び、複数の光輪を追い越す。
  function passage(t) {
    const boost = final || kind==="up" || kind==="word";
    const rings = final ? 4 : boost ? 3 : level>=4 ? 2 : 1;
    const streaks = compact ? 14 : final ? 96 : level*level*3;
    const a = w*.54, b = h*.55;
    ctx.save();
    ctx.translate(w*.5,h*.48);
    for (let j=0;j<(compact ? 1 : rings);j++) {
      const radius = .48+(t+.18)*(final ? 1.7 : 1.14)-j*.19;
      if (radius<.32 || radius>1.45) continue;
      const start = phase+t*.5+j*.33;
      const color = j%2 ? "#94f6ff" : accent;
      for (let k=0;k<6;k++) {
        const angle = start+k*Math.PI/3;
        ctx.beginPath();
        ctx.ellipse(0,0,a*radius,b*radius,0,angle,angle+.94);
        stroke(color,10,.12);
        stroke(color,2,.75);
        ctx.beginPath();
        ctx.ellipse(0,0,a*radius,b*radius,0,angle,angle+.13);
        stroke("#fffcdf",3.5,.9);
      }
    }
    for (let i=0;i<streaks;i++) {
      const {angle,depth,size} = trails[i];
      const z = (phase+depth+t*(.28+.09*level)+t*t*.36)%1;
      const r = .36+1.12*z*z;
      const x = Math.cos(angle)*a, y = Math.sin(angle)*b;
      const length = (.012+.008*level*size)*z*(boost ? 2.7 : 1.6);
      ctx.beginPath();
      ctx.moveTo(x*(r-length),y*(r-length));
      ctx.lineTo(x*r,y*r);
      stroke(i%3 ? accent : "#76dbff",size*4,z*.27);
      stroke(i%2 ? "#fffbdf" : "#acffff",size,z);
      if (boost && i%4===0) {
        const s = unit*size*z*3;
        ctx.beginPath();
        ctx.moveTo(x*r-s,y*r);
        ctx.lineTo(x*r+s,y*r);
        ctx.moveTo(x*r,y*r-s*1.7);
        ctx.lineTo(x*r,y*r+s*1.7);
        stroke("#fffbd4",1.6,z);
      }
    }
    ctx.restore();
    if (overlay) overlay.clearRect(0,0,front.width,front.height);
    impact.clock=performance.now()/1000;
    impact.horizon=horizon;
    window.drawFestival?.(ctx,w,h,t,count,total,compact,confetti,sticks,overlay,kind==="up",impact);
    // 中央のお題・指示と上の進捗は静かに。鍵盤からの光は最後に別描画する。
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1;
    ctx.fillStyle = guard;
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation = "source-over";
  }

  function paint() {
    const t = (performance.now()-started)/duration;
    if (t>=1 || document.hidden) return clear();
    ctx.clearRect(0,0,w,h);
    fade = 1-t*t;
    if (level>1 || kind!=="hit" || impact.intensity>0) passage(t);
    strike(Math.min(1,t*1.6+.1));
    frame = requestAnimationFrame(paint);
  }

  window.dopadaLight = (type,data={}) => {
    if (["pause","stop","miss","start","resume"].includes(type)) {
      previousHit=-Infinity;
      promotion.classList.remove("hit");
      return clear();
    }
    if ((type!=="hit" && type!=="finish") || document.hidden) return;
    clear();
    final = type==="finish";
    level = Math.max(1,Math.min(5,data.level || 1));
    kind = final ? "finish" : data.up ? "up" : data.word ? "word" : data.kana ? "kana" : "hit";
    accent = final || data.word ? "#ffcd64" : data.kana ? "#67ffe6" : colors[level-1];
    surface.dataset.level = level;
    surface.dataset.od = data.od?.level ?? level;
    surface.dataset.pulse = kind;
    surface.style.setProperty("--ray",accent);
    surface.hidden = false;
    duration = final ? 860 : data.up ? 710 : data.word ? 610 : 215+level*55;
    timer = setTimeout(clear,duration);
    still = reduce.matches;
    if (still) return;
    ctx ??= surface.getContext("2d");
    if (!ctx) return;
    compact = document.body.classList.contains("lightFX") || document.getElementById("quality")?.value==="0";
    const scale = Math.min(1,Math.sqrt((compact ? 290000 : 930000)/(innerWidth*innerHeight)));
    w = Math.round(innerWidth*scale);
    h = Math.round(innerHeight*scale);
    if (surface.width!==w || surface.height!==h) {
      surface.width = w;
      surface.height = h;
      guard = null;
    }
    unit = Math.min(w,h)/720;
    if (!guard) {
      guard = ctx.createRadialGradient(w/2,h*.27,w*.27,w/2,h*.27,w*.5);
      guard.addColorStop(0,"#000");
      guard.addColorStop(1,"#0000");
    }
    count = data.drive ?? data.count ?? 0;
    total = data.total || 24;
    const stars = data.stars ?? 0;
    confetti = itemLevel("confetti",stars);
    sticks = itemLevel("sticks",stars);
    impact.color = accent;
    impact.power = level;
    impact.intensity = data.od?.intensity ?? (level-1)/4;
    impact.fireworks = Math.min(itemLevel("fireworks",stars),data.od?.fireworks ?? (level===5 ? 3 : 0));
    phase = count*.167%1;
    // キーの相対位置は固定。打鍵の処理中にはレイアウトを読み直さない。
    if (!positions.size) {
      for (const cap of board.querySelectorAll(".key[data-key]")) {
        positions.set(cap.dataset.key,{
          x:(parseFloat(cap.style.left)+parseFloat(cap.style.width)/2)/100,
          y:(parseFloat(cap.style.top)+parseFloat(cap.style.height)/2)/100,
        });
      }
    }
    const pos = positions.get(data.key);
    started = performance.now();
    impact.rapid = data.combo>1 && started-previousHit<360 ? Math.min(1,(impact.rapid || 0)+.25) : 0;
    previousHit = started;
    frame = requestAnimationFrame(() => {
      const rect = board.getBoundingClientRect();
      origin = (rect.left+rect.width*(pos?.x ?? .5))*scale;
      if (impact.intensity>0) {
        const width = Math.min(compact ? 420 : 780,innerWidth);
        const height = Math.round(width*rect.height/innerWidth);
        if (width && height) {
          if (front.width!==width || front.height!==height) {
            front.width = width;
            front.height = height;
          }
          impact.x = origin/scale*width/innerWidth;
          impact.y = height*(pos?.y ?? .5);
          impact.width = rect.width*width/innerWidth;
          overlay ??= front.getContext("2d");
          front.hidden = !overlay;
        }
      }
      horizon = rect.top*scale;
      paint();
    });
  };
  document.addEventListener("visibilitychange",clear);
  window.addEventListener("pagehide",clear);
  // 設定変更通知より先に、新しい設定で次の打鍵が届く場合がある。
  reduce.addEventListener("change",() => { if (still!==reduce.matches) clear(); });
})();
