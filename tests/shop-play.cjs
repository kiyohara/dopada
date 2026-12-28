"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,run,read,load,key,tap,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test0",records:{}},{name:"Test1",records:{}});
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await load(true,{mute:false});
  const offered=()=>read('$("#wallet").dataset.offer==="true"');
  assert.equal(await offered(),false);
  await run(ui=>{
    ui.play("#start","0-0",1);
    ui.click("#return");
  });
  assert.equal(await offered(),true);
  await tap("#wallet");
  assert.equal(await offered(),false);
  await run(()=>{
    window.notes=[];
    window.dopadaSound=(type,data)=>{ if(type==="preview") notes.push(data.tone+(data.miss ? "-miss" : "")); };
    $("#shopSound").scrollIntoView({block:"center"});
  });
  await tap("#shopSound");
  const saved=await read("JSON.stringify(ui.data())");
  const cat="[data-preview=cat]";
  await read('$("[data-preview=cat]").scrollIntoView({block:"center"})');
  await tap(cat);
  await tap(cat);
  for(const [code,k] of [["KeyF","f"],["KeyF","f"],["Digit5","5"],["Slash","?"]]){
    for (const type of ["rawKeyDown","keyUp"]) await send("Input.dispatchKeyEvent",{type,code,key:k});
  }
  await run(()=>{
    for (const extra of [{metaKey:true},{ctrlKey:true},{altKey:true},{isComposing:true},{repeat:true}])
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"j",bubbles:true,...extra}));
  });
  assert.deepEqual(await read("notes"),Array(6).fill("cat"));
  await key("Backspace");
  assert.equal(await read("notes.at(-1)"),"cat-miss");
  await key("Escape");
  assert.equal(await read("JSON.stringify(ui.data())"),saved);
  await run(ui=>{
    ui.player(1);
    ui.player(0);
    const p=profiles[current];
    // 保存されなかった候補を捨て、次に成功した入金だけで案内する。
    p.dopa={balance:59,owned:[]};
    dopa.credit(p,1);
    dopa.sync(true);
    if ($("#wallet").dataset.offer==="true") throw Error("未保存");
    p.dopa=dopa.credit(p,1);
    p.dopa=dopa.credit(p,100);
    dopa.sync(true);
    if ($("#wallet").dataset.offer!=="true") throw Error("追加獲得");
    p.dopa=dopa.credit({dopa:{balance:0,owned:["pulse"]}},100);
    dopa.sync(true);
    if ($("#wallet").dataset.offer==="true") throw Error("購入後の再案内");
  });
  await load();
  assert.equal(await offered(),false);
  seeds[0].dopa={balance:0,owned:["cat"],tone:"cat"};
  await load(true);
  await run(ui=>{
    window.misses=[];
    window.dopadaSound=(type,data)=>{if(type==="miss") misses.push(data.tone);};
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    ui.press("v");
    for(let i=0;i<100;i++) ui.press(ui.nextKey());
    profiles[current].dopa.tone="classic";
    ui.click("#bossResult .watchReplay");
  });
  for(let n=0;n<40 && await read("misses.length<2");n++) await delay(50);
  assert.deepEqual(await read("misses"),["cat","cat"]);
  delete seeds[0].dopa;
  await load(true);
  await run(ui=>{
    window.notes=[];
    window.dopadaSound=(type,data)=>{
      if(["hit","miss","finish"].includes(type)) notes.push([type,data.combo,data.tone]);
    };
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    for(let i=0;i<100;i++){
      if(i===7) ui.press("v");
      ui.press(ui.nextKey());
    }
    const saved=ui.data().profiles[0].trainingReplay;
    if(replayLink.decode(replayLink.encode("training",saved)).data.outfit.tone!=="wood")
      throw Error("標準音の録画と共有");
    profiles[current].dopa=dopa.wallet({tone:"classic"});
    ui.click("#bossResult .watchReplay");
  });
  const expected=[];
  for(let n=1;n<=100;n++){
    if(n===8) expected.push(["miss",0,"wood"]);
    expected.push([n===100?"finish":"hit",n<=7?n:n-7,"wood"]);
  }
  for(let n=0;n<100 && await read("notes.length<202");n++) await delay(50);
  assert.deepEqual(await read("notes"),expected.concat(expected),"録画でも誤打の直後から最終打まで同じ音色とコンボ");
  console.log("初回の残高案内・タップと連打・試聴時の記録保護 OK");
});
