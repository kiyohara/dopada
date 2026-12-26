"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({send,seeds,load,run,read,key,tap})=>{
  seeds.splice(0,seeds.length,{name:"Test0",world:2,records:records(20),
    bossBest:{training:{always:7654},keys:{always:10000,delay:0},words:{none:8901},eclipse1:{delay:2345}}},{name:"Test1",records:{}});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[375,667],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#lab");
    await run(ui=>{
      ui.focus("[data-battle=training]");
      if(document.querySelector("#arenaList [data-battle=eclipse1]")) throw Error("旧戦の混在");
      const scores=key=>ui.text('[data-battle="'+key+'"] .arenaScores');
      if(scores("training")!=="自己ベスト7,654点" ||
        scores("keys")!=="ノーマル10,000点ハード0点マスター未挑戦" ||
        scores("words")!=="ノーマル未挑戦ハード未挑戦マスター8,901点" ||
        scores("eclipse1")!=="ノーマル未挑戦ハード2,345点マスター未挑戦") throw Error("戦い別の難易度と点数");
      if(document.querySelector("#arena p").getBoundingClientRect().bottom>innerHeight)
        throw Error("補足文の見切れ "+innerWidth);
      for(const el of document.querySelectorAll("#arenaList button")) {
        const b=el.getBoundingClientRect();
        for(const cell of el.querySelectorAll(".arenaScores span")) {
          if(cell.scrollWidth>cell.clientWidth+1) throw Error("成績の重なり "+innerWidth+" "+cell.textContent);
        }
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
    await tap("#lab");
    await tap("[data-battle=eclipse1]");
    await run(ui=>{
      const selector='#bossModes [data-mode=delay] small', cell=document.querySelector(selector);
      const box=cell.getBoundingClientRect();
      if(!cell.checkVisibility() || box.top<0 || box.bottom>innerHeight ||
         !cell.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)) ||
         ui.text(selector)!=="最高2,345点") throw Error("旧戦のハードの最高点 "+innerWidth);
    });
    await key("Escape");
    await run(ui=>ui.focus("[data-battle=eclipse1]"));
    await key("Escape");
    await run(ui=>ui.map(60));
  }
  await send("Emulation.setDeviceMetricsOverride",{width:320,height:568,deviceScaleFactor:1,mobile:true});
  await run(ui=>{
    const map=document.querySelector("#map");
    map.scrollTop=155;
    const before=map.scrollTop;
    ui.click("#lab");ui.click("[data-battle=keys]");ui.click("#bossModes button");
    ui.press(ui.nextKey());ui.click("#back");ui.click("#bossLeave");
    if(Math.abs(map.scrollTop-before)>1) throw Error("高度の復元");
    ui.click("#lab");
    if(!ui.text("[data-battle=keys] b").includes("再開ノーマル1/200") ||
       !ui.text("[data-battle=keys]").includes("10,000点")) throw Error("中断と記録の併記");
    ui.click("[data-battle=words]");
    ui.click("#bossModes button:nth-child(2)");
    ui.click("#back");ui.click("#bossLeave");ui.click("#lab");
    if(!ui.text("[data-battle=words] b").includes("再開ハード0/216") ||
       !ui.text("[data-battle=words] .arenaScores").includes("ハード中断中マスター8,901点")) throw Error("中断した難度の識別");
    const pending=document.querySelectorAll("#arenaList .pending");
    if(pending.length!==2) throw Error("中断した戦いの件数");
    for(const el of pending) {
      const box=el.getBoundingClientRect(), resume=el.querySelector("b").getBoundingClientRect();
      const scores=el.querySelector(".arenaScores").getBoundingClientRect();
      if(resume.top<box.top || resume.left<box.left || resume.right>box.right || resume.bottom>scores.top ||
         scores.bottom>box.bottom || scores.left<box.left || scores.right>box.right) throw Error("再開と成績の配置");
    }
    ui.click("#arena .close");
    ui.click("#bossGate");ui.click("#bossContinue");
    if(ui.text("#count")!=="1") throw Error("共通の続き");
    ui.click("#back");ui.click("#bossLeave");ui.player(1);ui.click("#lab");
    if(!document.querySelector("[data-battle=keys]").disabled || document.querySelector("[data-battle=keys] .arenaScores") ||
       document.querySelector("[data-battle=eclipse1]") || ui.text("#arenaList").includes("再開") ||
       ui.text("[data-battle=training] .arenaScores")!=="自己ベスト未挑戦") throw Error("未解放・他プレイヤー");
  });
  console.log("アリーナの配置・移動・高度・共通の続き・未解放 OK");
});
