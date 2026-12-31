// node tests/boss-od-space.cjs
"use strict";
const {checkInChrome}=require("./results.cjs");

function inspect(ui,key,playback,reading) {
  const check=(ok,why)=>{
    if(!ok) throw Error([key,innerWidth+"×"+innerHeight,playback?"再生":"実戦",$("#lv").textContent,why].join(" "));
  };
  const drive=$("#drive"), rack=$("#board .bossStars:not([hidden])");
  check(!!round.playback===playback && battle.key===key && document.body.classList.contains("reading")===reading,"表示形式");
  check(rack?.children.length===(key==="orrery"?6:5),"星座の数");
  const rect=node=>node.getBoundingClientRect();
  const stable=()=>[rack,drive,$("#drive .odMark"),$("#gauge")].flatMap(node=>{
    const r=rect(node);
    return [r.x,r.y,r.width,r.height];
  });
  const initial=stable();
  // 同じ盤面で実際の各昇格境界を描き、拡大の頂点と静止位置を測る。
  for(const level of [1,9,10,19,20]) {
    round.count=round.plan[level-1].at;
    drawDrive(round);
    const pop=drive.getAnimations().find(a=>a.animationName==="pop");
    if(pop) {
      pop.pause();
      pop.currentTime=pop.effect.getTiming().duration/2;
    }
    const d=rect(drive);
    const keyboard=rect($("#keyboard"));
    check(d.left>=keyboard.right || d.top>=keyboard.bottom,"鍵盤との重なり");
    for(const node of [...rack.children,drive,$("#drive .odMark"),$("#lv"),$("#gauge")]) {
      const r=rect(node);
      check(r.width>0 && r.height>0 && r.x>=0 && r.y>=0 && r.right<=innerWidth && r.bottom<=innerHeight,"画面外 "+node.tagName);
      if(node.parentNode===rack) check(r.right+4<=d.left,"星座とODの間隔");
    }
    check(drive.scrollWidth<=drive.clientWidth+1 && rect($("#lv")).right<=d.right,"ODの文字切れ");
    drive.classList.remove("hit");
    check(stable().every((n,i)=>Math.abs(n-initial[i])<.25),"昇格で配置が変化");
  }
  check($("#lv").textContent==="Lv.20 MAX","最大表示");
}

checkInChrome(async({read,run,seeds,load,send})=>{
  const profile=await read(`({
    name:"Test",course:2,newRoute:false,
    records:Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))
  })`);
  seeds.splice(0,seeds.length,profile);
  for(const key of ["story","words","keys","orrery","signal","eclipse1","training"]) {
    await load(true);
    const reading=key==="story" || key==="words";
    const sizes=[[1194,834],[834,1194],[320,568],[568,320]];
    if(reading) sizes.push([1024,900],[701,560],[700,560],[320,300],[375,320],[601,500],[667,375],[1920,1080]);
    await run((ui,key)=>{
      battle.showMenu(key);
      ui.click("#bossModes button");
    },key);
    for(const playback of [false,true]) {
      if(playback) await run((ui,key)=>{
        const questions=round.sequence.join("");
        showMap(selected);
        profiles[current][battles[key].slot]={v:3,stars:138,levels:growthPlan.levels(138),
          mode:"always",questions,events:Array.from(questions,()=>[60000,0])};
        battle.showMenu(key);
        ui.click("#bossMenu .watchReplay");
      },key);
      for(const [width,height] of sizes) {
        await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
        await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:width===834?"reduce":"no-preference"}]});
        await run(inspect,key,playback,reading);
      }
      if(reading) {
        await run(()=>$("#layoutHelp input").click());
        await run(inspect,key,playback,false);
        await run(()=>$("#layoutHelp input").click());
      }
    }
    console.log(key,"星座・ODの間隔と固定位置 OK");
  }
});
