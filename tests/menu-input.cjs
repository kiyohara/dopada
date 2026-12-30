// 実際のキー・タッチ・マウスと、キー操作から生成されるクリックを区別する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,read,run,key,tap,load,seeds,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:true,lastIsland:ids[5],
    records:Object.fromEntries(ids.slice(0,12).map(id=>[id,1]))});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const mouse=async selector=>{
    const point=await run((ui,s)=>{
      const b=$(s);
      b.scrollIntoView({block:"nearest"});
      const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      if(!b.contains(document.elementFromPoint(x,y))) throw Error("クリック不可 "+s);
      return {x,y};
    },selector);
    for(const type of ["mouseMoved","mousePressed","mouseReleased"])
      await send("Input.dispatchMouseEvent",{type,...point,button:"left",clickCount:1});
  };
  const hints=async shown=>assert.deepEqual(await read('$$(".keyHints").map(e=>Number(getComputedStyle(e).opacity))'),shown?[1,1]:[0,0]);
  const accessible=async()=>{
    const {nodes}=await send("Accessibility.getFullAXTree");
    const text=nodes.filter(n=>!n.ignored && n.role.value==="StaticText").map(n=>n.name.value).join("");
    assert.match(text,/矢印.*選択.*Enter.*決定.*Esc.*Tab.*練習中のメニュー/s);
  };
  // 矢印で選択中の項目をスクロールした分を除いて、各ボタンの位置とサイズを照合。
  const layout=()=>run(()=>{
    const d=$("dialog[open]"), hint=d.querySelector(".keyHints");
    if(!hint || hint.textContent.indexOf("練習中のメニュー")<0 || d.scrollWidth>d.clientWidth+1)
      throw Error("選択画面の案内と幅 "+innerWidth);
    return [...d.querySelectorAll("button")].filter(b=>b.getClientRects().length).map(b=>{
      const r=b.getBoundingClientRect();
      return [r.x,r.y+d.scrollTop,r.width,r.height].map(Math.round);
    });
  });
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await hints(false);
    await mouse("#start");
    const island=await layout();
    await hints(false);
    if(width===1194) await accessible();
    await key("Shift");
    await key("a");
    await read('window.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",ctrlKey:true}))');
    await delay(100);
    await hints(false);
    await key("ArrowUp",true);
    await run(ui=>ui.focus("#modes button"));
    await hints(true);
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:2,y:2});
    await read('$("#difficultyTitle").click()');
    await hints(true);
    assert.deepEqual(await layout(),island);
    await tap("#modes button");
    await hints(false);
    assert.ok(await read('round.hint==="always" && round.count===0'));
    await key("r");await key(" ");
    await hints(false);
    await key("Escape");await key("Enter",true);
    await hints(true);
    await run(ui=>ui.focus("#continue"));
    await key("Escape");
    await tap("#lab");
    await mouse("#arenaBoss");
    await mouse("[data-battle=keys]");
    const boss=await layout();
    await hints(false);
    if(width===1194) await accessible();
    await key("ArrowRight");
    await hints(true);
    await run(ui=>ui.focus("#bossModes button:nth-child(2)"));
    assert.deepEqual(await layout(),boss);
    await mouse("#bossTitle");
    await hints(false);
    assert.deepEqual(await layout(),boss);
    await key("Escape");
    await run(ui=>ui.focus("[data-battle=keys]"));
    await key("Enter",true);
    await hints(true);
    await run(ui=>ui.focus("#bossModes button"));
    await key("Escape");await key("Escape");
    await load(true);
    await run(ui=>ui.play("#start","1-0",1));
    await delay(450);
    const before=await run(ui=>ui.data());
    await mouse("#again");
    await hints(false);
    const retry=await layout();
    await key("Tab");
    await hints(true);
    assert.deepEqual(await layout(),retry);
    await read('$("#backToResult").scrollIntoView({block:"nearest"})');
    await tap("#backToResult");
    await hints(false);
    await run(ui=>ui.focus("#again"));
    assert.deepEqual(await run(ui=>ui.data()),before);
    console.log(width,height,"操作方法・位置・再開・ボス復帰 OK");
  }
});
