// node tests/replay.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async ({send,load,seeds,read,run,key,tap,delay})=>{
  const records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,2]));
  seeds.splice(0,seeds.length,...[0,1].map(i=>({name:"Test"+i,world:1,records})));
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  const snapshot=()=>run(ui=>ui.data());
  const first=await run(ui=>{
    const {click,press,nextKey}=ui;
    let now=500;
    performance.now=()=>now;
    click("#lab");click("#arenaBoss");click("[data-battle=eclipse1]");
    click("#bossModes button[data-mode=none]");
    const check=(ok,label)=>{if(!ok) throw Error(label);};
    let questions="";
    for(let i=0;i<200;i++) {
      if(i===1) {
        for(const flags of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{repeat:true}])
          document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"v",code:"KeyV",bubbles:true,...flags}));
        now+=100;
        press("v");
        now+=150;
      }
      if(i===2) {
        now+=70;
        document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"語",code:"Unidentified",bubbles:true}));
      }
      if(i===40) {
        check(!document.querySelector("#bossBreak").open,"自動停止");
        click("#back");
        press("z");
        now+=30000;
        click("#bossResume");
      }
      if(i===71) {
        click("#back");click("#bossLeave");
        now+=60000;
        check(!ui.data().profiles[0].bossReplay,"途中で保存");
        click("#lab");click("#arenaBoss");click("[data-battle=eclipse1]");click("#bossContinue");
      }
      now+=i===0 ? 400 : 20;
      questions+=nextKey();
      press(nextKey());
    }
    delete performance.now;
    const record=ui.data().profiles[0].bossReplay;
    check(record.questions===questions.toUpperCase(),"出題順");
    check(!document.querySelector("#bossResult .watchReplay").hidden,"結果の再生");
    return record;
  });
  assert.deepEqual(Object.keys(first).sort(),["dayStage","events","levels","mode","outfit","questions","stars","v"]);
  assert.equal(first.events.length,204);
  assert.equal(first.events[0][0],400);
  assert.deepEqual(first.events[1],[500,23]); // 誤打した V の位置を保存
  assert.equal(first.events[3][1],1);
  assert.equal(first.events.at(-1)[0],4700);
  assert.ok(first.events.every(e=>e.length===2 && e.every(Number.isInteger)));
  assert.ok(!JSON.stringify(first).includes("Test") && !JSON.stringify(first).includes("語"));
  assert.equal(first.mode,"none");
  assert.equal(first.stars,20);
  assert.equal(first.v,4);
  assert.deepEqual(first.levels,await read("growthPlan.levels(20)"));
  const finished=await snapshot();
  const score=await read('ui.text("#bossStats")');
  await run(ui=>ui.click("#bossResult .watchReplay"));
  await key("v",true);await key("a");await key("Shift");
  assert.equal(await read('ui.text("#count")'),"0");
  await key("Escape",true);
  await run(ui=>ui.focus("#bossResult .watchReplay"));
  assert.equal(await read('ui.text("#bossStats")'),score);
  assert.deepEqual(await snapshot(),finished);
  console.log("200打・中断と再開・入力範囲・停止と結果復帰 OK");

  assert.equal(first.events.filter(([,c])=>c===-1).length,0);
  // 以前の予約休憩付きデータも読み込み、元の保存列は書き換えない。
  const legacy=structuredClone(first);
  legacy.v=1;
  delete legacy.levels;
  delete legacy.outfit;
  delete legacy.dayStage;
  legacy.events[42][1]=-1;
  seeds[0].bossReplay=legacy;
  seeds[0].bossBest={eclipse1:{always:7500}};
  await load(true);
  await run(ui=>{
    ui.player(1);ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
    if(!document.querySelector("#bossMenu .watchReplay").hidden) throw Error("他のプレイヤーのリプレイ");
    ui.click("#bossMenu .close");ui.click("#arena .close");ui.player(0);
    ui.click("#start");ui.click("#modes button");ui.press(ui.nextKey());ui.click("#back");
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");ui.click("#bossModes button");ui.press(ui.nextKey());ui.press(ui.nextKey());
    ui.click("#back");ui.click("#bossLeave");ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
    window.pendingKey=ui.text("#bossContinue");
  });
  const before=await snapshot();
  assert.deepEqual(before.profiles[0].bossReplay,legacy);
  assert.equal(before.profiles[0].bossBest.eclipse1.always,7500);
  await run(ui=>{
    const storage=Storage.prototype.setItem;
    window.writes=0;
    Storage.prototype.setItem=function(...args){window.writes++;return storage.apply(this,args);};
    window.events=[];
    const sound=window.dopadaSound;
    window.dopadaSound=(type,d)=>{if(d.boss)window.events.push([type,d.count,d.combo,d.level,performance.now()]);sound(type,d);};
    ui.click("#bossMenu .watchReplay");
    if(!document.querySelector(".key.active") || !document.querySelector("#movingFinger")) throw Error("マスターで代替の手");
  });
  for(let i=0;i<350 && !await read('document.querySelector("#bossMenu").open');i++) await delay(50);
  const events=await read('window.events');
  assert.equal(events.filter(e=>e[0]==="finish").length,1);
  assert.equal(events.filter(e=>e[0]==="hit").length,199);
  assert.equal(events.filter(e=>e[0]==="miss").length,2);
  assert.equal(events.filter(e=>e[0]==="pause").length,1);
  assert.equal(events.filter(e=>e[0]==="resume").length,1);
  assert.deepEqual(events.slice(1,4).map(e=>e.slice(0,3)),[["hit",1,1],["miss",1,0],["hit",2,1]]);
  assert.ok(Math.abs(events[1][4]-events[0][4]-400)<180,"初打までの速度");
  assert.equal(await read("window.writes"),0);
  assert.deepEqual(await snapshot(),before);
  await run(ui=>{
    if(ui.text("#bossContinue")!==pendingKey) throw Error("途中の戦闘を変更");
    ui.click("#bossMenu .watchReplay");
    ui.click("#stopReplay");ui.click("#bossContinue");
    if(ui.text("#count")!=="2") throw Error("ボスの再開");
    ui.click("#back");ui.click("#bossLeave");
    ui.click("#start");ui.click("#continue");
    if(ui.text("#count")!=="1") throw Error("通常の再開");
    ui.click("#back");ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
  });
  console.log("端末内読戻し・再生の速度と訂正・自然終了・再試行・記録と両方の続きの保護 OK");

  await tap("#bossMenu .eraseReplay");
  await run(ui=>ui.focus("#eraseCancel"));
  await key("Enter",true);
  assert.deepEqual(await snapshot(),before);
  await run(ui=>{
    ui.click("#bossMenu .eraseReplay");
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error("対象外");};
    ui.click("#eraseConfirm");
    Storage.prototype.setItem=write;
    ui.focus("#eraseCancel");
    ui.click("#eraseConfirm");
  });
  delete before.profiles[0].bossReplay;
  assert.deepEqual(await snapshot(),before);
  await load();
  assert.deepEqual(await snapshot(),before);
  // 両者に記録がある場合も、選択したプレイヤーだけを削除する。
  seeds[0].bossReplay=first;
  seeds[1].bossReplay={...first,mode:"delay"};
  await load(true);
  await run(ui=>{ui.player(1);ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");});
  const pair=await snapshot();
  assert.equal(pair.profiles[1].bossReplay.mode,"delay");
  await run(ui=>{ui.click("#bossMenu .eraseReplay");ui.click("#eraseConfirm");});
  delete pair.profiles[1].bossReplay;
  assert.deepEqual(await snapshot(),pair);
  await load();
  assert.deepEqual(await snapshot(),pair);
  delete seeds[1].bossReplay;
  for(const data of [{...first,stars:60},{...first,events:[[0,0]]},{...first,questions:"X".repeat(200)},
    {...first,events:first.events.map((e,i)=>i===1 ? [0,1000] : e)},
    {...first,events:first.events.map((e,i)=>i===1 ? [500,first.questions[1]===";" ? 43 : first.questions.charCodeAt(1)-63] : e)}]) {
    seeds[0].bossReplay=data;
    await load(true);
    assert.ok(await run(ui=>{ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");return document.querySelector("#bossMenu .watchReplay").hidden;}));
  }
  seeds[0].bossReplay=first;
  await load(true);
  await run(ui=>{
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");
    if(ui.data().profiles[0].bossReplay) throw Error("リセットで残留");
  });
  console.log("分離・削除と取消・保存失敗・異常値・プレイヤーリセット OK");

  await load(true);
  await run(ui=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v) {
      if(k==="dopada.profiles.v4" && JSON.parse(v).profiles[0].bossReplay?.mode==="always") throw Error("容量不足");
      return write.call(this,k,v);
    };
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");ui.click("#bossModes button");
    for(let i=0;i<200;i++) ui.press(ui.nextKey());
    Storage.prototype.setItem=write;
    if(!ui.text("#bossResult .replayActions small").includes("前回")) throw Error("前回分の案内");
  });
  const fallback=(await snapshot()).profiles[0];
  assert.deepEqual(fallback.bossReplay,first);
  assert.ok(fallback.bossBest);
  await run(ui=>{
    ui.click("#bossAgain");ui.click("#bossModes button");
    ui.press("v");
    for(let i=0;i<200;i++) ui.press(ui.nextKey());
  });
  const latest=(await snapshot()).profiles[0];
  assert.deepEqual(latest.bossBest,fallback.bossBest);
  assert.equal(latest.bossReplay.mode,"always");
  assert.equal(latest.bossReplay.events.length,201);
  await run(ui=>{
    ui.click("#bossResult .watchReplay");
    const key="dopada.profiles.v4", changed=ui.data();
    delete changed.profiles[0].bossReplay;
    const newValue=JSON.stringify(changed);
    localStorage.setItem(key,newValue);
    window.dispatchEvent(new StorageEvent("storage",{key,newValue}));
    if(!document.querySelector("#bossResult").open || !document.querySelector("#bossResult .watchReplay").hidden ||
      !ui.text("#bossResult .replayActions small").includes("読み直し")) throw Error("別画面の消去");
  });
  assert.ok(!(await snapshot()).profiles[0].bossReplay);
  console.log("容量不足時の自己ベスト保護・直近の戦闘への更新・別画面の消去通知で停止 OK");
});
