// 画面を通して、最初の操作と購入の保存成功にだけ鳴ることを検査する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
checkInChrome(async({send,seeds,load,key,read,run,tap,delay})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    window.started=[];window.live=new Set();window.loops=[];
    const proto=AudioBufferSourceNode.prototype,{start,disconnect}=proto;
    proto.start=function(...args){
      start.apply(this,args);
      started.push(this.buffer);live.add(this);
      if(this.loop) loops.push(this);
      this.addEventListener("ended",()=>live.delete(this),{once:true});
    };
    proto.disconnect=function(...args){live.delete(this);disconnect.apply(this,args)};
    window.countSound=name=>{
      const ctx=new OfflineAudioContext(2,1,24000);
      const b=dopadaScore.get(ctx,name);
      if(!b.getChannelData(0).some(x=>Math.abs(x)>.01)) throw Error("無音 "+name);
      return started.filter(v=>v===b).length;
    };
  `});
  seeds.splice(0,seeds.length,{name:"星",records:{"0-0":3},dopa:{balance:2000,owned:[]}});
  async function title(enabled){
    await read("localStorage.setItem(soundKey,'"+enabled+"')");
    await load(true,{mute:false,opening:true});
    assert.ok(await read("document.querySelector('#opening').open && started.length===0"));
  }
  async function waitForMapMusic() {
    for (let n=0;n<100 && !await read("loops.length");n++) await delay(25);
  }
  async function mapOnly(intros) {
    await waitForMapMusic();
    assert.deepEqual(await read(`[!!$("#opening"),document.activeElement.id,countSound("opening"),
      loops.length,live.size,live.has(loops[0])]`),[false,"start",intros,1,1,true]);
  }
  await title(false);await tap("#openingLogo");await key("f",true);
  assert.ok(await read('$("#opening").open && !started.length && $("#sound").ariaPressed==="false"'));
  await key("Enter");
  assert.equal(await read("started.length"),0);
  await tap("#sound");await delay(400);
  assert.equal(await read("countSound('opening')"),0,"退場後の持ち越し");
  await title(true);await tap("#sound");await delay(400);
  assert.equal(await read("started.length"),0,"音OFFの操作で復帰");
  await title(false);await tap("#sound");await delay(400);
  assert.equal(await read("countSound('opening')"),1);
  await tap("#sound");await delay(400);
  assert.equal(await read("live.size"),0);
  // 合図の再生中に進む。先に始まっていた地図曲のノードだけを残す。
  await title(true);await tap("#openingLogo");
  assert.ok(await read('$("#opening").open && countSound("opening")===1'));
  await tap(".launchTag");await key("f",true);
  await waitForMapMusic();
  assert.ok(await read(`$("#opening").open && document.activeElement.id==="openingStart" &&
    countSound("opening")===1 && live.size===2 && live.has(loops[0])`));
  await tap("#openingStart");await mapOnly(1);
  await title(true);await key("f",true);
  assert.ok(await read('$("#opening").open && countSound("opening")===1'));
  await key("Escape");await mapOnly(1);
  for (const close of ["Enter"," ","Escape","tap"]) {
    await title(true);
    if (close==="tap") await tap("#openingStart");
    else await key(close,true);
    await mapOnly(0);
  }
  await run(ui=>{
    const check=(n,msg)=>{if(countSound("purchase")!==n) throw Error(msg);};
    ui.click("#wallet");
    ui.click("[data-try=bolt]");ui.click(".tryBack");
    ui.click("[data-item=aurora]");ui.click("#purchase .slate");
    check(0,"無料試着・取消");
    const before=JSON.stringify(ui.data());
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error("保存失敗")};
    try{ui.click("[data-item=aurora]");ui.click("#purchaseConfirm");}
    finally{Storage.prototype.setItem=save;}
    if(before!==JSON.stringify(ui.data())) throw Error("保存失敗時の消費");
    check(0,"保存失敗");
    ui.click("[data-item=aurora]");ui.click("#purchaseConfirm");
    check(1,"決済成功");
    ui.click(".keyboard [data-item=default]");ui.click("[data-item=aurora]");
    check(1,"再装備");
    ui.click("#shopSound");
    ui.click("[data-item=pulse]");ui.click("#purchaseConfirm");
    check(1,"消音中");
    if(ui.data().profiles[0].dopa.balance!==1880) throw Error("残高");
  });
  console.log("音の初回復帰・消音・無料試着・取消・決済と保存失敗・再装備 OK");
});
