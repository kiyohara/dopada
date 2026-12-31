"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

checkInChrome(async({load,seeds,send,read,run,tap,key})=>{
  const player = await run(()=>{
    const questions=bossQuestions().join("");
    return {
      name:"星団",records:{"0-0":3},days:[20240229],
      dopa:{balance:250,owned:["blade","aurora","sun"],tone:"blade",keyboard:"aurora",partner:"sun"},
      bossBest:{eclipse1:{always:0}},
      bossReplay:{v:1,mode:"always",stars:120,questions,events:Array.from(questions,(_,i)=>[100*i,0])}
    };
  });
  seeds.splice(0,seeds.length,player,{...player,style:"A"},{name:"星雲",records:{}});
  const snapshot=()=>run(ui=>ui.data());
  const menu=".profileRow:nth-child(2) .managePlayer";
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const input=text=>send("Input.insertText",{text});
  for (const [w,h] of [[320,568],[568,320],[834,1194],[1194,834]]) {
    await size(w,h);
    await load(true,{opening:true});
    await tap("#openingPlayer");
    await tap(menu);
    await tap("#renamePlayer");
    await run(ui=>{
      ui.focus("#renameName");
      if (ui.text("#renameTarget")!=="現在の名前星団（2番目）" || $("#renameName").value!=="星団" ||
          $("#renameName").maxLength!==$("#newName").maxLength) throw Error("対象・文字数");
      const d=$("#renameDialog");
      if (d.scrollWidth>d.clientWidth+1 || d.scrollHeight>d.clientHeight+1) throw Error("名前変更の見切れ");
    });
    await input("01234567890");
    assert.equal(await read('$("#renameName").value'),"0123456789");
    await tap("#renameCancel");
    await run(ui=>ui.focus("#renamePlayer"));
    await key("Enter");
    await input("取消");
    await key("Escape");
    await run(ui=>ui.focus("#renamePlayer"));
    assert.deepEqual(await snapshot(),{current:0,profiles:seeds});
  }
  await key("Enter");
  await run(ui=>{
    const field=$("#renameName");
    for (const value of ["　 "," 星雲 ","星団","01234567890"]) {
      field.value=value;
      field.dispatchEvent(new Event("input"));
      ui.click("#renameSave");
      if (!$("#renameDialog:modal") || $("#renameError").hidden) throw Error("名前の制約");
    }
    field.value=" 月面基地 ";
    field.dispatchEvent(new CompositionEvent("compositionstart"));
    $("#renameForm").requestSubmit();
    if ($("#renameDialog").dispatchEvent(new Event("cancel",{cancelable:true}))) throw Error("変換中の取消");
    field.dispatchEvent(new CompositionEvent("compositionend"));
    ui.click("#deletePlayer");
    if ($("#resetDialog").open || !$("#renameDialog:modal")) throw Error("編集中の誤操作");
  });
  assert.deepEqual(await snapshot(),{current:0,profiles:seeds});
  await tap("#renameSave");
  const expected=structuredClone(seeds);
  expected[1].name="月面基地";
  assert.deepEqual(await snapshot(),{current:0,profiles:expected});
  await run((ui,s)=>{
    ui.focus(s);
    if (current!==0 || !$(s).ariaLabel.includes("月面基地") || ui.text("#profiles").includes("番目"))
      throw Error("他の人の変更後の表示");
    ui.click(".managePlayer");ui.click("#renamePlayer");
  },menu);
  await input("流星隊");
  await key("Enter",true);
  expected[0].name="流星隊";
  assert.deepEqual(await snapshot(),{current:0,profiles:expected});
  await key("Escape");
  await run(ui=>{
    if (ui.text("#openingPlayer b")!=="流星隊" || ui.text("#nickname")!=="流星隊" || !$("#player").ariaLabel.endsWith("流星隊"))
      throw Error("タイトル・地図の名前");
  });
  await load();
  assert.deepEqual(await snapshot(),{current:0,profiles:expected});
  await run(ui=>{
    const link=replayLink.encode("eclipse1",profiles[current].bossReplay,3);
    if(!link || replayLink.decode(link).call!==3) throw Error("共有名");
    ui.click("#start");ui.click("#modes button");ui.press(ui.nextKey());ui.click("#back");
    ui.click("#player");ui.click(".managePlayer");ui.click("#renamePlayer");
    $("#renameName").value="惑星";
    const write=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("書込不可");};
      ui.click("#renameSave");
      if (!$("#renameDialog:modal") || $("#renameError").hidden || profiles[current].name!=="流星隊" ||
          ui.data().profiles[0].name!=="流星隊") throw Error("未保存時の保護");
    } finally { Storage.prototype.setItem=write; }
    ui.click("#renameSave");
    if (replayLink.encode("eclipse1",profiles[current].bossReplay,3)!==link) throw Error("名前が録画に混入");
    ui.click("#players .close");ui.click("#start");ui.click("#continue");
    if (round.count!==1 || profiles[current].name!=="惑星") throw Error("再保存・中断分");
    ui.click("#back");ui.click("#player");ui.click(".managePlayer");ui.click("#renamePlayer");
    const next=ui.data();
    next.profiles[0].name="別画面";
    localStorage.setItem(saveKey,JSON.stringify(next));
    $("#renameName").value="北極星";ui.click("#renameSave");
    if ($("#renameError").hidden || ui.data().profiles[0].name!=="別画面" || profiles[0].name!=="惑星")
      throw Error("他の画面での更新を保護");
  });
  // 初回は保存先が空でも1人目を改名できる。別タブの移動だけなら名前と両立する。
  await read("localStorage.removeItem(saveKey)");
  await load();
  await run(ui=>{
    ui.click("#player");ui.click(".managePlayer");ui.click("#renamePlayer");
    $("#renameName").value="一番星";ui.click("#renameSave");
    if (ui.data().profiles.length!==1 || ui.data().profiles[0].name!=="一番星") throw Error("初回の保存");
  });
  await load(true);
  await run(ui=>{
    ui.click("#player");ui.click(".managePlayer");ui.click("#renamePlayer");
    const moved=ui.data();
    moved.profiles[0].lastIsland="0-2";
    localStorage.setItem(saveKey,JSON.stringify(moved));
    $("#renameName").value="観測班";ui.click("#renameSave");
    if (ui.data().profiles[0].lastIsland!=="0-2" || profiles[0].lastIsland!=="0-2" ||
        ui.data().profiles[0].name!=="観測班") throw Error("別の画面での島選択");
  });
  console.log("名前の変更・同名・IME・取消・対象と記録保持・共有名・再読込・保存失敗と競合・縦横 OK");
});
