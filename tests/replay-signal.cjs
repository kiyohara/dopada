"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
checkInChrome(async({send,seeds,load,read,run,delay})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:834,height:1194,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))");
  assert.equal(Object.keys(records).length,46);
  const seed={name:"Test",course:2,world:0,records:{...records}};
  seeds.splice(0,seeds.length,seed);
  delete seed.records["symbol-46"];
  await load(true);
  assert.equal(await read('bossReady("signal")'),false);
  assert.equal(await read('bossReady("orrery")'),true);
  seed.records=records;
  await load(true);
  for(const useUS of [false,true]) {
    await load(true);
    await run((ui,us)=>{
      ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=signal]");ui.click("#bossModes button");
      if(($("#shiftLayout").textContent==="US")!==us) ui.click("#shiftLayout");
      for(const letter of round.sequence) {
        if(letter!=="@" && letter!==":") { answer(letter); continue; }
        const cap=letter==="@"?(us?"2":"@"):(us?";":":");
        const code=letter==="@"?(us?"Digit2":"BracketLeft"):(us?"Semicolon":"Quote");
        const shift=letter==="@"?"ShiftRight":"ShiftLeft";
        if($(".key.active")?.dataset.key!==cap || ($(".needShift")?.dataset.side??null)!==(us?shift:null))
          throw Error("通信の記号ガイド "+letter);
        const n=round.count;
        document.body.dispatchEvent(new KeyboardEvent("keydown",{key:letter,code,shiftKey:us,bubbles:true}));
        if(round.count!==n+1 || round.mistakes) throw Error("通信の記号入力 "+letter);
        if(letter===":") break;
      }
    },useUS);
  }
  await load(true);
  const result=await run(ui=>{
    const {click,data}=ui;
    click("#lab");click("#arenaBoss");click("[data-battle=signal]");click("#bossModes button");
    if(!round.boss || !round.twin || round.sequence.length!==144 || !round.groups.every(s=>s.length===4))
      throw Error("通信戦の問題構成");
    const type=key=>{
      const code=key===" "?"Space":/\d/.test(key)?"Digit"+key:/[a-z]/i.test(key)?"Key"+key.toUpperCase():"";
      const shiftKey=/[A-Z!?()+="]/.test(key);
      document.body.dispatchEvent(new KeyboardEvent("keydown",{key,code,shiftKey,bubbles:true,cancelable:true}));
    };
    if($("#shiftLayout").textContent!=="US") click("#shiftLayout");
    document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"[",code:"BracketLeft",bubbles:true}));
    if($(".key.mistyped")?.dataset.key!=="@") throw Error("USの実打位置");
    type("g"); // Gと同じ物理キーでShiftだけを誤る。
    const sequence=round.sequence.join("");
    for(const [n,key] of [...sequence].entries()){
      type(key);
      if(round.count!==n+1) throw Error("通信戦の入力 "+n);
    }
    const p=data().profiles[0], recording=p.signalReplay;
    if(!recording || recording.questions!==sequence || !sequence.includes(" ") || recording.events.length!==146)
      throw Error("通信戦の録画");
    const hash=replayLink.encode("signal",recording);
    if(!hash || replayLink.decode(hash)?.data.questions!==sequence ||
       replayCaps[replayLink.decode(hash).data.events[0][1]]!=="@" ||
       replayCaps[replayLink.decode(hash).data.events[1][1]]!=="G" ||
       !replayQR.draw(document.createElement("canvas"),hash)) throw Error("通信戦のリンクとQR");
    return {p,length:hash.length};
  });
  const {p}=result;
  assert.deepEqual(p.records,records);
  assert.equal(p.signalReplay.stars,138);
  assert.ok(p.signalReplay.events.at(-1)[0]<=72000 && result.length<800);
  assert.equal(p.bossBest.signal.always,Math.round(10000*(144/146)**2));
  assert.equal(p.dopa.balance,Math.round(144*(1+144/146)+144));
  await run(ui=>{
    const miss=feedback.miss;
    window.errorCaps=[];
    feedback.miss=event=>{miss(event);window.errorCaps.push($(".key.mistyped")?.dataset.key);};
    ui.click("#bossResult .watchReplay");
    if($("#shiftLayout").textContent!=="US") throw Error("再生時のUS配列");
  });
  for(let n=0;n<100 && !await read("round?.finished");n++) await delay(50);
  assert(await read("round.finished && round.count===144 && round.mistakes===2"));
  assert.deepEqual(await read("window.errorCaps"),["@","G"]);
  assert(await read('!!$("#islandFinish:modal") && !$("#bossResult").open'));
  for(let n=0;n<80 && !await read('$("#bossResult").open');n++) await delay(50);
  assert(await read('document.querySelector("#bossResult").open'));
  await load();
  await run(ui=>{
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=signal]");ui.click("#bossMenu .watchReplay");
  });
  for(let n=0;n<100 && !await read("round?.finished");n++) await delay(50);
  assert(await read("round.finished && round.count===144 && round.mistakes===2"));
  assert(await read('!!$("#islandFinish:modal") && !$("#bossMenu").open'));
  await run(ui=>ui.click("#islandFinish"));
  assert(await read('document.querySelector("#bossMenu").open && !document.querySelector("#shiftLayout")'));
  assert.deepEqual(await run(ui=>ui.data().profiles[0]),p);
  console.log("通信戦の解放・144打・★不変・報酬・録画と再生・QR OK");
});
