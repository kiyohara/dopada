// node tests/opening.cjs  地図用の共通初期化を使わず、起動そのものを検査する。
"use strict";
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const {resolve} = require("node:path");
const {checkInChrome} = require("./results.cjs");
const entry = pathToFileURL(resolve(__dirname,"../public/index.html")).href;

checkInChrome(async({read,send,tap,key,delay})=>{
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    window.writes=[];
    window.titleNotes=0;
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer.duration===2.5 && this.buffer.sampleRate===24000) titleNotes++;
      return start.apply(this,args);
    };
    const put=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){writes.push(k);return put.call(this,k,v)};
  `});
  let serial=0;
  async function open(suffix="") {
    await send("Page.navigate",{url:entry+"?opening"+(++serial)+suffix});
    for(let i=0;i<120;i++) {
      await delay(25);
      if(await read('document.readyState==="complete" && !!document.querySelector("#opening[open],#replayViewer[open]")')) return;
    }
    throw Error("起動");
  }
  async function size(width,height) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(60);
  }
  async function qr(closeWithKey) {
    const before=await read('[id(),current,localStorage.getItem(saveKey),writes.length]');
    assert.ok(await read('$("#opening #shareGame")===shareGame && !shareGame.hidden && $$("#shareGame").length===1'));
    await tap("#shareGame");
    assert.ok(await read(`$("#opening").open && shareDialog.matches(":modal") &&
      shareDialog.contains(document.activeElement) &&
      $("#shareDialog img").getAttribute("src")==="assets/dopada-qr.png" &&
      $("#shareDialog img").naturalWidth===688`));
    if (closeWithKey) await key("Escape",true);
    else await tap("#shareDialog .close");
    assert.ok(await read('!shareDialog.open && $("#opening").open && document.activeElement===shareGame'));
    assert.deepEqual(await read('[id(),current,localStorage.getItem(saveKey),writes.length]'),before);
  }
  await size(1194,834);
  await read("localStorage.clear()");
  await open();
  const keypad={key:"Enter",code:"NumpadEnter",isKeypad:true,windowsVirtualKeyCode:13};
  for (const autoRepeat of [false,true])
    await send("Input.dispatchKeyEvent",{...keypad,type:"keyDown",text:"\r",autoRepeat});
  await send("Input.dispatchKeyEvent",{...keypad,type:"keyUp"});
  assert.ok(await read('!$("#opening") && !$("dialog[open]") && document.activeElement===$("#start") && !round'));
  await open();
  assert.deepEqual(await read(`[document.activeElement.id,$(".launchCrew").childElementCount,
    $(".launchPilot").dataset.level,$(".launchVersion").textContent===$("#buildVersion").textContent,
    $("#sound").ariaPressed,writes.length]`),["openingStart",0,"1",true,"false",0]);
  await send("Input.dispatchMouseEvent",{type:"mousePressed",x:40,y:300,button:"left",clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:40,y:300,button:"left",clickCount:1});
  assert.ok(await read('$("#opening")?.open && document.activeElement===$("#openingStart") && !titleNotes'));
  await key("Enter",true);
  assert.ok(await read('!$("#opening") && !$("dialog[open]") && document.activeElement===$("#start") && !round && !writes.length'));
  assert.ok(await read(`$("#player").hidden && !$("#player").getClientRects().length &&
    shareGame.hidden && !shareGame.getClientRects().length`));
  await read("shareGame.click()");
  assert.ok(await read("!shareDialog.open"));
  await key("Enter");
  assert.ok(await read('difficulty.open'));
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[
    {name:"星のパイロットＡＢＣ",records:Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))},
    {name:"青空",records:{"0-0":3,"0-1":3,"0-2":2}}
  ]}));localStorage.setItem(soundKey,"true")`);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await open("#normal");
  const expected=["assets/dragon-iv.svg","assets/whale-iv.svg","assets/manta-iv.svg"];
  if(await read("starCount()>=38")) expected.push("assets/lion-iv.svg");
  assert.deepEqual(await read(`Array.from($$(".launchCrew img"),n=>n.getAttribute("src"))`),expected);
  assert.ok(await read('!$("#opening").getAnimations({subtree:true}).length && $("#sound").ariaPressed==="true"'));
  await tap("#sound");
  await delay(260); // タッチ後に残る :active の縮小が解けてから実寸を測る。
  assert.deepEqual(await read('[writes,$("#sound").ariaPressed,$("#opening").open]'),[["dopada.sound.v1"],"false",true]);
  for (const [w,h] of [[834,1194],[390,844],[320,568],[844,390],[568,320],[1194,834]]) {
    await size(w,h);
    assert.ok(await read(`(() => {
      const version=$(".launchVersion"), r=version.getBoundingClientRect();
      const pilot=$(".launchPilot").getBoundingClientRect();
      const buttons=Array.from($$(".launchNav button"),el=>el.getBoundingClientRect());
      return version.textContent===$("#buildVersion").textContent && r.width>0 && r.left>=0 &&
        buttons.every((b,i)=>b.width>=44 && b.left>=(i ? buttons[i-1].right : r.right)-1 &&
          (b.left>=pilot.right || b.bottom<=pilot.top));
    })()`),"版表示と操作 "+w+"×"+h);
    if(expected.length===4) assert.ok(await read(`(()=> {
      const crew=Array.from($$(".launchCrew img"));
      const boxes=[...crew,...$$(".launchPilot,#openingLogo,#opening button,.launchVersion")]
        .map(el=>el.getBoundingClientRect());
      return crew.every((el,i)=>{
        const a=boxes[i];
        return el.naturalWidth && a.width>0 && a.height>0 && boxes.slice(i+1).every(b=>
          Math.min(a.right,b.right)-Math.max(a.left,b.left)<1 ||
          Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<1);
      });
    })()`),"4体の重なり "+w+"×"+h);
    assert.ok(await read(`$("#opening").scrollWidth<=innerWidth+1 && $("#opening").scrollHeight<=innerHeight+1 &&
      Array.from($$("#opening button")).every(b=>{
        const r=b.getBoundingClientRect();
        return r.x>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
          r.height>=44 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })`),w+"×"+h);
    if (w===320 || w===844) await qr(w===320);
  }
  await tap("#openingHelp");
  assert.ok(await read("guide.open"));
  await key("Escape");
  await tap("#openingPlayer");
  assert.ok(await read("players.open"));
  await tap("#profiles .profileRow:nth-child(2) [aria-pressed]");
  await delay(60);
  assert.deepEqual(await read(`[current,document.activeElement.id,$(".launchPilot").dataset.level,
    ...Array.from($$(".launchCrew img"),n=>n.getAttribute("src"))]`),[1,"openingStart","2","assets/dragon.svg"]);
  await tap("#openingPlayer");
  await read('$("#newName").focus()');
  await send("Input.insertText",{text:"彗星"});
  await key("Enter");
  await delay(60);
  assert.deepEqual(await read(`[current,$("#openingPlayer b").textContent,$(".launchCrew").childElementCount,
    writes.filter(k=>k===saveKey).length]`),[2,"彗星",0,2]);
  await tap("#openingStart");
  assert.ok(await read('!$("#opening") && $("header #sound") && !round && !$("dialog[open]") && shareGame.hidden'));
  // 地図へ戻っても島とプレイヤーごとの途中経過はそのまま。
  await tap("#brand");
  assert.ok(await read('$("#opening").open && document.activeElement===$("#openingStart")'));
  await tap("#openingPlayer");
  await tap("#profiles .profileRow:nth-child(2) [aria-pressed]");
  await delay(60);
  await qr(false);
  await key("Escape");
  assert.ok(await read('!$("#opening") && current===1 && document.activeElement===$("#start")'));
  await read('choose(1,0);$("#start").click();$("#modes button").click()');
  for (let i=0;i<150 && !await read('!!$("#target .current")');i++) await delay(20);
  assert.ok(await read('round.since!=null && !!$("#target .current")'));
  await read(`window.dispatchEvent(new KeyboardEvent("keydown",{key:round.sequence[0],bubbles:true}))`);
  assert.equal(await read("round.count"),1);
  await key("Escape");
  const saved=await read('[id(),localStorage.getItem(saveKey),writes.length]');
  assert.equal(saved[0],"0-1");
  for (const close of ["Escape","Enter"," "]) {
    await read('$("#brand").focus()');
    await key("Enter",true);
    assert.ok(await read('$("#opening")?.open && $$("#sound").length===1 && document.activeElement===$("#openingStart")'));
    assert.ok(await read('$("#opening #shareGame")===shareGame && !shareGame.hidden'));
    await tap("#openingHelp");
    await key("Escape",true);
    assert.ok(await read('!guide.open && $("#opening")?.open && document.activeElement===$("#openingStart")'));
    await key(close,true);
    assert.ok(await read('!$("dialog[open]") && $("header #sound") && document.activeElement===$("#start")'));
    assert.deepEqual(await read('[id(),localStorage.getItem(saveKey),writes.length]'),saved);
  }
  await key("Enter");
  await read('$("#brand").click()');
  assert.ok(await read('difficulty.open && !$("#opening") && !$("#continue").hidden'));
  await tap("#continue");
  assert.ok(await read('round?.count===1 && current===1 && !titleNotes'));
  await key("Escape");
  await tap("#sound");
  await delay(2600);
  await tap("#brand");
  assert.equal(await read("titleNotes"),1);
  await tap("#openingLogo");
  assert.ok(await read('$("#opening").open && titleNotes===1'));
  await key("Escape");
  await tap("#brand");
  assert.equal(await read("titleNotes"),1,"短い往復で合図が重複");
  await tap("#sound");
  await key("Enter");
  assert.equal(await read('$("#sound").ariaPressed'),"false");
  await open("#replay=invalid");
  assert.ok(await read('receivingReplay && $("#replayViewer").open && !$("#opening") && !writes.length && !titleNotes'));
  console.log("初回・固定QRと版表示・ロゴ再訪・中断保持・Enter長押しと地図・解放段階・音・遊び方・切替と追加・動き低減・画面6種・匿名受信 OK");
},false);
