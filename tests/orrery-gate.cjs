"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,seeds,load,read,key,tap,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  async function enter(count,total) {
    let left=total-count;
    const records=Object.fromEntries(ids.slice(0,count).map(id=>{
      const extra=Math.min(left,2);left-=extra;
      return [id,1+extra];
    }));
    seeds.splice(0,seeds.length,{name:"Test",world:6,course:2,records,newRoute:true,lastIsland:ids[count]});
    await load(true);
    await delay(140);
    assert.equal(await read("starCount()"),total);
  }
  await enter(38,114);
  assert.ok(await read('$("#orreryGate").hidden && !$(".island[data-stage=twin-40]")'));
  await tap("#lab");
  await tap("#arenaBoss");
  await tap("[data-battle=orrery]");
  assert.ok(await read('$("#bossMenu").open && battle.key==="orrery"'));
  await key("Escape");await key("Escape");
  await enter(39,113);
  await tap("#lab");
  await tap("#arenaBoss");
  assert.ok(await read('$("[data-battle=orrery]").disabled && $("[data-battle=orrery] b").innerText.includes("あと1") && $$("[data-battle=orrery] b .starSymbol").length===2'));
  await key("Escape");
  assert.ok(await read('id()==="twin-40" && $("#orreryGate small").textContent==="あと1" && !!$("#orreryGate small .starSymbol")'));
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320],[430,320],[390,844],[768,1024]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(170);
    assert.ok(await read(`(()=>{
      const r=$("#orreryGate").getBoundingClientRect(), m=$("#map").getBoundingClientRect();
      const i=$(".island[data-stage=twin-40]").getBoundingClientRect();
      return r.left>=0 && r.top>=m.top && r.bottom<=m.bottom && r.height>=44 &&
        (r.right<=i.left || r.bottom<=i.top);
    })()`),"総合戦と第40島の配置 "+width);
    await tap("#orreryGate");
    assert.ok(await read('!round && !$("dialog[open]") && id()==="twin-40"'));
  }
  await key("ArrowLeft");
  await key("ArrowRight");
  assert.equal(await read("document.activeElement.id"),"orreryGate");
  await key("Enter");
  assert.ok(await read('!$("dialog[open]") && !round'));
  await enter(39,114);
  const before=await read("JSON.stringify(ui.data())");
  await key("ArrowRight");await key("Enter");
  assert.ok(await read('$("#bossMenu").open && battle.key==="orrery"'));
  await key("Escape");
  await key("ArrowLeft");await key("Enter");
  assert.ok(await read('$("#difficulty").open && id()==="twin-40"'));
  await key("Escape");
  await tap("#orreryGate");await tap("#bossModes button");
  await key("Escape");await tap("#bossLeave");
  assert.ok(await read('!round && $("#orreryGate small").textContent==="つづきあり" && document.activeElement.id==="orreryGate"'));
  assert.equal(await read("JSON.stringify(ui.data())"),before);
  await enter(0,0);
  assert.ok(await read('$("#orreryGate").hidden && !bossReady("orrery")'));
  console.log("第40島・総合戦の独立、★不足・境界、左右・タップ・中断・初期地図 OK");
});
