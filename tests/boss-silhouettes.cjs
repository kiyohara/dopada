"use strict";
const {checkInChrome}=require("./results.cjs");

// 同じ画面で相手を切り替えても、直前の絵や巨影の既定絵に戻らないこと。
checkInChrome(async({send,seeds,load,run,read})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:true,
    records:Object.fromEntries(ids.map(id=>[id,3])),lastIsland:"twin-40"});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(async ui=>{
      const faces={words:"phantom",story:"night-shadow",orrery:"orrery",signal:"signal",keys:"eclipse"};
      for(const [key,file] of Object.entries(faces)) {
        const src="assets/"+file+".svg";
        const check=(node,pseudo=null)=>{
          if(!node || !getComputedStyle(node,pseudo).backgroundImage.includes(src))
            throw Error(key+" 絵の不一致 "+node?.id+" "+innerWidth);
        };
        if(bossGates[key]) {
          const image=$(bossGates[key]+" img");
          if(!image?.src.endsWith(src)) throw Error(key+" 地図");
          await image.decode();
        }
        const button=$("#bossFromResult");
        button.dataset.encounter=key;
        check(button,"::before");
        delete button.dataset.encounter;
        ui.click("#lab");
        ui.click("#arenaBoss");
        const entry='[data-battle="'+key+'"]';
        check($(entry+" > strong"),"::before");
        ui.click(entry);
        check($("#bossMenu"),"::before");
        ui.click("#bossModes button");
        const art=key==="orrery"?".orrerySky svg":".eclipseScene .eclipseFace";
        check($(art));
        if(!$(art).checkVisibility() || (key==="orrery" && $$(".orreryRings > g").length!==6))
          throw Error(key+" 戦闘中の表示");
        ui.click("#back");
        ui.click("#bossResume");
        check($(art));
        ui.click("#back");
        ui.click("#bossLeave");
      }
    });
    console.log(width+"×"+height+" 5体の地図・成績入口・アリーナ・挑戦・対戦と再開 OK");
  }
});
