"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({run,read,load,seeds,send})=>{
  const trainingReplay=await run(()=>{
    const questions=trainingKeys();
    return {v:1,mode:"always",stars:0,questions,events:Array.from(questions,(_,i)=>[100*i,0])};
  });
  const player={name:"星団",records:{"0-0":2},trainingReplay};
  seeds.splice(0,seeds.length,player,{...player,name:"衛星",replayCall:5});
  await load(true);
  const open=()=>run(ui=>{
    battle.showMenu("training");
    ui.click("#bossMenu .shareReplay");
  });
  const saved=()=>run(ui=>ui.data());
  await open();
  await run(ui=>{
    const field=$("#linkText"),choice=$("#replayCall");
    const reopen=()=>{
      ui.click("#closeLink");ui.click("#bossMenu .shareReplay");
      if(field.value || !$("#linkQR").hidden || !$("#linkActions").hidden) throw Error("古いリンク");
    };
    const select=value=>{
      choice.value=value;
      choice.dispatchEvent(new Event("change"));
    };
    if(choice.value!=="0") throw Error("初回の匿名");
    select("3");reopen();
    if(choice.value!=="0") throw Error("選択だけで保存");
    select("4");ui.click("#makeLink");reopen();
    if(choice.value!=="0" || ui.data().profiles[0].replayCall) throw Error("直接起動の失敗で保存");
    // 配信元だけ省略し、リンクの符号化・復号は本体を使う。
    replayLink.url=replayLink.encode;
    for(const code of [1,2,3,4,5,6,128,4223,193]) {
      const pair=code>=128;
      if(pair) {
        $("#callSky").selectedIndex=Math.floor((code-128)/64);
        $("#callEmblem").selectedIndex=code%64;
      }
      select(pair?"pair":String(code));
      ui.click("#makeLink");
      if(replayLink.decode(field.value)?.call!==code) throw Error("リンク番号");
      reopen();
      if(choice.value!==(pair?"pair":String(code)) || $("#callPreview").value!==replayLink.callName(code) ||
        $("#callPair").hidden===pair || !$("#clearCall").checkVisibility() ||
        ui.data().profiles[0].replayCall!==code) throw Error("候補の復元 "+code);
    }
    ui.click("#clearCall");reopen();
    if($("#callPreview").value!=="月影の飛龍") throw Error("作成前の匿名選択");
  });
  assert.deepEqual((await saved()).profiles,[{...player,replayCall:193},seeds[1]]);
  await load();
  await open();
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(()=>{
      const box=$("#replayShare");
      if($("#callSky").selectedIndex!==1 || $("#callEmblem").selectedIndex!==1 ||
         $("#callPreview").value!=="月影の飛龍" || box.scrollWidth>box.clientWidth ||
         !$("#makeLink").checkVisibility() || !$("#clearCall").checkVisibility()) throw Error("再読込・幅");
    });
  }
  await run(ui=>{
    replayLink.url=replayLink.encode;
    ui.click("#clearCall");
    const put=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("保存不可");};
      ui.click("#makeLink");
      const link=replayLink.decode($("#linkText").value);
      if (!link || link.call || !ui.text("#linkStatus").includes("保存できません") ||
          profiles[0].replayCall!==193 || ui.data().profiles[0].replayCall!==193) throw Error("保存失敗");
    } finally {Storage.prototype.setItem=put;}
    ui.click("#closeLink");ui.click("#bossMenu .shareReplay");
    ui.click("#clearCall");ui.click("#makeLink");
    ui.click("#closeLink");ui.click("#bossMenu .shareReplay");
    if($("#replayCall").value!=="0" || ui.data().profiles[0].replayCall!==undefined) throw Error("匿名に戻して再作成");
    ui.click("#closeLink");$("#bossMenu").close();
    switchPlayer(1);
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#renamePlayer");
    $("#renameName").value="天の川";ui.click("#renameSave");ui.click("#players .close");
    battle.showMenu("training");ui.click("#bossMenu .shareReplay");
    if($("#replayCall").value!=="5" || $("#callPreview").value!==replayLink.calls[5]) throw Error("別人・改名");
    const changed=ui.data();
    changed.profiles[1].replayCall=2;
    localStorage.setItem(saveKey,JSON.stringify(changed));
    ui.click("#clearCall");ui.click("#makeLink");
    if($("#linkText").value || ui.data().profiles[1].replayCall!==2 || $("#linkStatus").textContent!==conflictNotice)
      throw Error("別画面の更新を上書き");
  });
  await load();
  await run(ui=>{
    for(const action of ["#resetIslands","#resetPlayer"]) {
      ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click(action);ui.click("#resetConfirm");
      if (ui.data().profiles[1].replayCall!==(action==="#resetIslands"?2:undefined)) throw Error("初期化の範囲");
    }
  });
  for(const invalid of [7,127,4224,-1,1.5,"1",[2],{}]) {
    seeds[0].replayCall=invalid;
    await load(true);
    await open();
    assert.ok(await read('$("#replayCall").value==="0" && $("#callPreview").value==="匿名"'));
  }
  console.log("コールサインの作成時保存・定型・組み合わせ・匿名・再読込・別人・改名・初期化・不正値・競合 OK");
});
