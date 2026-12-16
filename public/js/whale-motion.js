"use strict";

// 鼻は +Z。胴の持ち上げに遅れて尾がしなり、旋回の内側に胸びれを倒す。
function createWhaleMotion(model) {
  const {root}=model;
  const duration=8;
  const pose={bend:0,tail:0,fin:0,glow:0};
  const defaultLanes={sky:.07,horizon:.25,side:.235,top:.2,bottom:.44};
  function swim(view,time,aspect,pulse,still,count=1,lanes=defaultLanes) {
    const solo=view==="cinema", width=10*aspect;
    const t=still ? 2.2 : time;
    const phase=t*2*Math.PI/3.6;
    const lift=Math.sin(phase);
    if (view==="card") {
      root.position.set(-.01*width*13/12,(-.2+.22*lift)*13/12,-1);
      root.scale.setScalar(Math.min(width*.76,14)*13/12);
      root.rotation.set(-.055,1.27+.10*Math.sin(.68*t),-.19,"YXZ");
    } else {
      let x,y,w,h;
      if (solo || view==="show") {
        x=count===2 ? .25 : .5;
        y=count===3 ? .285 : .55;
        // 上段を泳ぐときは両脇のミラーボールの間を通す。
        w=count===1 ? .93 : .46;
        h=count===3 ? .30 : .77;
      } else if (aspect<=.9) {
        x=.5; y=(lanes.sky+lanes.horizon)*.5; w=.325; h=.82*(lanes.horizon-lanes.sky);
      } else {
        const {holo,side,top,bottom}=lanes;
        const split=count===3;
        w=split && holo ? .15 : side-.016;
        x=split && holo ? .233 : w*.5+.008;
        h=(bottom-top)*(split && !holo ? .36 : 1);
        y=top+h*.5;
      }
      // 3体では天冠に少し遅れて浮上し、横向きのままゆっくり抜ける。
      const orbit=still ? .3 : solo ? (t-3.9)*Math.PI/4 : (t-(count===3 ? 1.30 : 1.07))*2*Math.PI/4.6;
      const turn=Math.sin(orbit), far=(1-Math.cos(orbit))*.5;
      const close=view==="practice" && count===3 && aspect>.9;
      const z=1-(solo ? 15 : close ? 8 : 12)*far;
      const dx=w*width*(.12*turn-.04*far);
      const dy=h*10*(.028*lift-.032*turn);
      root.position.set((x-.5)*width*(12-z)/12+dx,(.5-y)*10*(12-z)/12+dy,z);
      root.scale.setScalar(Math.min(width*w*.79,h*10*(close ? 2.12 : 1.60)));
      if (close) root.rotation.set(-.02-.045*Math.cos(phase),1.47+.26*turn,-.04-.10*turn,"YXZ");
      else root.rotation.set(-.055-.12*Math.cos(phase),1.2+.48*turn,-.13-.24*turn+.09*lift,"YXZ");
    }
    const card=view==="card";
    pose.bend=(card ? .105 : .16)*lift;
    pose.tail=(card ? .29 : .39)*Math.sin(phase-1.1);
    pose.fin=(card ? .14 : .23)*Math.sin(phase*.5-.85);
    pose.glow=.29+.09*Math.sin(phase*.5)+.62*(still ? 0 : pulse);
    model.setPose(pose);
  }
  // 手前でロールし、尾と胸びれは胴体の回転に少し遅れて追従する。
  function bank(time,turn,pulse,flat) {
    const phase=time*2.9;
    const roll=flat ? .42 : 1;
    root.rotation.set((-.12+.22*turn)*roll,-1.23-(flat ? .55 : .89)*turn,
      (.32*turn+.18*Math.sin(phase))*roll,"YXZ");
    pose.bend=.22*Math.sin(phase);
    pose.tail=.52*Math.sin(phase-1.23);
    pose.fin=.36*Math.sin(phase*.71-.8)-.2*turn;
    pose.glow=.38+.58*pulse;
    model.setPose(pose);
  }
  return {root,duration,swim,bank};
}
