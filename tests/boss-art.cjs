// node tests/boss-art.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

function inspect(ui) {
  const el=s=>document.querySelector(s);
  const check=(ok,s)=>{ if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+s); };
  const rect=s=>el(s).getBoundingClientRect();
  const clear=(s,t)=>{
    const a=rect(s),b=rect(t);
    check(!(a.width && b.width && a.right>b.left && a.left<b.right && a.top<b.bottom && a.bottom>b.top),
      "重なり "+s+" / "+t);
  };
  function inside(s) {
    const b=rect(s);
    check(b.width && b.height && b.x>=-1 && b.y>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1,
      "画面内 "+s);
  }
  function dialog(s) {
    const d=el(s);
    check(d.open && d.scrollWidth<=d.clientWidth+1,"ダイアログ "+s);
    for(const b of d.querySelectorAll("button")) {
      if(!b.getClientRects().length) continue;
      const box=b.getBoundingClientRect();
      check(box.height>=43 && box.left>=rect(s).left && box.right<=rect(s).right,"操作範囲 "+b.id);
    }
  }
  function layout() {
    const n=Number(ui.text("#count"));
    check(!el("#bossHud") && +el("#progress").getAttribute("aria-valuenow")===n &&
      Number(ui.text("#remaining").slice(2,-1))===200-n,"巨影の残り打数");
    check(+el(".eclipseScene").style.getPropertyValue("--damage")===(Number(document.body.dataset.od)-1)/19,"OD段階と装甲");
    check(!el("#bossRest,#bossStep,#bossAct"),"旧操作");
    for(const s of ["#remaining","#board .bossStars","#target","#keyboard","#progress"]) inside(s);
    for(const s of ["#target","#finger","#message","#keyboard"]) clear("#remaining",s);
    for(const s of ["#compat","#drive","#keyboard"]) clear("#board .bossStars",s);
    check(getComputedStyle(el(".eclipseScene")).pointerEvents==="none","ボスにタップを取られない");
  }
  function stars(n) {
    check(document.querySelectorAll(".bossStars svg").length===5 &&
      document.querySelectorAll(".bossStars .found").length===n &&
      document.querySelectorAll(".bossPlate.broken").length===n,"奪還した星座 "+n);
  }
  function play(n) {
    for(let i=0;i<n;i++) ui.press(ui.nextKey());
  }
  const gate=el("#bossGate");
  gate.scrollIntoView({block:"center"});
  inside("#bossGate");
  clear("#bossGate",'[data-stage="extra-lower-all"]');
  clear("#bossGate","#altitudeRail");
  check(gate.querySelector("img").naturalWidth>0,"入口の絵");
  window.artCheck={check,dialog,layout,stars,play};
}

checkInChrome(async({send,run,tap,load,seeds,delay})=>{
  seeds[0].world=1;
  seeds[0].records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,3]));
  Object.assign(seeds[0].records,{"extra-lower":3,"extra-lower-all":3});
  for(const [width,height,low] of [[1194,834],[834,1194,"reduce"],[768,768],[568,320,"light"],[320,568,"reduce"]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:low==="reduce"?"reduce":"no-preference"}]});
    await load(true);
    await run(inspect);
    await tap("#bossGate");
    await run((ui,low)=>{
      const {check,dialog,layout,stars,play}=window.artCheck;
      dialog("#bossMenu");
      if(low==="light") document.querySelector("#quality").value="0";
      ui.click('#bossModes button[data-mode="always"]');
      layout();
      stars(0);
      ui.press(ui.nextKey()==="z"?"v":"z");
      stars(0);
      check(!document.querySelector(".eclipseScene").getAnimations({subtree:true}).length,"ミス時に星を戻さない");
      play(23);
      layout();
      stars(0);
      const scene=document.querySelector(".eclipseScene");
      check(!scene.hidden && getComputedStyle(scene).display!=="none","戦闘中の巨影");
      check(scene.getAnimations({subtree:true}).length===(low?0:2),"左右の打鍵反応・低減");
      play(1);
      stars(1);
      play(16);
      layout();
      check(!document.querySelector("dialog[open]"),"40打で自動停止");
      ui.click("#back");
      dialog("#bossBreak");
      stars(1);
      check(scene.hidden && !scene.getAnimations({subtree:true}).length,"中断時の停止");
      ui.click("#bossResume");
      layout();
      stars(1);
      for(let n=2;n<=5;n++) {
        play([0,0,24,40,40,56][n]);
        stars(n);
        if(n<5) {
          layout();
          if(!low) check(scene.querySelectorAll(".broken")[n-1].getAnimations().length===1,"鎧の破片");
        }
      }
      dialog("#bossResult");
      check(scene.hidden && document.querySelector("#bossResult .bossStars"),"全星座の帰還");
    },low);
    await delay(60);
    await run(ui=>{
      ui.click("#bossReturn");
      if(document.querySelector(".eclipseScene").checkVisibility() ||
         document.querySelector(".bossStars").checkVisibility()) throw Error("地図に演出が残留");
    });
    console.log(width+"×"+height+" 入口・200打・中断・星座・帰還 OK");
  }
});
