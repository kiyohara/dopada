// 地図と仲間、数字の航路の音を合成する。再生と音量は練習曲と同じ出力で管理する。
window.dopadaTide=(()=>{
  "use strict";
  const rate=24000, duration=32, tau=Math.PI*2;
  const sine=new Float32Array(16384);
  for(let i=0;i<sine.length;i++) sine[i]=Math.sin(tau*i/sine.length);
  const sin=x=>sine[(x*16384)&16383], hz=n=>440*2**((n-69)/12);
  const clip=seconds=>[new Float32Array(Math.round(seconds*rate)),new Float32Array(Math.round(seconds*rate))];
  const bpm=90, beat=60/bpm;
  function random(seed){
    return ()=>((seed=Math.imul(seed,1664525)+1013904223|0) / 2147483648);
  }
  // 音の末尾は先頭へ巡回させる。小節境界をまたぐ弦と反射を途切れさせない。
  function layer(out,start,seconds,pan,fn){
    const [l,r]=out, size=l.length;
    let j=Math.round(start*rate)%size;
    const left=Math.sqrt(1-pan),right=Math.sqrt(1+pan);
    const frames=Math.round(seconds*rate);
    for(let i=0;i<frames;i++){
      const v=fn(i/rate,i)*Math.min(1,i/24,(frames-i)/120);
      l[j]+=v*left; r[j]+=v*right;
      if(++j===size) j=0;
    }
  }
  function* reflections(out,taps,loop=false,filter=.38){
    const dry=out.map(ch=>ch.slice()),size=dry[0].length;
    for(const [delay,gain] of taps){
      const d=Math.round(delay*rate);
      for(let c=0;c<2;c++){
        let shade=0;
        for(let i=0;i<size;i++){
          const j=i+d;
          if(!loop && j>=size) break;
          shade+=filter*(dry[1-c][i]-shade);
          out[c][j%size]+=gain*shade;
        }
      }
      yield;
    }
  }
  function space(out,taps,filter){
    for(const _ of reflections(out,taps,false,filter)){ /* 短い音はその場で仕上げる */ }
  }
  function balance(out,target,limit){
    let power=0,peak=0;
    for(const ch of out) for(let i=0;i<ch.length;i++){
      const v=ch[i];
      power+=v*v; peak=Math.max(peak,Math.abs(v));
    }
    const g=Math.min(limit/peak,target/Math.sqrt(power/(2*out[0].length)));
    for(const ch of out) for(let i=0;i<ch.length;i++) ch[i]*=g;
    return out;
  }
  // 12小節。低い航行音の上で、ガラスの動機が三度目に高い軌道へ移る。
  const chart=[
    [35,54,57,61,62],[31,50,54,57,59],[38,52,54,57,61],[33,52,57,59,61],
    [35,50,54,57,64],[30,49,52,57,59],[31,50,54,59,61],[33,50,52,57,59],
    [38,49,54,57,64],[33,52,55,59,61],[31,50,54,57,59],[33,52,54,59,61]
  ];
  const signal=[
    [[.5,78,1.6],[2,76,.62],[2.75,71,1.1]],[[.75,73,2.2],[3.5,69,1]],
    [[.5,66,2],[2.5,69,.9],[3.25,76,1.6]],[[1.5,73,1.8]],
    [[0,78,1.45],[1.5,76,.55],[2.25,71,.73],[3,73,1.1]],[[.5,81,1.8],[2.5,76,1]],
    [[.25,78,1.6],[2,83,2.3]],[[1,81,.7],[1.75,76,.8],[2.5,73,1.2],[3.5,76,.48]],
    [[0,85,1.4],[1.5,81,1.3],[3,78,1.1]],[[1,76,1.6],[3,73,1]],
    [[.5,71,2.6],[3.25,69,1.1]],[[1,64,1.7],[2.5,69,1.3]]
  ];
  function bar(out,b){
    const [root,...chord]=chart[b], start=b*4*beat, f=hz(root);
    layer(out,start,4.7*beat,0,x=>{
      const swell=Math.min(1,x*3)*Math.min(1,(4.7*beat-x)*1.9);
      return swell*(.48*sin(f*x)+.22*sin(2*f*x)+.09*sin(3*f*x+.14*sin(.25*x)));
    });
    chord.forEach((n,i)=>{
      const p=hz(n),d=4.4;
      layer(out,start+i*.049,d,[-.62,.24,.64,-.26][i],x=>{
        const y=p*x+.037*sin(.43*x+i*.3), env=sin(.5*x/d)**2;
        return env*(.16*sin(y)+.099*sin(y*1.003)+.066*sin(y*.996)+.048*sin(y*2+.2*sin(.32*x)));
      });
    });
    for(const [offset,n,len] of signal[b]){
      const p=hz(n),d=len*beat+1.6;
      layer(out,start+offset*beat,d,.23*sin(b*.28+offset*.125),x=>{
        const y=x*p+.018*sin(4.5*x), shine=Math.exp(-5*x);
        return .29*(1-Math.exp(-48*x))*Math.exp(-2.7*x/(len*beat+.45))*
          (sin(y+.18*shine*sin(y*2.007))+.21*sin(y*2.003)+.12*shine*sin(y*4.013));
      });
    }
    const pattern=b<3||b===11 ? [0,3,6] : b<6||b===10 ? [0,2,3,5,6] : [0,1,2,3,4,5,6,7];
    for(const k of pattern){
      const note=hz(chord[[0,2,1,3,2,0,3,1][k]]+(k===5||k===7?12:0));
      layer(out,start+k*beat/2,.86,k%2?.51:-.45,x=>
        .138*(1-Math.exp(-90*x))*Math.exp(-6.3*x)*sin(note*x+.16*Math.exp(-9*x)*sin(2*note*x)));
      if(k%4===0 && b>=3 && b<11) layer(out,start+k*beat/2,.61,0,x=>
        .26*sin(58*x+1.7*(1-Math.exp(-27*x)))*Math.exp(-7*x));
    }
  }
  // ロボット語は音節ごとに母音の共鳴と語尾の跳ね方を変える。
  function robot(score){
    const out=clip(1.65);
    for(const [at,n,to,d,vowel] of score){
      let phase=0;
      layer(out,at,d,.13*sin(at),x=>{
        const t=x/d;
        phase+=(hz(n)+(hz(to)-hz(n))*t*t)/rate;
        const env=Math.min(1,x*95,(d-x)*34);
        return env*(sin(phase+.19*sin(2*phase)*vowel)+.33*sin(phase*2+.1*sin(x*29))+
          .19*sin(phase*(vowel>0?4:3))+.14*Math.exp(-63*x)*sin(phase*7.1));
      });
    }
    space(out,[[.086,.156],[.177,.073]]);
    return balance(out,.055,.23);
  }

  function roar(){
    const noise=random(19);
    let phase=0,air=0,body=0,sub=0;
    const dragon=clip(2.9);
    layer(dragon,0,2.48,0,x=>{
      const env=Math.min(1,x*6)*Math.exp(-.78*x)*Math.min(1,(2.48-x)*1.9);
      const dust=noise();
      air+=.37*(dust-air); body+=.042*(air-body); sub+=.009*(body-sub);
      phase+=(45+58*sin(.5*Math.min(1,x/1.95))**2+5*sin(x*4.1)+22*body)/rate;
      const rasp=Math.tanh(2.1*sin(phase+.16*sin(2.08*phase)+.3*body)+1.1*sin(phase*.497));
      return env*((.78+.23*sin(phase*.334))*(rasp+.74*sin(phase*.49)+.44*sin(3*phase)+
        .39*sin(phase*7+.38*body))+3.4*(body-sub)+(.41+x*.26)*air);
    });
    space(dragon,[[.038,.34],[.121,.24],[.289,.14],[.402,.074]]);
    return balance(dragon,.079,.37);
  }

  function song(){
    const whale=clip(4.5);
    for(const [at,d,from,rise,pan] of [[0,3.38,83,69,-.18],[1.61,2.4,128,44,.38]]){
      let y=0;
      layer(whale,at,d,pan,x=>{
        const t=x/d;
        y+=(from+rise*sin(.5*t)**1.8-16*t+2*sin(3.3*x)+.64*sin(9*x))/rate;
        return sin(.5*t)**1.52*(sin(y)+.65*sin(y*2+.1*sin(.63*x))+
          .41*sin(y*3.01)+.15*sin(y*5+.25*sin(x*2)));
      });
    }
    space(whale,[[.193,.33],[.34,.25],[.474,.16],[.68,.107]]);
    return balance(whale,.081,.32);
  }

  function flutter(){
    const manta=clip(3.35);
    for(let i=0;i<3;i++){
      let y=0;
      layer(manta,i*.45,1.87,[-.57,.55,0][i],x=>{
        y+=(145+36*i+76*sin(.32*x+.1*i)+31*x)/rate;
        const flutter=.58+.42*sin(17*x-4.2*x*x);
        return sin(x*.5/1.87)**1.7*(.33*sin(y*.5)+flutter*(sin(y+.37*sin(1.413*y))+
          .29*sin(3.07*y+.42*sin(.88*y))+.13*sin(5.01*y)));
      });
    }
    space(manta,[[.079,.32],[.217,.22],[.407,.16]]);
    return balance(manta,.066,.31);
  }

  function mechanicalKey(noise){
    const press=clip(.136);
    for(const [at,f,g] of [[0,1320,.85],[.012,480,1],[.063,980,.42]]){
      let z=0;
      layer(press,at,.068,0,x=>{
        z+=.29*(noise()-z);
        return g*(Math.exp(-289*x)*(.6*noise()+sin(f*2.33*x))+
          Math.exp(-126*x)*(sin(f*x)+1.92*z)+Math.exp(-77*x)*.54*sin(f*.41*x));
      });
    }
    return balance(press,.044,.29);
  }
  function pulseKey(){
    const pulse=clip(.201);
    layer(pulse,0,.201,0,x=>Math.exp(-23*x)*(sin(740*x+.24*Math.exp(-60*x)*sin(1480*x))+
      .54*sin(370*x)+.22*sin(2220*x)*Math.exp(-18*x)));
    return balance(pulse,.046,.24);
  }
  function bladeKey(noise){
    const blade=clip(.25);
    let air=0;
    layer(blade,0,.25,0,x=>{
      air+=.37*(noise()-air);
      const y=110*x+23*(1-Math.exp(-24*x));
      return (1-Math.exp(-245*x))*Math.exp(-18*x)*(.67*air+
        Math.tanh(1.73*sin(y+.137*sin(y*2.01))+.29*sin(y*3))+.4*sin(y*.5));
    });
    return balance(blade,.048,.25);
  }
  function catKey(){
    const cat=clip(.254);
    let y=0;
    layer(cat,0,.254,0,x=>{
      y+=(403+277*sin(.5*Math.min(x/.22,1))**.68-450*x+14*sin(24*x))/rate;
      const open=sin(x*.5/.254)**2;
      return Math.min(1,x*125)*Math.exp(-6*x)*Math.min(1,(.254-x)*21)*
        (sin(y)+(.32+.5*open)*sin(y*2)+.55*open*sin(3*y)+.21*sin(5*y));
    });
    return balance(cat,.045,.183);
  }
  // メカニカルと光剣は乱数列を共有するため、合成順も音色の一部。
  const keyMakers={mechanical:mechanicalKey,pulse:pulseKey,blade:bladeKey,cat:catKey};
  const tones=Object.freeze(Object.keys(keyMakers));

  // 数字の航路「琥珀の機関星」。160 BPM、16分音符単位で譜面を進める。
  const step=60/160/4;
  const {exp,min,tanh}=Math;
  // 音程のある楽器。余韻の反射は打音の中心を避け、左右交互に返す。
  function pitched(out,at,type,n,d,g,p){
    const f=hz(n);
    if(type==="bass"){
      layer(out,at,d,p,t=>{
        const x=t*f;
        return g*min(1,t*240,(d-t)*25)*(.62*sin(x)+.4*tanh(1.5*sin(x*2)+.7*sin(x*3+.16*sin(5*x)))+.18*exp(-22*t)*sin(x*6));
      });
    } else if(type==="bell"){
      layer(out,at,d,p,t=>g*exp(-5*t)*(sin(t*f+.19*exp(-11*t)*sin(2.01*f*t))+
        .28*sin(2.006*f*t)+.21*exp(-9*t)*sin(3.98*f*t)));
    } else {
      const pad=type==="pad";
      for(const a of [-1,1]) layer(out,at,d,.52*a+p,t=>{
        const x=f*t*(1+.004*a)+.017*sin(4.7*t);
        const env=pad?sin(.5*t/d)**1.5:min(1,t*75,(d-t)*18)*exp(-1.4*t);
        return g*.55*env*(sin(x)+.43*sin(2*x)+.19*sin(3*x)+
          (pad ? .14 : .35)*sin(x*.5)+.16*sin(4*x+.18*sin(x*2)));
      });
    }
  }
  function echo(out){
    space(out,[[.079,.13],[step*3,.21],[step*6,.105],[step*9,.065]],.56);
  }
  function drum(out,kind,at,g){
    const noise=random(712);
    let z=0;
    const air=()=>{const v=noise();z+=.64*(v-z);return v-z;};
    if(kind==="kick"){
      layer(out,at,.34,0,t=>{
        const x=48*t+2.86*(1-exp(-46*t))+.74*(1-exp(-140*t));
        return g*(exp(-10*t)*tanh(1.62*sin(x)+.42*sin(2*x)+.23*sin(3*x))+
          .29*noise()*exp(-350*t));
      });
    } else if(kind==="snare"){
      layer(out,at,.24,0,t=>g*(.76*exp(-21*t)*sin(174*t+.52*(1-exp(-84*t)))+
        (.48*noise()+1.2*air())*exp(-14*t)));
      for(const p of [-1,1]) layer(out,at+.019+.007*p,.13,p*.61,t=>g*.38*noise()*exp(-32*t));
    } else if(kind==="hat"){
      layer(out,at,.091,.38,t=>g*exp(-58*t)*(1.6*air()+.23*sin(t*6347)*sin(t*3310)));
    } else {
      layer(out,at,.5,-.31,t=>g*exp(-22*t)*(sin(814*t)+.62*sin(1206*t)+.6*air()));
    }
  }
  // 同じ「上行五度 → 隣の音」の輪郭を、金属・着地・二声の祝奏に展開する。
  const lengths={unlock:1.8,finish:3,crown:5.6};
  function amberSignal(id){
    const out=clip(lengths[id]);
    function chime(at,n,g=.072,p=0){pitched(out,at,"bell",n,.94,g,p);}
    function chord(at,notes,d,g){
      notes.forEach((n,i)=>pitched(out,at,"pad",n,d,g,(i%2?1:-1)*.19));
    }
    if(id==="unlock"){
      drum(out,"gear",0,.086);drum(out,"gear",.098,.071);
      [69,76,78,85].forEach((n,i)=>chime(.15+i*.079,n,.081,.33*(i%2?1:-1)));
      chord(.23,[45,57,64,73],1.1,.036);
    }else if(id==="finish"){
      // 最後のスイッチが戻りきった後、1拍空けて着地する。
      drum(out,"kick",.375,.25);
      pitched(out,.375,"bass",33,.54,.104,0);
      chord(.37,[45,52,57,61,71],2.05,.041);
      [69,76,78,73,81].forEach((n,i)=>chime(.375+[0,2,3,6,8][i]*step,n,.093,.22*(i%2?1:-1)));
    }else{
      [[38,50,57,61,66],[40,52,59,64,68],[45,52,59,61,69]].forEach((notes,i)=>{
        const at=.12+i*1.125;
        chord(at,notes,i===2?2.82:1.36,.041);
        drum(out,"kick",at,i===2 ? .26 : .192);
        pitched(out,at,"bass",[38,40,33][i],.61,.102,0);
        notes.forEach((n,j)=>chime(at+j*step,n+12,.044,-.51));
      });
      [69,76,78,81,80,76,71,75,76,83,81].forEach((n,i)=>{
        const t=.12+[0,3,4,8,12,16,18,20,21,22,24][i]*step;
        pitched(out,t,"lead",n,i===10?1.62:.32,.078,-.16);
        chime(t+.375,n+7,.052,.5);
      });
      chime(3.5,88,.063);chime(3.78125,93,.04);
    }
    echo(out);
    for(const ch of out) for(let i=0;i<ch.length;i++) ch[i]*=min(1,(ch.length-i)/6000);
    return out;
  }
  function instrument(type,n){
    // 同時に始まる和音とオクターブは、余韻ごと1つのバッファにまとめる。
    if(type==="chord"){
      const out=clip(2.67);
      for(const note of harmony[n].slice(1)) pitched(out,0,"pad",note,1.8,1,0);
      echo(out);
      return out;
    }
    if(type==="octave"){
      const out=clip(1.23);
      pitched(out,0,"lead",n,.36,.067,0);
      pitched(out,0,"lead",n-12,.36,.049,0);
      echo(out);
      return out;
    }
    const d={bass:.159,lead:.36,pad:1.8,bell:.48}[type];
    if(!d){
      const out=clip({gear:.5,kick:.34,snare:.24,hat:.091}[type]);
      drum(out,type,0,1);
      return out;
    }
    const out=clip(d+(type==="bass"?0:.87));
    pitched(out,0,type,n,d,1,type==="bell"?(n%2 ? .4 : -.4):0);
    if(type!=="bass") echo(out);
    return out;
  }
  // 4小節で一巡。16分音符の裏でベースを押し出し、強拍はキックに譲る。
  const harmony=[
    [30,49,57,61,68],[38,50,57,61,66],[33,52,57,61,71],[40,52,56,59,66]
  ];
  const melody=[
    [69,,,76,78,,,,73,,76,,,,68,],
    [69,,,,66,,73,,,76,,78,,,,],
    [73,,,80,81,,,,76,,,73,,71,,],
    [68,,,,71,,76,,,80,,83,80,,,76]
  ];
  function arrange(i,od,play){
    const bar=(i>>4)%4,k=i%16,[root,...chord]=harmony[bar];
    const n=melody[bar][k],peak=od===8;
    if(k===0){
      play("chord",bar,od<4 ? .033 : .023);
      if(od<4) play("pad",root,.073);
    }
    if(n && (k<5 || od>=3)){
      play("bell",n,od<4 ? .067 : .036);
      if(peak) play("octave",n,1);
      else if(od>=6) play("lead",n,.067);
    }
    if(od>=2 && (k===0 || k===10 || od>=4 && k===7 || od>=6 && k===14 || peak && k===3 && bar%2)){
      play("kick",0,od<4 ? .178 : .28);
    }
    if(od>=2 && k%4===2) play("gear",0,k===6 ? .043 : .026);
    if(od>=3 && (od<4?k===8:k===4||k===12)) play("snare",0,od<4 ? .095 : .163);
    if(od>=4 && (k%2===0 || od>=6)){
      play("hat",0,k%4===2 ? .092 : k%2 ? .036 : .048);
      if(k%2===0 && k!==4 && k!==12){
        play("bass",root+(k===6 || (k===14 && bar===3)?12:0),k===0||k===10 ? .073 : .138);
      }
    }
    if(od>=5 && (k%4===1 || k%4===3 && od>=7)){
      play("bell",chord[[1,3,0,2,3,1,2,0][k>>1]]+12,peak ? .045 : .032);
    }
    if(peak && bar===3 && k>=13) play("snare",0,.055+(k-13)*.024);
  }

  // 楽器音だけを共有し、譜面の位置と余韻は練習ごとに作り直す。
  // 一拍の中で重なる声部をまとめ、同時再生枠を打鍵と仲間に残す。
  const samples=new Map();
  function amber(context){
    const frames=Math.round(step*rate);
    let voices=[],index=0;
    function add(kind,n,gain){
      const key=kind+"/"+n;
      if(!samples.has(key)) samples.set(key,instrument(kind,n));
      voices.push({pcm:samples.get(key),offset:0,gain});
    }
    return od=>{
      arrange(index,od,add);
      index=(index+1)%64;
      const buffer=context.createBuffer(2,frames,rate);
      for(let c=0;c<2;c++){
        const out=buffer.getChannelData(c);
        for(const {pcm,offset,gain} of voices){
          const data=pcm[c],length=min(frames,data.length-offset);
          for(let j=0;j<length;j++) out[j]+=gain*data[offset+j];
        }
      }
      voices=voices.filter(v=>(v.offset+=frames)<v.pcm[0].length);
      return buffer;
    };
  }

  const make={
    amberFinish:()=>amberSignal("finish"),amberCrown:()=>amberSignal("crown"),amberUnlock:()=>amberSignal("unlock"),
    amberGear:()=>instrument("gear",0),
    dragon:roar,whale:song,manta:flutter,
    hello:()=>robot([[0,73,78,.14,1],[.16,69,67,.16,-1],[.38,74,81,.25,1]]),
    cheer:()=>robot([[0,71,79,.16,1],[.21,74,76,.1,-1],[.34,81,83,.155,-1]]),
    win:()=>robot([[0,74,76,.12,1],[.14,78,79,.12,1],[.28,81,82,.118,1],[.46,86,83,.5,-1]]),
  };
  const cache=new Map();
  function store(context,name,pcm){
    const buffer=context.createBuffer(2,pcm[0].length,rate);
    pcm.forEach((ch,i)=>buffer.getChannelData(i).set(ch));
    cache.set(name,buffer);
  }
  function get(context,name){
    if(!cache.has(name)){
      if(Object.hasOwn(make,name)) store(context,name,make[name]());
      else if(tones.includes(name)){
        const noise=random(782);
        for(const id of tones) store(context,id,keyMakers[id](noise));
      }
    }
    return cache.get(name);
  }

  // 地図の曲「星潮を渡る」。小節と反射の間で制御を返し、地図を離れたら計算を中断する。
  function* score(context){
    const out=clip(duration);
    // 到着した打鍵で長い声を合成せずに済むよう、地図の準備中に一つずつ作る。
    for(const name of ["mechanical","dragon","whale","manta"]){
      get(context,name);
      yield;
    }
    for(let i=0;i<chart.length;i++){
      bar(out,i);
      yield;
    }
    yield* reflections(out,[[.041,.108],[.137,.135],[beat*.75,.23],[beat*1.5,.127],[beat*2.25,.077],[beat*3.75,.051]],true);
    return balance(out,.069,.277);
  }
  let pending=null, music;
  function cancel(){
    if(pending!==null) clearTimeout(pending);
    pending=null;
  }
  function map(context,ready){
    if(pending!==null) return;
    if(cache.has("map")) return ready(cache.get("map"));
    if(!music) music=score(context);
    function advance(){
      pending=null;
      try{
        const part=music.next();
        if(!part.done){
          pending=setTimeout(advance,0);
          return;
        }
        store(context,"map",part.value);
        music=null;
        ready(cache.get("map"));
      }catch{ music=null; }
    }
    pending=setTimeout(advance,0);
  }
  return {get,map,cancel,tones,amber};
})();
