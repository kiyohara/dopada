// node tests/symbol-art.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,read,load,run,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const first=ids.indexOf("symbol-41");
  assert.equal(first,40);
  seeds.splice(0,seeds.length,...[first-1,first+2,first+6,0].map((count,i)=>({
    name:"Test"+i,course:2,world:i===0?6:i===3?0:7,lastIsland:ids[Math.min(count,45)],
    records:Object.fromEntries(ids.slice(0,count).map(k=>[k,1]))
  })));
  const visible=()=>read(`[$$('[data-zone="7"].island').length,$$('[data-hz="7"]').length,
    $$('.atlasStrip[data-zone="7"]').length,$$('[data-region="7"]:enabled').length]`);
  const player=async i=>{await run((ui,n)=>ui.player(n),i);await delay(80);};
  await load(true);
  await read(`Promise.all(["symbol-isles","symbol-world","signal","aurora","diadem","ensemble-1","ensemble-2","nova"].map(name=>{
    const image=new Image();image.src="assets/"+name+".svg";return image.decode();
  })).then(()=>true)`);
  assert.deepEqual(await visible(),[0,0,0,0]);
  await run(ui=>{
    ui.click("#start");
    ui.click("#modes button");
    for(let i=0;i<40 && !round.finished;i++) answer(round.sequence[round.count]);
    if($("#finish").classList.contains("cutin")) ui.click("#unlockCutin");
  });
  assert.ok(await read(`$('#resultChange .isleArt').dataset.isle==="twin-40" &&
    $("#routeNote").innerText.includes(worlds[7].name) &&
    getComputedStyle($('#routes .isleArt[data-isle="symbol-41"]')).backgroundImage.includes("symbol-isles.svg")`));
  await run(ui=>ui.click("#return"));
  await player(1);
  assert.deepEqual(await visible(),[3,3,1,1]);
  await player(2);
  assert.deepEqual(await visible(),[6,6,1,1]);
  assert.ok(await read(`(()=>{
    const styles=Array.from($$('.island[data-zone="7"] .isleArt'),node=>getComputedStyle(node));
    return styles.every(s=>s.backgroundImage.includes("symbol-isles.svg")) &&
      new Set(styles.map(s=>s.backgroundPosition)).size===6;
  })()`));
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320],[320,568]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await read('$("#worlds").click()');
    await delay(80);
    assert.ok(await read(`(()=>{
      const btn=$('[data-region="7"]');
      btn.scrollIntoView({block:"nearest"});
      const r=btn.getBoundingClientRect();
      return getComputedStyle(btn.querySelector(".isleArt")).backgroundImage.includes("symbol-world.svg") &&
        r.height>=44 && r.width>=44 && atlas.scrollWidth<=atlas.clientWidth+1 &&
        btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })()`),"地図 "+width);
    await read(`$('[data-region="7"]').click()`);
    await delay(80);
    assert.ok(await read('world===7 && !atlas.open'));
  }
  await player(3);
  assert.deepEqual(await visible(),[0,0,0,0]);
  await run(ui=>{
    ui.click("#lab");
    if(document.querySelector("#arenaBoss")) ui.click("#arenaBoss");
    if ($('[data-battle="signal"]')) throw Error("未解放の通信戦");
    ui.click("#arena .close");
  });
  await player(2);
  await run(ui=>{
    ui.click("#lab");
    ui.click("#arenaBoss");
    ui.click('[data-battle="signal"]');
    if (!getComputedStyle($("#bossMenu"),"::before").backgroundImage.includes("signal.svg"))
      throw Error("通信戦の入口");
    ui.click("#bossModes button");
    if (!getComputedStyle($(".signalTower .eclipseFace")).backgroundImage.includes("signal.svg"))
      throw Error("通信塔の表示");
    bossArt("stop");
    if ($(".signalTower")) throw Error("通信戦の残像");
  });
  console.log("符号の星雲の絵・縮尺・解放範囲・プレイヤー切替 OK");
});
