"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,send,run,read,tap,key,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const players=[
    {name:"テスト",records:{"0-0":1},newRoute:true},
    {name:"テスト",records:Object.fromEntries(ids.slice(0,10).map(id=>[id,1])),days:[20240229],bossBest:{eclipse1:{always:0}}},
    {name:"観測チーム",records:{"0-0":3},days:[20240301]}
  ];
  const menu=n=>".profileRow:nth-child("+n+") .managePlayer";
  const data=()=>run(ui=>ui.data());
  seeds.splice(0,seeds.length,...players);
  for (const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true,{opening:true});
    await tap("#openingPlayer");
    await tap(menu(2));
    await run(ui=>{
      ui.focus("#resetScope .close");
      if (current!==0 || ui.text("#managedPlayer")!=="テスト（2番目）★10") throw Error("管理対象");
      for(const s of ["#resetScope","#managedPlayer","#renamePlayer","#resetIslands","#resetPlayer","#deletePlayer"]) {
        const b=$(s),r=b.getBoundingClientRect();
        if (!b.checkVisibility() || b.scrollWidth>b.clientWidth+1 || r.top<0 || r.bottom>innerHeight)
          throw Error("管理画面の見切れ "+s);
      }
    });
    await tap("#deletePlayer");
    await run(ui=>{
      ui.focus("#resetCancel");
      if(ui.text("#resetTarget")!=="テスト（2番目）★10" || !ui.text("#resetWarning").includes("名前とすべて"))
        throw Error("削除対象と範囲");
      for(const s of ["#resetTitle","#resetTarget","#resetWarning","#resetCancel","#resetConfirm"]) {
        const r=$(s).getBoundingClientRect();
        if(r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight) throw Error("削除確認の見切れ "+s);
      }
    });
    await key("Enter",true);
    await run(ui=>ui.focus("#deletePlayer"));
    await key("Escape");
    await run((ui,s)=>ui.focus(s),menu(2));
    assert.deepEqual(await data(),{current:0,profiles:players});
  }

  // 旧戦の権利は管理対象者の履歴で判定し、現在の人の画面と記録は保つ。
  await send("Emulation.setDeviceMetricsOverride",{width:1024,height:768,deviceScaleFactor:1,mobile:true});
  await load(true);
  await run((ui,s)=>{
    ui.click("#player");ui.click(s);ui.click("#resetIslands");ui.click("#resetConfirm");
    if (!$("#players:modal") || current!==0) throw Error("他の人の初期化");
  },menu(2));
  let saved=await data();
  assert.deepEqual(saved.profiles[0],players[0]);
  assert.deepEqual(saved.profiles[1],{name:"テスト",records:{},newRoute:false,world:0,style:"D",days:[20240229],bossBest:players[1].bossBest});
  assert.deepEqual(saved.profiles[2],players[2]);
  await run((ui,s)=>{ui.click(s);ui.click("#resetPlayer");ui.click("#resetConfirm");},menu(2));
  assert.deepEqual((await data()).profiles[1],{name:"テスト",records:{},world:0,style:"D"});

  // 各人で異なる打数を中断。先頭を削除しても、同名の人と選択中の人の続きは別々。
  await load(true);
  await run(ui=>{
    for(let i=0;i<3;i++) {
      if(i) {ui.click("#player");ui.click(".profileRow:nth-child("+(i+1)+") [aria-pressed]");}
      ui.click('[data-stage="0-0"]');
      ui.click("#start");ui.click("#modes button");
      for(let n=0;n<=i;n++) ui.press(ui.nextKey());
      ui.click("#back");
    }
    ui.click("#player");
  });
  const before=await data();
  await run((ui,s)=>{
    ui.click(s);
    const repeat=id=>$(id).dispatchEvent(new MouseEvent("click",{detail:1,clientX:115,clientY:120,cancelable:true}));
    repeat("#deletePlayer");repeat("#resetConfirm");
    if(!$("#resetDialog:modal")) throw Error("連打で削除");
    const write=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("保存不可");};
      ui.click("#resetConfirm");
      ui.focus("#resetCancel");
      if($("#resetError").hidden || profiles.length!==3 || current!==2) throw Error("保存失敗");
    } finally { Storage.prototype.setItem=write; }
  },menu(1));
  assert.deepEqual(await data(),before);
  await delay(450);
  await tap("#resetConfirm");
  assert.deepEqual(await data(),{current:1,profiles:before.profiles.slice(1)});
  await run(ui=>{
    ui.click("#players .close");
    if(ui.text("#nickname")!=="観測チーム") throw Error("別人に切替");
    ui.click("#start");ui.click("#continue");
    if(round.count!==3) throw Error("現在の人の続き");
    ui.click("#back");ui.click("#player");ui.click(".profileRow:first-child [aria-pressed]");ui.click("#start");ui.click("#continue");
    if(round.count!==2) throw Error("削除後の同名の人の続き");
    ui.click("#back");ui.click("#player");ui.click(".profileRow:nth-child(2) [aria-pressed]");ui.click("#player");
  });
  saved=await data();
  await run((ui,s)=>$(s).focus(),menu(2));
  await key("Enter");
  await key("Tab");
  await run(ui=>ui.focus("#renamePlayer"));
  for(let i=0;i<3;i++) await key("Tab");
  await run(ui=>ui.focus("#deletePlayer"));
  await key("Enter",true);
  await run(ui=>ui.focus("#resetCancel"));
  await key("Tab");
  await key("Enter");
  assert.deepEqual(await data(),{current:0,profiles:saved.profiles.slice(0,1)});
  await run(ui=>{
    if(current!==0 || ui.text("#nickname")!=="テスト") throw Error("削除後の先頭");
    ui.click("#start");ui.click("#continue");
    if(round.count!==2) throw Error("先頭の中断分");
  });
  await load();
  await run(ui=>{
    ui.click("#player");ui.click(".managePlayer");
    if (!$("#deletePlayer").disabled || !$("#lastPlayer").checkVisibility()) throw Error("最後の1人");
    $("#deletePlayer").click();
    if ($("#resetDialog").open || ui.data().profiles.length!==1) throw Error("最後の1人の削除");
  });
  console.log("管理対象・同名・削除・中断と行番号・旧戦・保存失敗・再読込・最後の1人・連打・縦横・キーボード OK");
});
