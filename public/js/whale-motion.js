"use strict";

// 鼻は +Z。胴の持ち上げに遅れて尾がしなり、旋回の内側に胸びれを倒す。
function createWhaleMotion(model) {
  const {root}=model;
  const duration=8;
  let lastTurn=0,lastPulse=0;
  const pose={phase:0,turn:0,fin:0,glow:0};
  // 近くで横切り、遠くで回り込む。透視投影を戻した実際の進行方向に鼻を向ける。
  function cruise(t,aspect,pulse,route=0,reverse=false,view="practice",count=1) {
    const play=view==="practice", solo=view==="cinema";
    const sign=reverse ? -1 : 1;
    const speed=2*Math.PI/(play ? 3.6 : solo ? duration : 4.6);
    const p=(t-(play ? .45 : solo ? 3.9 : 1.3))*speed;
    const s=Math.sin(p), c=Math.cos(p);
    const wave=4*p/3+route*2*Math.PI/3;
    const depth=play ? 7 : solo ? 7.5 : 6;
    const d=(play ? 7.65 : 11)+depth*(1-c), dd=depth*s;
    const radius=play ? .34 : solo ? .126 : .085;
    const rise=play ? .055 : count===3 ? .014 : .037;
    const x=(count===2 ? -.25 : 0)+sign*radius*s;
    const y=(play ? (aspect<.95 ? .225 : .12) : count===3 ? .215 : -.05)+rise*Math.sin(wave);
    root.position.set(x*aspect*d/1.2,y*d/1.2,12-d);
    const dx=aspect*(sign*radius*c*d+x*dd);
    const dy=y*dd+rise*4/3*Math.cos(wave)*d;
    const roll=sign*(.18+.27*Math.sin(wave-.55));
    // 水平面の速度と加速度から旋回角速度を求める。左右反転しても
    // 尾は曲がる前の方角へ残し、リプレイの途中からも同じ姿勢を取る。
    const dz=-1.2*dd;
    const ax=aspect*(sign*radius*(2*c*dd-s*d)+x*depth*c);
    const az=-1.2*depth*c;
    lastTurn=Math.tanh(.55*speed*(dz*ax-dx*az)/Math.max(.01,dx*dx+dz*dz));
    lastPulse=pulse;
    flex(t,lastTurn,pulse);
    steerFlight(root,dx*speed/1.2,dy*speed/1.2,-dd*speed,roll,play ? t : 1,aspect,sign);
  }
  function swim(view,time,aspect,pulse,still,count=1) {
    const card=view==="card", width=10*aspect;
    const t=still ? 2.2 : time;
    if (card) {
      root.position.set(.02*width*13/12,(-.2+.22*Math.sin(t*2*Math.PI/3.6))*13/12,-1);
      root.scale.setScalar(Math.min(width*.71,13)*13/12);
      root.rotation.set(-.055,1.14+.08*Math.sin(.68*t),.36,"YXZ");
    } else {
      const w=count===1 ? .93 : .46, h=count===3 ? .30 : .77;
      // 個別鑑賞は水流の尾と光帆まで入れる。練習中の突進は別の画角。
      const margin=view==="cinema" ? Math.min(1,(model.framing??1)+.18*Math.max(0,1.35-aspect)) : 1;
      root.scale.setScalar(Math.min(width*w*.79,h*16)*margin);
      if (!still) return cruise(t,aspect,pulse,0,false,view,count);
      root.position.set(count===2 ? -.25*width : 0,count===3 ? 2.15 : -.5,0);
      root.rotation.set(-.055,1.28,-.13,"YXZ");
    }
    flex(t,0,0);
  }
  // 手前でロールし、尾と胸びれは胴体の回転に少し遅れて追従する。
  function bank(time,turn,pulse,flat) {
    const phase=time*2.9;
    const roll=flat ? .42 : 1;
    root.rotation.set((-.12+.22*turn)*roll,-1.23-(flat ? .55 : .89)*turn,
      (.32*turn+.18*Math.sin(phase))*roll,"YXZ");
    flex(time,turn,pulse);
  }
  function coast(t,fade) {
    flex(t,lastTurn*fade,lastPulse*fade);
  }
  function flex(time,turn,pulse) {
    const phase=time*2*Math.PI*.4;
    pose.phase=phase;
    pose.turn=turn;
    pose.fin=.23*Math.sin(phase-.8)+.034*Math.sin(2*phase);
    pose.glow=.38+.58*pulse;
    model.setPose(pose);
  }
  return {root,duration,swim,bank,cruise,coast};
}
