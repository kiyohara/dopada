"use strict";

// 画面の高さを10とする sky3d の座標系。鼻は +Z、上下の波は胴から尾へ伝わる。
function createWhaleMotion(model) {
  const {root}=model;
  const duration=8;
  const pose={bend:0,tail:0,fin:0,glow:0};
  function swim(view,time,aspect,pulse,still) {
    const solo=view==="cinema";
    const t=still ? 2.2 : time;
    const phase=t*2*Math.PI/3.6;
    const lift=Math.sin(phase);
    const width=10*aspect;
    let x,y,z,size,yaw,roll,pitch;
    if (view==="practice") {
      // 横持ちはお題の左、縦持ちはガイドの上。画質が変わっても構図は固定。
      const portrait=aspect<.8;
      const hologram=document.body.classList.contains("hologram");
      const drift=Math.sin(.48*t-.5);
      if (portrait) {
        x=.5+.05*drift;
        y=.146;
        size=.45*width;
      } else if (hologram) {
        // 低い画面では盤面が上がり、胸びれが鍵盤にかかりやすい。
        const short=Math.max(0,Math.min(1,(aspect-1.43)/.17));
        x=.19-.07*short+.009*drift;
        y=.25-.011*short;
        size=Math.min(width*.27,3.3-1.24*short);
      } else {
        const narrow=aspect<=1.2;
        x=(narrow ? .12 : .135)+.009*drift;
        y=.283;
        size=Math.min(width*(narrow ? .18 : .198),3.15);
      }
      y-=.006*lift;
      z=-2+.38*drift;
      yaw=1.46+.085*Math.sin(.62*t);
      roll=-.13+.08*Math.sin(phase-.6);
      pitch=-.036-.035*Math.cos(phase);
    } else if (solo) {
      // 遠景から寄り、胸びれを傾けて光を受け、最後に横姿を残す。
      const p=Math.min(1,t/duration);
      const pass=p*p*(3-2*p);
      const bank=Math.sin(Math.PI*pass);
      x=.355+.196*pass;
      y=.58-.082*bank-.024*lift;
      z=-8+7*pass;
      size=Math.min(width,16)*(.46+.29*pass+.18*bank);
      yaw=1.22-.53*bank+.25*pass;
      roll=-.12-.34*bank+.07*Math.sin(phase);
      pitch=-.08-.095*Math.cos(phase);
    } else {
      x=.49;
      y=.52-.022*lift;
      z=-1;
      size=Math.min(width*.76,14);
      yaw=1.27+.10*Math.sin(.68*t);
      roll=-.19;
      pitch=-.055;
    }
    const unit=(12-z)/12;
    root.position.set((x-.5)*width*unit,(.5-y)*10*unit,z);
    root.scale.setScalar(size*unit);
    root.rotation.set(pitch,yaw,roll,"YXZ");
    pose.bend=.105*lift;
    pose.tail=.29*Math.sin(phase-1.1);
    pose.fin=.14*Math.sin(phase*.5-.85);
    pose.glow=.29+.09*Math.sin(phase*.5)+.62*(still ? 0 : pulse);
    model.setPose(pose);
  }
  return {root,duration,swim};
}
