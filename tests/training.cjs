"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,run,delay,read})=>{
  seeds.splice(0,seeds.length,{name:"Test0",records:{},bossBest:{eclipse1:{none:8100}}},{name:"Test1",records:{}});
  await load(true);
  const data=await run(ui=>{
    ui.click("#lab"); ui.click("[data-battle=training]"); ui.click("#bossModes button");
    const row="rtyueiwoqp", seq=(row+[...row].reverse().join("")).repeat(5);
    const hint=document.querySelector("#hint");
    for(let i=0;i<100;i++) {
      if(ui.nextKey()!==seq[i] || +ui.text("#bossHP")!==100-i) throw Error("模擬戦 "+i);
      if(i%10===0) {
        hint.value=i%20?"delay":"none";hint.dispatchEvent(new Event("change"));
        if(document.querySelector(".key.active")) throw Error("切替");
      }
      if(i===1) ui.press("z");
      ui.press(seq[i]);
    }
    if(ui.text("#lv")!=="Lv.20MAX" || !document.querySelector("#bossResult").open) throw Error("完走");
    return ui.data();
  });
  const first=data.profiles[0];
  assert.deepEqual(first.records,{});
  assert.equal(first.trainingReplay.events.length,101);
  assert.equal(first.bossBest.eclipse1.none,8100);
  assert.equal(first.bossBest.training.always,9803);
  await load(false);
  await run(ui=>{ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");
    if(!document.body.matches(".replaying") || document.querySelector("#bossMenu").open) throw Error("再生開始");
  });
  for(let i=0;i<200 && !await read('document.querySelector("#bossMenu").open');i++) await delay(50);
  assert.ok(await read('document.querySelector("#bossMenu").open && +ui.text("#count")===100'));
  assert.deepEqual(await run(ui=>ui.data()),data);
  await run(ui=>{
    ui.click("#bossMenu .eraseReplay");ui.click("#eraseConfirm");
    if(ui.data().profiles[0].trainingReplay || ui.data().profiles[0].bossBest.training.always!==9803) throw Error("個別削除");
    ui.click("#bossModes button");ui.press("r");ui.click("#back");ui.click("#bossLeave");
    ui.player(1);ui.click("#lab");ui.click("[data-battle=training]");
    if(!document.querySelector("#bossContinue").hidden || ui.text("#bossModes").includes("9,803")) throw Error("別人");
  });
  console.log("模擬戦100打・誤打・ヒント・専用記録・再生・削除・分離 OK");
});
