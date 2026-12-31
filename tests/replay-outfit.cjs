"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,send,read,run,delay,key})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:834,height:1194,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const outfit={keyboard:"quasar",partner:"lilac",tone:"cat"};
  const seed={name:"Test",course:2,world:0,records:{},dopa:{...outfit,balance:12345,owned:Object.values(outfit)}};
  seeds.splice(0,seeds.length,seed);
  await load(true);
  const recording=await run(ui=>{
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    for(const key of trainingKeys()) ui.press(key.toLowerCase());
    return ui.data().profiles[0].trainingReplay;
  });
  assert.equal(recording.v,4);
  assert.deepEqual(recording.outfit,outfit);
  assert.equal(recording.dayStage,0);
  for(const v of [1,2,3]){
    const old={...recording,v};
    delete old.outfit;
    delete old.dayStage;
    if(v===1) delete old.levels;
    seed.trainingReplay=old;
    delete seed.dopa;
    await load(true);
    assert.equal(await read("dopa.tone()"),"wood");
    await run(ui=>{
      ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");
    });
    assert.equal(await read("dopa.tone()"),"mechanical","旧録画 v"+v);
    await read("replay.stop()");
    assert.equal(await read("dopa.tone()"),"wood");
  }
  // 別の装備と段階の視聴者。録画の速度はテスト用に固定する。
  seed.dopa={keyboard:"bolt",partner:"sun",tone:"blade",owned:["bolt","sun","blade"],balance:555};
  seed.trainingReplay={...recording,dayStage:9,events:recording.events.map(([,code],i)=>[150+6*i,code])};
  await load(true);
  const before=await run(ui=>ui.data());
  const hash=await run(ui=>{
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .shareReplay");
    const choice=$("#replayCall"),scope=$(".replayLook").textContent;
    if(choice.selectedIndex!==0 || !scope.includes("紫星雲") || !scope.includes("猫") ||
       !scope.includes("外周 9") || scope.includes("555")) throw Error("共有前の範囲");
    // 直接起動のため出力先の組み立てだけを省略。クリップボードや共有先には触れない。
    const url=replayLink.url;
    replayLink.url=replayLink.encode;
    ui.click("#makeLink");
    const field=$("#linkText");
    if(replayLink.decode(field.value).call!==undefined) throw Error("初期匿名");
    ui.click("#showLinkQR");
    if($("#linkQR").hidden) throw Error("QR");
    choice.selectedIndex=2;
    choice.dispatchEvent(new Event("change"));
    if(field.value || !$("#linkQR").hidden || $("#makeLink").hidden) throw Error("呼び名の更新");
    ui.click("#makeLink");
    const hash=field.value;
    if(replayLink.decode(hash).call!==2) throw Error("候補から選ぶ呼び名");
    replayLink.url=url;
    ui.click("#closeLink");ui.click("#bossMenu .shareReplay");
    if(choice.selectedIndex!==2 || $("#callPreview").value!==replayLink.calls[2] || $("#clearCall").hidden) throw Error("前回の候補を復元");
    ui.click("#closeLink");ui.click("#bossMenu .watchReplay");
    return hash;
  });
  const stored=await read("localStorage.getItem(saveKey)");
  before.profiles[0].replayCall=2;
  assert.deepEqual(JSON.parse(stored),before);
  const look="(Object.assign({}, {keyboard:document.body.dataset.keyboard,partner:document.body.dataset.partner,tone:dopa.tone()}))";
  assert.deepEqual(await read(look),outfit);
  assert.equal(await read("round.dayStage"),9);
  if(await read("!!window.practiceDays")) assert.equal(await read('$("#daySky").dataset.stage'),"9");
  await read("replay.stop()");
  assert.deepEqual(await read(look),{keyboard:"bolt",partner:"sun",tone:"blade"});
  assert.equal(await read("localStorage.getItem(saveKey)"),stored);
  await read("location.hash="+JSON.stringify(hash));
  await send("Page.reload");
  for(let i=0;i<80 && !await read('document.querySelector("#replayViewer")?.open');i++) await delay(50);
  assert(await read('!location.hash && $("#viewerTitle").textContent.includes(replayLink.calls[2])'));
  await read('$("#viewerPlay").click()');
  assert.deepEqual(await read(look),outfit);
  assert.equal(await read("round.dayStage"),9);
  for(let i=0;i<160 && !await read('$("#replayViewer").open');i++) await delay(50);
  const summary=await read('$("#viewerNotice").textContent');
  assert.equal(await read('$("#viewerNotice .starSymbol")?.parentElement.textContent'),"0");
  for(const word of ["正解 100打","最高コンボ 100","双星のクエーサー","紫星雲","猫","外周 9"])
    assert.ok(summary.includes(word),word);
  assert(!summary.includes("Test") && !summary.includes("555"));
  await read(`window.recordedTones=[];
    const originalCue=window.dopadaSound;
    window.dopadaSound=(type,data)=>{
      if(type==="hit") recordedTones.push(data.tone);
      originalCue(type,data);
    };
    $("#viewerSound").click()`);
  assert.deepEqual(await read(look),outfit);
  assert(await read('startCue.textContent==="3" && !recordedTones.length'));
  for(let n=0;n<180 && !await read("recordedTones.length");n++) await delay(20);
  assert(await read("recordedTones.length && recordedTones.every(t=>t==='cat')"));
  await read("replay.stop()");
  assert.equal(await read("dopa.tone()"),"wood");
  if(await read("!!window.practiceDays")) assert.equal(await read('$("#daySky").dataset.stage'),"0");
  assert.equal(await read("localStorage.getItem(saveKey)"),stored);
  // 共有画面を閉じ、同じ端末で別プレイヤーの録画を開いても呼び名を引き継がない。
  seeds.push({...seed,name:"SampleB",trainingReplay:recording});
  await send("Emulation.setDeviceMetricsOverride",{width:568,height:320,deviceScaleFactor:1,mobile:true});
  await load(true);
  for(const index of [0,1,0]) {
    await run((ui,i)=>{
      switchPlayer(i);
      battle.showMenu("training");
      ui.click("#bossMenu .shareReplay");
      if(current!==i || !$("#replayShare").open || $("#linkText").value ||
          $("#replayCall").selectedIndex!==0 || !$("#callPair").hidden || !$("#callResult").hidden ||
          $("#callSky").selectedIndex || $("#callEmblem").selectedIndex || !$("#linkQR").hidden ||
          $("#linkTitle").getBoundingClientRect().top<$("#replayShare").getBoundingClientRect().top)
        throw Error("別プレイヤーの共有初期状態");
    },index);
    await key("Tab");
    assert.ok(await read('document.activeElement===$("#replayCall")'));
    await key("End");
    assert.equal(await read('$("#callPreview").value'),"蒼天の雷獅子");
    await key("Tab");await key("Enter");
    await key("Escape");
    assert.ok(await read('!$("#replayShare").open && $("#bossMenu").open'));
    await key("Escape");
  }
  console.log("収録時の装備・匿名と候補・QR消去・別装備での再生と終了・紹介・共有受信・保存不変 OK");
});
