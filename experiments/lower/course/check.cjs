// 抽出した教材と、直接開いた閲覧ページを照合する。
"use strict";
require("./extract.cjs");
const assert=require("node:assert/strict");
const path=require("node:path");
const {checkInChrome}=require("../../../tests/results.cjs");
checkInChrome(async({send,read,tap,key})=>{
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const available=()=>read('[...document.querySelectorAll("#paths button:enabled")].map(b=>+b.dataset.step)');
  const click=sel=>read(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const step=n=>`[data-step="${n}"]`;
  await size(1194,834);
  assert.deepEqual(await available(),[23,24]);
  await tap('[data-route="fixed"]');
  assert.deepEqual(await available(),[23]);
  await tap(step(23));
  assert.deepEqual(await available(),[24]);
  await key("Enter");
  assert.deepEqual(await available(),[25]);
  await tap('[data-route="free"]');
  for(const first of [24,23]){
    assert.deepEqual(await available(),[23,24]);
    await tap(step(first));
    assert.deepEqual(await available(),[47-first]);
    assert.deepEqual(await read('[...document.querySelectorAll("#contrast .tokens")].map(x=>x.childElementCount)'),
      first===24?[14,5]:[11,8]);
    await tap(step(47-first));
    assert.deepEqual(await available(),[25]);
    await tap(step(25));
    assert.equal(await read('!document.querySelector("#list").hidden && document.querySelector("#detail h2").innerText.includes("星明かりの帆")'),true);
    await click('[data-mode="compare"]');
    await click("#reset");
  }
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[320,640]]){
    await size(width,height);
    for(const mode of ["compare","guide","list"]){
      await click(`nav [data-mode="${mode}"]`);
      assert.equal(await read("document.documentElement.scrollWidth"),width,mode);
    }
    const inspected=await read(`(()=>{
      const world=document.querySelector("#world"),detail=document.querySelector("#detail");
      world.value="0";world.dispatchEvent(new Event("change"));
      const buttons=[...document.querySelectorAll("[data-island]")];
      return buttons.map((b,i)=>{
        b.click();
        const s=courseData[i],rows=[...detail.querySelectorAll("tbody tr")];
        if(detail.scrollWidth>detail.clientWidth || document.documentElement.scrollWidth>innerWidth ||
          !detail.querySelector("h2").textContent.includes(s.name) ||
          detail.querySelector(".input").textContent.replaceAll("␣"," ")!==s.input ||
          rows.reduce((n,r)=>n+Number(r.cells[2].textContent),0)!==s.units.length ||
          rows.length!==new Set(s.units).size) return -(i+1);
        if(i>=22 && i<=24 && Number(detail.querySelectorAll(".metrics b")[2].textContent)!==[11,14,5][i-22])
          throw Error("分岐と合流での初出数 "+s.name);
        return +detail.querySelector(".metrics b").textContent;
      });
    })()`);
    assert.equal(inspected.length,46);
    assert.ok(inspected.every(n=>n>0),width+" 幅で表示不一致 "+inspected.filter(n=>n<0));
    assert.equal(inspected.reduce((a,b)=>a+b,0),2088);
  }
  console.log("旧順・現行の両順の合流、全46島の出題・反復と4寸法 OK");
},false,path.join(__dirname,"index.html"));
