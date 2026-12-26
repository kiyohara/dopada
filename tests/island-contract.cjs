// 地図や出題の並びから独立した、保存済み ID の台帳。既存の ID を別の島へ移さない。
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {checkInChrome}=require("./results.cjs");
const ids=[
  "0-0","0-1","0-2","0-3","0-4","1-0","1-1","1-2","1-3","1-4",
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
  "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith",
  "romaji-phrase","voyage-vowels","voyage-words","voyage-particles","voyage-sail",
  "voyage-signal","voyage-echo","story-spray","story-chart","story-bells"
];
const guide=fs.readFileSync(path.join(__dirname,"../docs/game/progression.md"),"utf8");
const rows=Array.from(guide.matchAll(/^\| (\d+) \| ([^|]+) \| (\d+) \|/gm),
  ([,n,name,hits])=>[+n,name,+hits]);

checkInChrome(async({run,seeds,load,send})=>{
  const list=await run(()=>{
    const stages=worlds.flatMap(w=>w.stages);
    return {
      total:islandCount,stars:maxStars,
      ids:stages.map(s=>s.id),
      table:stages.map((s,i)=>[i+1,s.name,lengthOf(s)]),
      map:ascentBands(worlds).flat().map(p=>p.key),
      lessons:Object.values(romaji.lessons).map(s=>s.id)
    };
  });
  assert.deepEqual(list.ids,ids,"島の増減・並べ替え・IDの変更。既存記録と新しい航路を確認");
  assert.equal(new Set(list.ids).size,30);
  assert.deepEqual(list.table,rows,"進行表の番号・島名・規定打数");
  assert.deepEqual(list.map,ids,"地図の重複・脱落");
  assert.deepEqual(list.lessons,ids.slice(15),"日本語の出題定義と地図の不一致");
  assert.equal(list.total,30);
  assert.equal(list.stars,90,"共有録画の上限と版を確認");

  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  const records=Object.fromEntries(ids.map(id=>[id,3]));
  seeds.splice(0,seeds.length,{name:"Test0",records,lastIsland:ids[29]});
  await load(true);
  await run(ui=>ui.map(90,"story-bells"));
  const actual=await run(()=>Array.from(document.querySelectorAll("#islands > button.island"),
    b=>[b.dataset.stage,b.querySelector("[data-isle]")?.dataset.isle]));
  assert.deepEqual(actual,ids.map(id=>[id,id]));
  await run(ui=>ui.click('[data-stage="0-0"]'));
  await load();
  await run(ui=>ui.map(90,"0-0"));
  assert.deepEqual(await run(ui=>ui.data().profiles[0].records),records);
  console.log("30島のID・地図・日本語課題・進行表・全島の旧記録と★90 OK");
});
