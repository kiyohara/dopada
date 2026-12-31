// node tests/world-vista.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({run,read,send,load,seeds,delay})=>{
  const ids=await read("worlds.flatMap((w,n)=>w.stages.map((s,i)=>id(i,n)))");
  const ends=[0,4,9,19,24];
  seeds.splice(0,seeds.length,...ends.map((n,i)=>({
    name:"Test"+i,world:Math.max(0,i-1),lastIsland:ids[n],
    records:Object.fromEntries(ids.slice(0,n).map(k=>[k,1]))
  })));
  const play=()=>run(ui=>{
    ui.click("#start");
    ui.click("#modes button");
    for(let i=0;i<200 && !round.finished;i++) ui.press((round.spell?.view().next ?? round.sequence[round.count]).toLowerCase());
    if(!document.querySelector("#finish").open) throw Error("未完走");
  });
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    const symbols=new Set();
    for(const [zone,n] of ends.entries()) {
      if(zone) await run((ui,z)=>ui.player(z),zone);
      assert.equal(await read("id()"),ids[n]);
      await play();
      if(await read('document.querySelector("#finish").classList.contains("cutin")')) {
        assert.ok(await read('document.querySelector("#resultPanel").hidden'));
        await run(ui=>ui.click("#unlockCutin"));
      } else assert.ok(![1,2,3].includes(zone),"★演出がない");
      await delay(200);
      symbols.add(await run((ui,z)=>{
        const el=s=>document.querySelector(s), art=el(".worldVista .isleArt");
        celebrateResult(round);
        if(!art || art.dataset.isle!==id() ||
          (z && (!el("#routeNote").innerText.includes(worlds[z].name) || el("#routes .isleArt").dataset.isle!==id(0,z))) || document.querySelectorAll(".worldVista").length!==1 ||
          getComputedStyle(art).backgroundImage==="none") throw Error("入口の絵 "+z);
        const r=art.getBoundingClientRect(), dialog=el("#finish").getBoundingClientRect();
        const overlaps=selector=>{
          const b=el(selector).getBoundingClientRect();
          return r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top;
        };
        if(el("#repeatIsland").getBoundingClientRect().bottom>dialog.bottom+1 || !r.height || r.top<dialog.top || r.bottom>dialog.bottom ||
           ["#summary","#resultTitle .islandName","#resultActions"].some(overlaps) ||
           el("#finish").scrollWidth>el("#finish").clientWidth+1) throw Error("成績と絵の範囲 "+[innerWidth,z,r.top,r.bottom,dialog.bottom]);
        return getComputedStyle(art).backgroundImage+getComputedStyle(art).backgroundPosition;
      },zone));
      await run(ui=>ui.click("#return"));
      await play();
      assert.ok(await read('!/開いた|新しい世界/.test($("#resultActions").innerText) && $(".worldVista .isleArt").dataset.isle===id() && $(".worldVista .isleArt").checkVisibility()'),"再挑戦で再掲");
      await run(ui=>ui.click("#return"));
    }
    assert.equal(symbols.size,5);
    await run(ui=>{ui.player(0);ui.click('[data-stage="0-1"]');});
    await play();
    if(await read('$("#finish").classList.contains("cutin")')) await run(ui=>ui.click("#unlockCutin"));
    assert.ok(await read('!$("#resultTitle[data-zone]") && $(".worldVista .isleArt").dataset.isle===id()'),"途中の島で次世界を見せない");
    console.log(width,height,"全地域・★同時解放・再挑戦 OK");
  }
});
