// node tests/evolution.cjs。記録は一時プロファイルで作り、平面代替も実際のボタンから開く。
"use strict";
const {checkInChrome}=require("./results.cjs");
const assert=require("node:assert/strict");

checkInChrome(async({read,load,seeds,run,send})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const names=["日輪の飛龍","極光のクジラ","天球のマンタ"];
  const image=["dragon-iii.svg","whale-iii.svg","manta-iii.svg"];
  const limits=[60,75,85];
  const previous=["天冠の飛龍","星海のクジラ","星環のマンタ"];
  await send("Emulation.setDeviceMetricsOverride",{width:834,height:1194,deviceScaleFactor:1,mobile:true});
  for(const n of [59,60,74,75,84,85]) {
    const records=Object.fromEntries(ids.slice(0,Math.ceil(n/3)).map((id,i)=>[id,Math.min(n-i*3,3)]));
    seeds.splice(0,seeds.length,{name:"Test0",records});
    await load(true);
    const out=await run(async ui=>{
      ui.map(starCount());
      const before=JSON.stringify(ui.data());
      ui.click("#prizes");
      ui.click("#theater");
      const buttons=$$("#showChoices button:not(#allWatch)");
      const team=$$("#allWatch img").map(i=>i.src.split("/").at(-1));
      const cards=$$("#showcase .companion .rewardInfo > div:first-child b").map(b=>b.textContent);
      const titles=[];
      for(const b of buttons) {
        b.click();
        const still=$(".skyStill[open]");
        if(!still || !b.textContent.startsWith(still.querySelector("h2").textContent) ||
           still.querySelector("img").src!==b.querySelector("img").src) throw Error("個別鑑賞 "+b.id);
        if(still.querySelector(".close").getAttribute("aria-label")!==still.querySelector("h2").textContent+"の鑑賞を閉じる")
          throw Error("鑑賞を閉じるボタンの読み上げ "+b.id);
        await still.querySelector("img").decode();
        titles.push(still.querySelector("h2").textContent);
        still.close();
      }
      if(before!==JSON.stringify(ui.data())) throw Error("鑑賞による記録変更");
      return {titles,team,cards,normal:drivePartners(starCount())};
    });
    const rank=limits.filter(t=>t<=n).length;
    assert.equal(new Set(out.titles).size,6+rank+(n>=65?2:1));
    assert.equal(out.titles.length,6+rank+(n>=65?2:1));
    assert.equal(out.team.length,4);
    assert.deepEqual(out.team.filter(f=>f.endsWith("-iii.svg")).sort(),image.slice(0,rank).sort());
    assert.deepEqual(out.cards,names.map((name,i)=>n>=limits[i] ? name : previous[i]).concat("天輪の獅子"));
    assert.deepEqual(out.normal,["crown","whale","manta","lion"]);
  }
  for(const [i,t] of limits.entries()) {
    const records=Object.fromEntries(ids.slice(0,Math.ceil(t/3)-1).map((id,j)=>[id,Math.min(3,t-3-3*j)]));
    seeds.splice(0,seeds.length,{name:"Test0",records,lastIsland:ids[Math.ceil(t/3)-1]});
    await load(true);
    const result=await run(ui=>{
      const signals=[];
      window.dopadaSound=(type,data)=>{if(type==="unlock") signals.push(data.upper)};
      ui.click("#start");
      ui.click("#modes button:nth-child(3)");
      for(const key of round.sequence) ui.press(key.toLowerCase());
      const title=ui.text("#unlockName");
      ui.click("#unlockCutin");
      return [title,starCount(),signals];
    });
    assert.deepEqual(result,[names[i],t,[true]]);
    await load();
    await run(ui=>ui.map(starCount()));
  }
  console.log("3体のLv.3・飛び越し・既到達・進化前の個別鑑賞・上位解放通知 OK");
});
