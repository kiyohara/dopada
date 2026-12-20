"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,run,load,key})=>{
  seeds.splice(0,seeds.length,{name:"Test0",records:{}},{name:"Test1",records:{"0-0":3}});
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await load(true);
  const sample=await run(()=>{
    const r={finished:true,sequence:Array(24),count:24,bestCombo:24,mistakes:0};
    return [{},{bestCombo:12},{mistakes:6},{playback:{}},{trial:true},{count:23}].map(v=>dopa.reward({...r,...v}));
  });
  assert.deepEqual(sample,[72,60,67,0,0,0]);
  await run(ui=>{
    ui.play("#start","0-0",1);
    if(ui.text(".dopaEarn")!=="+70ドパ") throw Error("通常報酬");
    ui.press("a");
    if(ui.data().profiles[0].dopa.balance!==70) throw Error("二重加算");
    ui.click("#return");
    ui.click("#prizes");
    ui.click("#shop");
    if(!document.querySelector('[data-item="bolt"]').disabled) throw Error("残高不足");
    const set=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("quota");};
      ui.click('[data-item="aurora"]');
      if(profiles[0].dopa.balance!==70 || document.body.dataset.keyboard!=="default") throw Error("保存失敗");
    } finally { Storage.prototype.setItem=set; }
    for(const id of ["aurora","default","aurora"]) ui.click('#customize .keyboard [data-item="'+id+'"]');
    if(ui.data().profiles[0].dopa.balance!==10 || document.body.dataset.keyboard!=="aurora") throw Error("再装備");
  });
  await key("Escape"); await key("Escape");
  await run(ui=>{
    ui.player(1);
    if(document.body.dataset.keyboard!=="default" || ui.data().profiles[1].dopa) throw Error("別プレイヤー");
    ui.player(0);
    for(let n=0;n<2;n++) {
      ui.play("#start","0-0",3);
      if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
      ui.click("#return");
    }
    ui.click("#prizes");ui.click("#shop");ui.click('[data-item="sun"]');
  });
  await load();
  await run(ui=>{
    const wallet=ui.data().profiles[0].dopa;
    if(wallet.balance!==64 || wallet.owned.length!==2 || document.body.dataset.partner!=="sun" ||
      document.body.dataset.keyboard!=="aurora") throw Error("再挑戦と再起動 "+wallet.balance);
    ui.click("#player");ui.click("#resetPlayer");ui.click("#resetConfirm");
    if(ui.data().profiles[0].dopa || document.body.dataset.partner!=="default" ||
      ui.data().profiles[1].records["0-0"]!==3) throw Error("個別消去");
  });
  console.log("ドパの配分・保存失敗・再装備・再挑戦・プレイヤー分離と初期化 OK");
});
