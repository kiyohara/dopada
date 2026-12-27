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
        return g*sin(.5*u)**2*(sin(z)+.63*sin(z*1.004)+.29*sin(2*z));
      });
    }
    function chord(at,notes,d,g,type="pad"){
      notes.forEach((n,i)=>note(type,at+i*.009,n,d,g,(i%2?1:-1)*(.24+.07*i)));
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
    return {note,chord,layer,air,noise,sin,exp};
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
  const signals={
    opening:{score:glass,duration:2.5,trim:0},
    purchase:{score:seal,duration:1.1,trim:-1.8}
  };
  return {get};
})();
