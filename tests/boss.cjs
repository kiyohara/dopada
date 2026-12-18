// node tests/boss.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

checkInChrome(async ({send,run,load,seeds,key,tap,delay})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,1]));
  const nine={...records};
  delete nine["1-4"];
  seeds.splice(0,seeds.length,
    {name:"Test0",world:1,records:nine},
    {name:"Test1",world:2,records,bossBest:{eclipse1:{none:7200}}},
    {name:"Test2",records:{...nine,"0-0":3,"extra-pair":3}});
  await load(true);
  await run(ui=>{
    ui.player(2);
    if (!document.querySelector("#bossGate").hidden) throw Error("飛び地や★で開放");
    ui.player(0);
    ui.play("#start","1-4",1,30);
    ui.growth(10);
    ui.focus("#routes button");
  });
  await tap("#bossFromResult");
  await key("Escape");
  await run(ui=>{
    ui.map(10,"1-4");
    ui.click("#start"); ui.click("#modes button");
    ui.press(ui.nextKey()); ui.click("#back");
  });
  await key("ArrowLeft");
  await run(ui=>ui.focus("#bossGate"));
  await key("Enter");
  await key("Escape");
  await key("ArrowRight");
  await run(ui=>ui.focus('.island[data-stage="1-4"]'));
  await tap("#bossGate");
  await run(ui=>ui.focus("#bossModes button"));
  const before=await run(ui=>ui.data());
  const scored=await run(ui=>{
    const get=s=>document.querySelector(s);
    const check=(ok,label)=>{if(!ok) throw Error(label);};
    let now=0;
    performance.now=()=>now;
    const cues=[],art=[];
    const sound=window.dopadaSound,draw=window.bossArt;
    window.dopadaSound=(event,d)=>{if(d.boss)cues.push({event,...d});sound(event,d);};
    window.bossArt=(event,d)=>{art.push(event);draw?.(event,d);};
    ui.click("#bossModes button[data-mode=none]");
    ui.click("#bossRest"); ui.click("#bossRest");
    check(get("#bossRest").ariaPressed==="false","予約取消");
    for (let i=0;i<200;i++) {
      if(i===0 || i===120) ui.click("#bossRest");
      if(i===40 || i===160) {
        ui.focus("#bossResume");
        check(!ui.text("#target") && !get("#keyboard .active"),"幕間に次問が見える");
        now+=80000;
        if(i===40) {
          ui.click("#bossLeave"); ui.map(10,"1-4");
          ui.click("#bossGate"); ui.click("#bossContinue");
        } else ui.click("#bossResume");
      }
      if(i===25) {
        for(const init of [{repeat:true},{isComposing:true},{ctrlKey:true},{altKey:true},{metaKey:true}])
          document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"v",code:"KeyV",bubbles:true,...init}));
        for(let n=0;n<10;n++) { now+=50; ui.press("v"); }
        check(ui.text("#combo")==="0COMBO","誤打でコンボリセット");
      }
      check(!get("#keyboard .active") && ui.text("#finger")==="ヒントなし","マスターのヒント");
      check(ui.text("#bossStep")===(i%40)+"/40" && +ui.text("#count")===i,"幕の進捗 "+i);
      now+=i===25 ? 250 : 750;
      ui.press(ui.nextKey());
    }
    ui.press("v");
    check(ui.text("#bossScore")==="8,163点" && ui.text("#bossStats").includes("150.0秒"),"実働秒と採点");
    check(ui.text("#bossTip").includes("＋79点"),"同じタイムでミスを減らす目安");
    check(ui.text("#bossStats").includes("ミス10回") && ui.text("#bossStats").includes("最高コンボ175"),"ミス・コンボ");
    check(get("#bossResult[open]") && !get("#finish[open]") && !get("body.bossBattle"),"結果の分離");
    const beats=cues.filter(c=>c.event==="hit"||c.event==="finish");
    check(beats.length===200 && beats.at(-1).event==="finish","最終打で一度だけ確定");
    check(beats.every((c,i)=>c.count===i+1 && c.total===200 && c.drive===i+1 && c.beat===i%40+1 &&
      c.level===[0,24,64,104,144].filter(n=>n<=i+1).length),"通算強度と幕ごとの演出");
    check(art.join()===cues.map(c=>c.event).join(),"背景と音の通知");
    delete performance.now;
    window.bossArt=draw; window.dopadaSound=sound;
    return ui.data();
  });
  before.profiles[0].bossBest={eclipse1:{none:8163}};
  assert.equal(scored.profiles[0].bossReplay.events.length,212,"正解と誤打と休憩のみ");
  delete scored.profiles[0].bossReplay;
  assert.deepEqual(scored,before,"ボス戦以外の記録変更");
  await run(ui=>{
    ui.click("#bossReturn"); ui.map(10,"1-4");
    ui.click("#start");ui.click("#continue");
    if(ui.text("#count")!=="1") throw Error("通常練習の続き");
    ui.click("#back");
  });
  await load();
  await run(ui=>{
    ui.click("#bossGate");
    if(!ui.text("#bossModes").includes("8,163") || !document.querySelector("#bossContinue").hidden)
      throw Error("再読込後のベストと中断");
    ui.click("#bossModes button[data-mode=delay]");
    if(document.querySelector("#keyboard .active")) throw Error("遅延ヒントの先出し");
  });
  await delay(2100);
  const paused=await run(ui=>{
    if(!document.querySelector("#keyboard .active")) throw Error("2秒後の案内");
    ui.press(ui.nextKey());ui.press("v");
    if(!document.querySelector("#keyboard .active")) throw Error("誤打後の案内");
    return ui.nextKey();
  });
  await key("Escape");
  await run(ui=>{
    ui.focus("#bossResume");
    if(ui.text("#target") || document.querySelector("#keyboard .active")) throw Error("中断中の出題");
    ui.click("#bossLeave");ui.player(1);ui.click("#bossGate");
    if(!document.querySelector("#bossContinue").hidden || !ui.text("#bossModes").includes("7,200"))
      throw Error("他のプレイヤーの記録混入");
    ui.click("#bossMenu .close"); ui.player(0); ui.click("#bossGate");
    ui.click("#bossContinue");
  });
  assert.equal(await run(ui=>ui.nextKey()),paused);
  await run(ui=>{
    for(let i=1;i<200;i++) ui.press(ui.nextKey());
    if(!document.querySelector("#bossResult.reference[open]") || !ui.text("#bossReason").includes("中断"))
      throw Error("参考点の説明");
    ui.click("#bossAgain"); ui.click("#bossModes button");
    if(!document.querySelector("#keyboard .active") || ui.text("#count")!=="0") throw Error("やり直し");
    ui.click("#help");
    if(ui.text("#target")) throw Error("ヘルプ中の出題");
    ui.click("#guide form button:last-child");
  });
  await delay(100);
  await run(ui=>{
    ui.press(ui.nextKey());ui.click("#back");
    if(!ui.text("#breakInfo").includes("ヘルプ")) throw Error("ヘルプの参照");
    ui.click("#bossLeave");ui.click("#bossGate");ui.click("#bossModes button");
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    if(!ui.text("#breakInfo").includes("離れた") || ui.text("#target")) throw Error("非表示後の休止");
    ui.click("#bossResume"); ui.press(ui.nextKey());
    if(ui.text("#count")!=="1") throw Error("非表示後の再開");
  });
  assert.deepEqual((await run(ui=>ui.data())).profiles.map(p=>p.bossBest),before.profiles.map(p=>p.bossBest));
  console.log("10島条件・任意挑戦・5幕の演出・計時・ヒント・中断・参考点と記録分離 OK");
});
