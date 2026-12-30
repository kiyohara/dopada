// 通常の開始合図を短縮せず、ブラウザの実時間で出題と入力の境界を検査する。
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,read,load,run,key,send,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  async function enter(n,width=1194,height=834,reduce=false) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    seeds.splice(0,seeds.length,{name:"Test0",course:2,records:Object.fromEntries(ids.slice(0,n-1).map(k=>[k,1])),lastIsland:ids[n-1]});
    await load(true,{countdown:true});
  }
  async function waitFor(expression) {
    for(let i=0;i<100;i++){
      if(await read(expression)) return;
      await delay(30);
    }
    assert.fail(expression);
  }
  const pending='[startCue.textContent,$("#target").textContent,round.count,round.mistakes,round.since,round.time,round.shown,!!$(".key.active")]';
  const started='[startCue.textContent,!!$("#target").textContent,round.since!=null,round.count,round.mistakes]';
  const clear=["3","",0,0,null,0,false,false];
  await enter(6);
  await run(ui=>{
    ui.click("#start");
    window.cues=[];
    new MutationObserver(()=>cues.push([startCue.textContent,performance.now(),round.since,$("#target").textContent]))
      .observe(startCue,{childList:true});
    ui.click("#modes button:nth-child(2)");
    ui.press("x");
    ui.press("r");
  });
  assert.deepEqual(await read(pending),clear);
  const held={key:"r",code:"KeyR",windowsVirtualKeyCode:82};
  await send("Input.dispatchKeyEvent",{...held,type:"rawKeyDown"});
  await waitFor('startCue.textContent==="START!"');
  await send("Input.dispatchKeyEvent",{...held,type:"rawKeyDown",autoRepeat:true});
  await send("Input.dispatchKeyEvent",{...held,type:"keyUp"});
  const cues=await read("cues");
  assert.deepEqual(cues.map(c=>c[0]),["3","2","1","START!"]);
  assert(cues.slice(0,3).every(c=>c[2]===null && !c[3]));
  assert(cues[3][2]-cues[0][1]>=1450 && cues[3][2]-cues[0][1]<2300);
  assert.equal(cues[3][3],"rf");
  assert.deepEqual(await read(started),["START!",true,true,0,0]);
  await delay(1100);
  assert(await read("!round.shown && startCue.hidden"));
  await waitFor("round.shown");
  assert(await read("performance.now()-round.since>=2000"));
  await run(ui=>{
    for(let i=0;i<24;i++) ui.press(ui.nextKey());
    if(!cutin.hidden) ui.click("#unlockCutin");
  });
  await delay(450);
  await run(ui=>ui.click("#repeatIsland"));
  assert.deepEqual(await read(started),["START!",true,true,0,0]);
  await run(ui=>ui.press(ui.nextKey()));
  await key("Escape");
  await run(ui=>{ui.click("#start");ui.click("#modes button");ui.click("#replaceAttempt")});
  assert.deepEqual(await read(pending),clear);
  await key("Escape");
  await run(ui=>{ui.click("#start");ui.click("#continue")});
  assert.deepEqual(await read(started),["",true,true,1,0]);
  await delay(1600);
  assert.deepEqual(await read(started),["",true,true,1,0]);

  await enter(29,568,320,true);
  await run(ui=>{ui.click("#start");ui.click("#modes button")});
  assert.equal(await read('getComputedStyle($("#startCue span")).animationName'),"none");
  await key("Tab");
  await run(ui=>ui.click("#help"));
  assert(await read("guide.open && startCue.hidden"));
  await key("Escape");
  assert.deepEqual(await read(pending),clear);
  await waitFor('startCue.textContent==="2"');
  await read('Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"))');
  await delay(1200);
  assert.deepEqual(await read(pending),["",...clear.slice(1)]);
  await read('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))');
  assert.deepEqual(await read(pending),clear);
  await waitFor('startCue.textContent==="START!"');
  assert(await read('startCue.getBoundingClientRect().bottom<=$("#romajiReading").getBoundingClientRect().top'));
  await key("Escape");
  await enter(1,320,568);
  await run(ui=>ui.press("f"));
  assert.deepEqual(await read(started),["",true,true,1,0]);
  await key("Escape");
  await run(ui=>{ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button")});
  assert(await read('round.boss && round.since!=null && startCue.hidden'));
  console.log("開始合図、計時、ヒント、長押し、再挑戦、中断、再開、低減、直接開始、アリーナ OK");
});
