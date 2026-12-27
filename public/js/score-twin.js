// 一打で始まる短い合図と、練習用の楽器を同じ音色で合成する。
window.dopadaScore=(()=>{
  "use strict";
  const rate=24000;
  const taps=[[.036,.11],[.153,.14],[.31,.093],[.462,.038]];
  const {exp,min,max,sqrt,tanh}=Math;
  const table=Float32Array.from({length:32768},(_,i)=>Math.sin(i*Math.PI*2/32768));
  const sin=x=>table[(x*32768)&32767],hz=n=>440*2**((n-69)/12);
  function instruments(layer,noise){
    function note(type,at,n,d,g,p=0){
      const f=hz(n);
      layer(at,d,p,t=>{
        const u=t/d,x=t*f;
        if(type==="glass") return g*exp(-4.4*u)*(sin(x+.21*sin(2.01*x)*exp(-12*t))+
          .41*sin(2.002*x)*exp(-6*t)+.24*sin(4.17*x)*exp(-22*t));
        if(type==="pluck") return g*exp(-5*u)*(sin(x+.34*sin(2*x)*exp(-22*t))+
          .32*sin(3.01*x)+.11*sin(x*5)*exp(-26*t));
        if(type==="bass"){
          const b=x+.12*(1-exp(-35*t));
          return g*min(1,t*230,(d-t)*23)*(sin(b)+.48*tanh(1.68*sin(b*2)+.57*sin(b*3))+.19*sin(b*4));
        }
        const z=x+.038*sin(5.2*t)+.05*sin(.63*t);
        if(type==="pad") return g*sin(.5*u)**2*(sin(z)+.63*sin(z*1.004)+.29*sin(2*z));
        const env=min(1,t*64,(d-t)*12);
        const y=z-.16*(1-exp(-32*t));
        return g*env*(.71+.29*exp(-5*t))*tanh(1.5*sin(y)+.71*sin(2*y+.26*sin(4*t))+
          .37*sin(3*y)+.16*sin(4*y+.1*sin(6*y)));
      });
    }
    function chord(at,notes,d,g,type="pad"){
      notes.forEach((n,i)=>note(type,at+i*.009,n,d,g,(i%2?1:-1)*(.24+.07*i)));
    }
    function beat(type,at,g,p=0){
      let low=0;
      const kick=type==="kick",hat=type==="hat";
      layer(at,kick?.44:hat?.1:.28,p,t=>{
        const v=noise();low+=.52*(v-low);
        if(kick){
          const x=49*t+2.72*(1-exp(-56*t))+.48*(1-exp(-200*t));
          return g*exp(-10*t)*(tanh(1.49*sin(x)+.61*sin(2*x)+.25*sin(3*x))+.34*exp(-210*t)*v);
        }
        if(hat) return g*exp(-47*t)*(v-low+.22*sin(6720*t)*sin(3316*t));
        return g*(.67*exp(-21*t)*sin(182*t+.51*(1-exp(-96*t)))+exp(-17*t)*(1.5*v-low));
      });
    }
    function air(at,d,g,side,depth=1){
      for(const s of [-1,1]){
        let f=0,z=0;
        layer(at,d,s*.79,t=>{
          const u=t/d,env=sin(.5*u)**2;
          f+=(.028+.21*env)*(noise()-f);z+=.054*(f-z);
          const w=(184*t-63*t*u)*depth;
          return g*env*(1+s*side*(2*u-1))*(1.8*(f-z)+.32*sin(w)+.17*sin(2*w));
        });
      }
    }
    return {note,chord,beat,layer,air,noise,hz,sin,exp,tanh};
  }
  const cache=new Map();
  function get(context,id){
    if(cache.has(id)) return cache.get(id);
    const {score,duration,trim}=signals[id];
    const frames=Math.round(duration*rate);
    const left=new Float32Array(frames),right=new Float32Array(frames);
    let seed=619;
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223|0)/2147483648;
    function layer(at,d,pan,fn){
      const start=Math.round(rate*at),len=Math.min(frames-start,Math.round(rate*d));
      const l=sqrt(1-pan),r=sqrt(1+pan);
      for(let i=0;i<len;i++){
        const x=fn(i/rate)*min(1,i/26,(len-i)/158);
        left[start+i]+=l*x;right[start+i]+=r*x;
      }
    }
    score(instruments(layer,noise));
    // 一次反射だけを対側に返す。低域とアタックは中央に保つ。
    const dry=[left.slice(),right.slice()];
    for(const [time,g] of taps){
      for(const [c,out] of [left,right].entries()){
        const input=dry[1-c];
        let v=0;
        for(let i=Math.round(time*rate),j=0;i<frames;i++,j++){
          v+=.45*(input[j]-v);
          out[i]+=v*g;
        }
      }
    }
    let sum=0,peak=0;
    for(const ch of [left,right]) for(let i=0;i<frames;i++){
      ch[i]*=min(1,(frames-i)/3000);
      sum+=ch[i]**2;
      peak=max(peak,Math.abs(ch[i]));
    }
    const gain=min(.68/peak,.068*10**(trim/20)/sqrt(sum/(frames*2)));
    for(const ch of [left,right]) for(let i=0;i<frames;i++) ch[i]=.62*tanh(gain*ch[i]/.62);
    const buffer=context.createBuffer(2,frames,rate);
    buffer.getChannelData(0).set(left);
    buffer.getChannelData(1).set(right);
    cache.set(id,buffer);
    return buffer;
  }
  // ロゴの着地と仲間の集合をそれぞれ0.67秒、1.24秒に置く。
  const dragon=.22,whale=.42,logo=.67,manta=.955,all=1.24;
  function glass({note,chord,air}){
    air(0,.43,.24,1,1.7);
    chord(.02,[50,57,64,71],2.27,.055);
    for(const [t,n,p] of [[logo,74,0],[dragon,81,-.45],[whale,59,.39],[manta,78,.62],[all,86,0]]){
      note("glass",t,n,1.12,.156,p);
      note("pluck",t+.072,n+7,.53,.068,-p);
    }
    note("bass",logo,38,.55,.092);
    note("bass",whale,35,1.21,.093);
    air(dragon-.18,.5,.15,-1);
    air(manta-.23,.59,.13,1,2.3);
    chord(all-.24,[50,61,66],1.1,.073);
  }
  function seal({layer,exp,sin,noise,note}){
    layer(0,.12,0,t=>exp(-64*t)*(.18*noise()+.16*sin(420*t)));
    for(const [i,n] of [76,83,90].entries()){
      note("glass",.054+i*.087,n,.49,.126,(i-1)*.22);
      note("pluck",.054+i*.087,n-12,.27,.061);
    }
    note("bass",.228,50,.23,.082);
  }
  // 双星の回廊。左右で旋律を受け渡し、ODが満ちると上声と裏拍が開く。
  function twins({note,beat,chord,air}){
    const cycle=[
      [35,54,62,69,73],[31,55,62,66,71],[38,57,61,66,76],[33,52,61,66,71]
    ];
    const calls=[
      [[0,78,3],[3,81,2],[7,73,4],[12,76,3]],
      [[0,74,5],[6,78,2],[9,71,2],[11,73,2],[14,74,2]],
      [[0,76,2],[3,81,2],[5,85,5],[12,81,3]],
      [[0,83,3],[4,81,2],[7,76,5],[13,73,2]]
    ];
    return (bar,k,drive,previous)=>{
      const b=bar%4,[bass,...tones]=cycle[b],peak=drive>=7;
      if(!k) chord(0,tones,2.18,.034);
      if(peak && previous<7) air(0,1.18,.185,1);
      for(const [j,n,d] of calls[b]) if(j===k){
        note(drive<3?"glass":"lead",0,n,.1*d+.09,drive<3?.097:.086,b%2?.26:-.26);
        note("pluck",.2,n-12,.33,.073,b%2?-.61:.61);
        if(peak) note("glass",0,n+12,.58,.052);
      }
      if(drive>=2 && k%4===0) beat("kick",0,.32);
      if(drive>=3 && k%8===4) beat("snare",0,.148);
      if(drive>=3 && k%4===2) note("bass",0,bass,.19,.147);
      if(drive>=4 && (k%2 || peak)) beat("hat",0,k%4===3?.098:.047,k%2?-.35:.4);
      if(k%2===0 || peak) note("pluck",0,tones[[0,3,2,1,2,3,1,0][k%8]],.24,.061,k%4<2?-.65:.65);
      if(peak && k%4===1) note("bass",0,bass+12,.09,.079);
    };
  }
  function twinFinish({beat,chord,note}){
    beat("kick",0,.39);
    chord(0,[47,62,66,73,78],1.48,.061);
    [71,78,85,86].forEach((n,i)=>note("glass",i*.072,n,.95,.106));
  }

  // 大地のうなり。喉の低い振動に同じ揺れの第5・第7倍音を重ねる。
  function lion({air,layer,sin,noise,tanh,beat}){
    air(0,.76,.35,-1,.43);beat("kick",.364,.24);
    for(const side of [-1,1]){
      let phase=0,body=0;
      layer(.265+.045*side,2.34,.34*side,x=>{
        const t=x/2.34;
        body+=.08*(noise()-body);
        phase+=(46+26*sin(.78*t)+14*sin(1.17*t)+2.5*sin(8*x)+17*body)/rate;
        return .135*sin(.5*t)**1.3*(.8+.2*sin(4*x))*
          (.51*sin(5*phase+.16*sin(7*phase))+.31*sin(7*phase)+
          tanh(sin(phase)+.88*sin(2.015*phase)+.68*sin(3*phase+.43*sin(5*phase))+.48*body));
      });
    }
    air(.97,1.37,.24,1,.68);
  }
  // 重力突破。8小節目の短い空白で次の周回を引き立てる。
  function orrery({note,beat,chord,air,layer,tanh,sin,exp,hz}){
    const motif=[[0,64],[3,71],[6,67],[7,69],[11,74],[14,71]];
    return (bar,j,drive,previous)=>{
      const b=bar%8,root=[28,31,29,33,28,36,31,35][b];
      const minor=[0,3,4].includes(b);
      if(!j) chord(0,[root+24,root+(minor?27:28),root+31],b===7?.98:1.52,.039);
      if(!bar && !j) air(.98,.79,.21,-1,1.95);
      if(drive>=6 && previous<6) air(0,1.16,.238,1);
      if(b===7 && j>=11) return;
      for(const [k,n] of motif) if(k===j){
        const f=hz(n+root-28+(!minor && j===6?1:0));
        layer(0,.33,j%2?.43:-.43,x=>.125*exp(-8*x)*tanh(sin(f*x+.39*sin(2*f*x)*exp(-22*x))+.59*sin(f*3*x)));
        if(drive>=4) note("lead",.035,n+root-40,.19,.086);
      }
      if(j%4===0 || drive>=6 && j%4===2) beat("kick",0,j%4===0?.35:.205);
      if(j%8===4) beat("snare",0,.144);
      if(j%2 || drive>=4) beat("hat",0,j%4===2?.117:.057,j%2?.55:-.4);
      if(j%4===2 || drive>=5 && j%4===1) note("bass",0,root+(j%4===1?12:0),.136,.163);
      if(drive>=6 && j%4===3) note("glass",0,root+43,.28,.067,-.41);
    };
  }
  function orreryFinish({beat,chord,note}){
    note("bass",0,28,.74,.185);
    beat("kick",0,.44);
    chord(0,[52,59,67,74],1.25,.053);
    for(const [i,n] of [76,79,83,88].entries()) note("pluck",i*.085,n,.8,.131,i%2?.4:-.4);
  }

  // 16分音符ずつ生成し、鳴り終わらない音と左右の初期反射だけを次へ渡す。
  const tracks={
    twin:{arrange:twins,frames:2400,gain:.61929},
    orrery:{arrange:orrery,frames:2250,gain:.56337}
  };
  function music(context,name){
    const {arrange,frames,gain}=tracks[name],voices=[];
    let seed=619,step=0,previous=0;
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223|0)/2147483648;
    function layer(at,d,pan,fn){
      voices.push({start:Math.round(rate*at),length:Math.round(rate*d),l:sqrt(1-pan),r:sqrt(1+pan),fn});
    }
    const write=arrange(instruments(layer,noise));
    const delay=Math.round(rate*taps[taps.length-1][0]);
    const history=[new Float32Array(delay+frames),new Float32Array(delay+frames)];
    const reflections=taps.map(([time,g])=>({start:delay-Math.round(time*rate),g,v:[0,0]}));
    return drive=>{
      write(Math.floor(step/16),step%16,drive,previous);
      step++;
      previous=drive;
      const out=context.createBuffer(2,frames,rate);
      const left=out.getChannelData(0),right=out.getChannelData(1);
      for(let i=voices.length-1;i>=0;i--){
        const v=voices[i],end=min(frames,v.start+v.length);
        for(let j=max(0,v.start);j<end;j++){
          const n=j-v.start,x=v.fn(n/rate)*min(1,n/26,(v.length-n)/158);
          left[j]+=x*v.l;
          right[j]+=x*v.r;
        }
        v.start-=frames;
        if(v.start+v.length<=0) voices.splice(i,1);
      }
      history[0].set(left,delay);
      history[1].set(right,delay);
      for(const [c,ch] of [left,right].entries()){
        const dry=history[1-c];
        for(const tap of reflections){
          let v=tap.v[c];
          for(let i=0;i<frames;i++){
            v+=.45*(dry[tap.start+i]-v);
            ch[i]+=v*tap.g;
          }
          tap.v[c]=v;
        }
        for(let i=0;i<frames;i++) ch[i]=.62*tanh(gain*ch[i]/.62);
        dry.copyWithin(0,frames);
      }
      return out;
    };
  }
  const signals={
    orreryFinish:{score:orreryFinish,duration:1.5,trim:0},
    lion:{score:lion,duration:2.9,trim:-.3},
    twinFinish:{score:twinFinish,duration:1.6,trim:0},
    opening:{score:glass,duration:2.5,trim:0},
    purchase:{score:seal,duration:1.1,trim:-1.8}
  };
  return {get,music};
})();
