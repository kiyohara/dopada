// node tests/kiibo.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function layout(ui) {
  const el=s=>document.querySelector(s);
  const partner=el("#kiiboPlay");
  if(el("#strokeGuide")) throw Error("案内の重複");
  const box=partner.getBoundingClientRect();
  if(!box.width || box.left<0 || box.top<0 || getComputedStyle(partner).pointerEvents!=="none")
    throw Error("案内の位置");
  for(const s of ["#remaining","#combo","#target","#returnGuide","#finger","#recallHint","#romajiReading","#message","#keyboard","#drive"]) {
    const r=el(s).getBoundingClientRect();
    if(r.width && r.height && r.left<box.right-1 && r.right>box.left+1 && r.top<box.bottom-1 && r.bottom>box.top+1)
      throw Error("相棒と重複 "+s+" "+innerWidth+"×"+innerHeight);
  }
  if(el("#message").scrollHeight>el("#message").clientHeight+1) throw Error("案内の高さ "+innerWidth+" "+ui.text("#message"));
  const a=el("#target").getBoundingClientRect(), b=el("#keyboard").getBoundingClientRect();
  return [a.x,a.y,b.x,b.y];
}

checkInChrome(async({seeds,send,load,run,read,key,tap,delay})=>{
  const seed=(i,records)=>({name:"Test"+i,world:0,records});
  seeds.splice(0,seeds.length,seed(0,{}),seed(1,{"0-0":3,"0-1":2}),
    seed(2,{...records(6),"1-1":1}),seed(3,records(20)),seed(4,records(1)));
  await load(true);
  const level=()=>read('Number(document.querySelector(".island[aria-pressed=true] #kiiboMap").dataset.level)');
  assert.equal(await level(),1);
  await tap("#prizes");
  await run(ui=>{
    if(ui.text('#showcase [data-effect=kiibo] .progress')!=="Lv.1" ||
       document.querySelector('#showcase [data-effect=kiibo] .starSymbol')) throw Error("初期形態");
    ui.click("#collection .close");ui.player(1);
    ui.play("#start","0-2",1);
    ui.cutin();
  });
  await delay(450);
  await key("Enter",true);
  await run(ui=>{
    ui.result("#routes button");
    if(document.querySelector("#rank #kiiboWin")?.dataset.level!=="2") throw Error("結果の成長");
    const host=document.querySelector("#kiiboWin");
    if(host.querySelector("svg").getBoundingClientRect().width<host.getBoundingClientRect().width-1) throw Error("結果の相棒の大きさ");
    ui.click("#routes button");
    if(!document.querySelector(".ascentBeacon #kiiboMap")) throw Error("移動中の同行");
    ui.click("#skipTrip");
  });
  await key("Escape");
  assert.equal(await level(),2);
  await load();
  assert.equal(await level(),2);
  await run(ui=>{
    ui.play("#start","0-2",2);
    if(!ui.detailText("#resultBest").includes("更新！") || document.querySelector("#kiiboWin > span").dataset.motion!=="win")
      throw Error("自己ベストの祝福");
    ui.click("#return");
    ui.player(2);
    ui.play("#start","1-2",3);
    ui.cutin();
    if(ui.text("#unlockMore")!=="★22鍵盤の波紋Lv.2正解のたびに同じ段の隣まで光る") throw Error("飛び越しと同時解放");
    ui.click("#unlockCutin");ui.click("#return");
    ui.play("#start","1-2",1);
    if(!document.querySelector("#unlockCutin").hidden || ui.detailText("#resultBest").includes("更新")) throw Error("誤祝い");
    ui.click("#return");
  });
  assert.equal(await level(),3);
  await run(ui=>{
    ui.player(4);ui.play("#start","0-1",3);
    if(ui.text("#unlockName")!=="ミラーボール" || ui.text("#unlockMore")!=="★6翼のキーボLv.2いつも一緒打鍵に合わせて応援") throw Error("同時進化");
    ui.click("#unlockCutin");ui.click("#return");
    ui.player(0);ui.click("#start");ui.click("#modes button");
    const motion=()=>document.querySelector("#kiiboPlay > span").dataset.motion;
    if(motion()!=="hello" || !ui.text("#message").includes("fとjの突起") ||
       ui.text("#finger")!=="左手の人さし指") throw Error("あいさつと初回案内");
  });
  await delay(3820);
  await run(ui=>{
    const motion=()=>document.querySelector("#kiiboPlay > span").dataset.motion;
    if(motion()!=="hint" || !ui.text("#message").includes("fとjの突起") ||
       ui.text("#finger")!=="左手の人さし指") throw Error("迷ったときも最初の案内を維持");
    ui.press("z");ui.press("z");
    if(motion()!=="miss" || !ui.text("#message").includes("左の人さし指はf")) throw Error("連続ミス");
    ui.press("f");ui.press("z");ui.press("z");
    if(!ui.text("#message").includes("右手の人さし指でjを押す")) throw Error("指の助言を優先");
    for(let i=2;i<=16;i++) {
      ui.press(ui.nextKey());
      if(i===11 && (motion()!=="spin" || ui.text("#message")!=="10連続！")) throw Error("10コンボ");
      if(i===12 && !ui.text("#message").includes("続けてもう1回j")) throw Error("同字の案内を優先");
      if(i===16 && motion()!=="boost") throw Error("OD最大");
    }
    ui.click("#back");ui.click("#start");ui.click("#continue");
    if(ui.text("#count")!=="16" || motion()!=="hello") throw Error("再開");
    ui.click("#back");ui.player(3);
  });
  assert.equal(await level(),3);
  await run(ui=>{
    ui.click('[data-stage="0-1"]');ui.click("#start");ui.click("#modes button");
    for(let i=0;i<5 && ui.nextKey()!=="k";i++) ui.press(ui.nextKey());
    ui.press("k");
    if(!document.querySelector("#kiiboPlay.pulse")) throw Error("胸の反応");
    ui.click("#back");ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    for(let i=0;i<100;i++) ui.press(ui.nextKey());
    if(!document.querySelector("#bossResult[open] #kiiboWin")) throw Error("模擬戦完走");
    const saved=JSON.stringify(ui.data());
    ui.click("#bossResult .watchReplay");
    if(!document.body.matches(".replaying") || document.querySelector("#kiiboPlay > span").dataset.motion!=="idle" ||
        ui.text("#message").includes("出発準備")) throw Error("再生に声援");
    ui.click("#stopReplay");ui.click("#bossReturn");
    if(JSON.stringify(ui.data())!==saved) throw Error("再生後の記録");
  });
  // 実際に K と連続正解を含むリプレイを最後まで追う。
  await run(async ui=>{
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=keys]");ui.click("#bossModes button");
    let k=false;
    for(let n=0;n<200;n++) {
      const ch=ui.nextKey();
      k ||= ch==="k";
      ui.press(ch);
    }
    const saved=JSON.stringify(ui.data());
    ui.click("#bossResult .watchReplay");
    const host=document.querySelector("#kiiboPlay");
    let reacted=false;
    const observer=new MutationObserver(()=>{
      if(host.matches(".pulse") || host.firstElementChild.dataset.motion!=="idle" ||
         /連続！|パワー！|もう少し！/.test(ui.text("#message"))) reacted=true;
    });
    observer.observe(host,{attributes:true,subtree:true,attributeFilter:["class","data-motion"]});
    observer.observe(document.querySelector("#message"),{childList:true});
    for(let i=0;i<400 && ui.text("#count")!=="200";i++) await new Promise(done=>setTimeout(done,50));
    observer.disconnect();
    if(!k || reacted || ui.text("#count")!=="200") throw Error("再生時の打鍵反応");
    ui.click("#stopReplay");ui.click("#bossReturn");
    if(JSON.stringify(ui.data())!==saved) throw Error("再生で記録変更");
  });
  await load(true);
  await run(ui=>{ui.click("#start");ui.click("#modes button:nth-child(3)");});
  for(let i=0;i<11;i++) {
    await delay(200);
    await run(ui=>ui.press(ui.nextKey()));
    if(i>=9) assert.equal(await read('ui.text("#message")'),"10連続！");
  }
  await delay(1150);
  assert.equal(await read('ui.text("#message")'),"画面を見たまま、自分のペースで");
  await run(ui=>{
    ui.press("z");ui.press("z");
    if(ui.text("#message")!=="ひと呼吸。" || document.querySelector(".key.active,.key.base")) throw Error("ヒントなしの声援");
    ui.click("#back");
  });
  await load(true);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await run(ui=>{
    ui.player(3);
    ui.click('[data-stage="0-1"]');ui.click("#start");ui.click("#modes button");
    const el=s=>document.querySelector(s);
    const still=s=>!el(s).getAnimations({subtree:true}).length;
    ui.press("z");
    if(!still("#kiiboPlay") || getComputedStyle(el("#kiiboPlay .kbo-head")).transform==="none") throw Error("誤打の静止反応");
    for(let i=0;i<5 && ui.nextKey()!=="k";i++) ui.press(ui.nextKey());
    ui.press("k");
    const flash=getComputedStyle(el("#kiiboPlay"),"::after");
    if(!still("#kiiboPlay") || flash.content==="none" || flash.display==="none" || flash.backgroundImage==="none") throw Error("Kの静止反応");
  });
  await delay(500);
  await run(ui=>{
    if(document.querySelector("#kiiboPlay.pulse")) throw Error("K反応が残った");
    for(let i=Number(ui.text("#count"));i<24;i++) ui.press(ui.nextKey());
    const win=document.querySelector("#finish[open] #kiiboWin");
    if(win.getAnimations({subtree:true}).length || getComputedStyle(win.querySelector(".kbo-stars")).opacity!=="1" ||
       getComputedStyle(win.querySelector(".kbo-smile")).opacity!=="1") throw Error("結果の静止反応");
    ui.click("#return");
  });
  console.log("★0・6・20・同時解放・再挑戦・同行・声援・中断・切替 OK");

  for(const [width,height] of [[1194,834],[834,1194],[1024,768],[768,1024],[390,844],[320,568],[568,320],[844,390]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    for(const name of ["training","keys","words","eclipse1"]) {
      await run((ui,name)=>{
        ui.click("#lab");if(name!=="training") ui.click("#arenaBoss");ui.click("[data-battle="+name+"]");
        ui.click(name==="training" ? "#bossModes button" : "#bossModes [data-mode=none]");
        if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
        if(document.querySelector("#kiiboPlay").getAnimations({subtree:true}).length) throw Error("低減");
      },name);
      const before=await run(layout);
      await run((ui,name)=>{
        ui.press("z");ui.press("z");
        if(name==="words" && (!ui.text("#message").includes("次は") ||
           document.querySelector(".key.active,.key.base") || ui.text("#target .current")!=="?"))
          throw Error("次の語・非開示");
      },name);
      assert.deepEqual(await run(layout),before);
      await run(ui=>{ui.click("#back");ui.click("#bossLeave");});
    }
    await run(ui=>{
      ui.click('[data-stage="0-0"]');ui.click("#start");ui.click("#modes button");
      if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
    });
    await run(layout);
    await run(ui=>ui.click("#back"));
    await run(ui=>{
      ui.click('[data-stage="1-0"]');ui.click("#start");ui.click("#modes button");
      if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
      for(const k of "rfujtfyjrfujtf") ui.press(k);
    });
    const pair=await run(layout);
    await run(ui=>{
      const target=document.querySelector("#target").getBoundingClientRect();
      const label=document.querySelector("#returnGuide").getBoundingClientRect();
      if(label.left<target.right || label.right>innerWidth) throw Error("右の案内位置 "+innerWidth);
      ui.press("y");ui.press("j");
      ui.press("f");ui.press("f");
      if(!document.querySelector("#message.singleStart") || !ui.text("#message").includes("1文字だけ") ||
         ui.text("#count")!=="16") throw Error("連続ミス中の切替案内");
    });
    const single=await run(layout);
    assert.deepEqual(single.slice(1),pair.slice(1),"お題の高さと鍵盤の位置");
    await run(ui=>{
      const target=document.querySelector("#target").getBoundingClientRect();
      if(Math.abs(target.left+target.width/2-innerWidth/2)>1) throw Error("単打の中心");
      ui.press("r");
      if(document.querySelector("#message.singleStart") || ui.text("#message").includes("ここからは"))
        throw Error("切替案内の持ち越し");
      ui.click("#back");
    });
    console.log(width,height,"案内位置・低減・4戦・単打への切替 OK");
  }
});
