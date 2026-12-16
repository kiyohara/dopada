// node tests/battle-motion.cjs [Chrome実行ファイル]  五幕の切替と、速打ち時の表示・音・光を照合する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function observe(ui) {
  const events={};
  for(const name of ["dopadaSound","dopadaLight","bossArt"]) {
    const original=window[name], log=events[name]=[];
    if(typeof original!=="function") throw Error("未接続 "+name);
    window[name]=(type,data)=>{
      log.push({type,...data});
      return original(type,data);
    };
  }
  const el=s=>document.querySelector(s);
  function verify(n) {
    const beat=n?(n-1)%40+1:0, won=Math.floor(n/40);
    const level=[0,3,7,12,17].filter(v=>beat>=v).length;
    const type=n===200?"finish":n?"hit":"start";
    const check=(ok,label)=>{if(!ok) throw Error(label+" "+n);};
    for(const [name,log] of Object.entries(events)) {
      const cue=log.at(-1);
      check(log.length===n+1 && cue.type===type && cue.count===n &&
        cue.combo===n && cue.stars===60,name+" の同期");
      if(name!=="bossArt") check(cue.boss===true && cue.total===200 &&
        cue.drive===beat && cue.level===level,name+" の幕内強度");
    }
    check(ui.text("#lv")==="Lv."+n+(n===200?"MAX":"") && ui.text("#combo")===n+"COMBO" &&
      el("#gauge").ariaValueNow===String(n) && el("#gauge").ariaValueMax==="200","通算進捗");
    check(document.querySelectorAll(".bossStars .found").length===won &&
      document.querySelectorAll(".bossPlate.broken").length===won,"星座と装甲");
    if(n===200) {
      check(el("#bossResult:modal .bossStars") && el(".eclipseScene").hidden,"最終幕の終わり");
    } else {
      check(!el(".eclipseScene").hidden && !el("#bossHud").hidden &&
        el("#target .current").checkVisibility() && el("#keyboard .active"),"次の入力");
    }
  }
  window.verifyBeat=verify;
}
checkInChrome(async ({send,seeds,load,run,delay,tap,read,key})=>{
  const resize=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(150);
  };
  seeds.splice(0,seeds.length,{name:"Test0",records:records(20),world:1});
  await resize(1194,834);
  await load(true);
  await run(()=>document.querySelector("#bossGate").scrollIntoView({block:"center",behavior:"instant"}));
  await delay(200);
  await tap("#bossGate");
  await delay(300);
  await run(observe);
  await tap('#bossModes button[data-mode="always"]');
  await delay(200);
  await run(()=>verifyBeat(0));
  const first=await read("ui.nextKey()");
  await key(first,true);
  await run(()=>verifyBeat(1));
  for(const [act,[width,height]] of [[1194,834],[834,1194],[390,844],[1024,768],[1194,834]].entries()) {
    if(act===3) await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await resize(width,height);
    await run((ui,act)=>{
      for(let i=act===0?2:1;i<=40;i++) {
        ui.press(ui.nextKey());
        verifyBeat(40*act+i);
      }
    },act);
    if(act<4) {
      assert.equal(await read('!!document.querySelector("dialog[open]")'),false);
      await run((ui,act)=>{
        const rest=document.querySelector("#bossRest");
        if(rest.hidden!==(act===3) || !ui.text("#bossAct").includes("第"+(act+2)+"幕") ||
          ui.text("#bossStep")!=="0/40" ||
          document.querySelector("#bossHud").style.getPropertyValue("--beat")!=="0%") throw Error("次の幕と休憩予約 "+act);
        const selectors=["#target .current","#finger","#keyboard .active","#bossAct"];
        if(!rest.hidden) selectors.push("#bossRest");
        for(const s of selectors) {
          const b=document.querySelector(s), r=b.getBoundingClientRect();
          if(!b.checkVisibility() || r.left<0 || r.top<0 || r.bottom>innerHeight || r.right>innerWidth)
            throw Error("表示範囲 "+s);
        }
      },act);
    }
  }
  await delay(350);
  await tap("#bossReturn");
  await delay(200);
  await run(ui=>{
    ui.map(60);
    if(document.querySelector("body.bossBattle,.eclipseScene:not([hidden]),.bossStars:not([hidden])"))
      throw Error("地図への演出残留");
  });
  console.log("タップ・長押し・五幕の演出同期・通算コンボ・縦横・視差低減と終了 OK");
});
