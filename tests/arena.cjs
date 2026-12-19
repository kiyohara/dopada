"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({send,seeds,load,run,read,key,tap})=>{
  seeds.splice(0,seeds.length,{name:"Test0",world:2,records:records(20)},{name:"Test1",records:{}});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[375,667],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#lab");
    await run(ui=>{
      ui.focus("[data-battle=training]");
      for(const el of document.querySelectorAll("#arenaList button")) {
        const b=el.getBoundingClientRect();
        if(b.height<43 || b.bottom>innerHeight || b.top<0 || el.scrollWidth>el.clientWidth+1)
          throw Error("入口の配置 "+innerWidth+" "+el.textContent);
      }
    });
    await key("ArrowDown",true);
    await key("Enter",true);
    assert.ok(await read('document.querySelector("#bossMenu").open'));
    await key("Escape",true);
    await key("Escape");
    await run(ui=>ui.map(60));
  }
  await run(ui=>{
    const map=document.querySelector("#map");
    map.scrollTop=155;
    const before=map.scrollTop;
    ui.click("#lab");ui.click("[data-battle=keys]");ui.click("#bossModes button");
    ui.press(ui.nextKey());ui.click("#back");ui.click("#bossLeave");
    if(Math.abs(map.scrollTop-before)>1) throw Error("高度の復元");
    ui.click("#bossGate");ui.click("#bossContinue");
    if(ui.text("#count")!=="1") throw Error("共通の続き");
    ui.click("#back");ui.click("#bossLeave");ui.player(1);ui.click("#lab");
    if(!document.querySelector("[data-battle=keys]").disabled) throw Error("未解放");
  });
  console.log("アリーナの配置・移動・高度・共通の続き・未解放 OK");
});
