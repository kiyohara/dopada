// node tests/amber-sound.cjs [Chrome実行ファイル]
"use strict";
const fs = require("node:fs");
const {checkInChrome} = require("./results.cjs");
const source = ["drive","star-tide","sound"].map(name =>
  fs.readFileSync(require.resolve("../public/js/"+name+".js"),"utf8")).join("\n");

async function exercise(source) {
  function check(ok,label) { if (!ok) throw Error(label); }
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const win = new EventTarget(), doc = new EventTarget();
  const live = new Set(), timers = new Set(), starts = [], levels = [];
  let ctx, probe, opened=0, peak=0, maxLive=0;
  win.webkitAudioContext = function() {
    opened++;
    ctx = new AudioContext();
    probe = ctx.createAnalyser();
    const shaper = ctx.createWaveShaper.bind(ctx), make = ctx.createBufferSource.bind(ctx);
    ctx.createWaveShaper = () => {
      const output = shaper();
      output.connect(probe);
      return output;
    };
    ctx.createBufferSource = () => {
      const node = make(), start = node.start.bind(node), disconnect = node.disconnect.bind(node);
      node.start = at=>{
        starts.push(node.buffer);
        live.add(node);
        maxLive=Math.max(maxLive,live.size);
        start(at);
      };
      node.disconnect = ()=>{live.delete(node);disconnect();};
      node.onended = null;
      node.addEventListener("ended",()=>live.delete(node));
      return node;
    };
    return ctx;
  };
  new Function("window","document","setInterval","clearInterval",source)(
    win,doc,(fn,ms)=>{const id=setInterval(fn,ms);timers.add(id);return id;},
    id=>{clearInterval(id);timers.delete(id);});
  const cue=win.dopadaSound, tide=win.dopadaTide, amber=tide.amber;
  const get=(id,variant)=>tide.get(ctx,id,variant), count=(id,variant)=>starts.filter(b=>b===get(id,variant)).length;
  const music={music:"amber",od:{level:1}}, clear={kind:"clear"}, perfect={kind:"perfect"};
  tide.amber=context=>{
    const render=amber(context);
    return od=>{levels.push(od);return render(od);};
  };
  function sample() {
    const ch=new Float32Array(probe.fftSize);
    probe.getFloatTimeDomainData(ch);
    const now=Math.max(...ch.map(Math.abs));
    peak=Math.max(peak,now);
    return now;
  }
  async function quiet(label) {
    await wait(160);
    check(!live.size && !timers.size && sample()===0,label);
  }
  function hide(hidden) {
    doc.hidden=hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  }
  cue("start",music);cue("finish");cue("unlock",{upper:true});cue("finale",perfect);
  check(!opened,"初期消音");
  cue("finaleClose");cue("stop");cue("enable",{active:false});
  await ctx.resume();

  // 4小節を越えても同じ強度で巡回し、最高段では同じ譜面に低音と細かい刻みが加わる。
  function energy(od) {
    const render=amber(ctx);
    let sum=0;
    for(let i=0;i<128;i++){
      const b=render(od);
      check(b.duration===60/160/4 && b.numberOfChannels===2,"拍とステレオ");
      for(const v of b.getChannelData(0)) sum+=v*v;
    }
    return sum;
  }
  const low=energy(1), high=energy(8);
  check(low>0 && high>low*2 && Number.isFinite(high),"ODによる展開");
  cue("start",music);
  for(let i=1;i<=8;i++){
    if(i>1) cue("hit",{tone:"mechanical",up:true,od:{level:i},level:Math.ceil(i/2)});
    await wait(240);
    check(levels.at(-1)===i && timers.size===1,"段階 "+i);
    check(sample()>.0001,"無音 "+i);
  }
  cue("miss");await wait(300);
  check(levels.at(-1)===8,"誤打で後退");
  cue("pause");await quiet("中断");
  cue("resume",{...music,active:true,od:{level:8}});
  await wait(280);
  check(levels.at(-1)===8 && sample()>.001,"途中復帰");
  for(let i=0;i<36;i++) cue("hit",{tone:"cat"});
  check([...live].filter(n=>n.buffer===get("cat","rapid")).length===3,"連打上限");
  cue("disable");cue("hit");await quiet("練習の消音");
  cue("enable",{active:true,...music});
  cue("start",music);cue("start",music);
  await wait(220);
  check(timers.size===1 && levels.at(-1)===1,"再挑戦");
  const before=count("cat","final");
  for(let i=0;i<2;i++){
    cue("finish",{tone:"cat"});
    cue("unlock",{upper:true});
  }
  check(count("cat","final")===before+1 && count("amberFinish")===1 && count("amberUnlock")===1 &&
    !timers.size,"最終打、完走、上位解放");
  cue("finale",clear);
  check(count("amberFinish")===1,"完走音の二重発音");
  cue("finaleClose");await quiet("終幕を閉じる");
  cue("start");
  await wait(280);
  check([...live].some(n=>n.buffer.duration===1/16) &&
    ![...live].some(n=>n.buffer.duration===60/160/4),"既存世界に戻る");
  cue("finish");cue("unlock");
  check(count("amberFinish")===1 && count("amberUnlock")===1,"既存の祝奏と解放");
  cue("stop");await quiet("離脱");

  cue("mapEnter");
  const loops=()=>[...live].filter(n=>n.loop).length;
  for(let i=0;i<120 && !loops();i++) await wait(50);
  check(loops()===1,"地図");
  cue("finale",perfect);cue("finale",perfect);
  await wait(450);
  check(!loops() && count("amberCrown")===1 && sample()>.001,"完全達成と重複防止");
  cue("finaleSkip");await quiet("終景では地図曲も停止");
  cue("finale",{...perfect,restart:true});await wait(450);
  check(count("amberCrown")===2 && sample()>.001 && !loops(),"地図曲を挟まず再鑑賞");
  hide(true);await quiet("非表示");
  hide(false);await wait(100);
  check(!live.size,"終幕中の地図曲");
  cue("finaleClose");cue("finaleClose");
  check(loops()===1,"地図復帰");
  cue("finale",clear);await wait(650);
  check(count("amberFinish")===2 && sample()>.001 && !loops(),"再鑑賞");
  cue("disable");cue("finaleClose");cue("finale",perfect);
  await quiet("終幕中の消音");
  cue("finaleClose");cue("enable",{active:false});cue("mapLeave");
  await quiet("退出");
  check(peak<=.54 && opened===1 && maxLive<=24,"出力上限");
  await ctx.close();
  return {opened,maxLive,peak,levels:levels.length};
}

checkInChrome(async({send})=>{
  const {result,exceptionDetails}=await send("Runtime.evaluate",{
    expression:"("+exercise+")("+JSON.stringify(source)+")",userGesture:true,
    awaitPromise:true,returnByValue:true
  });
  if(exceptionDetails) throw Error(exceptionDetails.exception?.description || "音声検査失敗");
  console.log("数字の航路・解放・終幕と地図復帰 OK",result.value);
});
