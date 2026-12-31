// node tests/story-impact.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

function play(ui,mode) {
  const check=(ok,msg)=>{if(!ok) throw Error(mode+" "+msg);};
  const face=document.querySelector(".eclipseFace");
  const shake=()=>face.getAnimations()[0];
  const broken=()=>face.querySelectorAll(".bossPlate.broken").length;
  const press=()=>ui.press(round.spell.view().next.toLowerCase());
  const advance=n=>{for(let i=0;i<500 && round.count<n;i++) press();};
  const fixed=()=>["#romajiReading","#target","#recallHint","#keyboard","#finger","#motion",".bossStars"].map(s=>{
    const {x,y}=document.querySelector(s).getBoundingClientRect();
    return x+","+y;
  }).join();
  const quality=document.querySelector("#quality");
  quality.value=mode==="light"?"0":"off";
  quality.dispatchEvent(new Event("change"));
  battle.showMenu("story");
  ui.click("#bossModes button[data-mode=always]");
  advance(51);
  check(!shake() && !broken(),"装甲が外れる前");
  press();
  const first=shake();
  check(broken()===1 && !face.querySelector(".split"),"装甲だけ外れる");
  if(mode!=="normal") {
    check(!first,"静止");
    return;
  }
  check(first && first.effect.getTiming().duration===320,"反動");
  const at=t=>{
    first.currentTime=t;
    return face.getBoundingClientRect().x;
  };
  const origin=at(0), guide=fixed();
  const d=[64,128,192,256,320].map(t=>{
    const x=at(t)-origin;
    check(fixed()===guide,"出題と操作部の固定");
    return x;
  });
  check(d[0]>12 && d[1]<0 && d[2]>0 && d[3]<0 && d[4]===0 &&
    d.slice(1).every((v,i)=>Math.abs(v)<Math.abs(d[i])),"減衰と復帰");
  first.currentTime=64;
  ui.press("x");
  press();
  check(shake()===first,"誤打・次の正解で再発動しない");
  ui.click("#back");
  check(!shake(),"休止");
  ui.click("#bossResume");
  check(!shake() && broken()===1,"再開");
  advance(138);
  check(shake() && broken()===2,"次の装甲");
  document.dispatchEvent(new Event("visibilitychange"));
  check(!shake(),"表示切替");
}

checkInChrome(async({send,load,seeds,read,run})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:true,lastIsland:ids[29],
    records:Object.fromEntries(ids.slice(0,30).map(id=>[id,1]))});
  for(const [width,height,mode] of [[1194,834,"normal"],[834,1194,"normal"],[568,320,"light"],[320,568,"reduce"]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:mode==="reduce"?"reduce":"no-preference"}]});
    await load(true);
    await run(play,mode);
    assert.equal(await read("battle.key"),"story");
  }
  console.log("物語戦の反動・減衰・入力位置・休止と再開・軽量・低減 OK");
});
