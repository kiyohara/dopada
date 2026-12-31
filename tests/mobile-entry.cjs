// node tests/mobile-entry.cjs  隔離したタブと架空の録画を使用。コピー・共有は呼出しだけ検査。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const url="https://kiyohara.github.io/dopada/";

checkInChrome(async({send,read,load,key,tap,seeds,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test",records:{"0-0":2}});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  async function device(ua,points=5) {
    await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:points});
    await send("Emulation.setUserAgentOverride",{userAgent:"Mozilla/5.0 ("+ua+") AppleWebKit/605.1.15 Safari/604.1"});
  }
  const open=()=>load(true,{opening:true,mute:false});
  const wait=async expression=>{
    for(let n=0;n<120;n++) {
      await delay(30);
      if(await read(expression)) return;
    }
    throw Error("起動・再生待ち "+expression);
  };
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    window.copies=[]; window.shares=[]; window.accesses=[];
    for (const op of ["getItem","setItem","removeItem","clear"]) {
      const original=Storage.prototype[op];
      Storage.prototype[op]=function(...args){accesses.push(op);return original.apply(this,args);};
    }
    Object.defineProperties(navigator,{
      clipboard:{configurable:true,value:{writeText:async text=>{copies.push(text)}}},
      share:{configurable:true,value:async data=>{shares.push(data)}},
      canShare:{configurable:true,value:()=>true}
    });
  `});
  await size(320,568);
  for(const [ua,points] of [["Windows NT 10.0",5],["Macintosh",1]]) {
    await device(ua,points);
    await open();
    await key("Enter");
    assert.ok(await read('!$("dialog[open]") && document.activeElement===$("#start")'));
  }
  for(const ua of ["iPhone","Android","iPad","Macintosh"]) {
    await device(ua);
    await open();
    assert.ok(await read('$("#opening").open && !$("#mobileEntry").open'));
    await key("Enter",true);
    assert.ok(await read('$("#mobileEntry").matches(":modal") && document.activeElement===$("#entryOK")'));
    await key("Escape",true);
    assert.ok(await read('$("#opening")?.open && !$("#mobileEntry").open && document.activeElement===$("#openingStart")'));
  }
  await read('localStorage.setItem(soundKey,"true")');
  await open();
  const original=await read("localStorage.getItem(saveKey)");
  await read(`window.audioCalls=[]; const originalSound=window.dopadaSound;
    window.dopadaSound=(type,data)=>{audioCalls.push(type);originalSound(type,data)};true`);
  const point=await read(`(()=>{
    const r=$("#openingStart").getBoundingClientRect();
    return {x:r.x+r.width*.75,y:r.y+r.height/2};
  })()`);
  for(let i=0;i<2;i++){
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  assert.ok(await read('$("#mobileEntry").open && !sessionStorage.length'),"同じ位置の連打で進まない");
  assert.deepEqual(await read("audioCalls"),["enable"]);
  assert.ok(await read('!copies.length && !shares.length && $("#entryInfo").innerText.includes("物理キーボード")'));
  for(const [width,height] of [[834,1194],[1194,834],[320,568],[568,320],[430,320]]) {
    await size(width,height);await delay(65);
    assert.equal(await read('$("#entryURL").value'),url);
    assert.ok(await read(`(()=>{
      const d=$("#mobileEntry"), input=$("#entryURL");
      return d.scrollWidth<=d.clientWidth+1 && input.readOnly && input.scrollWidth<=input.clientWidth+1 &&
        [...d.querySelectorAll("input,button")].every(el=>{
          const r=el.getBoundingClientRect();
          return r.height>=32 && r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
    })()`),"案内とURL "+width);
  }
  await tap("#entryCopy");
  assert.deepEqual(await read("[copies,shares]"),[[url],[]]);
  await tap("#entryShare");
  assert.deepEqual(await read("shares"),[{url}]);
  await read('Object.defineProperty(navigator,"share",{value:async()=>{throw new DOMException("","AbortError")}});true');
  await tap("#entryShare");
  assert.ok(await read('$("#mobileEntry").open && $("#entryStatus").textContent.includes("同期")'));
  await read('navigator.clipboard.writeText=async()=>{throw Error()};true');
  await tap("#entryCopy");
  assert.ok(await read(`$("#entryStatus").textContent.includes("長押し") &&
    $("#entryURL").selectionStart===0 && $("#entryURL").selectionEnd===$("#entryURL").value.length`));
  await tap("#entryBack");
  await key("Enter");
  await key("Escape");
  await key("Escape");
  assert.ok(await read('$("#opening").open && $("#mobileEntry").open'));
  await key("Enter",true);
  assert.ok(await read('!$("dialog[open]") && document.activeElement===$("#start")'));
  assert.deepEqual(await read("audioCalls"),["enable","openingLeave"]);
  await tap("#brand");await key("Enter");
  assert.ok(await read('!$("dialog[open]")'));
  await load(false,{opening:true,mute:false});
  await key(" ");
  assert.ok(await read('!$("dialog[open]") && document.activeElement===$("#start")'));
  assert.equal(await read("localStorage.getItem(saveKey)"),original);

  // 端末側の確認状態を読み書きせず、再生・停止・再視聴・完了を行う。
  await read(`sessionStorage.clear();localStorage.setItem(soundKey,"false");
    location.hash=replayLink.encode("training",{v:1,mode:"always",stars:0,questions:trainingKeys(),
      events:Array.from(trainingKeys(),(_,i)=>[10*i,0])});true`);
  await send("Page.reload");
  await wait('document.querySelector("#replayViewer")?.open');
  await tap("#viewerPlay");await key("Escape");
  assert.ok(await read('$("#replayViewer").open && !$("#mobileEntry").open && startCue.hidden && !round'));
  await tap("#viewerPlay");
  for(const cue of ["3","2","1","START!"]) {
    await wait('startCue.checkVisibility() && startCue.textContent==="'+cue+'"');
    assert.ok(await read(`(()=>{
      const bar=$("#replayBar").getBoundingClientRect(), cue=startCue.getBoundingClientRect();
      return bar.left>=0 && bar.right<=innerWidth && bar.bottom<=cue.top &&
        (!startCue.classList.contains("go") || cue.right<=$("#target").getBoundingClientRect().left);
    })()`),"共有の停止バー・合図・お題 "+cue);
    if(cue!=="START!") assert.ok(await read('round.count===0 && round.since==null'));
  }
  await wait('$("#islandFinish:modal .finishWord")?.checkVisibility()');
  assert.ok(await read('round.finished && round.count===100 && Math.round(round.time)===990 && !$("#replayViewer").open'));
  await wait('$("#replayViewer").open && $("#viewerNotice").textContent.includes("再生完了")');
  assert.ok(await read('!$("#opening") && !$("#mobileEntry").open && !accesses.length && !copies.length && !shares.length'));
  await read('$("#viewerBack").scrollIntoView({block:"nearest"})');
  await tap("#viewerBack");
  await wait('document.querySelector("#opening")?.open');
  assert.ok(await read('!receivingReplay && !$("#mobileEntry").open && !location.hash'));
  await key("Enter");
  assert.equal(await read('$("#entryURL").value'),url);
  await tap("#entryShare");
  assert.deepEqual(await read("shares"),[{url}]);
  assert.equal(await read("localStorage.getItem(saveKey)"),original);

  // オフライン・ストレージや共有APIを使えない環境でも表示・復帰できる。
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    Object.defineProperty(window,"sessionStorage",{get(){throw Error("使用不可")}});
    Object.defineProperty(navigator,"share",{value:undefined});
    Object.defineProperty(navigator,"clipboard",{value:undefined});
  `});
  await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await size(568,320);
  await open();
  await tap("#openingStart");
  assert.ok(await read('$("#mobileEntry").open && $("#entryShare").hidden'));
  await tap("#entryCopy");
  assert.ok(await read('$("#entryStatus").textContent.includes("長押し")'));
  await tap("#entryOK");
  await tap("#brand");await key("Enter");
  assert.ok(await read('!$("dialog[open]") && $("#sound").ariaPressed==="false"'));
  console.log("モバイル開始・PC除外・縦横・音・取消・同タブ・公開URL・共有録画の分離・オフライン OK");
});
