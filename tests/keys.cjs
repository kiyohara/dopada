"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({load,seeds,run,read,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test0",growth:{v:1,floor:{}},records:records(9)},
    {name:"Test1",records:records(12),bossBest:{eclipse1:{always:6200}}});
  await load(true);
  await run(ui=>{
    ui.play("#start","1-4",1,30);ui.growth(28);ui.click("#return");
    ui.click("#lab");
    ui.click("#arenaBoss");
    if(document.querySelector("[data-battle=eclipse1]") || !document.querySelector("[data-battle=keys]").disabled)
      throw Error("10島で新規プレイヤーに開放");
  });
  await load();
  await run(ui=>{
    ui.click("#lab");
    ui.click("#arenaBoss");
    if(document.querySelector("[data-battle=eclipse1]")) throw Error("再読込で旧戦が出現");
    ui.click("#arena .close");ui.player(1);ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
    if(!ui.text("#bossModes").includes("6,200")) throw Error("旧記録");
    ui.click("#bossModes button");ui.press(ui.nextKey());ui.click("#back");ui.click("#bossLeave");
    ui.click("#bossGate");
    if(!document.querySelector("#bossContinue").hidden || ui.text("#bossModes").includes("6,200")) throw Error("混在");
    ui.click("#bossModes button");
    for(let i=0;i<200;i++) ui.press(ui.nextKey());
    ui.click("#bossReturn");ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");ui.click("#bossContinue");
    if(ui.text("#count")!=="1") throw Error("旧戦の続き");
    ui.click("#back");ui.click("#bossLeave");
  });
  const data=await run(ui=>ui.data());
  assert.equal(data.profiles[1].bossBest.eclipse1.always,6200);
  assert.equal(new Set(data.profiles[1].keysReplay.questions).size,27);
  await load();
  await run(ui=>{ui.click("#bossGate");ui.click("#bossMenu .watchReplay");
    if(!document.body.matches(".replaying") || document.querySelector("#bossMenu").open) throw Error("再生開始");
  });
  for(let i=0;i<240 && !await read('document.querySelector("#bossMenu").open');i++) await delay(50);
  assert.ok(await read('document.querySelector("#bossMenu").open && +ui.text("#count")===200'));
  assert.deepEqual(await run(ui=>ui.data()),data);
  await run(ui=>{
    ui.click("#bossMenu .close");
    const map=document.querySelector("#map");
    map.scrollTop=155;
    const top=map.scrollTop;
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=keys]");ui.click("#bossMenu .watchReplay");
    ui.click("#stopReplay");ui.click("#bossMenu .close");ui.click("#arena .close");
    if(!top || Math.abs(map.scrollTop-top)>1) throw Error("再生停止後の高度 "+top+" → "+map.scrollTop);
  });
  console.log("新規10島の保護・旧戦と3段の記録分離・200打再生 OK");
});
