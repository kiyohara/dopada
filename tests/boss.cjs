// node tests/boss.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

checkInChrome(async ({send,run,load,seeds,key,tap,delay})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,1]));
  Object.assign(records,{"extra-lower":1,"extra-lower-all":1});
  const nine={...records};
  delete nine["extra-lower-all"];
  seeds.splice(0,seeds.length,
    {name:"Test0",world:1,records:nine},
    {name:"Test1",world:2,records,bossBest:{keys:{none:7200}}},
    {name:"Test2",records:{...nine,"0-0":3,"extra-pair":3}});
  await load(true);
  await run(ui=>{
    ui.player(2);
    if (!document.querySelector("#bossGate").hidden) throw Error("飛び地や★で開放");
    ui.player(0);
    ui.play("#start","extra-lower-all",1,28);
    ui.click("#unlockCutin");
    if(!ui.text("#summary").includes("英字26キー達成")) throw Error("英字達成");
    ui.focus("#routes button");
  });
  await tap("#bossFromResult");
  await key("Escape");
  await run(ui=>{
    ui.map(12,"extra-lower-all");
    ui.click("#start"); ui.click("#modes button");
    ui.press(ui.nextKey()); ui.click("#back");
  });
  await key("ArrowLeft");
  await run(ui=>ui.focus("#bossGate"));
  await key("Enter");
  await key("Escape");
  await key("ArrowRight");
  await run(ui=>ui.focus('.island[data-stage="extra-lower-all"]'));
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
    check(!get("#bossRest,#bossAct,#bossStep"),"旧操作が残っている");
    for (let i=0;i<200;i++) {
      check(!get("dialog[open]") && ui.text("#target"),"中断なし "+i);
      if(i===25) {
        for(const init of [{repeat:true},{isComposing:true},{ctrlKey:true},{altKey:true},{metaKey:true}])
          document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"v",code:"KeyV",bubbles:true,...init}));
        for(let n=0;n<10;n++) { now+=50; ui.press(ui.nextKey()==="v"?"z":"v"); }
        check(ui.text("#combo")==="0COMBO","誤打でコンボリセット");
      }
      check(!get("#keyboard .active") && ui.text("#finger")==="ヒントなし","マスターのヒント");
      check(Number(ui.text("#remaining").slice(2,-1))===200-i && +ui.text("#count")===i,"巨影の残り打数 "+i);
      now+=i===25 ? 250 : 750;
      ui.press(ui.nextKey());
    }
    ui.press("v");
    check(ui.text("#bossScore")==="8,163点" && ui.text("#bossStats").includes("150.0秒"),"実働秒と採点");
    check(!/基本|×|7,000/.test(ui.text("#bossTip")) && ui.text("#bossTip").includes("＋79点"),"同じタイムでミスを減らす目安");
    check(ui.text("#bossStats").includes("ミス10回") && ui.text("#bossStats").includes("最高コンボ175"),"ミス・コンボ");
    check(get("#bossResult[open]") && !get("#finish[open]") && !get("body.bossBattle"),"結果の分離");
    const beats=cues.filter(c=>c.event==="hit"||c.event==="finish");
    check(beats.length===200 && beats.at(-1).event==="finish","最終打で一度だけ確定");
    check(beats.every((c,i)=>c.count===i+1 && c.total===200 && c.drive===i+1 && c.beat===i+1 &&
      c.level===[0,24,64,104,144].filter(n=>n<=i+1).length),"通算強度と演出");
    check(art.join()===cues.map(c=>c.event).join(),"背景と音の通知");
    delete performance.now;
    window.bossArt=draw; window.dopadaSound=sound;
    return ui.data();
  });
  before.profiles[0].bossBest={keys:{none:8163}};
  assert.equal(scored.profiles[0].keysReplay.events.length,210,"正解と誤打のみ");
  delete scored.profiles[0].keysReplay;
  before.profiles[0].dopa.balance+=Math.round(200+200*200/210+175);
  assert.deepEqual(scored,before,"ボス戦以外の記録変更");
  await run(ui=>{
    ui.click("#bossReturn"); ui.map(12,"extra-lower-all");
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
    ui.press(ui.nextKey());ui.press(ui.nextKey()==="v"?"z":"v");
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
    ui.focus("#keepAttempt");ui.click("#replaceAttempt");
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    if(!ui.text("#breakInfo").includes("離れた") || ui.text("#target")) throw Error("非表示後の休止");
    ui.click("#bossResume"); ui.press(ui.nextKey());
    if(ui.text("#count")!=="1") throw Error("非表示後の再開");
  });
  assert.deepEqual((await run(ui=>ui.data())).profiles.map(p=>p.bossBest),before.profiles.map(p=>p.bossBest));
  console.log("12島条件・任意挑戦・200打の演出・計時・ヒント・中断・参考点と記録分離 OK");
});
