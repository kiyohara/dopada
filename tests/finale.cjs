"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({load,send,read,run,delay,tap,key})=>{
  await load(true);
  await run(async()=>{
    // 接続前でも、本体と同じ相対パス・スキン・キーボの部品で試す。
    if(!window.playFinale) {
      for(const [tag,path] of [["link","css/finale.css"],["script","js/finale.js"]]) {
        const el=document.createElement(tag);
        if(tag==="link") { el.rel="stylesheet"; el.href=path; } else el.src=path;
        await new Promise((resolve,reject)=>{
          el.onload=resolve;el.onerror=reject;document.head.append(el);
        });
      }
    }
    window.calls=[];
    window.openStory=(kind,level)=>playFinale(kind,{
      stars:kind==="clear"?47:138,level,
      onStart:k=>calls.push("start "+k),onSkip:k=>calls.push("skip "+k),onClose:k=>calls.push("close "+k)
    });
    document.querySelector("#finish").showModal();
    document.querySelector("#again").focus();
    window.beforeFinale=JSON.stringify(localStorage);
  });
  const media=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const action=a=>'#finale [data-action="'+a+'"]';
  const focus=()=>read("document.activeElement.dataset.action");
  // 星・キーボ・仲間の動きと分け、絵を置く領域の位置と寸法を比べる。
  const stage=()=>run(()=>{
    const titles=[...document.querySelectorAll("#finale h2")].filter(el=>getComputedStyle(el).visibility==="visible");
    if(titles.length!==1) throw Error("字幕の重複");
    return [...document.querySelectorAll("#finale .finaleStage, #finale canvas, #finale .triumphWing")].map(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return [x,y,width,height];
    });
  });
  const check=async level=>{
    await delay(90);
    const view=await run((ui,l)=>{
      const root=document.querySelector("#finale");
      const art=root.querySelector(".kiiboArt");
      const buttons=[...root.querySelectorAll("button:not([hidden])")];
      const signal=root.querySelector(".finaleSignal");
      if (!signal.hidden && (!signal.naturalWidth || !root.textContent.includes("通信塔") ||
          signal.getBoundingClientRect().right>=art.getBoundingClientRect().left))
        throw Error("信号とキーボの配置");
      const dragon=root.querySelector(".triumphWing img");
      if (dragon && !signal.hidden && signal.getBoundingClientRect().left+1<dragon.getBoundingClientRect().right)
        throw Error("飛龍と信号の重なり");
      if(signal.hidden!==buttons.some(b=>b.dataset.action==="skip")) throw Error("信号の表示時期");
      const picture=root.querySelector("canvas");
      const rect=art.getBoundingClientRect();
      return {
        visible:buttons.every(b=>{
          const r=b.getBoundingClientRect();
          return r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth &&
            document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b;
        }),
        framed:rect.left>=0 && rect.right<=innerWidth && rect.top>=0 &&
          rect.bottom<=root.querySelector(".finaleCaption").getBoundingClientRect().top,
        fits:root.scrollWidth<=root.clientWidth && root.scrollHeight<=root.clientHeight,
        level:art.querySelectorAll("path").length===KiiboArt.create(l,l===4).querySelectorAll("path").length,
        painted:picture.width*picture.height<=1910000 && picture.getContext("2d").getImageData(0,0,1,1).data[3]===255
      };
    },level);
    assert.deepEqual(view,{visible:true,framed:true,fits:true,level:true,painted:true});
  };
  await size(1194,834);
  assert.equal(await read('playFinale("perfect",{stars:120})'),false);
  assert.equal(await read('openStory("other")'),false);
  assert.equal(await read('openStory("clear",2)'),true);
  assert.equal(await read('openStory("perfect")'),false);
  await key("Enter",true);
  await check(2);
  const clear=await stage();
  assert.equal(await focus(),"skip");
  await delay(370);
  await key("Escape");
  await key("Enter",true);
  assert.equal(await focus(),"close");
  await check(2);
  assert.deepEqual(await stage(),clear);
  await delay(360);
  await key("Tab");
  assert.equal(await focus(),"replay");
  await key(" ",true);
  assert.equal(await focus(),"skip");
  await size(320,568);
  const narrow=await stage();
  await delay(380);
  await tap(action("skip"));
  assert.deepEqual(await stage(),narrow);
  await size(1194,834);
  assert.deepEqual(await stage(),clear);
  await delay(400);
  await tap(action("close"));
  await key("Enter",true);
  assert.deepEqual(await read("calls"),["start clear","skip clear","start clear","skip clear","close clear"]);
  assert.equal(await read('document.activeElement.id==="again" && document.querySelector("#finish").open && !document.querySelector("#finale")'),true);
  await delay(400);

  await media("reduce");
  for(const [width,height,kind] of [[1194,834,"clear"],[834,1194,"perfect"],[390,844,"clear"],[568,320,"perfect"],[320,568,"clear"],[430,320,"perfect"]]) {
    await size(width,height);
    assert.equal(await read('openStory("'+kind+'")'),true);
    await check(kind==="perfect"?4:3);
    assert.equal(await focus(),"close");
    assert.equal(await read('document.querySelector("#finale").getAnimations({subtree:true}).length'),0);
    assert.equal(await read('document.querySelector("#finale h2").textContent'),kind==="clear"?"全46島クリア！":"全46島でマスター！");
    await delay(360);
    await key("Escape");
    assert.equal(await read('calls.at(-1)'),"close "+kind);
    await delay(360);
  }
  await media("no-preference");
  await size(1194,834);
  await read('calls.length=0;openStory("perfect")');
  const start=await stage();
  await size(834,1194);
  const portrait=await stage();
  await delay(3200);
  assert.equal(await read('document.querySelector("#finale h2").textContent'),"天頂に集う星");
  assert.deepEqual(await stage(),portrait);
  await size(568,320);
  const low=await stage();
  await delay(3600);
  assert.deepEqual(await stage(),low);
  await size(834,1194);
  assert.deepEqual(await stage(),portrait);
  await size(1194,834);
  assert.deepEqual(await stage(),start);
  await check(4);
  assert.equal(await focus(),"close");
  await key("ArrowRight");
  await key("Enter");
  assert.deepEqual(await stage(),start);
  await media("reduce");
  await delay(150);
  assert.equal(await focus(),"close");
  await read('document.querySelector("#finale").close()');
  await delay(90);
  assert.deepEqual(await read("calls"),["start perfect","start perfect","skip perfect","close perfect"]);
  assert.equal(await read('!document.querySelector("#finale") && beforeFinale===JSON.stringify(localStorage)'),true);
  console.log("終幕2種、再鑑賞・スキップ・連打・表示切替・視差低減・フォーカス復帰・保存不変を確認");
});
