// node tests/star-tide.cjs [Chrome実行ファイル]
// 地図と練習を同じ出力で鳴らす。ページのイベント配線から独立した音源検査。
"use strict";
const fs=require("node:fs"), path=require("node:path");
const {checkInChrome}=require("./results.cjs");
const source=["star-tide","sound"].map(name=>
  fs.readFileSync(path.join(__dirname,"../public/js",name+".js"),"utf8")).join("\n");

async function exercise(source){
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const win=new EventTarget(), doc=new EventTarget();
  const starts=[],live=new Set(),timers=new Set();
  let context,probe,opened=0,maxLive=0,peak=0;
  win.webkitAudioContext=function(){
    opened++;
    const ctx=context=new AudioContext();
    probe=ctx.createAnalyser();
    probe.fftSize=4096;
    const shaper=ctx.createWaveShaper.bind(ctx), make=ctx.createBufferSource.bind(ctx);
    ctx.createWaveShaper=()=>{
      const output=shaper();
      output.connect(probe);
      return output;
    };
    ctx.createBufferSource=()=>{
      const node=make(), start=node.start.bind(node), disconnect=node.disconnect.bind(node);
      node.start=at=>{
        start(at);
        live.add(node);
        starts.push({buffer:node.buffer,at});
        maxLive=Math.max(maxLive,live.size);
      };
      node.disconnect=()=>{live.delete(node);disconnect();};
      node.addEventListener("ended",()=>live.delete(node));
      return node;
    };
    return ctx;
  };
  const install=new Function("window","document","setInterval","clearInterval",source);
  install(win,doc,(fn,ms)=>{
    const id=setInterval(fn,ms);
    timers.add(id);
    return id;
  },id=>{timers.delete(id);clearInterval(id);});
  const cue=win.dopadaSound;
  const tones=["mechanical","pulse","blade","cat"];
  const hide=hidden=>{doc.hidden=hidden;doc.dispatchEvent(new Event("visibilitychange"));};
  const count=buffer=>starts.filter(s=>s.buffer===buffer).length;
  const loops=()=>[...live].filter(n=>n.loop);
  const pcm=new Float32Array(4096);
  function sample(){
    probe.getFloatTimeDomainData(pcm);
    let value=0;
    for(const n of pcm) value=Math.max(value,Math.abs(n));
    peak=Math.max(peak,value);
    return value;
  }
  async function advance(seconds){
    const until=context.currentTime+seconds;
    for(let i=0;i<150 && context.currentTime<until;i++) await wait(20);
    check(context.currentTime>=until,"音声クロックが進まない "+context.state);
  }
  async function quiet(label){
    await advance(.21);
    check(!live.size && !timers.size && sample()<.0001,label);
  }
  // 音の設定復元前に地図に入っても、最初のユーザー操作までは音源を開かない。
  cue("mapEnter");cue("preview",{tone:"cat"});cue("kiibo",{voice:"hello"});
  check(!opened,"初期消音");
  cue("enable",{active:false});
  cue("mapLeave");cue("start");await wait(250);
  check(!loops().length && timers.size===1,"準備中に練習へ移動");
  cue("stop");cue("mapEnter");cue("mapEnter");
  for(let i=0;i<160 && (!loops().length || context.currentTime<.6);i++) await wait(50);
  await advance(.21);
  check(loops().length===1 && !timers.size && sample()>.01,"地図の重複・無音");
  const map=loops()[0].buffer;
  check(map.duration===32 && map.numberOfChannels===2,"航路の長さとステレオ");
  for(let c=0;c<2;c++){
    const ch=map.getChannelData(c);
    check(Math.abs(ch[0]-ch[ch.length-1])<.03,"ループ境界の段差");
  }
  const get=(name,variant)=>win.dopadaTide.get(context,name,variant);
  const assets=[...tones,"hello","cheer","win","dragon","crown","whale","manta"];
  const clips=assets.map(name=>get(name));
  check(new Set(clips).size===11,"音色の取り違え");
  for(const [i,buffer] of clips.entries()){
    const l=buffer.getChannelData(0),r=buffer.getChannelData(1);
    let power=0;
    for(let j=0;j<l.length;j++) power+=l[j]**2+r[j]**2;
    check(power/(2*l.length)>.0005 && power/(2*l.length)<.01,"音量 "+assets[i]);
  }
  const dragon=get("dragon").getChannelData(0),crown=get("crown").getChannelData(0);
  check(dragon.some((v,i)=>Math.abs(v-crown[i])>.05),"天冠の低い副声");
  for(const voice of ["hello","cheer","win"]){
    cue("kiibo",{voice});cue("kiibo",{voice});
    check(count(get(voice))===1 && live.size===2,"声の重複 "+voice);
  }
  for(const tone of tones){
    cue("preview",{tone});
    check(count(get(tone))===1 && live.size===3,"試聴の重複 "+tone);
  }
  cue("preview",{tone:"classic"});
  const classic=starts.slice(-2).map(s=>s.buffer);
  check(live.size===4 && loops().length===1,"従来音の試聴");
  hide(true);await quiet("地図の非表示");
  hide(false);cue("mapEnter");cue("resume",{active:false});
  check(loops().length===1 && count(map)===2,"地図の復帰");
  await context.suspend();
  win.dispatchEvent(new Event("touchend"));
  await advance(.21);
  check(context.state==="running" && loops().length===1 && sample()>.01,"音声中断の復帰");
  cue("disable");cue("preview",{tone:"pulse"});cue("kiibo",{voice:"hello"});
  await quiet("地図の消音");
  cue("enable",{active:false});check(loops().length===1,"再ON");
  cue("start",{level:1});
  check(!loops().length && timers.size===1,"地図と練習の重複");
  for(const tone of [undefined,"classic","unknown"]){
    await advance(.115);
    cue("hit",{count:1,tone});
    check(starts.at(-2).buffer===classic[0] && starts.at(-1).buffer===classic[1],"従来の打鍵");
  }
  for(const tone of tones){
    await advance(.115);
    const n=count(get(tone));
    cue("hit",{count:3,tone,word:true,romaji:18});
    check(count(get(tone))===n+1 && starts.at(-4).buffer===get(tone),"語完成と打鍵 "+tone);
  }
  const before=starts.length;
  cue("miss",{tone:"cat",arrival:"whale",up:true,stars:50});
  check(starts.length===before+1 && !clips.includes(starts.at(-1).buffer),"誤打音");
  for(const [arrival,stars,level] of [["dragon",8,2],["whale",15,2],["manta",26,3],["crown",24,4]]){
    const buffer=get(arrival),n=count(buffer);
    const hit={tone:"mechanical",level,up:true,stars,arrival};
    cue("hit",{...hit,level:1,stars:stars-1});
    cue("hit",{...hit,level:1,up:false});
    check(count(buffer)===n,"解放前・昇格なし "+arrival);
    cue("hit",hit);cue("hit",hit);
    check(count(buffer)===n+1,"到着音の重複・欠落 "+arrival);
    cue("pause");cue("resume",{...hit,active:true});
    check(count(buffer)===n+1 && timers.size===1,"再開時の再登場 "+arrival);
  }
  for(let i=1;i<=120;i++){
    cue("hit",{count:i,level:5,tone:tones[i%4],combo:i,word:true,romaji:18});
    if(i%6===0){await wait(26);sample();}
  }
  check(maxLive<=24 && timers.size===1,"連打時の上限");
  hide(true);cue("pause");await quiet("練習の非表示");
  await context.suspend();
  hide(false);cue("resume",{level:5,active:true});
  cue("kiibo",{voice:"hello"});
  check(timers.size===1,"復帰時の声で伴奏が中断");
  await advance(get("hello").duration+.25);
  check(sample()>.01 && timers.size===1,"発声終了後の練習曲の復帰");
  for(const tone of tones){
    cue("start");
    const n=count(get(tone,"final"));
    cue("finish",{drive:24,total:24,tone});cue("finish",{tone});
    check(count(get(tone,"final"))===n+1,"最終打 "+tone);
  }
  cue("kiibo",{voice:"win"});cue("kiibo",{voice:"win"});
  check(count(get("win"))===2,"祝福が重複");
  await advance(.57);check(sample()>.01,"祝奏");
  cue("kiibo",{voice:"win"});
  check(count(get("win"))===2,"結果の再表示で祝福が重複");
  cue("stop");await quiet("停止後の残音");
  cue("mapEnter");win.dispatchEvent(new Event("pagehide"));await quiet("ページ離脱");
  win.dispatchEvent(new Event("pageshow"));check(loops().length===1,"地図の再表示");
  cue("mapLeave");await quiet("地図の退出");
  check(opened===1 && peak<=.54,"音源の重複・音量上限");
  await context.close();
  return {clips:clips.length,map:map.duration,opened,maxLive,peak};
}

checkInChrome(async({send})=>{
  const {result,exceptionDetails}=await send("Runtime.evaluate",{
    expression:"("+exercise+")("+JSON.stringify(source)+")",
    awaitPromise:true,returnByValue:true,userGesture:true
  });
  if(exceptionDetails) throw Error(exceptionDetails.exception?.description || "音声検査失敗");
  console.log("航路と仲間の音声検査合格",result.value);
});
