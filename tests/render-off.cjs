// node tests/render-off.cjs [Chrome実行ファイル]　NO_GL=1 で非対応環境も検査。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const gl=!process.env.NO_GL;

checkInChrome(async({read,send,run,delay,load,seeds})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds[0].records=Object.fromEntries(ids.map(id=>[id,3]));
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const wait=async expr=>{
    for(let n=0;n<120;n++) {
      if(await read(expr)) return;
      await delay(50);
    }
    throw Error("待機 "+expr);
  };
  // プレイヤー読込直後、原版の生成予約が走る前にオフにする。
  const {identifier}=await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    window.contexts=[];
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args) {
      if(type.startsWith("webgl")) contexts.push(this.id);
      return get.call(this,type,...args);
    };
    window.qualityChoice=value=>{
      const select=document.querySelector("#quality");
      select.value=value;
      if(select.value!==value) throw Error("画質 "+value);
      select.dispatchEvent(new Event("change",{bubbles:true}));
    };
    document.addEventListener("DOMContentLoaded",()=>qualityChoice("off"));
  `});
  await size(1194,834);
  await load(true);
  await send("Page.removeScriptToEvaluateOnNewDocument",{identifier});
  const choose=q=>run((ui,q)=>qualityChoice(q),q);
  const start=()=>run(ui=>{
    showMap(0);choose(0,0);startStage(false,"always");
    for(let i=0;i<12;i++) ui.press(ui.nextKey());
  });
  const state=()=>read('[round.count,round.mistakes,round.partner,round.od.level,$("#target").textContent,starCount()]');
  const inspect=async flat=>{
    assert.equal(await read('$("#show3d").hidden'),flat,"背景");
    assert.equal(await read('$("#glass").hidden'),flat,"ガラスの手");
    assert.equal(await read('!$("#compat").hidden && !!$("#movingFinger")?.getAttribute("d")'),flat,"平面の指");
    if(flat) assert(await read('!document.body.matches(".swoop,.whale3d,.lion3d,.manta3d,.lightFX") && $("#"+round.partner+"Sky").checkVisibility()'),"平面の仲間");
  };
  await start();
  await inspect(true);
  await read('$("#back").click();openCollection()');
  await run(()=>{
    const cards=$$("#showcase .companion.available canvas");
    if(cards.length!==4 || !cards.every(c=>c.classList.contains(c.dataset.effect+"Still"))) throw Error("カード");
    $("#theater").click();
    for(const id of ["all","whale","lion","manta","crown","dragon"]) {
      $("#"+id+"Watch").click();
      const dialog=$("#"+(id==="all"?"crew":id)+"Still");
      if(!dialog.open || $("#cinema").open) throw Error("静止画 "+id);
      dialog.close();
    }
    $("#showPicker").close();
    $("#collection").close();
  });
  assert.deepEqual(await read("contexts"),[]);
  await start();
  const same=await state();
  assert.equal(same[0],12);
  for(const q of ["1","off","0","off","auto","2","off"]) {
    await run((ui,q)=>{
      $("#help").click();
      $('[aria-controls="guideSettings"]').click();
      qualityChoice(q);
      guide.close();
    },q);
    await wait("round.since!=null");
    await inspect(!gl||q==="off");
    assert.deepEqual(await state(),same);
    assert.equal(await read("skyShow.light"),q==="0");
  }
  await size(375,667);
  await run(()=>{
    $("#help").click();
    $('[aria-controls="guideSettings"]').click();
    const box=$("#quality").getBoundingClientRect();
    if(box.left<0 || box.right>innerWidth || !box.width) throw Error("狭幅の画質設定");
    $("#guideDev").open=true;
    $("#openLab").click();
    $("#openStress").click();
  });
  await wait(gl?'!$("#testSingle").disabled && $("#testCount").textContent.length>0':'$("#testMessage").textContent.includes("WebGL")');
  assert(await read('contexts.includes("handGrid")'));
  await read('$("#stress").close();$("#perf").close();guide.close()');
  await wait("round.since!=null");
  await inspect(true);
  await size(834,1194);
  await read('$("#back").click()');
  if(gl) {
    await choose("1");
    await read("skyPreload(starCount())");
    await read('openCollection();$("#theater").click();$("#whaleWatch").click()');
    await wait('$("#cinema").open && !$("#show3d").hidden');
    await read('$("#cinema").close()');
    await wait('$("#show3d").hidden');
    await read('$("#allWatch").click()');
    await wait('$("#cinema").open && !$("#show3d").hidden');
    await read('$("#cinema").close();$("#showPicker").close();$("#collection").close()');
    await choose("off");
  }
  await run(ui=>{
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
    ui.click("#bossModes button[data-mode=none]");
    let now=performance.now();
    performance.now=()=>now;
    try {
      for(let i=0;i<200;i++) {
        now+=20;
        ui.press(ui.nextKey());
        if(i===150 && (!$("#show3d").hidden || !$("#glass").hidden || !$("#compat").hidden)) throw Error("ボス・ヒントなし");
      }
    } finally { delete performance.now; }
    ui.click("#bossResult .watchReplay");
  });
  await wait("round.playback && round.count>=10 && !round.finished");
  await inspect(true);
  await read('$("#stopReplay").click()');
  await load();
  assert.equal(await read('$("#quality").value'),"auto");
  assert.equal(await read("starCount()"),same[5]);
  console.log("画質オフ・手・仲間・個別・集合・切替・計測・ボス・録画・再読込 OK",gl?"WebGL":"非対応");
},gl);
