// node tests/resonance.cjs [Chrome実行ファイル]
// テスト専用の音量測定。Chrome 自体は消音し、音声データを外に出さない。
"use strict";
const {checkInChrome}=require("./results.cjs");
const stages=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");

function observe(ui) {
  const el=s=>document.querySelector(s);
  const check=(ok,why)=>{if (!ok) throw Error(why);};
  const log={sound:[],light:[]};
  const errors=[];
  const surface=el("#resonance");
  check(surface && surface.hidden && getComputedStyle(surface).pointerEvents==="none","光の初期状態");
  // 光の描画予約のみ追跡。手・仲間・既存の粒子の予約とは区別する。
  const request=requestAnimationFrame, cancel=cancelAnimationFrame, frames=new Set();
  let painting=false;
  window.requestAnimationFrame=fn=>{
    if (!painting) return request(fn);
    const id=request(time=>{
      frames.delete(id);
      painting=true;
      try {fn(time);} finally {painting=false;}
    });
    frames.add(id);
    return id;
  };
  window.cancelAnimationFrame=id=>{frames.delete(id);cancel(id);};
  for (const [name,fn] of [["sound","dopadaSound"],["light","dopadaLight"]]) {
    const original=window[fn];
    check(typeof original==="function",fn+" 未接続");
    window[fn]=(type,data)=>{
      // 地図の曲・キーボの声は音だけ。打鍵等の共通通知は全件比較する。
      if(name!=="sound" || !["mapEnter","mapLeave","kiibo"].includes(type)) log[name].push({type,...data});
      painting=name==="light";
      try {return original(type,data);}
      catch (e) {errors.push(name+" "+type+" "+e.message);throw e;}
      finally {painting=false;}
    };
  }
  // 最終出力に並列接続。イベントを受信しても実際には鳴らない場合を検出する。
  const taps=new Set(), connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args) {
    const result=connect.call(this,destination,...args);
    if (destination===this.context.destination) {
      const probe=this.context.createAnalyser();
      probe.fftSize=512;
      connect.call(this,probe);
      taps.add(probe);
    }
    return result;
  };
  const samples=new Float32Array(512);
  function peak() {
    let value=0;
    for (const probe of taps) {
      if (probe.context.state!=="running") continue;
      probe.getFloatTimeDomainData(samples);
      for (const x of samples) value=Math.max(value,Math.abs(x));
    }
    return value;
  }
  async function output(on,label,after=on ? .02 : .1) {
    // Chrome起動時は音声時計だけ止まることがある。直前の波形を残音と誤認しない。
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const start=performance.now();
    const context=[...taps][0]?.context;
    const begin=context?.currentTime;
    let count=0;
    while (performance.now()-start<5000+after*1000) {
      await wait(16);
      if (context && context.state==="running" && context.currentTime-begin<after) continue;
      const p=peak();
      if (on && p>1e-5) return;
      check(on || p<1e-6,label+" 消音後の出力 "+p);
      if (!on && ++count===10) return;
    }
    throw Error(label+" 音声時計または出力の異常");
  }
  function event(type) {
    check(!errors.length,errors[0]);
    const a=log.sound.at(-1), b=log.light.at(-1);
    check(a?.type===type && b?.type===type && log.sound.length===log.light.length &&
      JSON.stringify(a)===JSON.stringify(b),type+" 音と光の同期 "+[a?.type,b?.type]);
    if (["pause","resume","miss","hit","finish"].includes(type))
      check(a.drive===+ui.text("#count") && a.combo+"COMBO"===ui.text("#combo"),type+" 表示と通知");
    if (["start","miss","pause","resume","stop"].includes(type))
      check(surface.hidden && !frames.size,type+" 光の停止");
    return a;
  }
  function play(id,mode=1) {
    const island='#islands [data-stage="'+id+'"]';
    if (el(island)?.getAttribute("aria-pressed")!=="true") ui.click(island);
    ui.click("#start");
    ui.click("#modes button:nth-child("+mode+")");
    if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
    check(event("start").active,"開始 "+id);
  }
  function hit(lesson=0) {
    const key=ui.nextKey(), count=Number(ui.text("#count"))+1;
    const total=Number(el("#progress").getAttribute("aria-valuemax"));
    const before=log.sound.length, last=count===total;
    ui.press(key);
    const e=event(last?"finish":"hit");
    const levels=lesson===16 ? [2,4,8,10,12,14,16] : {48:[4,8,16,20,24,28,32],72:[6,12,24,30,36,42,48],24:[2,4,7,9,12,14,16],28:[2,5,8,11,15,17,19],30:[2,5,8,11,16,18,21],32:[2,5,9,12,17,20,22]}[total];
    check(log.sound.length===before+1 && e.count===count && e.drive===count && e.total===total &&
      e.key===key.toUpperCase() && e.active===!last && e.romaji===lesson &&
      e.level===1+[0,2,4,6].filter(i=>levels[i]<=count).length && e.od.level===1+levels.filter(n=>n<=count).length && e.up===levels.includes(count) &&
      e.kana===(lesson!==0 && count%2===0) && e.word===([18,20].includes(lesson) ? count%6===0 : [17,19].includes(lesson) && count%4===0),
      "打鍵情報 "+JSON.stringify(e));
    check(+ui.text("#count")===count && el("#finish").open===last,"即時反映 "+count);
    const pulse=last?"finish":e.up?"up":e.word?"word":e.kana?"kana":"hit";
    check(!surface.hidden && surface.dataset.pulse===pulse && +surface.dataset.level===e.level && +surface.dataset.od===e.od.level,
      "光 "+pulse+" "+count);
    check(frames.size===(matchMedia("(prefers-reduced-motion:reduce)").matches?0:1),"光の描画予約 "+count);
    if (!last) check(el("#target .current")?.checkVisibility(),"次の文字 "+count);
  }
  function miss() {
    const n=ui.text("#count"), key=ui.nextKey();
    const before=log.sound.length;
    ui.press(key==="q"?"x":"q");
    const e=event("miss");
    check(e.combo===0 && e.drive===+n,"誤打後のコンボと正解数");
    check(log.sound.length===before+1 && n===ui.text("#count") && key===ui.nextKey() &&
      el(".key.mistyped")?.checkVisibility(),"誤打");
  }
  function stop() {
    ui.click("#back");
    event("stop");
    check(!el("#world").hidden && el("#run").hidden,"地図へ");
  }
  window.probe={check,play,log,event,output,hit,miss,stop,surface,frames};
}

