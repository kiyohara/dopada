// 各戦の進行を描画部に送り、星座・封印の回復と本体だけの反動が一対一かを照合。
"use strict";
const {checkInChrome}=require("./results.cjs");

function play(ui,key,quiet,replay) {
  const check=(ok,why)=>{if(!ok) throw Error(key+" "+why);};
  const quality=$("#quality");
  quality.value=quiet==="light"?"0":"off";
  quality.dispatchEvent(new Event("change"));
  battle.showMenu(key);
  ui.click("#bossModes [data-mode=always]");
  const actor=$(round.orrery?".orrerySky > svg":".eclipseFace");
  const rack=$(round.orrery?".orrerySeals":".bossStars:not(.orrerySeals)");
  const seals=()=>rack.querySelectorAll(".found").length;
  const art=round.orrery?eclipseArt:bossArt;
  const total=round.sequence.length, plan=bossDrive(total);
  const fixed=()=>[$("#target"),$("#keyboard"),$("#finger"),$("#motion"),$("#romajiReading"),rack].map(node=>{
    const {x,y}=node.getBoundingClientRect();
    return x+","+y;
  }).join();
  const hits=[];
  // 各打でレイアウトを強制せず、本体に追加された反動だけを記録する。
  let shot;
  actor.animate=(...args)=>shot=Element.prototype.animate.apply(actor,args);
  for(let count=1;count<=total;count++){
    const data={count,total,od:plan.findLast(step=>step.at<=count),signal:round.signal};
    const before=seals(), prev=shot;
    const finish=count===total && !replay;
    art(finish?"finish":"hit",data);
    if(finish) playIslandFinish(()=>$("#bossResult").showModal());
    const found=seals();
    check((shot!==prev)===(!quiet && found>before),"奪還と反動の同期 "+count);
    if(found===before) continue;
    check(found===before+1 && actor.checkVisibility(),"本体と奪還数");
    if(quiet) continue;
    check(actor.getAnimations().length===1,"反動の重複");
    const duration=shot.effect.getTiming().duration;
    const guide=fixed();
    const points=[0,64,128,192,256,320].map(t=>{
      shot.currentTime=t;
      check(guide===fixed(),"入力と星座の位置");
      return actor.getBoundingClientRect().x;
    });
    const dx=points.map(x=>x-points[0]);
    check(duration===320 && Math.abs(dx[1])>1 && Math.abs(dx[5])<.01 &&
      dx.slice(2,5).every((x,i)=>x*dx[i+1]<0 && Math.abs(x)<Math.abs(dx[i+1])),"左右の減衰");
    hits.push([count,+Math.abs(dx[1]).toFixed(2),duration]);
    shot.currentTime=64;
    if(found===1) {
      art("pause",data);
      check(!actor.getAnimations().length,"中断");
      art("resume",data);
      check(!actor.getAnimations().length && seals()===found,"再開");
    }
  }
  const count=key==="orrery"?6:5;
  check(seals()===count && hits.length===(quiet?0:count),"最終打");
  if(replay) {
    art("stop");
    art("finish",{count:total,playback:true});
    check(!actor.getAnimations().length && !$("#islandFinish"),"再生終了で再発しない");
  } else {
    check(actor.parentNode.matches("#islandFinish:modal") && actor.checkVisibility(),"完走画面");
    ui.click("#islandFinish");
    check($("#bossResult:modal") && !actor.getAnimations().length,"成績で再発しない");
  }
  delete actor.animate;
  attempts().delete(key);
  if(replay) showMap(selected);
  else ui.click("#bossReturn");
  check(!actor.checkVisibility() && !actor.getAnimations().length,"地図への残留");
  return hits;
}

checkInChrome(async({send,run,load,seeds,read})=>{
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:false,records,lastIsland:"twin-40"});
  for(const [width,height,quiet] of [[1194,834,""],[320,568,"reduce"],[568,320,"light"]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:quiet==="reduce"?"reduce":"no-preference"}]});
    await load(true,{islandFinish:true});
    for(const key of ["keys","words","story","signal","orrery","eclipse1"]){
      const hits=await run(play,key,quiet,false);
      if(!quiet) await run(play,key,quiet,true);
      if(!quiet) console.log(key,JSON.stringify(hits));
    }
    console.log(width+"×"+height+" 全戦の節目・連打・完走・退出 OK");
  }
});
