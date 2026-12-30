// node tests/guide-ui.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

function checkGuide(ui) {
  const guide=document.querySelector("#guide"), body=document.querySelector("#guideBody");
  ui.focus("#guideBody");
  if (!guide.open || guide.scrollTop || body.scrollTop || body.scrollWidth>body.clientWidth+1)
    throw Error("遊び方の先頭・横幅");
  const area=body.getBoundingClientRect();
  for(const s of ["#guideTitle","#guideBody p","#guide .primary"]) {
    const r=document.querySelector(s).getBoundingClientRect();
    if (r.top<0 || r.bottom>innerHeight+1 || r.left<0 || r.right>innerWidth+1 ||
        (s==="#guideBody p" && (r.top<area.top || r.bottom>area.bottom+1))) throw Error("案内の見切れ "+s);
  }
}
function checkMode(ui,focus) {
  ui.focus(focus);
  const b=document.activeElement, rect=b.getBoundingClientRect();
  const recommended=document.querySelector("#modes .recommended");
  if (recommended!==document.querySelector("#modes button") ||
      recommended.querySelector(".tip")?.innerText!=="おすすめ" || document.querySelectorAll("#modes .tip").length!==1)
    throw Error("推薦の変更");
  if(getComputedStyle(b).outlineStyle==="none" || rect.top<0 || rect.bottom>innerHeight+1)
    throw Error("選択枠の見切れ");
  for(const node of document.querySelectorAll("#modes button,#continue:not([hidden])")) {
    const tag=getComputedStyle(node,"::after");
    if (!tag.content.includes("選択中") || (tag.visibility==="visible")!==(node===b) ||
        node.scrollWidth>node.clientWidth+1) throw Error("決定対象と札");
  }
}
checkInChrome(async({run,read,send,seeds,load,key,tap,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:0,records:{}});
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    const saved=await run(ui=>ui.data());
    await run(()=>{
      const b=document.querySelector("#start"), r=b.getBoundingClientRect();
      if(!getComputedStyle(b,"::after").content.includes("Enter") || r.right>innerWidth || r.bottom>innerHeight ||
         b.scrollWidth>b.clientWidth+1) throw Error("地図のEnter表示");
    });
    await key("Enter");
    await run(checkMode,"#modes button");
    await key("ArrowDown");
    await run(checkMode,"#modes button:nth-child(2)");
    await key("Enter");
    assert.equal(await read("round.hint"),"delay");
    for(const map of [false,true]) {
      if(map) {
        await key("Escape");
        await tap("#help");
      } else {
        await key("Tab"); await key("ArrowLeft"); await key("Enter");
      }
      await run(checkGuide);
      await key("End");
      // End のスクロールは描画速度に応じて完了を待つ。
      let remaining;
      for(let i=0;i<40;i++) {
        await delay(50);
        remaining=await run(()=>{
          const body=document.querySelector("#guideBody");
          return body.scrollHeight-body.clientHeight-body.scrollTop;
        });
        if(remaining<=1) break;
      }
      assert.ok(remaining<=1,`${width}×${height} ${map?"地図":"練習"} 末尾まで残り${remaining}px`);
      await key("Escape");
      await tap("#help");
      await run(checkGuide);
      await tap("#guide .primary");
      assert.equal(await read("guide.open"),false);
      if(!map) await run(ui=>{ui.press(ui.nextKey());if(ui.text("#count")!=="1") throw Error("練習再開");});
    }
    await tap("#start");
    await run(checkMode,"#continue");
    await key("ArrowDown");
    await run(checkMode,"#modes button");
    await key("ArrowUp");
    await key("Enter");
    assert.equal(await run(ui=>ui.text("#count")),"1");
    assert.deepEqual(await run(ui=>ui.data().profiles[0].records),saved.profiles[0].records);
    console.log(width+"×"+height,"案内・再表示・選択・再開 OK");
  }
});
