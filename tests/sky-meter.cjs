// node tests/sky-meter.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {checkInChrome} = require("./results.cjs");

// 完了画面で独立した時計を使い、短い区間と交代の取り違えを検出する。
function sampleReport() {
  const original = [requestAnimationFrame,cancelAnimationFrame,performance.now];
  let tick, now = 0;
  window.requestAnimationFrame = fn=>{ tick=fn; return 1; };
  window.cancelAnimationFrame = ()=>{ tick=null; };
  performance.now = ()=>now;
  const frame = (source,fire,kind="dragon",rank=1)=>
    skyMeter.frame({now,source,fire,kind,rank,quality:2});
  try {
    skyMeter.start(false,false);
    tick(now);
    for (let i=1;i<=20;i++) {
      now+=i===20 ? 100 : i===19 ? 33.4 : 16;
      tick(now);
    }
    skyMeter.request("dragon",1);
    frame("glb",false,"dragon",2);
    now+=12;
    frame("glb",true);
    now+=40;
    frame("glb",true);
    skyMeter.input();
    skyMeter.pause();
    if (tick) throw Error("休止中のフレーム");
    now+=30000;
    skyMeter.request("manta",1);
    frame("glb",true);
    skyMeter.resume();
    skyMeter.input();
    skyMeter.request("whale",3);
    now+=9;
    tick(now);
    frame("fallback",false,"whale",3);
    // 静止時の打鍵待ちは描画間隔に含めず、枚数と初描画は残す。
    skyMeter.request("whale",2);
    for (let i=0;i<2;i++) {
      now+=2000;
      skyMeter.frame({now,source:"glb",fire:true,kind:"whale",rank:2,quality:2,still:true});
    }
    now+=2000;
    frame("glb",false);
    skyMeter.request("manta",2);
    skyMeter.input();
    skyMeter.finish();
    if (tick) throw Error("結果中のフレーム");
    frame("glb",true);
  } finally {
    [window.requestAnimationFrame,window.cancelAnimationFrame,performance.now]=original;
  }
}

checkInChrome(async ({send,load,read,run,key,delay,seeds})=>{
  const resize = (width,height)=>send("Emulation.setDeviceMetricsOverride",
    {width,height,deviceScaleFactor:1,mobile:true});
  const rows = () => read('Array.from(document.querySelectorAll(".skyReport tr"),tr=>Array.from(tr.cells,c=>c.textContent))');
  const url = pathToFileURL(path.resolve(__dirname,"../public/index.html"));
  const advance = n=>run((ui,n)=>{ for (let i=0;i<n;i++) ui.press(ui.nextKey()); },n);
  const snapshot = ()=>run(ui=>ui.data());
  seeds.splice(0,seeds.length,{name:"Test",world:0,records:{}});
  await resize(1194,834);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  assert.equal(await read("typeof window.skyMeter"),"undefined");
  await run(ui=>{ui.click("#start");ui.click("#modes button");});
  await advance(24);
  assert.equal(await read('document.querySelector(".skyReport")===null'),true);
  const normal = await snapshot();

  url.search="?perf=1";
  await send("Page.navigate",{url:url.href});
  for (let i=0;i<100 && !await read('!!window.skyMeter && !!document.querySelector("#nickname")?.textContent');i++) await delay(30);
  await load(true,{islandFinish:true});
  // 練習開始時だけ失敗を注入する。地図や成績更新時の先読みは通常通り通す。
  await read(`window.calls=[];
    const preload=window.skyPreload;
    window.skyPreload=n=>{
      if (!round || round.finished) return preload(n);
      calls.push(n);
      return Promise.reject(Error("offline"));
    };true`);
  await run(ui=>{ui.click("#start");ui.click("#modes button");});
  await advance(2);
  await delay(100);
  await run(ui=>ui.click("#help"));
  await key("Escape");
  await advance(22);
  assert.ok(await read('$("#islandFinish")?.open && !finish.open && !!$("#resultPanel .skyReport")'));
  await run(ui=>ui.click("#islandFinish"));
  assert.deepEqual(await read("calls"),[0]);
  assert.deepEqual(await snapshot(),normal);
  const live = await rows();
  assert.ok(parseInt(live[1][1])>0 && parseInt(live[2][1])>=2);
  await read("("+sampleReport+")()");
  assert.deepEqual((await rows()).slice(1),[
    ["画面全体","20","33.4 ms","5.0%"],["打鍵反応","1 ※","9.0 ms","0.0%"],
    ["仲間描画","2 ※","40.0 ms","50.0%"],["炎の間","1 ※","40.0 ms","100.0%"]
  ]);
  const report = await read('document.querySelector(".skyReport").textContent');
  assert.match(report,/原版 6 枚.*代替 1 枚.*炎 4 枚/);
  assert.match(report,/飛龍 Lv.1原版　12.0 ms.*クジラ Lv.3代替　9.0 ms.*クジラ Lv.2原版　2000.0 ms.*マンタ Lv.2初描画未確認/);
  assert.doesNotMatch(report,/Test|perf=|飛龍 Lv.2原版/);
  await run(ui=>ui.click(".skyReport summary"));
  for (const [w,h] of [[1194,834],[834,1194],[320,694]]) {
    await resize(w,h);
    await delay(100);
    assert.ok(await read(`[...document.querySelectorAll(".skyReport,.skyReport table")].every(el=>
      el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1)`),"結果幅 "+w);
  }
  await resize(1194,834);
  await run(ui=>ui.click("#return"));
  await run(ui=>{ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");});
  await advance(3);
  await delay(100);
  await run(ui=>{ui.click("#back");ui.click("#bossResume");});
  await advance(97);
  assert.deepEqual(await read("calls"),[0,1]);
  assert.equal(await read('document.querySelectorAll("#bossResult[open] .skyReport").length'),1);
  const before = await snapshot();
  await run(ui=>ui.click("#bossResult .watchReplay"));
  for (let i=0;i<140 && !await read('!!document.querySelector("#bossResult[open] .skyReplay")');i++) await delay(100);
  assert.equal(await read('document.querySelectorAll("#bossResult .skyReport").length'),2);
  assert.doesNotMatch(await read('document.querySelector(".skyReplay").textContent'),/打鍵反応は入力受付/);
  assert.deepEqual(await snapshot(),before);
  await run(ui=>{ui.focus("#bossResult .watchReplay");ui.click("#bossReturn");});
  // 通常ボスでの非表示・復帰。中断前の入力を次のフレームに繰り越さない。
  seeds[0].records = require("./drive-flow.cjs").records(12);
  await load(true,{islandFinish:true});
  await run(ui=>{
    ui.click("#lab");ui.click("#arenaBoss"); ui.click("[data-battle=keys]"); ui.click("#bossModes button");
    ui.press(ui.nextKey());
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await delay(100);
  await run(ui=>{
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    ui.click("#bossResume");
    ui.press(ui.nextKey());
  });
  await delay(140);
  await advance(198);
  assert.ok(await read('$("#islandFinish:modal") && !$("#bossResult").open && !!$("#bossResult .skyReport") && !$("#resultPanel .skyReport")'));
  await run(ui=>ui.click("#islandFinish"));
  const boss = await rows();
  assert.equal(boss[2][1],"1 ※");
  assert.equal(await read('document.querySelectorAll("#bossResult[open] .skyReport").length'),1);
  assert.equal(await read('document.querySelector("#monitor").checked'),false);
  await run(ui=>ui.focus("#bossReturn"));
  console.log("通常・計測・先読み失敗・休止・非表示・交代・炎・縦横狭幅・模擬戦・ボス・再生と記録 OK");
});
