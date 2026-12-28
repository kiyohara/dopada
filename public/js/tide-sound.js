"use strict";
// 技は24 kHzで合成する。波の密度と広がりは固定シードで再現する。
window.dopadaTideSound=(()=>{
  const rate=24000,length=rate*3.25;
  const {exp,sin,min,sqrt,tanh,PI}=Math, turn=2*PI;
  const wave=x=>sin(turn*x), square=x=>x*x;
  const bell=(t,c,w)=>exp(-square((t-c)/w));
  const blank=()=>[new Float32Array(length),new Float32Array(length)];
  const cache=new Map();
  function instrument(seed){
    const a=blank(),random=()=>(seed=Math.imul(seed,1664525)+1013904223|0)/2147483648;
    function layer(at,d,pan,fn){
      const off=Math.round(at*rate),n=Math.round(d*rate);
      const l=sqrt(1-pan),r=sqrt(1+pan);
      for(let i=0;i<n;i++){
        const v=fn(i/rate)*min(1,i/80,(n-i)/360);
        a[0][off+i]+=v*l;
        a[1][off+i]+=v*r;
      }
    }
    // 水や空気の流れを二段のフィルタで削り、明るさを動かす。
    function flow(at,d,width,bright,env){
      for(const side of [-1,1]){
        let fast=0,slow=0,fuzz=0;
        layer(at,d,side*width,t=>{
          const c=bright(t);
          fast+=c*(random()-fast);
          slow+=c*.14*(fast-slow);
          fuzz+=.007*(random()-fuzz);
          return env(t)*(fast-slow)/sqrt(c)*(.84+1.8*fuzz);
        });
      }
    }
    function surge(at,d,from,to,gain){
      layer(at,d,0,t=>{
        const p=to*t+(from-to)*.074*(1-exp(-t/.074));
        return gain*min(1,50*t)*exp(-4*t/d)*tanh(wave(p)+.7*wave(2.02*p)+.35*wave(3*p));
      });
    }
    return {a,random,layer,flow,surge};
  }

  function falls({layer,flow,surge,random}){
    // 噴流が細くせり上がり、二重らせんが開いたところで水塊が崩れる。
    flow(0,.62,.36,t=>.04+.6*t,t=>.38*bell(t,.28,.17));
    surge(.012,.55,110,55,.35);
    flow(.23,1.68,.6,t=>.035+.11*bell(t,.28,.23),
      t=>.69*min(1,t*5)*exp(-1.5*t)*(.87+.13*wave(5*t)));
    surge(.41,1.26,139,44,.82);
    surge(.72,.85,89,39,.32);
    flow(.41,1.35,.85,t=>.18+.53*exp(-3*t),t=>.19*exp(-2*t));
    // 各粒の共鳴周波数と落下位置をずらし、まばらな飛沫を残す。
    for(let j=0;j<90;j++){
      const u=(random()+1)/2,at=.29+1.24*u*u;
      const f=210*2**(1.3+1.27*random()-.62*u);
      const g=.027*(.85+random()*.4)*(1-.66*u);
      const d=.072*(1+.44*random());
      layer(at,d,.85*random(),t=>{
        const p=f*(t+.0018*exp(-t*105));
        return g*exp(-5*t/d)*(wave(p)+.27*wave(p*1.98));
      });
    }
  }

  function wings({layer,flow,random}){
    // 両翼の連続した滑音。中央の倍音を残してモノラルでも輪郭を保つ。
    for(const side of [-1,1]){
      for(const [h,g] of [[1,.098],[2,.05],[3.006,.037],[5,.024],[7.02,.01]]){
        layer(.026,1.79,side*.62,t=>{
          const p=h*(207*t-6.4*(1-exp(-12*t))+.38*wave(.79*t)+side*.41*t);
          const env=bell(t,.53,.32)+.47*bell(t,1.04,.29);
          return g*env*wave(p+.068*wave(3*p+side*t));
        });
      }
    }
    for(let j=0;j<7;j++){
      const ratio=1.12+j*.42;
      layer(.075*j,1.17,.82*wave(j*.39),t=>
        .057*bell(t,.51,.295)*wave(205*ratio*t+8*ratio*(1-exp(-3*t))+.05*wave(8*t)));
    }
    flow(.09,1.6,.75,t=>.38+.38*bell(t,.5,.22),t=>.065*bell(t,.7,.43));
    for(let i=0;i<34;i++){
      const f=1210+600*random(),at=.24+(1+random())*.52;
      layer(at,.44,.8*random(),t=>.035*square(wave(t/.88))*wave(f*t+113*t*t));
    }
  }

  function get(ctx,kind){
    if(kind!=="whale" && kind!=="manta") return;
    if(cache.has(kind)) return cache.get(kind);
    const voice=instrument(7321);
    if(kind==="whale") falls(voice);
    else wings(voice);
    const a=voice.a;
    for(const [c,ch] of a.entries()){
      let echo=0;
      for(let i=3142;i<length;i++){
        echo+=.27*(a[1-c][i-3142]-echo);
        ch[i]+=.23*echo;
      }
    }
    let sum=0;
    for(const ch of a) for(const x of ch) sum+=x*x;
    // 音量基準は前後の無音を含む4秒間。技の開始位置から余韻までを保持。
    const gain=.042*(kind==="whale"?1.125:.993)/sqrt(sum/(rate*4*2));
    const buffer=ctx.createBuffer(2,length,rate);
    for(const [c,ch] of a.entries()){
      const out=buffer.getChannelData(c);
      for(let i=0;i<length;i++) out[i]=Math.fround(.42*tanh(ch[i]*gain/.42))*min(1,(length-i)/3200);
    }
    cache.set(kind,buffer);
    return buffer;
  }
  // 初回の打鍵や描画で両方の波形を一度に作らない。
  let pending=false;
  function prepare(ctx){
    if(pending || cache.size===2) return;
    pending=true;
    const run=()=>{
      pending=false;
      if(document.hidden || ctx.state==="closed") return;
      const kind=["whale","manta"].find(id=>!cache.has(id));
      if(!kind) return;
      try { get(ctx,kind); } catch { return; }
      prepare(ctx);
    };
    if(window.requestIdleCallback) window.requestIdleCallback(run,{timeout:1200});
    else setTimeout(run,160);
  }
  // 直接起動でも初打を待たせないよう、短音はヘッダなしのステレオPCMで持つ。
  const clips=new Map();
  function clip(ctx,id){
    if(clips.has(id)) return clips.get(id);
    const data=window.dopadaSamples;
    if(!data || !Object.hasOwn(data,id) || typeof data[id]!=="string") return;
    let bytes;
    try { bytes=atob(data[id]); } catch { return; }
    if(!bytes.length || bytes.length%4) return;
    const hz=["dragon","whale","manta","lion"].includes(id) ? rate : 32000;
    const buffer=ctx.createBuffer(2,bytes.length/4,hz);
    for(let c=0;c<2;c++){
      const out=buffer.getChannelData(c);
      for(let i=0,j=c*2;i<out.length;i++,j+=4){
        const word=bytes.charCodeAt(j) | bytes.charCodeAt(j+1)<<8;
        out[i]=(word<<16>>16)/32768;
      }
    }
    clips.set(id,buffer);
    return buffer;
  }

  // 長い曲は必要な世界でだけ読み込む。復号中の再挑戦も同じ処理を共有する。
  let track;
  function night(ctx){
    if(!track) track=new Promise((resolve,reject)=>{
      if(window.dopadaNight) return resolve();
      const script=document.createElement("script");
      script.src="assets/audio/night.js";
      script.onload=()=>{script.remove();resolve()};
      script.onerror=()=>{script.remove();reject()};
      document.head.append(script);
    }).then(()=>{
      const bytes=atob(window.dopadaNight);
      const copy=new Uint8Array(bytes.length);
      for(let i=0;i<bytes.length;i++) copy[i]=bytes.charCodeAt(i);
      return ctx.decodeAudioData(copy.buffer);
    }).catch(error=>{track=null;throw error});
    return track;
  }
  return {get,prepare,clip,night};
})();
