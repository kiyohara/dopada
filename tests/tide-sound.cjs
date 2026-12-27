"use strict";
// 技を描いた瞬間と停止通知を再現し、合成音は本番の出力経路で測る。
const {checkInChrome}=require("./results.cjs");
const fs=require("node:fs");
async function test(source){
  const check=(ok,label)=>{if(!ok) throw Error(label)};
  const win=new EventTarget(),doc=new EventTarget(),timers=new Set(),live=new Set(),starts=[];
  const ctx=new OfflineAudioContext(2,24000*8,24000);
  let time=0,peakLive=0;
  const clock={
    get currentTime(){return time},state:"running",destination:ctx.destination,
    createGain:()=>ctx.createGain(),createBuffer:(...args)=>ctx.createBuffer(...args),
    createWaveShaper:()=>ctx.createWaveShaper(),
    createBufferSource(){
      const node=ctx.createBufferSource();
      return {
        get buffer(){return node.buffer},set buffer(b){node.buffer=b},
        set loop(v){node.loop=v},connect:dest=>node.connect(dest),
        start(t){
          this.at=t;node.start(t);live.add(this);starts.push(this);
          peakLive=Math.max(peakLive,live.size);
        },
        stop(t=time){this.end=Math.min(t,this.end??Infinity);node.stop(this.end)},
        disconnect(){live.delete(this)}
      };
    }
  };
  win.AudioContext=function(){return clock};
  function advance(dt){
    const end=time+dt;
    while(time<end){
      time=Math.min(end,time+.04);
      for(const n of live) if(n.end<=time){live.delete(n);n.onended?.()}
      for(const fn of timers) fn();
    }
  }
  new Function("window","document","setInterval","clearInterval",source)(
    win,doc,fn=>{timers.add(fn);return fn},fn=>timers.delete(fn));
  const play=win.tideSound,cue=win.dopadaSound;
  const get=kind=>win.dopadaTideSound.get(ctx,kind);
  const whale=get("whale"),manta=get("manta");
  const count=b=>starts.filter(n=>n.buffer===b).length;
  const playing=()=>[...live].filter(n=>n.buffer===whale||n.buffer===manta);
  for(const b of [whale,manta]){
    let power=0,mono=0,peak=0;
    const l=b.getChannelData(0),r=b.getChannelData(1);
    for(let i=0;i<b.length;i++){
      power+=(l[i]**2+r[i]**2)/2;
      mono+=((l[i]+r[i])/2)**2;
      peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
    }
    check(peak<.42 && power>90 && mono>.7*power && get("lion")===undefined,"波形の範囲");
  }
  play("whale","practice");
  check(!starts.length,"操作前");
  cue("enable",{active:false});
  const data={level:5,od:{level:20,intensity:1},boss:true,music:"orrery",stars:120,levels:{lion:4}};
  cue("start",data);
  play("whale","cinema");play("whale","preview");
  const hit={...data,up:true,arrival:"whale",tone:"mechanical"};
  cue("hit",hit);advance(.24);
  check(!count(whale),"退場待ち");
  for(let i=0;i<20;i++) play("whale","practice");
  check(count(whale)===1 && playing()[0].at===time,"大瀑布の同期");
  for(let i=1;i<=24;i++){
    cue("hit",{...data,tone:"mechanical",word:true,combo:i});
    advance(.065);
  }
  play("manta","practice");
  check(count(manta)===1 && playing().length===1 && playing()[0].at===time,"極光の同期");
  advance(1.8);
  cue("pause");play("whale","practice");
  check(!live.size && !timers.size,"休止");
  cue("resume",{...data,active:true});check(!playing().length,"復帰で再発火");
  play("whale","practice");check(count(whale)===2,"復帰後の技");
  cue("disable");play("manta","practice");check(!live.size,"消音");
  cue("enable",{...data,active:true});
  play("whale","practice");doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));
  check(!live.size,"非表示");doc.hidden=false;
  cue("stop");cue("mapEnter");
  for(const view of ["cinema","show"]){
    play("manta",view);check(playing().length===1,"鑑賞");
    play("stop");check(!playing().length,"鑑賞を閉じる");
  }
  cue("mapLeave");cue("start",data);play("manta","practice");
  cue("finish",{...data,tone:"mechanical"});check(!playing().length,"完走");
  // 結果からのコレクションでは地図曲を再開せず、ショーの間だけ技を鳴らす。
  let viewing=false;
  doc.getElementById=id=>id==="cinema"?{open:viewing}:null;
  for(const [view,kind] of [["cinema","whale"],["show","manta"]]){
    play(kind,view);check(!playing().length,"結果だけでは無音");
    viewing=true;
    play(kind,view);check(playing().length===1,"結果からの鑑賞 "+view);
    viewing=false;
    play("stop");check(!playing().length,"結果へ戻る");
  }
  cue("stop");check(!live.size && !timers.size && peakLive<=24,"終了・発音上限");
  const result=await ctx.startRendering();
  let peak=0;
  for(let c=0;c<2;c++) for(const x of result.getChannelData(c)) peak=Math.max(peak,Math.abs(x));
  check(peak>.1 && peak<.54,"混合出力");
  return {peak,peakLive};
}
checkInChrome(async({read,tap,delay,run})=>{
  // 配信HTMLのスクリプト順で、両方の音源が実際の発音に渡ったことを確認する。
  await tap("#sound");
  await delay(200);
  await run(()=>{
    const start=AudioBufferSourceNode.prototype.start, heard=[];
    AudioBufferSourceNode.prototype.start=function(...args) {
      start.apply(this,args);
      for(const id of ["whale","manta"]) {
        if(this.buffer===window.dopadaTideSound.get(this.context,id)) heard.push(id);
      }
    };
    try {
      for(const id of ["whale","manta"]) {
        window.tideSound(id,"cinema");
        window.tideSound("stop");
      }
      if(heard.join()!=="whale,manta") throw Error("本編での技音 "+heard);
    } finally { AudioBufferSourceNode.prototype.start=start; }
  });
  const src="function drivePartners(){return ['whale','manta']}\n"+
    ["star-tide","score-twin","tide-sound","sound"].map(name=>
      fs.readFileSync(require.resolve("../public/js/"+name+".js"),"utf8")).join("\n");
  console.log("技・連打・発音上限・休止復帰・鑑賞・消音 OK",await read("("+test+")("+JSON.stringify(src)+")"));
});
