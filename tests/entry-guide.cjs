// node tests/entry-guide.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,run,load,read,tap,key,delay})=>{
  assert.equal(await read("document.title"),"DOPADA");
  await run(async()=>{
    const image=new Image();
    image.src=$('link[rel="icon"]').href;
    await image.decode();
    if(!image.naturalWidth || $('meta[property="og:title"]').content!=="DOPADA" ||
      !$('meta[name="description"]').content.includes("タッチタイピング")) throw Error("タイトルとアイコン");
    const cover=$('meta[property="og:image"]').content;
    if(cover!==$('meta[name="twitter:image"]').content || !cover.endsWith("/assets/replay-cover.png"))
      throw Error("共有画像");
    image.src="assets/replay-cover.png";
    await image.decode();
    if(image.naturalWidth!==1200 || image.naturalHeight!==630) throw Error("共有画像の寸法");
  });
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320],[390,844]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true,{opening:true});
    await tap("#openingHelp");
    await run(ui=>{
      ui.focus("#guideBody");
      if($$(".flightDiagram").length!==4 || !$("#guideSettings").hidden || $("#guideDev").open)
        throw Error("図解の初期表示");
      const [home,pair,single]=$$(".flightDiagram");
      if(home.textContent!=="fj" || pair.textContent!=="g→f" || single.textContent!=="g" ||
         single.children.length!==1 || !single.firstElementChild.matches("kbd") ||
         !single.nextElementSibling.nextElementSibling.textContent.includes("f には指を置きます"))
        throw Error("打つ文字だけを図示");
    });
    const panel=async n=>{
      await tap("#guideNav button:nth-child("+n+")");
      await run((ui,i)=>{
        const b=$("#guideBody");
        if(b.scrollTop || b.scrollWidth>b.clientWidth+1 || guide.scrollHeight>guide.clientHeight+1 ||
          b.children[i-1].hidden || !$("#guide .primary").getClientRects().length)
          throw Error("表示範囲 "+innerWidth+" "+i);
      },n);
    };
    await panel(2);await panel(3);
    const before=await read("sound.ariaPressed");
    await tap("#guideSound");
    assert.deepEqual(await read('[sound.ariaPressed,$("#guideSound").ariaPressed]'),[String(before!=="true"),String(before!=="true")]);
    await tap("#guideSound");
    await run(ui=>{ui.click("#guideDev summary");ui.click("#monitor");ui.click("#openLab")});
    assert.ok(await read('$("#perf").open && guide.open && $("#monitor").checked'));
    await key("Escape"); await delay(60);
    assert.ok(await read('!$("#perf").open && guide.open'));
    await key("Escape"); await delay(80);
    await run(ui=>ui.focus("#openingStart"));
    await tap("#openingStart");
    await tap("#help");
    assert.ok(await read('!$("#guideQuick").hidden && !$("#guideDev").open'));
    await key("Tab");
    await run(ui=>ui.focus("#guideNav button"));
    await key("Tab");await key("Tab");await key("Enter");
    assert.equal(await read('$("#guideSettings").hidden'),false);
    await key("Tab");
    await run(ui=>ui.focus("#guideSound"));
    await key("Escape");
    await run(ui=>{ui.click("#start");ui.click("#modes button");ui.press(ui.nextKey())});
    await tap("#help");await panel(3);
    await run(ui=>{ui.press(ui.nextKey());if(round.count!==1||round.since!==null)throw Error("中断")});
    await key("Escape");
    await run(ui=>{ui.press(ui.nextKey());if(round.count!==2)throw Error("復帰")});
    console.log(width,height,"タイトル・3ページ・設定・計測・復帰 OK");
  }
});
