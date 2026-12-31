// node tests/resume-island.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({run,load,seeds,key,delay})=>{
  const first={name:"Test0",records:records(20)};
  const other={name:"Test1",records:{"0-0":1}};
  seeds.splice(0,seeds.length,first,other);
  await load(true);
  await run(ui=>{ui.map(60,"voyage-vowels");ui.click('[data-stage="0-0"]');});
  await load();
  await run(ui=>{ui.map(60,"0-0");ui.player(1);ui.map(1,"0-1");});
  await key("ArrowRight");
  await run(ui=>{ui.map(1,"0-2");ui.player(0);ui.map(60,"0-0");});
  const before=await run(ui=>{
    const write=Storage.prototype.setItem;
    window.scrollWrites=0;
    Storage.prototype.setItem=function(...args) {
      if(this===localStorage) window.scrollWrites++;
      return write.apply(this,args);
    };
    const snapshot=localStorage.getItem("dopada.profiles.v4");
    document.querySelector("#map").scrollTop=0;
    return snapshot;
  });
  await delay(500);
  await run(ui=>ui.map(60,"romaji-phrase"));
  assert.equal(await run(()=>window.scrollWrites),0);
  assert.equal(await run(()=>localStorage.getItem("dopada.profiles.v4")),before);
  assert.deepEqual(await run(ui=>ui.data().profiles.map(p=>p.lastIsland)),["0-0","0-2"]);
  await load();
  await run(ui=>{ui.map(60,"0-0");ui.player(1);ui.map(1,"0-2");ui.player(0);});
  await run(()=>{document.querySelector("#map").scrollTop=0;});
  await delay(500);
  await run(ui=>{ui.click("#start");ui.click("#modes button");ui.click("#back");});
  await load();
  await run(ui=>ui.map(60,"romaji-phrase"));
  console.log("旧版・プレイヤー別のタップと矢印・スクロールと開始 OK");

  for(const lastIsland of ["unknown",{}, "story-bells"]) {
    seeds[0]={...other,name:"Test0",lastIsland};
    await load(true);
    await run(ui=>ui.map(1,"0-1"));
  }
  seeds[0]={name:"Test0",records:{}};
  await load(true);
  await run(ui=>{ui.play("#start","0-0",1);ui.click("#return");});
  await load();
  await run(ui=>{
    ui.map(1,"0-0");
    if(document.querySelectorAll("#islands button").length!==4) throw Error("解放済みの分岐");
    ui.click('[data-stage="0-1"]');ui.play("#start","0-1",1);ui.growth(2);
    ui.click("#routes button");
  });
  const next=await run(ui=>ui.data().profiles[0].lastIsland);
  assert.ok(["0-2","0-3"].includes(next));
  await load();
  await run((ui,next)=>{
    ui.map(2,next);
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");
  },next);
  await load();
  await run(ui=>ui.map(0,"0-0"));
  assert.equal(await run(ui=>"lastIsland" in ui.data().profiles[0]),false);
  console.log("無効・未解放・初回の完走・結果での選択・リセット OK");

  seeds[0]=first;
  await load(true);
  await run(ui=>{
    const data=ui.data();
    data.profiles[0].records={};
    localStorage.setItem("dopada.profiles.v4",JSON.stringify(data));
    ui.click('[data-stage="0-0"]');
    if(!document.querySelector("#brief [role=alert]")) throw Error("別画面での初期化");
  });
  assert.deepEqual(await run(ui=>ui.data().profiles[0].records),{});
  console.log("別画面で消去された記録は復活しない OK");
});
