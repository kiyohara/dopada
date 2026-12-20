"use strict";
const {checkInChrome}=require("./results.cjs");
checkInChrome(async({send,seeds,load,run,tap,key})=>{
  seeds.splice(0,seeds.length,{name:"A",records:{"0-0":3},dopa:{balance:1234567,owned:[]}});
  for(const [width,height] of [[1194,834],[834,1194],[736,414],[568,320],[390,844],[320,568]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(ui=>{
      const list=[...document.querySelectorAll("header button")].filter(b=>b.checkVisibility());
      for(const b of list) {
        const r=b.getBoundingClientRect();
        if(r.left<0 || r.right>innerWidth+1 || r.width<43 ||
          !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))) throw Error(innerWidth+" "+b.id+" 操作幅 "+r.width);
      }
      if(!document.querySelector("#wallet").ariaLabel.includes("1,234,567 ドパ") || ui.text("#starTotal")!=="★3")
        throw Error("残高と★");
    });
    await tap("#wallet");
    await run(ui=>{if(!document.querySelector("#customize").open) throw Error("直接操作"); if(ui.text("#balance")!=="1,234,567ドパ") throw Error("残高")});
    await key("Escape");
    await run(ui=>{if(document.querySelector("dialog[open]")) throw Error("地図に戻る")});
    console.log(width,height,"残高・直接操作 OK");
  }
});
