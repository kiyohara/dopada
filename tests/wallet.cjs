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
    await tap("#prizes");
    await run(()=>{
      if(!document.querySelector("#collection").open || document.querySelector("#shop") ||
        document.querySelector("#collection").innerText.includes("カスタマイズ")) throw Error("入口の重複");
    });
    await key("Escape");
    await run(()=>{
      const wallet=document.querySelector("#wallet");
      document.querySelector("#prizes").focus();
      wallet.click();
      const close=document.querySelector("#customize .close");
      if(document.activeElement!==close) throw Error("閉じる操作に移動");
      close.click();
      if(document.activeElement!==wallet) throw Error("タップ元に戻る");
    });
    await tap("#wallet");
    await run(ui=>{if(!document.querySelector("#customize").open) throw Error("直接操作"); if(ui.text("#balance")!=="1,234,567ドパ") throw Error("残高")});
    const snapshot=await run(ui=>JSON.stringify(ui.data()));
    for(const id of ["bolt","orbit","quasar"]) {
      await run((ui,id)=>{
        ui.click("[data-try="+id+"]");
        const view=document.querySelector("#customize .fitting:modal");
        if(!view || view.scrollHeight>view.clientHeight+1 || view.scrollWidth>view.clientWidth+1)
          throw Error("試着画面の範囲 "+id+" "+innerWidth+" "+[view?.scrollHeight,view?.clientHeight]);
        for (const button of view.querySelectorAll("button")) {
          const r=button.getBoundingClientRect();
          if (r.width<44 || r.height<44 || !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            throw Error("試用操作を遮蔽 "+button.textContent);
        }
        if(!document.querySelector('[data-item='+id+']').textContent.includes("未所持")) throw Error("購入前");
      },id);
      for(const type of ["rawKeyDown","keyUp"])
        await send("Input.dispatchKeyEvent",{type,code:"KeyF",key:"f",windowsVirtualKeyCode:70});
      await run((ui,id)=>{
        const el=s=>document.querySelector(".fitting "+s);
        if(id!=="orbit" && el(".itemModel").textContent!=="f") throw Error("実打");
        if(id!=="bolt" && el(".kiiboArt").dataset.motion!=="cheer") throw Error("反応");
        ui.click(".fitting .tryKeys button:nth-child(4)");
        if(id!=="orbit" && el(".itemModel").textContent!=="7") throw Error("数字");
        if(id!=="bolt" && el(".kiiboArt").dataset.motion!=="spin") throw Error("連続");
      },id);
      await key("Escape");
      await run((ui,id)=>ui.focus("[data-try="+id+"]"),id);
      if(await run(ui=>JSON.stringify(ui.data()))!==snapshot) throw Error("試着中の記録");
    }
    await key("Escape");
    await run(ui=>{if(document.querySelector("dialog[open]") || document.activeElement!==document.querySelector("#wallet")) throw Error("地図に戻る")});
    console.log(width,height,"残高・直接操作 OK");
  }
  seeds[0].dopa.balance=60;
  await load(true);
  await run(ui=>{
    ui.click("#wallet");
    const before=JSON.stringify(ui.data());
    ui.click("[data-try=nebula]");
    ui.click(".tryBack");
    ui.click("[data-item=aurora]");
    ui.focus("#purchase .slate");
    ui.click("#purchase .slate");
    if(before!==JSON.stringify(ui.data())) throw Error("試用・取消");
    ui.click("[data-item=aurora]");
    ui.click("#purchaseConfirm");
    if(!ui.text("[data-item=aurora]").includes("装備中")) throw Error("装備中");
    ui.click(".keyboard [data-item=default]");
    if(!ui.text("[data-item=aurora]").includes("購入済み")) throw Error("所有状態");
    ui.click("[data-item=aurora]");
    if(document.querySelector("#purchase") || ui.data().profiles[0].dopa.balance!==0) throw Error("再購入");
  });
});
