"use strict";

// 共通の光のキャンバスを使い、打鍵が止まれば光と一緒に消える。観客席の手前と奥で振り幅を変える。
window.drawFestival = (() => {
  const palette = ["#44f5ff","#ffc753","#f47bff","#68ffc3","#ff838a","#967aff"];
  const flecks = Array.from({length:144},(_,i) => ({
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

  return (ctx,w,h,t,count,total,compact) => {
    if (count<2) return;
    const progress = Math.min(1,count/total);
    const finale = total-count<=4;
    const rows = compact ? 1 : finale ? 3 : progress>.55 ? 2 : 1;
    const fans = compact ? 3 : finale ? 8 : 1+Math.floor(progress*5);
    const amount = compact ? (finale ? 36 : 12) : finale ? 144 : 6+Math.floor(progress*progress*112);
    const size = Math.min(w,h);
    ctx.save();
    for (let i=0;i<amount;i++) {
      const f = flecks[i];
      const z = .52+f.x;
      const turn = count*.29+f.spin+t*6;
      const x = w*(.5+f.side*(.26+.24*((f.x+count*.047)%1)))+size*.026*Math.sin(turn*.6);
      const y = h*((f.y+count*.051+t*z*.4)%1);
      const r = size*.006*z;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(turn);
      ctx.globalAlpha = (.48+.32*f.x)*(1-t*t);
      ctx.fillStyle = Math.cos(turn)>.73 ? "#fffce2" : f.color;
      ctx.fillRect(-r,-r*.43,2*r,r*.86*Math.sin(turn));
      ctx.restore();
    }
    for (let row=0;row<rows;row++) {
      for (let i=0;i<fans;i++) {
        const z = .64+row*.26;
        const beat = count*1.43+i*.52+row*2+t*(finale ? 6 : 4);
        const inset = (i+.5+row*.3)/fans*(finale ? .21 : .115);
        const y = h*(.97+.023*row+.018*Math.sin(i*6+row));
        const length = size*z*(.1+.028*Math.cos(i*4.2)+.094*progress);
        ctx.globalAlpha = (.61+.14*row)*(1-t*t);
        for (const side of [-1,1]) {
          baton(ctx,w*(.5+side*(.5-inset)),y,length,side*Math.sin(beat)*(.2+.37*progress),
            size*.009*z,palette[(i+row*2+side+1)%palette.length]);
        }
      }
    }
    ctx.restore();
  };
})();
