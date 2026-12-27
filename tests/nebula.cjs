// node tests/nebula.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,read,run,load,send})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,...[18,ids.length,0].map((count,n)=>({
    name:"Test"+n,world:count?2:0,records:Object.fromEntries(ids.slice(0,count).map(id=>[id,1]))
  })));
  await load(true);
  await run(async()=>{
    for(const asset of ["ascent-orbit","ascent-dust","finale-signal"]) {
      const img=new Image();
      img.src="assets/"+asset+".svg";
      await img.decode();
    }
  });
  for(const [width,height] of [[1194,834],[834,1194],[390,844]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1});
    const views=[];
    for(const i of [0,1,2]) {
      views.push(await run(async(ui,i)=>{
        ui.player(i);
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const sky=$(".orbitSky"), map=$("#map"), stars=getComputedStyle(sky,"::after");
        if(!i && $(".island[data-stage='romaji-zenith']")) throw Error("未解放の島");
        if(i===2) return getComputedStyle(sky).visibility;
        const base=sky.getBoundingClientRect().bottom;
        const h=map.getBoundingClientRect().height;
        const boundary=base-h*6.4;
        map.scrollTop+=boundary-map.getBoundingClientRect().top-h/2;
        const y=sky.getBoundingClientRect().bottom-h*6.4-map.getBoundingClientRect().top;
        if(Math.abs(y-h/2)>2 || map.scrollWidth>map.clientWidth) throw Error("境界への移動");
        if(stars.height!==getComputedStyle(sky).height || stars.bottom!=="0px" ||
           !stars.backgroundImage.includes("ascent-dust.svg") || stars.pointerEvents!=="none" ||
           sky.getAnimations({subtree:true}).length) throw Error("星粒の連続範囲");
        return [stars.backgroundSize,stars.backgroundPosition,getComputedStyle(sky).backgroundSize];
      },i));
    }
    assert.deepEqual(views[0],views[1]);
    assert.equal(views[2],"hidden");
  }
  console.log("部分解放・全開の第19島境界、星粒の密度と位置設定、未解放、信号の読込 OK");
});
