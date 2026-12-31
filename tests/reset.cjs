// node tests/reset.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

checkInChrome(async ({send,read,run,load,seeds,key,tap,delay})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  seeds.splice(0,seeds.length,
    {name:"Test0",records:{"0-0":2}},
    {name:"Test1",records:{"0-0":3,"0-1":2,"0-2":3,"0-3":2,"0-4":3},world:1});
  await load(true);
  assert.equal(await read('document.querySelector("#sound").ariaPressed'),"false");
  await run(ui=>{
    ui.click("#sound");
    ui.click("#start"); ui.click("#modes button"); ui.press(ui.nextKey());
    ui.click("#back");
    ui.player(1);
    ui.click("#start"); ui.click("#modes button");
    ui.press(ui.nextKey()); ui.press(ui.nextKey());
    ui.click("#back");
    ui.map(13,"1-0");
  });
  const original = await run(ui=>ui.data());
  async function confirmScreen() {
    await run(ui=>{
      if (!document.querySelector("#resetScope").open) ui.click("#profiles [aria-pressed=true] + .managePlayer");
      ui.click("#resetPlayer");
      ui.focus("#resetCancel");
      if (ui.text("#resetTarget")!=="Test1★13" || !ui.text("#resetWarning").includes("戻せません"))
        throw Error("対象と取り消せないことを明示");
    });
  }
  await run(ui=>ui.click("#player"));
  await confirmScreen();
  await key("Enter",true);
  assert.equal(await read('document.querySelector("#resetDialog").open'),false);
  await confirmScreen();
  await key("Escape");
  await confirmScreen();
  await tap("#resetCancel");
  assert.deepEqual(await run(ui=>ui.data()),original);
  await confirmScreen();
  await run(ui=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{ throw new Error("保存不可"); };
    try {
      ui.click("#resetConfirm");
      ui.focus("#resetCancel");
      if (!document.querySelector("#resetDialog[open]") || document.querySelector("#resetError").hidden)
        throw Error("保存失敗の表示");
      ui.click("#resetCancel"); ui.click("#resetScope .close"); ui.click("#players .close"); ui.map(13,"1-0");
      ui.click("#start"); ui.click("#continue");
      if (ui.text("#count")!=="2") throw Error("保存失敗で練習消失");
      ui.click("#back");
      ui.click("#sound"); ui.click("#sound");
    } finally { Storage.prototype.setItem=write; }
  });
  assert.deepEqual(await run(ui=>ui.data()),original);
  await run(ui=>ui.click("#player"));
  await confirmScreen();
  await tap("#resetConfirm");
  const result=await run(ui=>{
    ui.map(0,"0-0");
    if(document.querySelector("#kiiboMap").dataset.level!=="1") throw Error("相棒の初期化");
    if (document.querySelectorAll("#islands .island").length!==1 ||
        !ui.text("#nextReward").includes("虹色") || ui.text("#nickname")!=="Test1") throw Error("地図の初期化");
    ui.click("#prizes");
    if (Array.from(document.querySelectorAll("#showcase .available"),el=>el.dataset.effect).sort().join(" ")!=="confetti kiibo sticks" ||
        document.querySelector("#showChoices button")) throw Error("消去後のごほうび");
    ui.click("#collection .close");
    ui.click("#start");
    if (!document.querySelector("#continue").hidden) throw Error("消去後の再開");
    ui.click("#difficulty .close");
    return ui.data();
  });
  assert.equal(result.current,1);
  assert.deepEqual(result.profiles[0],original.profiles[0]);
  assert.deepEqual(result.profiles[1],{name:"Test1",records:{},world:0,style:"D"});
  await run(ui=>{
    ui.player(0); ui.map(2);
    ui.click("#start"); ui.click("#continue");
    if (ui.text("#count")!=="1") throw Error("別プレイヤーの中断");
    ui.click("#back"); ui.player(1);
  });
  // 共通ハーネスの自動ミュートを通さず、再読込後最初の操作と音源への通知を確認。
  const reload=async ()=>{
    await read("window.previousPage=true");
    await send("Page.reload");
    for (let i=0;i<100;i++) {
      await delay(30);
      if (await read('!window.previousPage && document.readyState==="complete" && !!document.querySelector("#nickname")?.textContent')) {
        return read(`(()=>{
          const cue=window.dopadaSound;
          window.calls=[];
          window.dopadaSound=(type,data)=>{ window.calls.push(type); cue(type,data); };
          return [document.querySelector("#sound").getAttribute("aria-pressed"),
            document.querySelector("#sound use").getAttribute("href"),
            document.querySelector("#starTotal .starSymbol")?.parentElement.textContent.trim()];
        })()`);
      }
    }
    throw Error("再読込");
  };
  assert.deepEqual(await reload(),["true","#soundIcon","0"]);
  await key("Enter");
  await key("f");
  assert.deepEqual(await read('window.calls.filter(x=>x!=="kiibo").slice(0,5)'),["enable","openingLeave","mapLeave","start","hit"]);
  assert.deepEqual(await reload(),["true","#soundIcon","0"]);
  await tap("#openingHelp");
  assert.deepEqual(await read("window.calls.filter(x=>x==='enable')"),["enable"]);
  await reload();
  await tap("#sound");
  assert.deepEqual(await read("window.calls"),["disable"]);
  assert.deepEqual(await reload(),["false","#muteIcon","0"]);
  await key("Enter");
  await key("f");
  assert.equal(await read("window.calls.includes('enable')"),false);
  // テスト用の一人分の記録で、画面遷移をまたぐ同じ位置への連打を再現する。
  seeds.length=1;
  for (const [width,height] of [[1024,768],[834,1194],[390,844]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#brand");
    await tap("#openingPlayer");
    const point=await run(ui=>{
      ui.click("#profiles [aria-pressed=true] + .managePlayer");
      const a=document.querySelector("#resetPlayer").getBoundingClientRect();
      ui.click("#resetPlayer");
      const b=document.querySelector("#resetConfirm").getBoundingClientRect();
      ui.click("#resetCancel");
      const l=Math.max(a.left,b.left), r=Math.min(a.right,b.right);
      const t=Math.max(a.top,b.top), d=Math.min(a.bottom,b.bottom);
      return l<r && t<d ? {x:(l+r)/2,y:(t+d)/2} : null;
    });
    if (!point) continue;
    const touch=async()=>{
      await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
      await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    };
    await touch();
    assert.ok(await read("document.querySelector('#resetDialog').open"));
    await touch();
    assert.ok(await read("document.querySelector('#resetDialog').open"),"連打で消去しない");
    assert.deepEqual(await run(ui=>ui.data().profiles[0].records),{"0-0":2});
    await delay(550);
    await touch();
    await tap("#openingStart");
    await run(ui=>ui.map(0));
  }
  // 別のタブが更新した記録を、確認時にも取消後のプレイヤー切替でも上書きしない。
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  seeds.splice(0,seeds.length,...original.profiles);
  await load(true);
  await run(ui=>{ ui.player(1); ui.click("#player"); });
  await confirmScreen();
  await run(ui=>{
    const next=ui.data();
    next.profiles[0].records["0-0"]=3;
    localStorage.setItem("dopada.profiles.v4",JSON.stringify(next));
    ui.click("#resetConfirm");
    if (ui.data().profiles[0].records["0-0"]!==3 || document.querySelector("#resetError").hidden)
      throw Error("別のタブの更新を上書き");
    ui.click("#resetCancel");
    ui.click("#resetScope .close");
    ui.click("#profiles button:first-child");
    if(ui.text("#nickname")!=="Test0" || ui.data().profiles[0].records["0-0"]!==3)
      throw Error("取消後に別のタブの記録が消失");
  });
  await load();
  await run(ui=>{ui.map(13);ui.player(0);ui.map(3);});
  // 一時的な読み書きの失敗は競合にせず、次の通常保存で再試行する。
  for (const method of ["getItem","setItem"]) {
    await run((ui,method)=>{
      const original=Storage.prototype[method];
      Storage.prototype[method]=()=>{ throw new Error("一時的に利用不可"); };
      try {
        ui.click("#player"); ui.click("#profiles .profileRow:nth-child(2) [aria-pressed]");
      } finally { Storage.prototype[method]=original; }
      if (ui.data().current!==0 || ui.text("#nickname")!=="Test1" ||
          document.querySelector("#brief [role=alert]")) throw Error("一時障害での切替 "+method);
      ui.player(1); ui.map(13); ui.player(0); ui.map(3);
    },method);
  }
  // 島と別に持つボス戦の続きと最高点も、選択した一人分だけ消す。
  const cleared=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,1]));
  Object.assign(cleared,{"extra-lower":1,"extra-lower-all":1});
  seeds.splice(0,seeds.length,...[0,1].map(i=>({
    name:"Test"+i,world:2,style:"D",records:cleared,bossBest:{keys:{none:8100+i}}
  })));
  await load(true);
  await run(ui=>{
    ui.click("#bossGate"); ui.click("#bossModes button"); ui.press(ui.nextKey());
    ui.click("#back"); ui.click("#bossLeave");
    ui.click("#player"); ui.click("#profiles [aria-pressed=true] + .managePlayer"); ui.click("#resetPlayer"); ui.click("#resetCancel"); ui.click("#resetScope .close"); ui.click("#players .close");
    ui.click("#bossGate"); ui.click("#bossContinue");
    if(ui.text("#count")!=="1") throw Error("取消後のボス戦");
    ui.click("#back"); ui.click("#bossLeave");
    ui.click("#player"); ui.click("#profiles [aria-pressed=true] + .managePlayer"); ui.click("#resetPlayer"); ui.click("#resetConfirm");
    ui.map(0);
    if(!document.querySelector("#bossGate").hidden) throw Error("消去後のボス戦");
  });
  const clearedBoss=await run(ui=>ui.data());
  assert.equal(clearedBoss.profiles[0].bossBest,undefined);
  assert.deepEqual(clearedBoss.profiles[1],seeds[1]);
  await load();
  await run(ui=>{ui.map(0);ui.player(1);ui.click("#bossGate");});
  assert.ok((await run(ui=>ui.text("#bossModes"))).includes("8,101"));
  await send("Page.addScriptToEvaluateOnNewDocument",{source:
    "Object.defineProperty(window,'localStorage',{get(){throw new Error('利用不可')}});"});
  assert.deepEqual(await reload(),["false","#muteIcon","0"]);
  await tap("#sound");
  await key("Enter");
  await key("f");
  assert.equal(await read("document.querySelector('#count').textContent"),"1");
  console.log("個別リセット・取消・中断・保存失敗・再読込・音の初回操作 OK");
});
