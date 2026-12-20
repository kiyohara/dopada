// node tests/key-art.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,run,read,send,delay,key})=>{
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const motion=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
  await size(1194,834);
  seeds.splice(0,seeds.length,{name:"Test",records:{},dopa:{balance:300,owned:["bolt"],keyboard:"bolt"}});
  await load(true);
  // 単独の素材検査と、呼び出し側を結合したページの両方で使う。
  const isolated=await run(async()=>{
    if(window.KeyArt) return false;
    for (const file of ["css/key-art.css","js/key-art.js"]) {
      await new Promise((resolve,reject)=>{
        const sheet=file.endsWith(".css"), el=document.createElement(sheet ? "link" : "script");
        if (sheet) {el.rel="stylesheet";el.href=file;} else el.src=file;
        el.onload=resolve; el.onerror=()=>reject(Error(file)); document.head.append(el);
      });
    }
    return true;
  });
  await run(ui=>{
    if(document.querySelector("#wallet")) ui.click("#wallet");
    else {ui.click("#prizes");ui.click("#shop");}
  });
  if(!isolated) {
    const {x,y,before}=await run(ui=>{
      const b=document.querySelector("[data-item=aurora]");
      b.scrollIntoView({block:"center"});
      const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(!b.contains(document.elementFromPoint(x,y))) throw Error("購入位置");
      const before=JSON.stringify(ui.data());
      ui.click("[data-try=aurora]");
      if(!document.elementFromPoint(x,y)?.closest(".itemReveal")) throw Error("試用の背後への誤操作");
      return {x,y,before};
    });
    for(const type of ["mousePressed","mouseReleased"]) await send("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1});
    assert.equal(await run(ui=>JSON.stringify(ui.data())),before);
    assert.ok(await read('!document.querySelector(".itemReveal")'));
  }
  for(const [w,h] of [[320,568],[568,320],[834,1194],[1194,834]]) {
    await size(w,h);
    await run(ui=>{
      const before=JSON.stringify(ui.data());
      const shop=document.getElementById("customize"), focus=document.activeElement;
      const check=(ok,label)=>{if(!ok) throw Error(label);};
      for (const [group,id,name] of [["keyboard","aurora","オーロラ"],["partner","sun","太陽風"],["tone","cat","猫"]]) {
        const item={group,id,name,level:3};
        check(!KeyArt.acquired(item) && !KeyArt.acquired({...item,saved:false}),"未保存の購入");
        check(KeyArt.preview(item) && !shop.querySelector(".acquired"),"試用");
        check(KeyArt.acquired({...item,saved:true}),"保存済みの通知");
        const el=shop.querySelector(".itemReveal.acquired");
        check(shop.querySelectorAll(".itemReveal").length===1 && el.querySelector(".kiiboArt[data-motion=win]"),"祝いの重複");
        for(const node of el.querySelectorAll(".itemModel,.kiiboArt,.itemCaption")) {
          const r=node.getBoundingClientRect();
          check(r.width>0 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight,"展示の範囲 "+innerWidth);
          check(getComputedStyle(node).pointerEvents==="none","操作の遮断");
        }
        check(document.activeElement===focus && JSON.stringify(ui.data())===before,"試用中の保存・フォーカス");
      }
    });
  }
  await key("Escape"); await delay(100);
  assert.ok(await read('!document.querySelector(".itemReveal") && !KeyArt.preview({group:"partner",id:"sun",name:"太陽風"})'));
  if(await read('document.querySelector("#collection").open')) await key("Escape");
  await run((ui,isolated)=>{
    ui.click("#start"); ui.click("#modes button");
    const k=ui.nextKey();
    ui.press(k);
    if(isolated) dopadaKeyArt("hit",{key:k.toUpperCase()});
    if(!document.querySelector("#keyboard .keyOrigin[data-skin=bolt]") || !document.querySelector("#target .keyHalo"))
      throw Error("正解の連動");
    ui.press(ui.nextKey()==="g" ? "h" : "g");
    if(isolated) dopadaKeyArt("miss");
    if(document.querySelector(".keyFlare") || !document.querySelector(".key.mistyped")) throw Error("誤打");
    ui.press(ui.nextKey());
  },isolated);
  for(const [w,h,skin,reading] of [[1194,834,"bolt",false],[834,1194,"aurora",true],[390,844,"bolt",true],[568,320,"aurora",false]]) {
    await size(w,h);
    await run((ui,skin,reading)=>{
      document.body.dataset.keyboard=skin;
      document.body.classList.toggle("reading",reading);
      const target=document.querySelector("#target"), old=target.textContent;
      const size=()=>[target.offsetWidth,target.offsetHeight].join();
      const before=size();
      for(let i=0;i<30;i++) dopadaKeyArt("hit",{key:i%2?"F":"J"});
      const cap=document.querySelector('.key[data-key="F"]'), origin=document.querySelector(".keyOrigin");
      if(!origin || origin.dataset.skin!==skin || origin.style.left!==cap.style.left || origin.style.top!==cap.style.top ||
         origin.offsetWidth!==cap.offsetWidth || document.querySelectorAll(".keyFlare").length!==2 ||
         !target.querySelector(".keyHalo path") || target.textContent!==old || size()!==before)
        throw Error("打鍵の位置・残留・文字 "+innerWidth);
      for(const type of ["pause","stop","resume","start"]) {
        dopadaKeyArt("finish",{key:"J"});
        dopadaKeyArt(type);
        if(document.querySelector(".keyFlare")) throw Error("停止 "+type);
      }
      document.body.classList.add("lightFX");
      dopadaKeyArt("hit",{key:"F"});
      if(document.querySelectorAll(".keyOrigin path").length!==2) throw Error("軽量");
      document.body.classList.remove("lightFX");
      document.body.dataset.keyboard="default";
      dopadaKeyArt("hit",{key:"F"});
      if(document.querySelector(".keyFlare")) throw Error("標準");
    },skin,reading);
  }
  await motion("reduce");
  await delay(100);
  await run(()=>{
    document.body.dataset.keyboard="bolt";
    dopadaKeyArt("hit",{key:"F"});
    if(!document.querySelector(".keyOrigin") || document.querySelector(".keyFlare svg") ||
        document.querySelector(".keyHalo").getAnimations().length) throw Error("動きの低減");
  });
  await delay(240);
  assert.ok(await read('!document.querySelector(".keyFlare")'));
  console.log("打鍵テーマ・簡略鍵盤・誤打・連打・低減・試用・保存成功後の獲得表示 OK");
});
