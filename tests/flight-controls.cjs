"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,key,read,run,tap,send})=>{
  seeds.splice(0,seeds.length,{name:"Test0",records:{}});
  for(const [width,height,skip] of [[1194,834,"Enter"],[834,1194,"Escape"],[390,844," "],[320,568,"tap"]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(ui=>{
      ui.play("#start","0-0",1);
      ui.click("#routes button:nth-child(2)");
      ui.focus("#skipTrip");
    });
    if(skip==="tap") await tap("#skipTrip");
    else await key(skip,true);
    assert.ok(await read('$("#difficulty").open && !round && id()==="0-2" && $("#skipTrip").hidden'),"スキップ "+skip);
    await key("Escape",true);
    assert.equal(await read("document.activeElement.dataset.stage"),"0-2");
    await key("ArrowRight");
    await key("Enter",true);
    assert.ok(await read('id()==="0-3" && $("#difficulty").open && !round'));
    await key("Escape");
    await run(()=>$("#altitudeRail").focus());
    await key("End");
    await key("Enter",true);
    assert.ok(await read('$("#difficulty").open && id()==="0-0" && !round'));
    await key("Escape");
    assert.equal(await read("document.activeElement.id"),"altitudeRail");
    await key("Home");
    await key("Enter");
    assert.ok(await read('$("#difficulty").open && id()==="0-2" && !round'));
    console.log(width,height,"移動、到着時のフォーカス、高度計の決定 OK");
  }
});
