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
    if(ui.detailText("#resultDopa")!=="70（+70）" || ui.data().profiles[0].dopa.balance!==70) throw Error("通常報酬");
    ui.press("a");
    if(ui.data().profiles[0].dopa.balance!==70) throw Error("二重加算");
    ui.click("#return");
    ui.click("#wallet");
    if(!document.querySelector('[data-item="bolt"]').disabled) throw Error("残高不足");
    ui.click('[data-try="bolt"]');
    if(!document.querySelector('.itemReveal[data-skin="bolt"]:not(.acquired)') ||
       ui.data().profiles[0].dopa.balance!==70 || document.body.dataset.keyboard!=="default") throw Error("無料試用");
    ui.click(".tryBack");
    const set=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("quota");};
      ui.click('[data-item="aurora"]');ui.focus("#purchase .slate");ui.click("#purchaseConfirm");
      if(document.querySelector(".itemReveal")) throw Error("未保存の取得表示");
      if(profiles[0].dopa.balance!==70 || document.body.dataset.keyboard!=="default") throw Error("保存失敗");
    } finally { Storage.prototype.setItem=set; }
    ui.click('[data-item="aurora"]');ui.focus("#purchase .slate");ui.click("#purchaseConfirm");
    if(!document.querySelector('.itemReveal.acquired[data-skin="aurora"]')) throw Error("購入の通知");
    for(const id of ["default","aurora"]) ui.click('#customize .keyboard [data-item="'+id+'"]');
    if(document.querySelector(".itemReveal.acquired")) throw Error("再装備の通知");
    if(ui.data().profiles[0].dopa.balance!==10 || document.body.dataset.keyboard!=="aurora") throw Error("再装備");
  });
  await key("Escape");
  await run(ui=>{
    ui.player(1);
    if(document.body.dataset.keyboard!=="default" || ui.data().profiles[1].dopa) throw Error("別プレイヤー");
    ui.player(0);
    for(let n=0;n<2;n++) {
      ui.play("#start","0-0",3);
      if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
      ui.click("#return");
    }
    ui.click("#wallet");ui.click('[data-item="sun"]');ui.click("#purchaseConfirm");
  });
  await load();
  await run(ui=>{
    const wallet=ui.data().profiles[0].dopa;
    if(wallet.balance!==64 || wallet.owned.length!==2 || document.body.dataset.partner!=="sun" ||
      document.body.dataset.keyboard!=="aurora") throw Error("再挑戦と再起動 "+wallet.balance);
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");
    if(ui.data().profiles[0].dopa || document.body.dataset.partner!=="default" ||
      ui.data().profiles[1].records["0-0"]!==3) throw Error("個別消去");
  });
  seeds[0]={name:"Test0",records:{},dopa:{balance:270,owned:[]}};
  await load(true,{mute:false});
  await run(ui=>{
    const check=(ok,label)=>{if(!ok)throw Error(label);};
    const audio=window.dopadaSound;
    window.sounds=[];
    window.dopadaSound=(type,data)=>{sounds.push({type,...data});audio(type,data);};
    ui.click("#wallet");
    const before=JSON.stringify(ui.data());
    ui.click("[data-preview=pulse]");
    check(!sounds.length,"初回OFF");
    ui.click("#shopSound");
    const ids=["wood","mechanical","classic","pulse","blade","cat"];
    for(const id of ids) ui.click("[data-preview="+id+"]");
    check(sounds.filter(e=>e.type==="preview").map(e=>e.tone).join()===ids.join() &&
      JSON.stringify(ui.data())===before && dopa.tone()==="wood","全種の無料試聴");
    const set=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("quota");};
      ui.click("[data-item=blade]");ui.click("#purchaseConfirm");
      check(dopa.tone()==="wood" && profiles[0].dopa.balance===270,"購入保存失敗");
    } finally {Storage.prototype.setItem=set;}
    for(const [id,left] of [["classic",270],["pulse",210],["blade",90],["cat",0],["mechanical",0],["wood",0],["pulse",0]]) {
      ui.click("[data-item="+id+"]");
      if(document.querySelector("#purchase[open]")) ui.click("#purchaseConfirm");
      check(dopa.tone()===id && ui.data().profiles[0].dopa.balance===left,"音色と残高 "+id);
    }
  });
  await load(false,{mute:false});
  await run(ui=>{
    if(dopa.tone()!=="pulse") throw Error("選択音の復元");
    ui.player(1);
    if(dopa.tone()!=="wood" || ui.data().profiles[1].dopa) throw Error("音色の混入");
    ui.player(0);
    const tones=[], audio=window.dopadaSound;
    window.dopadaSound=(type,data)=>{if(["hit","finish"].includes(type)) tones.push(data); audio(type,data);};
    ui.play("#start","0-0",1);
    // 1打目のあとで誤打。次の正解を1として最終打まで数える。
    if(tones.length!==24 || tones.some((t,i)=>t.tone!=="pulse" || t.combo!==(i||1)))
      throw Error("最終打を含めた音とコンボの適用");
  });
  console.log("打鍵音6種の試聴・購入・再選択・復元・プレイヤー分離 OK");
  seeds[0]={name:"Test0",records:{},dopa:{balance:61680,owned:["aurora"],keyboard:"aurora"}};
  await load(true);
  await run(ui=>{
    ui.click("#wallet");
    const before=JSON.stringify(ui.data());
    ui.click("[data-try=quasar]");
    if(!document.querySelector(".itemReveal .kiiboArt") || JSON.stringify(ui.data())!==before) throw Error("セット試用");
    ui.click(".tryBack");
    for(const id of ["frost","plasma","nebula","ember","prism","orbit","quasar"]) {ui.click("[data-item="+id+"]");ui.click("#purchaseConfirm");}
    const wallet=ui.data().profiles[0].dopa;
    if(wallet.balance!==0 || wallet.owned.length!==8 || wallet.keyboard!=="quasar" || wallet.partner!=="quasar")
      throw Error("価格とセットの同時購入");
    ui.click("[data-item=aurora]");
  });
  await load(false);
  await run(ui=>{
    const body=document.body.dataset;
    if(body.keyboard!=="aurora" || body.partner!=="quasar") throw Error("セットの片方だけ変更");
    ui.click("#wallet");ui.click("[data-item=quasar]");
    if(body.keyboard!=="quasar" || body.partner!=="quasar" || document.querySelector(".acquired") ||
       ui.data().profiles[0].dopa.balance!==0) throw Error("セット再装備");
    if(dopa.wallet({keyboard:"quasar",owned:[]}).keyboard!=="default") throw Error("未購入の装備");
  });
  console.log("ドパの配分・保存失敗・再装備・再挑戦・プレイヤー分離と初期化 OK");
});
