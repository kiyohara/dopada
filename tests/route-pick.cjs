"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,send,run,load,seeds})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  // 前提島、先に終えた島、今回の島、成績と地図に残る順。真ん中や右からも進める。
  for(const [start,prior,no,left] of [
    [1,[],1,[2,3,4]],[1,[],3,[2,4]],[1,[3],4,[2]],[1,[3,4],2,[5]],
    [6,[],6,[7,8,9]],[6,[],7,[8,9]],[6,[],9,[7,8]],[6,[9],7,[8]],
    [22,[],22,[23,24]],[22,[],24,[23]],[22,[],23,[24]],
  ]) {
    const before=ids.slice(0,no===start ? start-1 : start).concat(prior.map(n=>ids[n-1]));
    seeds.splice(0,seeds.length,{name:"Test",course:2,records:Object.fromEntries(before.map(k=>[k,1])),lastIsland:ids[no-1]});
    await load(true);
    if(no===start) assert.equal(await read('$$(".mapRecommend").length'),0);
    await run(ui=>{
      ui.click("#start"); ui.click("#modes button");
      for(let i=0;i<300 && !round.finished;i++) answer(round.spell?.view().next ?? round.sequence[round.count]);
      if(!cutin.hidden) ui.click("#unlockCutin");
      ui.focus("#routes button");
    });
    const expected=left.map(n=>ids[n-1]), pick=left.length>1 ? expected.slice(0,1) : [];
    assert.deepEqual(await read('$$("#routes .isleArt").map(e=>e.dataset.isle)'),expected);
    assert.deepEqual(await read('$$(".routeRecommend").map(e=>e.closest("button").querySelector(".isleArt").dataset.isle)'),pick);
    if(pick.length) assert.match(await read('$("#routeNote").innerText'),/順番は自由/);
    const names=async()=> (await send("Accessibility.getFullAXTree")).nodes
      .filter(n=>n.role.value==="button" && n.name.value.includes("おすすめ")).map(n=>n.name.value);
    const result=await names();
    assert.equal(result.length,pick.length);
    const sizes=[[1194,834],[834,1194],[320,480],[390,844],[430,320],[568,320]];
    for(const [width,height] of sizes){
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      assert.ok(await read(`$$("#routes button").every(b=>{
        const box=b.getBoundingClientRect();
        return [...b.querySelectorAll(".routeIndex,strong,.routeKeys")].every(t=>{
          const r=t.getBoundingClientRect();
          return r.width && r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom;
        });
      })`),[no,width,"成績"].join("/"));
    }
    await run(ui=>ui.click("#return"));
    assert.deepEqual(await read('$$(".mapRecommend").map(e=>e.closest("button").dataset.stage)'),pick);
    if(!pick.length) continue;
    await run(ui=>ui.click("#nextBand"));
    const map=await names();
    assert.equal(map.length,1);
    const name=await read("stage().name");
    assert.equal(await read("id()"),pick[0]);
    assert.ok(result[0].includes(name) && map[0].includes(name));
    for(const [width,height] of sizes){
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      assert.ok(await read(`(()=>{
        centerAscent(id());
        const band=$(".mapRecommend").closest("button").dataset.band;
        const labels=$$('.island[data-band="'+band+'"] .label');
        const box=$("#map").getBoundingClientRect();
        let edge=box.left;
        return labels.every(label=>{
          const b=label.getBoundingClientRect(), gap=b.left-edge;
          edge=b.right;
          return gap>=0 && b.top>=box.top-1 && b.bottom<=box.bottom+1 &&
            b.right<=$("#altitudeRail").getBoundingClientRect().left+1;
        });
      })()`),[no,width,"地図"].join("/"));
    }
    await run((ui,k)=>ui.click('.island[data-stage="'+k+'"]'),expected.at(-1));
    assert.equal(await read("id()"),expected.at(-1));
    assert.equal(await read('$(".mapRecommend").closest("button").dataset.stage'),pick[0]);
  }
  console.log("分岐3世界のおすすめ・進路順・読み上げ・途中順・合流・残数・狭幅 OK");
});
