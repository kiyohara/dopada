"use strict";

// 画面の奥と鍵盤の縁に同じ一組の粒を振り分ける。★で上限、ODの段階で勢いを決める。
window.drawFestival = (() => {
  const palette = ["#44f5ff","#ffc753","#f47bff","#68ffc3","#ff838a","#967aff"];
  const flecks = Array.from({length:384},(_,i) => ({
    side:i%2 ? 1 : -1, x:i*.38197%1, y:i*.72361%1, spin:i*2.36,
    color:palette[Math.floor(i/2)%palette.length],
  }));

  function baton(ctx,x,y,length,angle,thickness,color) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(0,-length);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness*2.6;
    ctx.globalAlpha *= .22;
    ctx.stroke();
    ctx.globalAlpha /= .22;
    ctx.lineWidth = thickness;
    ctx.stroke();
    ctx.strokeStyle = "#fcffff";
    ctx.lineWidth = thickness*.35;
    ctx.stroke();
    ctx.fillStyle = "#131f51";
    ctx.fillRect(-thickness*.68,-length*.18,thickness*1.36,length*.24);
    ctx.fillStyle = color;
    ctx.fillRect(-thickness*.63,-length*.12,thickness*1.26,length*.04);
    ctx.restore();
  }

  const flakeCaps = [0,32,64,112,176,256,384];
  const pairCaps = [0,2,4,8,15,24];

  function shock(ctx,t) {
    const {width:w,height:h} = ctx.canvas;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(.5*w,.14*h,(.035+.72*t)*w,(.02+.11*t)*h,0,0,Math.PI*2);
    ctx.globalAlpha = .76*(1-t);
    ctx.lineWidth = .009*h;
    ctx.strokeStyle = "#fffbe1";
    ctx.stroke();
    ctx.globalAlpha *= .33;
    ctx.lineWidth *= 5;
    ctx.strokeStyle = "#65eeff";
    ctx.stroke();
    ctx.restore();
  }

  // 直前の正解位置から、円弧とその接線を両端へ放つ。次の答えは参照しない。
  function refract(ctx,t,hit,compact) {
    const {x,y,color,power}=hit;
    const {width:w,height:h}=ctx.canvas;
    const travel=1-(1-t)**3;
    const radius=h*(.075+travel*(.17+.055*power));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x,y,radius,radius*.68,0,0,Math.PI*2);
    ctx.strokeStyle=color;
    ctx.globalAlpha=(1-t)*.26;
    ctx.lineWidth=h*.027;
    ctx.stroke();
    ctx.lineWidth=1.4;
    ctx.globalAlpha=(1-t)*.88;
    ctx.strokeStyle="#f1fffd";
    ctx.stroke();
    if (!compact && power>=3) {
      for(const side of [-1,1]) {
        const reach=(side===1 ? w-x : x)+.1*w;
        const head=x+side*travel*reach;
        const tail=x+side*travel*reach*.28;
        const rise=h*travel*.14;
        ctx.beginPath();
        ctx.moveTo(tail,y-rise*.18);
        ctx.quadraticCurveTo((head+tail)*.5,y,head,y-rise);
        ctx.lineWidth=h*.018;
        ctx.strokeStyle=color;
        ctx.globalAlpha=.23*(1-t);
        ctx.stroke();
        ctx.lineWidth=1.15;
        ctx.globalAlpha=.8*(1-t*t);
        ctx.strokeStyle="#fffde6";
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 花火が開いたときだけ、余韻の粒を外からガラス面に流す。左右で色温度を変える。
  function embers(ctx,t,rank,count) {
    const {width:w,height:h}=ctx.canvas;
    ctx.save();
    ctx.lineCap="round";
    for (let i=0;i<rank*8;i++) {
      const f=flecks[i];
      const u=(t+f.y*.5)%1;
      const x=w*(.5+f.side*(.51-u*(.17+f.x*.26)));
      const y=h*(.13+((f.x+count*.31)%1)*.61+u*(u-.6)*.58);
      ctx.beginPath();
      ctx.moveTo(x+f.side*w*.025,y-h*.04*(u-.3));
      ctx.lineTo(x,y);
      ctx.globalAlpha=(1-t*t)*(.36+.39*f.y);
      ctx.strokeStyle=f.side===1 ? "#ffd46d" : "#66efff";
      ctx.lineWidth=1.35;
      ctx.stroke();
      ctx.fillStyle="#fffbe6";
      ctx.fillRect(x-1.25,y-1.25,2.5,2.5);
    }
    ctx.restore();
  }

  function draw(ctx,w,h,t,count,total,compact,confetti,sticks,front,up,hit) {
    const progress = hit.intensity;
    if (!progress) return;
    const finale = progress===1;
    const pairs = Math.min(pairCaps[sticks],compact ? 3 : 24,finale ? 24 : 1+Math.floor(progress*progress*15));
    const rapid = hit?.rapid ?? 0;
    const budget = Math.min(flakeCaps[confetti],compact ? 42 : flecks.length);
    const amount = t>=1 ? 0 : Math.ceil(budget*(finale ? 1 : .045+.76*progress*progress)*(.68+.32*rapid));
    const sway = Math.min(progress,sticks/5,compact ? .45 : 1);
    const drift = Math.min(progress,confetti/6,compact ? .45 : 1);
    const size = Math.min(w,h);
    const fw = front?.canvas.width, fh = front?.canvas.height;
    const boardWidth = hit?.width ?? fw;
    ctx.save();
    front?.save();
    for (let i=0;i<amount;i++) {
      const f = flecks[i];
      const z = .52+f.x;
      // 連打で光の時計が毎回ゼロに戻っても、降っている紙片はそのまま落ち続ける。
      const clock = hit?.clock ?? t;
      const turn = f.spin+clock*(3+2*z);
      const u = f.x;
      const v = (f.y+clock*(.48+.3*z))%1;
      const near = front && i%5===0;
      const pen = near ? front : ctx;
      const x = near ? fw*u : w*(.5+f.side*(.19+.32*u))+size*.031*Math.sin(turn*.63);
      const y = near ? fh*v : ((hit?.horizon || h)*1.11+size*.05)*v-size*.03;
      const r = (near ? fh*.016 : size*(.005+.004*drift))*z;
      pen.save();
      pen.translate(x,y);
      pen.rotate(turn);
      pen.globalAlpha = (.48+.32*f.x)*(1-t*t);
      if (near && y>.18*fh) pen.globalAlpha *= .42;
      pen.fillStyle = Math.cos(turn)>.73 ? "#fffce2" : f.color;
      pen.fillRect(-r,-r*.43,2*r,r*.86*Math.sin(turn));
      pen.restore();
    }
    for (let i=0;i<pairs;i++) {
      const near = front && i%4===1;
      const row = i%3;
      const z = .64+row*.26;
      // 振りは打鍵数・波紋から独立した時計で進め、連打しても向きを飛ばさない。
      const beat = hit.clock*3.5+i*.52+row*2;
      const inset = ((i+.5)/pairs)*(finale ? .21 : .115);
      const y = near ? fh : h*(.97+.023*row+.018*Math.sin(i*6+row));
      const length = 1.6*(near ? fh*1.85 : size)*z*(.1+.028*Math.cos(i*4.2)+.094*sway);
      const pen = near ? front : ctx;
      pen.globalAlpha = (near ? .48 : .61+.14*row)*hit.glow;
      for (const side of [-1,1]) {
        const x = near ? fw*.5+side*boardWidth*(.482-inset*.32) : w*(.5+side*(.5-inset));
        baton(pen,x,y,length,side*Math.sin(beat)*(.13+.44*sway),
          (near ? fh*.024 : size*.012)*z,palette[(i+row*2+side+1)%palette.length]);
      }
    }
    front?.restore();
    ctx.restore();
    if (front && t<1) {
      if (up) shock(front,t);
      refract(front,t,hit,compact);
      if (!compact && hit.fireworks) embers(front,t,hit.fireworks,count);
    }
  }
  // 図鑑には描画と同じ上限を使う。サイリウムは左右一対ずつ。
  draw.limit=(effect,rank)=>effect==="sticks" ? 2*pairCaps[rank] : flakeCaps[rank];
  return draw;
})();
