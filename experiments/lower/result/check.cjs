"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("../../../tests/results.cjs");

checkInChrome(async({read,key,send,tap,run})=>{
  const click=selector=>run((ui,s)=>document.querySelector(s).click(),selector);
  const text=()=>read("document.querySelector('main').innerText");
  const fit=()=>read("document.documentElement.scrollWidth<=innerWidth");
  const before=await read('JSON.stringify(localStorage)');
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[320,568],[568,320]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    for(const i of [0,1,2,3]){
      await click("[data-sample='"+i+"']");
      const initial=await read("JSON.stringify(best)");
      for(const view of ["a","b"]){
        await click("[data-view="+view+"]");
        assert.ok(await fit(),"表示 "+width);
        if(i===0) {
          assert.ok(await read('new Set([...document.querySelectorAll(".tile")].map(b=>b.offsetTop)).size===1'),"同じ段の3島");
          if(width>=800) assert.ok(await read('document.querySelector(".primary").getBoundingClientRect().bottom<=innerHeight'),"再挑戦");
        }
        assert.equal(await read("JSON.stringify(best)"),initial);
      }
      assert.match(await text(),[/100%[\s\S]+★1/,/虹色キーボード/,/最高記録はそのまま/,/天空城へ進めます/][i]);
    }
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await click("[data-sample='0']");
  for(const i of [3,1,2,4]){
    await tap(".route [data-isle='"+i+"']");
    await tap("[data-mode='0']");
    assert.ok(await fit());
    const sequence=await read("run.sequence");
    assert.equal(sequence.length,i===4?32:24);
    await key("x");
    assert.equal(await read("run.pos"),0);
    await tap("[data-key='"+sequence[0]+"']");
    for(const k of sequence.slice(1)) await key(k);
    assert.match(await text(),/ミス 1回/);
  }
  assert.match(await text(),/踏破/);
  assert.equal(await read("sum(best)"),5);
  for(const i of [1,2]){
    await click("[data-isle='0']");
    await click("[data-mode='"+i+"']");
    for(const k of await read("run.sequence")) await key(k);
    assert.equal(await read("best[0]"),i+1);
  }
  assert.equal(await read("JSON.stringify(localStorage)"),before);
  console.log("成績4例の比較・5画面・3難度・自由順と合流・記録不変 OK");
},false,require.resolve("./index.html"));
