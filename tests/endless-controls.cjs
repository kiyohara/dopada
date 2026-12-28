"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,load,key,tap,read,run,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test0",records:{"0-0":1},lastIsland:"0-0"});
  const state=()=>read('[round.count,round.mistakes,!$("#recallHint").hidden,!!$("#keyboard .active"),$("dialog[open]")?.id || ""]');
  const hit=()=>run(ui=>ui.press(round.spell.view().next));
  const change=async mode=>{
    await key("Escape",true);
    assert.ok(await read('$("#endlessReport").open && round.since==null'));
    await run((ui,value)=>{
      const hint=$("#endlessHint");
      hint.value=value;
      hint.dispatchEvent(new Event("change"));
      $("#endlessResume").focus();
    },mode);
    await key("Enter",true);
  };
  for(const [width,height] of [[1194,834],[834,1194],[390,844]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#lab");
    await tap("#endlessEntry");
    assert.deepEqual(await state(),[0,0,true,false,""]);
    await tap("#recallHint");
    assert.deepEqual(await state(),[0,0,false,true,""]);
    await hit();
    await key(" ");
    assert.deepEqual(await state(),[1,0,false,true,""]);
    await hit();
    await change("delay");
    await key(" ");
    assert.deepEqual(await state(),[2,0,false,false,""]);
    await run(ui=>ui.press(";"));
    assert.deepEqual(await state(),[2,1,false,true,""]);
    await hit();
    await change("none");
    await key(" ");
    assert.deepEqual(await state(),[3,1,false,false,""]);
    await change("always");
    assert.deepEqual(await state(),[3,1,true,false,""]);
    await key("Tab");
    assert.equal(await read("document.activeElement.id"),"back");
    await delay(400);
    await key(" ",true);
    assert.deepEqual(await state(),[3,1,false,true,""],"上部ボタンにフォーカスがあってもスペースはヒント");
    await hit();
    await key("Tab");
    await key(" ");
    assert.deepEqual(await state(),[4,1,false,true,""],"Tab直後");
    await hit();
    await key("Tab");
    await key("Enter");
    await key("Escape",true);
    assert.deepEqual(await state(),[5,1,true,false,""]);
    await delay(2100);
    await key(" ");
    assert.deepEqual(await state(),[5,1,false,true,""]);
    console.log(width,height,"ヒントと再開 OK");
  }
});
