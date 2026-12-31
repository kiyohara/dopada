"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,seeds,load,read,run,key,tap,delay})=>{
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const motion=()=>read('$("#kiiboMap .kiiboArt").dataset.motion');
  const line=()=>read('$("#kiiboTip").innerText');
  const saved=()=>read('JSON.stringify(localStorage)');
  const mouse=(type,x,y)=>send("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1,buttons:type==="mouseReleased"?0:1});
  const center=()=>read('(()=>{const r=$("#kiiboMap").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
  function checkTip(){
    const tip=$("#kiiboTip"), r=tip.getBoundingClientRect(), area=$("#map").getBoundingClientRect();
    if(!tip.innerText || !r.width || r.left<area.left || r.right>area.right || r.top<$("#altitudeRail").getBoundingClientRect().top || r.bottom>area.bottom)
      throw Error("吹き出しの範囲 "+innerWidth);
    for(const node of $$(".island .label,.hzGate b,#altitudeRail,#mapSurface > button:not([hidden])")){
      const b=node.getBoundingClientRect();
      if(b.left<r.right && b.right>r.left && b.top<r.bottom && b.bottom>r.top)
        throw Error("吹き出しと重複 "+node.outerHTML.slice(0,65));
    }
    if(!$("#kiiboTap").ariaLabel || $("button button") || $("dialog[open]")) throw Error("島と操作を分ける");
  }
  seeds.splice(0,seeds.length,{name:"Test",records:{}});
  await size(1194,834);
  await load(true);
  await delay(480);
  const start=await saved(), {x,y}=await center();
  await mouse("mousePressed",x,y);
  await mouse("mouseMoved",x+14,y);
  await mouse("mouseReleased",x+14,y);
  assert.equal(await line(),"");
  assert.equal(await read('$("#kiiboTap").classList.contains("reply")'),false);
  await mouse("mousePressed",x,y);
  await mouse("mouseReleased",x,y);
  await run(checkTip);
  assert.equal(await motion(),"cheer");
  await tap("#kiiboTap");
  assert.equal(await motion(),"spin");
  assert.equal(await line(),"");
  await run(()=>$("#kiiboTap").focus());
  await key("Enter",true);
  await run(checkTip);
  assert.equal(await motion(),"hello");
  await delay(2300);
  assert.equal(await line(),"");
  assert.equal(await motion(),"idle");
  assert.equal(await saved(),start);
  await tap(".island");
  await run(ui=>{
    if(!difficulty.open) throw Error("島の選択");
    ui.click("#modes button");
    for(let i=0;i<24;i++) answer(round.sequence[round.count]);
    ui.click("#routes button");
    $("#kiiboTap").click();
    if(!$("#kiiboTap").hidden || !$(".ascentBeacon #kiiboMap") || $("#kiiboTip").textContent) throw Error("飛行中");
    ui.click("#skipTrip");
  });
  await key("Escape");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await key("ArrowRight");
  assert.equal(await read("id()"),"0-2");
  const before=await saved();
  for(const [width,height] of [[320,568],[834,1194],[568,320],[1194,834]]) {
    await size(width,height);
    await delay(120);
    await tap("#kiiboTap");
    if(!await line()) await tap("#kiiboTap");
    await run(checkTip);
    if(width===320) assert.equal(await line(),"画面を見たまま打つ");
    assert.ok(await read('!$("#kiiboMap").getAnimations({subtree:true}).length && !$("#kiiboTap").getAnimations({subtree:true}).length'));
    assert.equal(await saved(),before);
  }
  const p=await center();
  const touch=(type,dy)=>send("Input.dispatchTouchEvent",{type,touchPoints:dy==null?[]:[{x:p.x,y:p.y+dy}]});
  await touch("touchStart",0);
  for(const dy of [-20,-60,-95]) await touch("touchMove",dy);
  await touch("touchEnd");
  await delay(150);
  assert.ok(await read('$("#map").scrollTop>0 && !$("#kiiboTip").textContent && !$("dialog[open]")'));
  console.log("地図のキーボ・クリックとタップ・連打・矢印とEnter・自動消去・ドラッグ・飛行と復帰・低減・保存不変 OK");
});