async function audio({run,tap}) {
  await run(async ui=>{
    const {check,event,output,hit,miss}=window.probe;
    check(document.querySelector("#sound").getAttribute("aria-pressed")==="false","初期消音");
    if(document.querySelector(".island[aria-pressed=true]").dataset.stage!=="0-0") ui.click(".island[data-stage=\"0-0\"]");
  ui.click("#start"); ui.click("#modes button");
  if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
    event("start");
    miss();
    hit();
    await output(false,"初期OFF");
  });
  await tap("#sound");
  await run(async ui=>{
    const {event,output,hit,miss,check}=window.probe;
    event("enable");
    for (let i=1;i<7;i++) hit();
    await output(true,"練習中ON");
    ui.click("#help");
    event("pause");
    await output(false,"ヘルプ");
    const closed=new Promise(resolve=>document.querySelector("#guide").addEventListener("close",resolve,{once:true}));
    ui.click("#guide form .primary");
    await closed;
    check(event("resume").level===3,"復帰Lv");
    await output(true,"ヘルプから復帰");
    miss();
    check(event("miss").bestCombo===7,"誤打後の最高コンボ");

    // close 通知の前に次のキーが届いても、時計と音を一度だけ再開する。
    ui.click("#help");
    event("pause");
    await output(false,"再度ヘルプ");
    const guide=document.querySelector("#guide");
    const notified=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
    const {log}=window.probe;
    const before=log.sound.length;
    guide.close();
    ui.press(ui.text("#target .current"));
    await notified;
    check(log.sound.length===before+2 && log.sound[before].type==="resume" &&
      log.light[before].type==="resume" && event("hit").count===8,"閉じた直後の復帰と正解");
    await output(true,"閉じた直後の音");

    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      check(event("pause").count===8,"非表示で休止");
      await output(false,"非表示");
    } finally {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    }
    check(event("resume").count===8 && ui.text("#count")==="8","再表示で打数維持");
    await output(true,"再表示");
  });
  await tap("#sound");
  await run(async()=>{
    const {event,hit,output}=window.probe;
    event("disable");
    hit();
    await output(false,"ミュート中の打鍵");
  });
  await tap("#sound");
  await run(async()=>{
    const {output,stop,play,hit}=window.probe;
    await output(true,"再ON");
    stop();
    await output(true,"中断後の地図BGM");
    play("romaji-word");
    for (let i=0;i<48;i++) hit(17);
    await output(true,"完走");
  });
  await run(async ui=>{
    const {check,output,surface,frames}=window.probe;
    await output(false,"祝奏終了",3.2);
    check(surface.hidden && !frames.size,"完走の光の停止");
    ui.click("#return");
  });
  await tap("#sound");
}

