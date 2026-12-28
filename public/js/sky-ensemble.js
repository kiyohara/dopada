// 主役が入れ替わるたびに、その直前まで飛んでいた仲間が左右の星環に入る。
// 打鍵時の生成・独自の時計は持たず、既存の星空と原版の描画に合わせる。
(() => {
  "use strict";
  const tau=2*Math.PI, {sin,cos}=Math;
  const portraits=new Map();
  const shapes={crown:[3.18,.32],whale:[4.92,.25],manta:[7.31,.25],lion:[.77,.2]};
  const colors=["#6bffec","#ffcb70"];
  function layout(r) {
    const rank=itemLevel("ensemble",r.stars);
    if (!rank || !r.partner) return [];
    const ids=r.lineup.map(slot=>slot.partner);
    const i=ids.indexOf(r.partner);
    if (i<0) return [];
    const count=Math.min(rank,r.endless && r.od.full ? ids.length-1 : i);
    return Array.from({length:count},(_,j)=>ids[(ids.length+i-j-1)%ids.length]);
  }
  function orbit(i,aspect,t) {
    const angle=t*1.6+i*2.8;
    const radius=Math.min(.123,.136/aspect);
    return {x:(i?1:-1)*(.717+.034*sin(angle)),y:(aspect<1 ? .38:.29)+.067*cos(angle),radius};
  }
  function escort(id,i,aspect,t) {
    const {x,y,radius}=orbit(i,aspect,t);
    const [center,span]=shapes[id];
    return {aspect,x,y,scale:radius*2.12,view:"cinema",quality:0,
      time:center+span*sin(t*2+i),mirror:i===0};
  }
  // 一つの星環に星と光跡を二重に沿わせる。
  function seal(ctx,id,i,aspect,w,h,t,flat) {
    const {x,y,radius}=orbit(i,aspect,t);
    const r=w*radius*.96;
    ctx.save();
    ctx.translate(w*(1+x)/2,h*(1-y)/2);
    const glow=ctx.createRadialGradient(0,0,0,0,0,r);
    glow.addColorStop(0,"#090f4599");
    glow.addColorStop(.88,i?"#97487570":"#159bce70");
    glow.addColorStop(1,"#123e8200");
    ctx.fillStyle=glow;
    ctx.fillRect(-r,-r,2*r,2*r);
    ctx.strokeStyle=colors[i];
    ctx.lineWidth=Math.max(1,r*.018);
    for(let j=0;j<2;j++) {
      const a=t*(i?1:-1)+Math.PI*j;
      ctx.beginPath();
      ctx.arc(0,0,r*.91,a-2.25,a);
      ctx.stroke();
      sparkle(ctx,r*.91*cos(a),r*.91*sin(a),r*.105);
    }
    if(flat) {
      let img=portraits.get(id);
      if(!img) {
        img=new Image();
        img.src={lion:"assets/lion/lion.webp",crown:"assets/dragon-iv.svg",dragon:"assets/dragon-iv.svg",
          manta:"assets/manta-iv.svg",whale:"assets/whale-iv.svg"}[id];
        portraits.set(id,img);
        // 静止設定では読み込み後の一枚だけ描き直す。
        img.onload=()=>{if(reduced.matches && !skyCanvas.hidden) refreshSky();};
      }
      if(img.naturalWidth) {
        const s=1.86*r/Math.max(img.naturalWidth,img.naturalHeight);
        ctx.scale(s,s);
        ctx.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);
      }
    }
    ctx.restore();
  }
  // 放射状の既存花火に、回転する六花の輪郭と対の星を重ねる。
  function nova(ctx,w,h,age,side,lite) {
    if(age<0 || age>=1.45) return;
    const p=age/1.45, r=Math.min(w,h)*.28*(1-(1-p)**4);
    ctx.save();
    ctx.translate(w*(side ? .82:.18),h*(side ? .41:.31)+p*p*h*.12);
    ctx.rotate((side?1:-1)*p*.67);
    ctx.globalAlpha=Math.min(.88,age*8)*(1-p*p);
    for(let layer=0;layer<(lite?1:2);layer++) {
      ctx.rotate(tau/12);
      ctx.lineWidth=layer?1:2;
      ctx.strokeStyle=layer?"#fff2ad":"#86fff7";
      ctx.beginPath();
      for(let j=0;j<=72;j++) {
        const a=j*tau/72, d=r*(.65+.32*cos(6*a))*(1-.29*layer);
        ctx.lineTo(d*cos(a),d*sin(a));
      }
      ctx.stroke();
      for(let j=0;j<6;j++) {
        const a=j*tau/6, d=r*(1-.29*layer);
        sparkle(ctx,d*cos(a),d*sin(a),r*.07);
      }
    }
    ctx.restore();
  }
  function aurora(ctx,w,h,t,lite) {
    ctx.save();
    ctx.globalAlpha=.68;
    // 上空を横切る光帯。鍵盤の中央まで明るい面を伸ばさない。
    for(let i=0;i<(lite?2:3);i++) {
      const color=["#3de9ff","#bd69ff","#57ffc7"][i];
      const fill=ctx.createLinearGradient(0,0,0,h*.53);
      fill.addColorStop(0,color+"09");
      fill.addColorStop(.49,color+"8e");
      fill.addColorStop(1,color+"00");
      ctx.beginPath();
      ctx.moveTo(0,0);
      for(let j=0;j<=48;j++) {
        const x=j/48;
        ctx.lineTo(w*x,h*(.29+.12*sin(7*x+t*.61+i*2)+.06*cos(13*x-t)));
      }
      ctx.lineTo(w,0);
      ctx.fillStyle=fill;
      ctx.fill();
    }
    ctx.restore();
  }
  function background(r) {
    const guests=layout(r), extra=itemLevel("nova",r.stars), veil=itemLevel("aurora",r.stars);
    return (ctx,w,h,t,use3d)=>{
      const still=reduced.matches, lite=still || !use3d || skyShow.light;
      ctx.save();
      if(veil && r.od.full) aurora(ctx,w,h,t,lite);
      if(extra && r.od.full) {
        for(let i=0;i<2;i++) nova(ctx,w,h,still ? .48:(t+i*.93)%1.86,i,lite);
      }
      for(let i=0;i<guests.length;i++) {
        const id=guests[i];
        seal(ctx,id,i,w/h,w,h,t,lite || !skyShow.escorting(id));
      }
      ctx.restore();
    };
  }
  window.skyEnsemble={layout,escort,background};
})();
