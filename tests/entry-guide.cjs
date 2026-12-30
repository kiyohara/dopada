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
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320],[430,320],[390,844]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true,{opening:true});
    await tap("#openingHelp");
    await run(ui=>{
      ui.focus("#guideBody");
      const cards=$$("#guideQuick article");
      if(cards.length!==3 || !$("#guideSettings").hidden || $("#guideDev").open)
        throw Error("図解の初期表示");
      const [start,order,route]=cards;
      if(!/ホームポジション.*指運び/.test(start.querySelector("h3").innerText) ||
         start.querySelector(".bumps").textContent!=="fj" || !/突起.*左の人さし指は f、右は j/.test(start.innerText))
        throw Error("指の出発点");
      const rows=[...order.querySelectorAll(".flightExample")];
      if(!order.querySelector("h3").innerText.includes("左から順に") || rows.length!==3 ||
         origin.G!=="F" || origin.E!=="D" || fingers[home.indexOf("D")]!=="中指" || fingers[home.indexOf("F")]!=="人さし指")
        throw Error("入力順と本編の運指");
      const examples=[["g→f",/左の人さし指で g .*f に戻って打ちます/],
        ["e→f",/左の中指で e .*左の人さし指で f/],["g",/左の人さし指で g .*f は押さずに指を戻します/]];
      rows.forEach((row,i)=>{
        const [keys,description]=examples[i], diagram=row.querySelector(".flightDiagram");
        if(diagram.textContent!==keys || diagram.children.length!==keys.length ||
           [...diagram.querySelectorAll("kbd")].map(k=>k.textContent).join("→")!==keys ||
           !description.test(row.querySelector("p").innerText)) throw Error("キーと指の対応 "+keys);
      });
      if(!/最後まで打つとクリア.*成績画面で次の島.*地図では島を選び、Enter でレベル選択/s.test(route.innerText))
        throw Error("島の進行");
      const body=$("#guideBody");
      if(body.scrollWidth>body.clientWidth+1 || (innerWidth>=800 && body.scrollHeight>body.clientHeight+1))
        throw Error("図解の表示範囲 "+innerWidth);
      for(const diagram of $$(".flightDiagram")) {
        if(diagram.ariaHidden!=="true" || diagram.scrollWidth>diagram.clientWidth+1 ||
           diagram.getBoundingClientRect().right>diagram.nextElementSibling.getBoundingClientRect().left)
          throw Error("図と本文の干渉 "+innerWidth);
      }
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
