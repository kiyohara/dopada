// node tests/battle-motion.cjs [Chrome実行ファイル]  200打の連続性と、速打ち時の表示・音・光を照合する。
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
  const steps=[0,8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144];
  function verify(n) {
    const od=steps.filter(t=>n>=t).length;
    const beat=n, won=[24,64,104,144,200].filter(t=>n>=t).length;
    const arrival=({8:"crown",56:"whale",104:"manta",136:"lion"})[n] || "";
    const level=[0,24,64,104,144].filter(v=>n>=v).length;
    const type=n===200?"finish":n?"hit":"start";
    const check=(ok,label)=>{if(!ok) throw Error(label+" "+n);};
    for(const [name,log] of Object.entries(events)) {
      const cue=log.at(-1);
      const leaving=name==="dopadaSound";
      if(leaving) check(log[0]?.type==="mapLeave","地図音の終了");
      check(log.length===n+1+Number(leaving) && cue.type===type && cue.count===n &&
        cue.combo===n && cue.stars===60,name+" の同期");
      if(name!=="bossArt") check(cue.boss===true && cue.total===200 &&
        cue.arrival===arrival && cue.drive===n && cue.beat===beat && cue.level===level && cue.od.level===od &&
        cue.od.intensity===(od-1)/19 && cue.od.mirrors===[104,116,128,136,144].filter(t=>n>=t).length &&
        cue.od.fireworks===(n>=144 ? 3 : 0) && cue.up===(n>0 && steps.includes(n)),name+" の通算強度");
    }
    const charge=od===20 ? 8 : n-steps[od-1], span=od===20 ? 8 : steps[od]-steps[od-1];
    check(ui.text("#lv")==="Lv."+od+(od===20?"MAX":"") && ui.text("#combo")===n+"COMBO" &&
      el("#gauge").ariaValueNow===String(charge) && +el("#gauge").ariaValueMax===span && +document.body.dataset.od===od &&
      +document.body.dataset.lv===level && (n===0 || n===200 || +el("#resonance").dataset.level===level),"通算進捗");
    check(document.querySelectorAll(".bossStars .found").length===won &&
      document.querySelectorAll(".bossPlate.broken").length===won,"星座と装甲");
    if(n>=144 && n<200) check(el("#gauge i").offsetWidth===el("#gauge").clientWidth,"最高潮で満タン");
    if(n===200) {
      check(el("#bossResult:modal .bossStars") && el(".eclipseScene").hidden,"200打完走");
    } else {
      check(!el(".eclipseScene").hidden && !el("#remaining").hidden &&
        el("#target .current").checkVisibility() && el("#keyboard .active"),"次の入力");
    }
  }
  window.verifyBeat=verify;
  window.verifyRest=()=>{
    ui.click("#bossGate");
    ui.click('#bossModes button[data-mode="always"]');
    for(let act=1;act<=4;act++) {
      const end=act*40;
      while(+ui.text("#count")<end) {
        const before=+ui.text("#count");
        ui.press(ui.nextKey());
        if(+ui.text("#count")!==before+1) throw Error("通算進行 "+before);
      }
      if(el("dialog[open]")) throw Error("不要な停止 "+end);
      ui.click("#back");
      if(!el("#bossBreak").open) throw Error("中断 "+end);
      ui.click("#bossResume");
      ui.press(ui.nextKey()==="v"?"z":"v");
      ui.press(ui.nextKey());
      for(const log of [events.dopadaSound,events.dopadaLight]) {
        const last=log.slice(-5);
        if(last.map(e=>e.type).join()!=="hit,pause,resume,miss,hit" ||
          last.some((e,i)=>e.drive!==end+Number(i===4) || e.level!==act+1 || e.up!==(i===0 && steps.includes(end))) ||
          last[3].combo!==0 || last[4].combo!==1 || last[4].beat!==end+1)
          throw Error("中断・誤打前後の強度 "+act);
      }
      if(+document.body.dataset.lv!==act+1 || +el("#resonance").dataset.level!==act+1 ||
        +el("#gauge").ariaValueNow!==[1,1,5,8][act-1]) throw Error("再開後の表示 "+act);
    }
  };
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
        if(document.querySelector("#bossRest,#bossAct,#bossStep") ||
           Number(ui.text("#remaining").slice(2,-1))!==200-(act+1)*40) throw Error("境界の残り打数 "+act);
        const selectors=["#target .current","#finger","#keyboard .active","#remaining"];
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
    verifyRest();
  });
  console.log("タップ・長押し・連続戦の演出同期・通算コンボ・縦横・視差低減と終了 OK");
});
