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
  "voyage-vowels","romaji-phrase","voyage-words","voyage-particles","voyage-sail",
  "voyage-signal","voyage-echo","story-spray","story-chart","story-bells",
  "amber-31","amber-32","amber-33","amber-34",
  "twin-35","twin-36","twin-37","twin-38","twin-39","twin-40",
  "symbol-41","symbol-42","symbol-43","symbol-44","symbol-45","symbol-46"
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
  assert.equal(new Set(list.ids).size,46);
  assert.deepEqual(list.table,rows,"進行表の番号・島名・規定打数");
  assert.deepEqual(list.map,ids,"地図の重複・脱落");
  assert.deepEqual(list.lessons,ids.slice(15,30),"日本語の出題定義と地図の不一致");
  assert.equal(list.total,46);
  assert.equal(list.stars,138,"共有録画の上限と版を確認");

  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  const records=Object.fromEntries(ids.map(id=>[id,3]));
  seeds.splice(0,seeds.length,{name:"Test0",course:2,records,lastIsland:ids[29]});
  await load(true);
  await run(ui=>ui.map(138,"story-bells"));
  const bands=await run(()=>{
    const strips=[...document.querySelectorAll("#altitudeRail .atlasStrip")];
    const marks=[...document.querySelectorAll("#altitudeRail .altitudeMark")];
    const rects=strips.map(s=>s.getBoundingClientRect());
    return {
      zones:strips.map(s=>s.dataset.zone),
      edges:rects.slice(1).map((r,i)=>Math.abs(r.top-rects[i].bottom)),
      marks:marks.map(m=>{
        const r=m.getBoundingClientRect(), y=r.top+r.height/2;
        return rects.findIndex(b=>b.top<=y && y<=b.bottom);
      })
    };
  });
  assert.deepEqual(bands.zones,["7","6","5","4","3","2","1","0"]);
  assert.ok(bands.edges.every(gap=>gap<1),"縮尺地図の地域の隙間・重複");
  assert.deepEqual(bands.marks,[6,6,4,5,4,10,3,3].flatMap((count,zone)=>Array(count).fill(zone)),
    "縮尺地図の各段が所属する地域");
  const actual=await run(()=>Array.from(document.querySelectorAll("#islands > button.island"),
    b=>[b.dataset.stage,b.querySelector("[data-isle]")?.dataset.isle]));
  assert.deepEqual(actual,ids.map(id=>[id,id]));
  await run(ui=>ui.click('[data-stage="0-0"]'));
  await load();
  await run(ui=>ui.map(138,"0-0"));
  assert.deepEqual(await run(ui=>ui.data().profiles[0].records),records);
  console.log("46島のID・地図・日本語課題・進行表・全島の記録と★138 OK");
});