async function light(ui,reduce,compact) {
  const {check,play,hit,miss,stop,surface,frames}=window.probe;
  const el=s=>document.querySelector(s);
  const quality=el("#quality");
  quality.value=compact?"0":"1";
  quality.dispatchEvent(new Event("change"));
  play("romaji-word");
  check(el("#sound").getAttribute("aria-pressed")==="false","光のみ");
  // 完成した語と次のお題、残り4打時の光を同じフレームで確認。
  for(let i=0;i<44;i++) hit(17);
  await new Promise(resolve=>requestAnimationFrame(resolve));
  check(surface.checkVisibility() && el("#romajiReward").checkVisibility() &&
    ui.text("#romajiReading")==="せみ" && ui.text("#target .current")==="s" &&
    el(".key.active")?.dataset.key==="S" && ui.text("#finger")==="左手の薬指","語と指の追従");
  for (const selector of ["#target","#finger","#romajiReading","#keyboard","#romajiReward"]) {
    const node=el(selector), r=node.getBoundingClientRect();
    check(node.checkVisibility() && r.top>=0 && r.left>=0 && r.bottom<=innerHeight &&
      r.right<=innerWidth && (surface.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING),
      "前景 "+selector);
  }
  const front=el("#festivalFront");
  check(front.hidden===reduce && getComputedStyle(front).pointerEvents==="none","手前の光と入力");
  if (reduce) {
    check(!frames.size && getComputedStyle(surface).boxShadow!=="none","静止した縁");
  } else {
    const {width:w,height:h}=surface;
    check(w*h<=(compact?292000:933000),"描画面積 "+w+"×"+h);
    check(front.width<=(compact?420:780) && front.height<=Math.ceil(front.width*610/1500) &&
      getComputedStyle(front).clipPath!=="none" &&
      +getComputedStyle(front).zIndex < +getComputedStyle(el(".key.active")).zIndex,"鍵盤の保護と描画面積");
    const area=front.getBoundingClientRect();
    check(Math.abs(area.left)<1 && Math.abs(area.right-innerWidth)<1 &&
      Math.abs(area.top-el("#keyboard").getBoundingClientRect().top)<1 &&
      +getComputedStyle(el(".key:not(.active,.base) b")).zIndex>+getComputedStyle(front).zIndex,
      "全幅の光と刻印の前後関係");
    const near=front.getContext("2d").getImageData(0,0,front.width,front.height).data;
    check(near.some((x,i)=>i%4===3 && x>0),"手前の光の描画");
    const pixels=surface.getContext("2d").getImageData(0,0,w,h).data;
    check(pixels.some((x,i)=>i%4===3 && x>0),"光の描画");
  }
  miss();
  check(front.hidden && !frames.size,"ミス後の手前の光");
  if(!reduce) check(!front.getContext("2d").getImageData(0,0,front.width,front.height).data.some(Boolean),
    "前景が次の入力に残る");
  hit(17);
  stop();
  check(front.hidden && document.querySelectorAll("#festivalFront").length===1,"手前の光の停止・重複");
  check(document.querySelectorAll("#resonance").length===1,"光の重複");
}

function sweep(ui,ids) {
  const {check,log,play,hit,miss}=window.probe;
  let count=0;
  for (const [i,id] of ids.entries()) {
    play(id,3);
    miss();
    const total=+document.querySelector("#progress").getAttribute("aria-valuemax");
    for (let j=0;j<total;j++) {
      hit(i>=15?i+1:0);
      const e=log.light.at(-1);
      check(e.combo===j+1 && e.bestCombo===j+1 && e.stars===60,"コンボと開始時の★ "+id);
    }
    const length=log.light.length;
    ui.press("f");
    check(length===log.light.length,"完走の重複 "+id);
    count+=total;
    ui.click("#return");
  }
  check(JSON.stringify(log.sound)===JSON.stringify(log.light),"全イベントの不一致");
  check(count===642,"第1〜20島の打数 "+count);
  return count;
}

// 片方が失敗しても他方と打鍵処理を止めない。最後に両方が使えない場合も完走する。
function unavailable(ui) {
  const {check,log}=window.probe;
  const fail=()=>{throw Error("演出停止");};
  const sound=window.dopadaSound;
  window.dopadaSound=fail;
  if(document.querySelector(".island[aria-pressed=true]").dataset.stage!=="0-0") ui.click(".island[data-stage=\"0-0\"]");
  ui.click("#start"); ui.click("#modes button");
  if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
  const press=()=>ui.press(ui.text("#target .current"));
  press();
  check(log.light.at(-1).count===1,"音なしの光");
  window.dopadaSound=sound;
  window.dopadaLight=fail;
  press();
  check(log.sound.at(-1).count===2,"光なしの音");
  window.dopadaSound=fail;
  for (let i=2;i<24;i++) press();
  check(ui.text("#count")==="24" && document.querySelector("#finish").open,"演出なしの完走");
}

checkInChrome(async api=>{
  const {send,seeds,load,run}=api;
  await run(()=>{if(document.querySelector("#sound").getAttribute("aria-pressed")!=="false")
    throw Error("初期音量");});
  seeds[0].records=Object.fromEntries(stages.map(id=>[id,3]));
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await load(true);
  await run(observe);
  await audio(api);
  console.log("音の開始・ミュート・ヘルプ・復帰・停止・祝奏 OK");
  console.log(stages.length+"島",await run(sweep,stages),"打 音と光の同期 OK");
  await run(ui=>{
    const {check,log,event}=window.probe;
    ui.player(1);
    ui.play("#start","0-0",3);
    event("unlock");
    for (const events of Object.values(log))
      check(events.at(-2).type==="finish" && events.at(-2).count===24,"完走後に解放");
  });
  await load(true);
  await run(observe);
  for (const [width,height,reduce,compact] of [[1194,834,false,false],[834,1194,false,true],[390,844,true,false]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await run(light,reduce,compact);
    console.log(width+"×"+height,reduce?"静止":compact?"軽量":"通常","光と次の入力 OK");
  }
  await run(unavailable);
  console.log("演出停止中の入力と完走 OK");
});
