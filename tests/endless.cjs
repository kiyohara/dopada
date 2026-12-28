"use strict";

const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,read,run,tap,key,load,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test0",records:{}},
    {name:"Test1",course:2,records:Object.fromEntries(ids.map(id=>[id,3])),dopa:{balance:37,owned:[]}});
  const visible=(...selectors)=>run((ui,list)=>{
    for(const s of list){
      const b=$(s).getBoundingClientRect();
      if(!b.width || !b.height || b.left< -1 || b.right>innerWidth+1 || b.top< -1 || b.bottom>innerHeight+1)
        throw Error("表示範囲 "+s+" "+innerWidth+" "+JSON.stringify(b));
    }
  },selectors);
  const start=async()=>{await tap("#lab");await tap("#endlessEntry");};
  const count=()=>read("[round.count,round.earned,round.combo,starCount()]");
  const balance=()=>read("ui.data().profiles[current].dopa?.balance || 0");
  const advance=n=>run((ui,goal)=>{
    let limit=goal*2+10;
    while(round.count<goal && --limit) {
      const next=round.spell.view().next;
      ui.press(next);
      if(round.count>=72 && !round.od.full) throw Error("MAX解除");
      if(!$("#romajiReading .current") || !$("#target .current")) throw Error("章の切替");
    }
    if (!limit) throw Error("入力停止");
  },n);
  const finish=async()=>{
    await tap("#back");
    await tap("#endlessFinish");
    assert.ok(await read('round.finished && $("#endlessReport").textContent.includes("正確さ")'));
    await tap("#endlessExit");
    assert.ok(await read('!round && !attempts().has("endless") && $("#arena").open'));
    await key("Escape");
  };
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  // 中断中の島を保持。最初の章で「し」の別綴りを確実に選ぶ。
  await run(ui=>{
    startStage(); ui.press("F"); showMap(selected);
    window.kept=attempts().get(id());
    const random=Math.random;
    Math.random=()=>.999;
    ui.click("#lab");ui.click("#endlessEntry");
    Math.random=random;
  });
  assert.ok(await read('round.endless && round.since!==null && !$("#recallHint").hidden && !$("#keyboard .active")'));
  await key(" ");
  assert.ok(await read('$("#keyboard .active") && !round.mistakes'));
  await run(ui=>{
    while(round.spell.view().kana!=="し" && round.count<70) ui.press(round.spell.view().next);
    const before=round.count;
    for(const c of "shi") ui.press(c);
    if(round.count-before!==2 || round.hits!==round.count+1) throw Error("別綴り");
    ui.press(";");
  });
  assert.ok(await read("!round.combo && round.mistakes===1"));
  await advance(99);
  assert.equal(await balance(),0);
  await read('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:round.spell.view().next,bubbles:true,repeat:true}))');
  assert.equal(await read("round.count"),99);
  await advance(100);
  assert.equal(await balance(),100);
  await advance(101);
  assert.equal(await balance(),100);
  const saved=await count();
  await key("Escape");
  assert.ok(await read('$("#endlessReport").open && round.since===null'));
  await run(ui=>ui.press("x"));
  assert.deepEqual(await count(),saved);
  await tap("#endlessSuspend");
  await key("Escape");
  assert.ok(await read('attempts().get(id())===kept && kept.count===1 && !round'));
  await run(ui=>ui.player(1));
  await start();
  assert.deepEqual(await count(),[0,0,0,138]);
  await finish();
  await run(ui=>ui.player(0));
  await start();
  assert.deepEqual(await count(),saved);
  assert.equal(await read('$("#location").textContent'),"無限演習場");
  await tap("#help");
  assert.ok(await read("guide.open && round.since===null"));
  await key("Escape");
  await advance(200);
  assert.equal(await balance(),200);
  await finish();
  await load();
  assert.equal(await balance(),200);
  await start();
  assert.deepEqual(await count(),[0,0,0,0]);
  await finish();
  await run(ui=>ui.player(1));
  await read(`window.arrivals=[];window.trainerHits=0;
    const originalTrainer=window.trainerArt;
    window.trainerArt=(type,data)=>{
      if(data.endless && type==="hit"){
        trainerHits++;
        if(data.arrival) arrivals.push(data.arrival);
      }
      originalTrainer?.(type,data);
    };true`);
  await start();
  await key("Escape");
  await read('$("#endlessHint").value="none";$("#endlessHint").onchange()');
  await tap("#endlessResume");
  await key(" ");
  assert.ok(await read('$("#recallHint").hidden && !$("#keyboard .active") && !round.mistakes'));
  const chapters=new Set();
  for(let i=0;i<12;i++) {
    const [title,end]=await read('[round.readings[0],round.offset+round.sequence.length]');
    chapters.add(title);
    await advance(end);
    assert.ok(await read('round.spell.typed.length===0 && !round.log && round.deck.left.length<12 && $("#target").children.length<=4'));
  }
  assert.equal(chapters.size,12);
  assert.ok(await read('round.count>2000 && trainerHits===round.hits && round.od.full && round.combo===round.hits'));
  assert.deepEqual(await read('arrivals.slice(0,12)'),Array(3).fill(["crown","whale","manta","lion"]).flat());
  assert.equal(await balance(),37+100*Math.floor((await count())[0]/100));
  assert.ok(await read('starCount()===138 && !Object.keys(ui.data().profiles[1]).some(k=>/endless|Replay/.test(k))'));
  await finish();
  // 飛龍しかいない編成も一周につき一度。再開で同じ登場音を重ねない。
  seeds.push({name:"Test2",records:{"0-0":3,"0-1":3,"0-2":2}});
  await load(true);
  await run(ui=>ui.player(2));
  await read(`window.voices=[];const soundHook=window.dopadaSound;
    window.dopadaSound=(type,data)=>{
      if(type==="hit" && data.arrival) voices.push([data.arrival,data.encore,data.count]);
      soundHook(type,data);
    };true`);
  await start();
  await advance(96);
  await key("Escape");
  await key("Escape");
  await advance(121);
  assert.deepEqual(await read("voices"),[["dragon",false,4],["dragon",true,96],["dragon",true,120]]);
  await finish();
  for(const conflict of [false,true]){
    await load(true);
    await start();
    await advance(99);
    if(conflict) await read('localStorage.setItem(saveKey,"{}")');
    else await read('window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error("full")};true');
    await advance(101);
    assert.ok(await read('!round.earned && $("#remaining").textContent.includes("未保存")'));
    if(!conflict) await read('Storage.prototype.setItem=originalSet;true');
    await advance(200);
    await finish();
    if(conflict) assert.equal(await read("localStorage.getItem(saveKey)"),"{}");
    else assert.equal(await balance(),200);
  }
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await start();
    await delay(100);
    await visible("#target","#romajiReading","#remaining");
    await key("Escape");
    await visible(".endlessNote","#endlessResume","#endlessSuspend","#endlessFinish");
    await key("Escape");
    await finish();
  }
  console.log("無限演習・章の循環・想起・別綴り・100打ごとの保存・競合・中断・交代・再入場・4画面 OK");
});
