"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({load,seeds,run,read,key,delay,send})=>{
  seeds.splice(0,seeds.length,{name:"Test0",records:{"0-0":3},lastIsland:"0-0",dopa:{balance:100,owned:[]}});
  for(const boss of [false,true]) {
    await load(true);
    await run((ui,boss)=>{
      if(boss) {ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");}
      else {ui.click("#start");ui.click("#modes button");}
    },boss);
    await key("Tab");
    await key(" ",true);
    assert.ok(await read('!document.querySelector("dialog[open]") && !round.reason && !round.mistakes && round.since!=null'),"Tab"+boss);
    await run(ui=>{for(let i=0;i<100 && !round.finished;i++) ui.press(ui.nextKey());});
    const result=boss?"#bossResult":"#finish";
    await delay(155);
    for(const k of [" ","Escape","Enter"]) await key(k);
    assert.ok(await read('document.querySelector("'+result+'").open'),result);
    await delay(350);
    if(boss) await key("ArrowRight");
    else {
      // 自己最高がマスターの再訪は次の島が初期選択。今回の再挑戦を選び直す。
      await run(ui=>ui.focus("#routes button"));
      await key("ArrowLeft");
      await run(ui=>ui.focus("#repeatIsland"));
    }
    await key("Enter");
    if(boss) assert.ok(await read('$("#bossMenu").open'),"模擬戦の選択");
    else assert.ok(await read('!$("dialog[open]") && !$("#run").hidden && round.hint==="always" && round.count===0'),"通常島の即再挑戦");
  }
  for(const [width,height] of [[320,568],[1194,834]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(ui=>{ui.click("#wallet");ui.click("[data-item=aurora]");ui.focus("#purchase .slate");});
    assert.ok(await read('$("#purchase").scrollWidth<=$("#purchase").clientWidth && $("#purchaseConfirm").getBoundingClientRect().bottom<=innerHeight'),"購入位置"+width);
    await key("Enter",true);
    assert.ok(await read('!$("#purchase") && profiles[0].dopa.balance===100'),"キャンセル"+width);
    await run(ui=>ui.click("[data-item=aurora]"));
    await key("ArrowRight");await key("Enter",true);
    assert.equal(await read("profiles[0].dopa.balance"),40);
  }
  // スクロール位置によって商品と確認ボタンが同じ座標に並ぶ。
  seeds[0].dopa.balance=300;
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:650,deviceScaleFactor:1,mobile:true});
  await load(true);
  const point=await run(ui=>{
    ui.click("#wallet");
    const item=$("[data-item=lilac]");
    item.click();
    const buy=$("#purchaseConfirm").getBoundingClientRect();
    $("#purchase .slate").click();
    const y=buy.top+buy.height/2;
    $("#customize").scrollTop+=item.getBoundingClientRect().top+item.offsetHeight/2-y;
    const box=item.getBoundingClientRect();
    const x=(Math.max(buy.left,box.left)+Math.min(buy.right,box.right))/2;
    if(!item.contains(document.elementFromPoint(x,y))) throw Error("商品へのタップ位置");
    return {x,y};
  });
  const touch=async()=>{
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  };
  await touch();
  assert.ok(await run((ui,{x,y})=>$("#purchaseConfirm")?.contains(document.elementFromPoint(x,y)),point),"確認ボタンとの重なり");
  await touch();
  assert.ok(await read('$("#purchase")?.open && profiles[0].dopa.balance===300'),"連打で購入しない");
  await delay(500);
  await touch();
  assert.equal(await run(ui=>ui.data().profiles[0].dopa.balance),100,"明示的な購入は一度だけ");
  console.log("結果の連打・Tab直後の空白・再挑戦・購入確認と取り消し OK");
});
