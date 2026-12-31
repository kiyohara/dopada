"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,read,run,load,seeds,key,tap})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const records=n=>Object.fromEntries(ids.slice(0,n).map(id=>[id,3]));
  const old=await run(()=>{
    const questions=bossQuestions().join("");
    return {v:1,mode:"always",stars:120,questions,events:Array.from(questions,(_,i)=>[100*i,0])};
  });
  const kept={
    days:[20240228,20240229,20240301],
    dopa:{balance:130,owned:["blade","aurora","sun"],tone:"blade",keyboard:"aurora",partner:"sun"},
    bossBest:{eclipse1:{always:5000},keys:{none:0},training:{always:3500}},
    bossClears:["words"],bossReplay:old
  };
  const first={name:"テスト",records:records(46),course:2,lastIsland:ids[11],vowelFirst:true,...kept};
  const other={name:first.name,records:records(14),world:0,style:"A"};
  seeds.splice(0,seeds.length,first,other);
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true,{opening:true});
    await tap("#openingPlayer");
    await run(ui=>{
      if(!ui.text("#profiles [aria-pressed=true]").includes("テスト（1番目）") ||
         !$("#profiles .managePlayer").ariaLabel.includes("テスト（1番目）") ||
         !ui.text("#profiles .profileRow:nth-child(2) [aria-pressed]").includes("テスト（2番目）")) throw Error("同名の対象");
      $("#newName").value="追加用";
      if($("#players").scrollWidth>$("#players").clientWidth) throw Error("一覧の横幅");
    });
    await tap("#profiles [aria-pressed=true] + .managePlayer");
    await tap("#resetIslands");
    await run(ui=>{
      ui.focus("#resetCancel");
      if(ui.text("#resetTarget")!=="テスト（1番目）★138" || !ui.text("#resetWarning").includes("再解放後"))
        throw Error("対象と保存範囲");
      for(const s of ["#resetTitle","#resetTarget","#resetWarning","#resetCancel","#resetConfirm"]) {
        const r=$(s).getBoundingClientRect();
        if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight) throw Error("確認の見切れ "+s);
      }
    });
    await key("Enter",true);
    assert.deepEqual(await run(ui=>ui.data().profiles),seeds);
    await tap("#resetPlayer");
    await run(ui=>{ui.focus("#resetCancel");if(!ui.text("#resetWarning").includes("名前だけ")) throw Error("全消去");});
    await key("Escape");
    await tap("#resetScope .close");
    await tap("#profiles .profileRow:nth-child(2) [aria-pressed]");
    await tap("#openingPlayer");
    await tap("#profiles [aria-pressed=true] + .managePlayer");
    await tap("#resetIslands");
    assert.match(await run(ui=>ui.text("#resetTarget")),/テスト（2番目）/);
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await load(true);
  await run(ui=>{
    ui.click("#bossGate");ui.click("#bossModes button");ui.press(ui.nextKey());
    ui.click("#back");ui.click("#bossLeave");
    ui.click("#player");
    // 同じ位置への連打は、次の画面の確定操作として受け取らない。
    const click=s=>$(s).dispatchEvent(new MouseEvent("click",{detail:1,clientX:100,clientY:100,cancelable:true}));
    ui.click("#profiles [aria-pressed=true] + .managePlayer");
    click("#resetIslands");click("#resetConfirm");
    if(!$("#resetDialog").open || !attempts().has("keys")) throw Error("連打で消去");
    const save=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw Error("保存不可");};
      ui.click("#resetConfirm");ui.focus("#resetCancel");
      if($("#resetError").hidden || !attempts().has("keys") || starCount()!==138) throw Error("失敗時の復旧");
    } finally { Storage.prototype.setItem=save; }
  });
  const before=await run(ui=>ui.data());
  await run(ui=>{
    ui.click("#resetConfirm");$("#resetConfirm").click();
    ui.map(0,"0-0");
    if(attempts().size || !$("#bossGate").hidden || $("#kiiboMap").dataset.level!=="1") throw Error("初期化");
  });
  const after=await run(ui=>ui.data());
  assert.deepEqual(after.profiles[1],before.profiles[1]);
  assert.deepEqual(after.profiles[0],{name:first.name,records:{},world:0,style:"D",newRoute:false,...kept});
  await load();
  await run(ui=>{
    ui.map(0,"0-0");
    if(dopa.tone()!=="blade" || document.body.dataset.keyboard!=="aurora" || document.body.dataset.partner!=="sun" ||
       !ui.text("#dayDetails strong").includes("三つ星") || bossReady("eclipse1")) throw Error("装備・日数・旧戦");
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetIslands");ui.click("#resetConfirm");
    if(!passExam(0) || bossReady("eclipse1") || !passExam(1)) throw Error("再到達前の旧戦");
  });
  await load();
  await run(ui=>{
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
    if(!ui.text("#bossModes").includes("5,000")) throw Error("旧戦のベスト");
    ui.click("#bossMenu .watchReplay");
    if(!round?.playback || round.stars!==120) throw Error("旧録画の再生");
  });
  await key("Escape");
  await load();
  assert.ok(await read("passExam(2) && bossReady('words')"));
  await load();
  assert.ok(await read('$("#bossGate .bossMark") && !!$("#wordGate .bossMark")'));
  await run(ui=>{
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");ui.map(0);
  });
  assert.deepEqual(await run(ui=>ui.data().profiles[0]),{name:first.name,records:{},world:0,style:"D"});
  // 第10島の通常完走でも、元から旧戦がある人のみ再解放する。
  for(const legacy of [true,false]) {
    seeds.splice(0,seeds.length,{name:"Test",records:records(10),newRoute:!legacy || undefined});
    await load(true);
    await run(ui=>{
      ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetIslands");ui.click("#resetConfirm");
      const data=ui.data();
      data.profiles[0].records=Object.fromEntries(bridgeKeys.slice(0,9).map(id=>[id,1]));
      data.profiles[0].world=1;
      data.profiles[0].lastIsland="1-4";
      localStorage.setItem("dopada.profiles.v4",JSON.stringify(data));
    });
    await load();
    await run(ui=>{
      ui.map(9,"1-4");
      ui.click("#start");ui.click("#modes button");
      for(let n=0;n<30;n++) ui.press(ui.nextKey());
      if(!$("#finish").open) throw Error("第10島の完走");
    });
    await load();
    assert.equal(await read('bossReady("eclipse1")'),legacy);
  }
  console.log("対象・同名・取消・連打・保存失敗・装備・日数報酬・再解放・旧戦再生・全消去 OK");
});
