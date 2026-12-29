// node tests/twin-art.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,read,load,run,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const first=ids.indexOf("twin-35");
  assert.equal(first,34);
  seeds.splice(0,seeds.length,...[first-1,first+2,first+6,0].map((count,i)=>({
    name:"Test"+i,course:2,world:i===0?5:i===3?0:6,lastIsland:ids[Math.min(count,39)],
    records:Object.fromEntries(ids.slice(0,count).map(k=>[k,1]))
  })));
  const visible=()=>read(`[$$('[data-zone="6"].island').length,$$('[data-hz="6"]').length,
    $$('.atlasStrip[data-zone="6"]').length,$$('[data-region="6"]:enabled').length]`);
  const player=async i=>{await run((ui,n)=>ui.player(n),i);await delay(80);};
  await load(true);
  await read(`Promise.all(["islands","binary"].map(name=>{
    const image=new Image();image.src="assets/twin/"+name+".svg";return image.decode();
  })).then(()=>true)`);
  assert.deepEqual(await visible(),[0,0,0,0]);
  await run(ui=>{
    ui.click("#start");
    ui.click("#modes button");
    for(let i=0;i<40 && !round.finished;i++) answer(round.sequence[round.count]);
    if($("#finish").classList.contains("cutin")) ui.click("#unlockCutin");
  });
  assert.ok(await read(`$('#resultChange .isleArt').dataset.isle==="amber-34" &&
    $("#routeNote").innerText.includes(worlds[6].name) &&
    getComputedStyle($('#routes .isleArt[data-isle="twin-35"]')).backgroundImage.includes("twin/islands.svg")`));
  await run(ui=>ui.click("#return"));
  await player(1);
  assert.deepEqual(await visible(),[3,3,1,1]);
  await player(2);
  assert.deepEqual(await visible(),[6,6,1,1]);
  assert.ok(await read(`(()=>{
    const styles=Array.from($$('.island[data-zone="6"] .isleArt'),node=>getComputedStyle(node));
    return styles.every(s=>s.backgroundImage.includes("twin/islands.svg")) &&
      new Set(styles.map(s=>s.backgroundPosition)).size===6;
  })()`));
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320],[320,568]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await read('$("#worlds").click()');
    await delay(80);
    assert.ok(await read(`(()=>{
      const btn=$('[data-region="6"]');
      btn.scrollIntoView({block:"nearest"});
      const r=btn.getBoundingClientRect();
      return getComputedStyle(btn.querySelector(".isleArt")).backgroundImage.includes("twin/binary.svg") &&
        r.height>=44 && r.width>=44 && atlas.scrollWidth<=atlas.clientWidth+1 &&
        btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })()`),"地図 "+width);
    await read(`$('[data-region="6"]').click()`);
    await delay(80);
    assert.ok(await read('world===6 && !atlas.open'));
  }
  await player(3);
  assert.deepEqual(await visible(),[0,0,0,0]);
  console.log("双光の星域の絵・縮尺・解放範囲・プレイヤー切替 OK");
});
