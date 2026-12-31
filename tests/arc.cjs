"use strict";
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({seeds,load,run,send,tap,delay,key})=>{
  seeds.splice(0,seeds.length,{name:"Test0",growth:{v:1,floor:{}},records:records(20),vowelFirst:true},{name:"Test1",records:{}});
  await load(true);
  for(let i=21;i<=30;i++) {
    await run((ui,n)=>{
      const check=(ok,msg)=>{if(!ok) throw Error(n+"島 "+msg)};
      const island=romaji.lessons[n];
      check(!$("#wordGate").hidden && $("#storyGate").hidden,"解放順");
      // 第22島を終えると、23・24の両方が見える。片方だけでは25に進めない。
      const map=$$("#islands button");
      check(map.length===(n===23 ? 24 : n),"地図");
      if(n===23 || n===24) {
        for(const id of ["voyage-words","voyage-particles"])
          check(map.some(b=>b.dataset.stage===id && !b.disabled),"選択可能 "+id);
        check(!map.some(b=>b.dataset.stage==="voyage-sail"),"両島の完走前に第25島が出現");
      }
      const sel='#islands [data-stage="'+island.id+'"]';
      if($(sel).ariaPressed!=="true") ui.click(sel);
      ui.click("#start");
      check($("#layoutOption input").checked,"文章の既定値");
      ui.click('#modes button:nth-child(3)');
      check(round.romaji==="phrase" && document.body.matches(".reading"),"文章表示");
      const letters=round.sequence.join("");
      if(n>=28) check(letters.length===[92,176,222][n-28],"打数");
      for(const c of letters) ui.press(c.toLowerCase());
      check($("#finish").open && ui.data().profiles[0].records[island.id]===3,"完走");
      const reward=({21:"鍵盤の波紋",22:"天輪の獅子",23:"紙吹雪",24:"星冠のキーボ",25:"極光のクジラ",27:"星空の大花火",28:"サイリウム",29:"天球のマンタ",30:"紙吹雪"})[n];
      if (reward) {
        check(!$("#unlockCutin").hidden && ui.text("#unlockName")===reward,"進化");
        ui.click("#unlockCutin");
      }
      check($("#bossFromResult").hidden===(n!==30),"結果の導線");
      if(n===30) check(ui.text("#routeNote").includes("琥珀の機関星") && starCount()===90 &&
        ui.text("#routes").includes("双星の発射台"),"ボス戦と第31島を選択");
      if(n<30) {
        check($("#routes button"),"次の島");
        ui.click("#return");
      } else ui.click("#bossFromResult");
    },i);
  }
  await run(ui=>{
    if(!$("#layoutStory input").checked) throw Error("物語の表示");
    ui.click("#bossModes button");
    const letters=round.sequence.join("");
    if(letters.length!==431 || !document.body.matches(".reading")) throw Error("長文戦");
    for(const c of letters.slice(0,20)) ui.press(c.toLowerCase());
    ui.click("#back"); ui.click("#bossLeave"); ui.click("#storyGate"); ui.click("#bossContinue");
    if(round.count!==20 || round.sequence.join("")!==letters) throw Error("中断した航路");
    for(const c of letters.slice(20)) ui.press(c.toLowerCase());
    const p=ui.data().profiles[0];
    if(!$("#bossResult").open || p.bossBest?.story || p.storyReplay.questions!==letters ||
       p.wordsReplay || starCount()!==90) throw Error("物語の記録");
    ui.click("#bossAgain");
    ui.click("#bossModes button");
    const next=round.sequence.join("");
    if(next===letters) throw Error("再挑戦の航路");
    for(const c of next) ui.press(c.toLowerCase());
    const saved=ui.data().profiles[0];
    if(!saved.bossBest?.story?.always || saved.storyReplay.questions!==next ||
       saved.dopa.balance!==p.dopa.balance+next.length*3) throw Error("通常完走の記録");
    ui.click("#bossReturn");
  });
  await load(false);
  await run(ui=>{
    const before=ui.data().profiles[0].dopa.balance;
    ui.click("#lab");ui.click("#arenaBoss"); ui.click("[data-battle=story]"); ui.click("#bossMenu .watchReplay");
    if(!round.playback || !document.body.matches(".reading")) throw Error("録画復元");
    ui.click("#stopReplay");
    if(ui.data().profiles[0].dopa.balance!==before || document.body.matches(".reading")) throw Error("再生後の復帰");
  });
  for (const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load();
    await delay(200);
    const summit='#islands [data-stage="story-bells"]';
    await tap("#kiiboTap");
    await run(()=>{
      if(!$("#kiiboTap").classList.contains("reply") || $("#difficulty").open) throw Error("キーボの反応");
    });
    await tap(summit+" .label");
    await run(()=>{if(!$("#difficulty").open) throw Error("頂上の島札")});
    await key("Escape");
    await tap(summit);
    await run(ui=>{
      if(!$("#difficulty").open || !$("#layoutOption input").checked) throw Error("頂上の選択");
      ui.click("#layoutOption input");
      ui.click("#modes button");
      if(document.body.matches(".reading")) throw Error("選択した表示");
      ui.press(round.sequence[0].toLowerCase());
    });
    await tap("#help");
    await run(ui=>{ui.click("#guideNav button:last-child");ui.click("#layoutHelp input")});
    await key("Escape");
    await run(ui=>{
      if(!document.body.matches(".reading") || round.count!==1) throw Error("表示変更と入力位置");
      ui.press(round.sequence[1].toLowerCase());
      if(round.count!==2) throw Error("表示変更後の入力");
    });
    await tap("#back");
    await delay(200);
    await tap("#storyGate");
    await run(ui=>{
      if(!$("#bossMenu").open || !$("#layoutStory input").checked) throw Error("最上段のボス");
      ui.click("#layoutStory input");
      ui.click("#bossModes button");
      if(!round.boss || document.body.matches(".reading") || round.sequence.length!==431) throw Error("物語戦の表示変更");
    });
  }
  console.log("20島から30島・★90・物語戦・中断・録画 OK");
});
