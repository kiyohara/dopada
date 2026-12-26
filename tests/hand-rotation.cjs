// 平面の手の回転検査とは別に、WebGL の描画領域が実寸に追従するかを確認する。
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

checkInChrome(async ({send,load,run,seeds}) => {
  seeds.splice(0,seeds.length,{name:"Test",records:{}});
  const size = (width,height) => send("Emulation.setDeviceMetricsOverride",
    {width,height,deviceScaleFactor:2,mobile:true});
  await size(1194,834);
  await load(true);
  await run(ui=>{ ui.click("#start"); ui.click("#modes button"); });
  const measure = async () => {
    for (let i=0;i<3;i++) await new Promise(requestAnimationFrame);
    const hand=document.querySelector("#glass"), keys=document.querySelector("#keyboard");
    const gl=hand.getContext("webgl2");
    const scale=Math.min(2,devicePixelRatio);
    if (!hand.checkVisibility() || !hand.clientHeight || !gl || gl.isContextLost() ||
        gl.drawingBufferWidth!==Math.round(keys.clientWidth*scale) ||
        gl.drawingBufferHeight!==Math.round(hand.clientHeight*scale))
      throw Error("ガラスの手と鍵盤の寸法");
    return [gl.drawingBufferWidth,gl.drawingBufferHeight];
  };
  const landscape=await run(measure);
  await size(834,1194);
  const portrait=await run(measure);
  assert.notEqual(portrait[1],landscape[1]);
  await run(ui=>ui.press(ui.nextKey()));
  await size(1194,834);
  assert.deepEqual(await run(measure),landscape);
  console.log("WebGL 2 ガラスの手の回転・打鍵と描画領域 OK");
},true);
