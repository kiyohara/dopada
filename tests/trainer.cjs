// node tests/trainer.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({load,run,read,send,seeds,key,delay})=>{
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const reduce=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
  await size(1194,834);
  await load();
  await run(ui=>{
    ui.click("#start");
    ui.click("#modes button");
    ui.press(ui.nextKey());
    if($("#trainer") || !$("#combo span").getAnimations().length) throw Error("通常練習の反応");
  });
  await key("Escape");
  // 長文の実際の盤面を使い、規定打数とコンボを別々に演出へ渡す。
  // 架空の長時間演習で報酬や記録を変更しない。
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",records:Object.fromEntries(ids.map(id=>[id,1]))});
  await load(true);
  await run(()=>{
    choose(3,4);
    startStage();
    document.body.classList.add("endless");
    trainerArt("start",{endless:true});
    const machine=$("#trainer"), check=(ok,msg)=>{if(!ok) throw Error(msg);};
    check(machine && getComputedStyle(machine).pointerEvents==="none","演習開始");
    for(let i=1;i<=180;i++){
      trainerArt("hit",{endless:true,count:i,combo:i});
      check(+machine.dataset.open===Math.floor(i%100/20),"装甲の進行 "+i);
    }
    check(+machine.dataset.heat===3 && machine.querySelectorAll(".trPlate").length===8,"発光と装甲");
    trainerArt("miss",{endless:true,count:180,combo:0});
    check(+machine.dataset.open===4 && +machine.dataset.heat===0,"誤打で装甲を巻き戻さない");
    trainerArt("pause",{endless:true,count:180,combo:0});
    check(machine.hidden && !$("#combo").getAnimations({subtree:true}).length,"休憩");
    trainerArt("resume",{endless:true,count:180,combo:0});
    check(!machine.hidden && $$("#trainer").length===1 && +machine.dataset.open===4,"再開");
  });

  await run(()=>{
    const machine=$("#trainer"), display=$("#combo");
    document.body.classList.remove("lightFX");
    const total=machine.querySelectorAll("*").length;
    for(const [n,tier] of [[3,1],[100,2],[250,3],[500,4],[1000,5]]){
      drawCombo({combo:n});
      trainerArt("hit",{endless:true,count:n,combo:n});
      if(+display.dataset.burst!==tier || !display.querySelector(".comboWave")?.getAnimations().length)
        throw Error("節目 "+n);
    }
    for(let n=1;n<=2048;n++) trainerArt("hit",{endless:true,count:n,combo:n});
    if($$("#trainer").length!==1 || machine.querySelectorAll("*").length!==total ||
       display.querySelectorAll(".comboWave").length!==1 || display.getAnimations({subtree:true}).length>2 ||
       machine.getAnimations({subtree:true}).length>10) throw Error("連打で残留");
    document.body.classList.add("lightFX");
    trainerArt("hit",{endless:true,count:500,combo:500});
    if(machine.getAnimations({subtree:true}).length || $(".comboWave").getAnimations().length) throw Error("軽量");
    document.body.classList.remove("lightFX");
  });
  await reduce("reduce");
  await delay(100);
  for(const [w,h] of [[1194,834],[834,1194],[768,768],[390,844],[568,320],[320,568]]){
    await size(w,h);
    await run(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const hit=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
      const target=box("#target");
      for(const n of [100,1000,12500,100000,1000000]){
        drawCombo({combo:n});
        trainerArt("hit",{endless:true,count:n,combo:n});
        const digits=box("#combo span"), badge=box("#combo");
        if($("#combo span").textContent!==String(n) || digits.left<badge.left || digits.right>badge.right ||
           digits.top<badge.top || digits.bottom>badge.bottom || badge.right>innerWidth ||
           ["#target","#romajiReading","#keyboard","#finger","#progress"].some(s=>hit(badge,box(s))) ||
           target.x!==box("#target").x || target.y!==box("#target").y) throw Error("コンボ配置 "+innerWidth+"×"+innerHeight+" "+n);
        if($("#trainer").getAnimations({subtree:true}).length || $("#combo").getAnimations({subtree:true}).length)
          throw Error("動き低減");
      }
    });
  }
  await run(()=>{
    trainerArt("finish",{endless:true,count:1000,combo:1000});
    trainerArt("stop");
    if($("#trainer,.comboWave")) throw Error("終了後の残像");
  });
  await reduce("no-preference");
  seeds.splice(0,seeds.length,{name:"Test",world:1,records:records(20)});
  await size(1194,834);
  await load(true);
  await run(ui=>{
    ui.click("#bossGate");
    ui.click("#bossModes button");
    ui.press(ui.nextKey());
    if($("#trainer") || !$("#combo span").getAnimations().length) throw Error("ボス戦の反応");
  });
  console.log("通常・ボス・演習の反応、装甲、再開、連打、軽量と低減、7桁までの表示と終了 OK");
});
