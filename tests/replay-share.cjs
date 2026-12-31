// 別々の一時プロファイルで送信側と受信側を操作する。録画やリンクはログに出さない。
"use strict";
const assert=require("node:assert/strict");
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../public");
let requests=0;
const server=http.createServer((req,res)=>{
  assert.ok(!req.url.includes("replay="),"録画をリクエストに含めない");
  const file=path.resolve(root,req.url.slice("/game/".length)||"index.html");
  if(!req.url.startsWith("/game/") || !file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();return;
  }
  requests++;
  const mime={".js":"text/javascript",".html":"text/html",".css":"text/css",".svg":"image/svg+xml"};
  res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});
  fs.createReadStream(file).pipe(res);
});
async function visit({send,read,delay},url,ready) {
  await send("Page.navigate",{url:"about:blank"});
  await read("window.departed=true");
  await send("Page.navigate",{url});
  for(let i=0;i<150;i++) {
    await delay(40);
    if(await read('!window.departed && document.readyState==="complete" && ('+ready+')')) return;
  }
  throw Error("画面の初期化 "+ready);
}
async function receive(ctx,url,expected) {
  const {send,read,run,delay}=ctx;
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    window.writes=0;
    window.voices=new Set();
    window.starts=0;
    const create=AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource=function(...args){
      const node=create.apply(this,args);
      const {start,disconnect}=node;
      node.start=function(...params){
        start.apply(this,params);
        voices.add(node);
        starts++;
      };
      node.disconnect=function(...params){voices.delete(node);return disconnect.apply(this,params)};
      node.addEventListener("ended",()=>voices.delete(node));
      return node;
    };
    window.reads=0;
    const get=Storage.prototype.getItem;
    Storage.prototype.getItem=function(...args){reads++;return get.apply(this,args)};
    for(const op of ["setItem","removeItem","clear"]) {
      const fn=Storage.prototype[op];
      Storage.prototype[op]=function(...args){writes++;return fn.apply(this,args)};
    }`});
  const home=url.split("#")[0];
  async function checkViewer(focus) {
    await run((ui,focus)=>{
      const dialog=$("#replayViewer"), brand=$("#viewerBrand"), logo=brand.querySelector("img");
      if(!dialog.open || dialog.getAttribute("aria-labelledby")!=="viewerBrand viewerTitle" ||
         !logo.naturalWidth || logo.alt!=="DOPADA" || brand.innerText.trim()!=="星をめぐるタッチタイピング" ||
         $("#viewerBack").textContent!=="DOPADAのタイトルへ" || document.activeElement.id!==focus ||
         logo.getBoundingClientRect().top<dialog.getBoundingClientRect().top || dialog.scrollWidth>dialog.clientWidth)
        throw Error("共有画面のロゴ・見出し・初期フォーカス");
      const note=$("#viewerNotice"), lines=note.innerText.split("\n");
      if(focus==="viewerBack" || lines[0].includes("再生完了")) {
        if(note.innerText.includes("再生しても") || lines.some(line=>!line.trim())) throw Error("不要な再生前の案内");
      } else if(lines.length!==2 || !lines[0].includes(note.querySelector(".levelName").textContent) ||
                lines[1]!=="再生しても記録やドパは変わりません。") throw Error("ステージとレベルの次の行に再生の案内");
    },focus);
  }
  for(const bad of ["#replay=bad","#replay="+"x".repeat(34000)]) {
    await visit(ctx,home+bad,'document.querySelector("#replayViewer")?.open');
    await checkViewer("viewerBack");
    assert.ok(await read('!location.hash && $("#viewerPlay").hidden && $("#viewerSound").hidden && !writes'));
  }
  await visit(ctx,url,'document.querySelector("#replayViewer")?.open');
  await checkViewer("viewerSound");
  assert.ok(await read('$("#viewerTitle").textContent==="リプレイ　月影の飛龍" && !$("#viewerCallNote").hidden'));
  assert.ok(await read('!location.hash && !bossReady("story") && !localStorage.length && !writes && !$("#viewerPlay").hidden'));
  await run(()=>{
    window.hand=[];
    window.staleCue=false;
    const move=renderMotion;
    renderMotion=(mode,from,to)=>{
      if(round?.playback && mode==="D") {
        hand.push(to);
        if(to==="N" && round.spell.view().optionalN && !$("#repeatCue").hidden) staleCue=true;
      }
      return move(mode,from,to);
    };
    $("#viewerSound").click();
    const logo=$("#replayBar img");
    if(!logo.offsetWidth || logo.src!==$("#viewerBrand img").src || document.activeElement!==$("#stopReplay"))
      throw Error("共有再生のロゴと停止");
    if (startCue.hidden || startCue.textContent!=="3" || !round.pendingStart || round.since!=null) throw Error("共有再生の開始待ち");
  });
  assert.ok(await read('round.stars===138 && !$("#bossHud") && $("#progress").getAttribute("aria-valuemax")==="431" && $("#remaining").textContent.includes("打")'));
  let completed=false;
  for(let i=0;i<500;i++) {
    await delay(40);
    const state=await read('round?.finished ? [round.count,round.mistakes,round.spell.typed,Math.round(round.time),hand[0],hand.length,$("#remaining").textContent.trim(),document.body.classList.contains("lion") && round.lineup.at(-1).partner==="lion",$("#lv").textContent,$("#replayStatus").textContent] : $("#replayViewer").open');
    if(Array.isArray(state)) {
      assert.equal(state[0],431);
      assert.equal(state[1],1);
      assert.ok(state[2]===expected.typed);
      assert.equal(state[3],expected.events.at(-1)[0]);
      assert.ok(await read('$("#islandFinish:modal .finishWord")?.innerText==="FINISH!" && !$("#bossResult").open'),"共有再生は完走表示のみ");
      assert.equal(state[4],"X");
      assert.ok(state[5]>=expected.typed.length);
      assert.match(state[6],/^残り\s*0打$/);
      assert.ok(state[7] && state[8].includes("MAX") && state[9]==="再生完了","共有録画の終端");
      completed=true;
    } else if(state) break;
  }
  assert.ok(completed,"物語戦の再生完了");
  await checkViewer("viewerSound");
  assert.ok(await read('$("#viewerTitle").textContent==="リプレイ　月影の飛龍" && $("#viewerNotice").textContent.includes("証明")'));
  assert.ok(await read('starts>0 && !voices.size && !reads && !writes'));
  await read('starts=0');
  assert.ok(await read('!location.hash && $("#replayViewer").open && !staleCue && !writes && !localStorage.length && !attempts().size && !starCount()'));
  await read('$("#viewerPlay").click();$("#stopReplay").click();true');
  assert.ok(await read('$("#replayViewer").open && !round && !writes && !starts && !voices.size'));
  await send("Emulation.setDeviceMetricsOverride",{width:375,height:320,deviceScaleFactor:1,mobile:true});
  await read('$("#viewerSound").click();true');
  // カウント中はかなをまだ表示しない。出題が始まった状態で測る。
  for(let i=0;i<100 && !await read('$("#romajiReading").offsetWidth');i++) await delay(30);
  await run(()=>{
    const box=s=>$(s).getBoundingClientRect(), bar=box("#replayBar");
    if(bar.left<0 || bar.right>box("#combo").left || !box("#romajiReading").width ||
       bar.bottom>box("#romajiReading").top ||
       !box("#replayBar img").width || box("#replayTime").right>box("#stopReplay").left)
      throw Error("共有の物語戦で停止バーとコンボ・かなを分離");
  });
  await read('$("#stopReplay").click();true');
  await send("Emulation.clearDeviceMetricsOverride");
  assert.ok(await read('!voices.size && !writes && !reads'));
  await read('$("#viewerSound").click();true');
  await delay(120);
  await read(`
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    true
  `);
  await delay(100);
  assert.ok(await read('$("#replayViewer").open && !round && !voices.size && !writes && !reads'));
  await read('$("#viewerBack").click();true');
  for(let i=0;i<80 && !await read('!!document.querySelector("#nickname")?.textContent');i++) await delay(50);
  assert.ok(await read('!location.hash && !receivingReplay && !$("#replayViewer").open && !localStorage.length'));
  // 再生専用画面では旧記録も音設定も読み込まず、戻ってから通常のゲームで復元する。
  const saved=await read(`(()=>{
    localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"SampleB",replayCall:5,records:{"0-0":3},dopa:{balance:480}}]}));
    localStorage.setItem(soundKey,"true");
    return localStorage.getItem(saveKey);
  })()`);
  // 旧版では「ふ」の F は誤打。現在の別綴り判定に置き換えず、直後の HU を正解とする。
  const legacy=await run((ui,recording)=>{
    const {questions}=recording;
    const offset=questions.indexOf("HU");
    if(offset<0) throw Error("旧版のふ");
    const events=Array.from(questions,()=>[100,0]);
    events.splice(offset,0,[100,replayCaps.indexOf("F")]);
    delete recording.typed;
    return replayLink.url("story",{...recording,events});
  },expected);
  assert.ok(legacy);
  await visit(ctx,legacy,'document.querySelector("#replayViewer")?.open');
  await checkViewer("viewerSound");
  assert.ok(await read('$("#viewerTitle").textContent==="匿名リプレイ" && $("#viewerCallNote").hidden'));
  assert.ok(await read('!reads && !writes && !pendingSound && !starCount() && !profiles[0].dopa'));
  await read('$("#viewerPlay").click();true');
  let old;
  for(let i=0;i<400;i++) {
    await delay(50);
    old=await read('round?.finished && [round.count,round.mistakes,round.spell.typed]');
    if(old) break;
  }
  assert.ok(await read('!starts && !voices.size'));
  assert.ok(old && old[0]===431 && old[1]===1 && old[2]===expected.questions,"旧録画の完走と誤打");
  await read('$("#stopReplay").click();true');
  assert.ok(await read('!reads && !writes && $("#replayViewer").open'));
  await read('$("#viewerSound").click();true');
  await delay(120);
  await read(`
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    true
  `);
  await delay(100);
  assert.ok(await read('$("#replayViewer").open && !round && !voices.size && !writes && !reads'));
  await read('$("#viewerBack").click();true');
  for(let i=0;i<100 && !await read('document.querySelector("#nickname")?.textContent==="SampleB"');i++) await delay(50);
  assert.ok(await read('starCount()===3 && profiles[0].dopa.balance===480 && pendingSound'));
  assert.equal(await read('localStorage.getItem(saveKey)'),saved);
  assert.ok(requests>1);
  console.log("別ブラウザで物語戦の録画・実打と誤打・実働時間・匿名再生・不正リンク・保存なし OK");
}
server.listen(0,"127.0.0.1",()=>{
  server.unref();
  const base="http://127.0.0.1:"+server.address().port+"/game/";
  const {checkInChrome}=require("./results.cjs");
  checkInChrome(async ctx=>{
    const {read,seeds,load,run}=ctx;
    await visit(ctx,base,'!!document.querySelector("#nickname")?.textContent');
    const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
    seeds.splice(0,seeds.length,{name:"Sample",world:0,course:2,records});
    await load(true);
    const {url,expected}=await run(async ui=>{
      battle.showMenu("story");
      ui.click("#bossModes [data-mode=none]");
      ui.press("x");
      const actual=round.sequence.join("").replaceAll("HU","FU").replaceAll("SI","SHI");
      for(const k of actual) ui.press(k.toLowerCase());
      if(!round.finished || round.mistakes!==1) throw Error("録画元");
      const before=JSON.stringify(ui.data());
      const copies=[],shares=[];
      Object.defineProperty(navigator,"share",{configurable:true,value:async data=>{
        shares.push(data);
        if(shares.length===2) throw new DOMException("","AbortError");
        if(shares.length===3) throw new DOMException("","NotAllowedError");
      }});
      // 通常の自動検査は端末のクリップボードに書き込まない。
      document.execCommand=()=>false;
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>copies.push(text)},configurable:true});
      ui.click("#bossResult .shareReplay");
      if(!$("#replayShare").open || $("#linkText").value) throw Error("事前説明");
      if(!$("#bossResult .replayActions").innerText.includes("プレイ記録") ||
          $("#bossResult .shareReplay").innerText!=="共有") throw Error("記録の区画");
      const details=$("#replayShare").innerText;
      if(!["打鍵","誤打","名前","残高","日付","日数","装備","外周","コールサイン","誰でも","長いリンク","新しいタブ"].every(word=>details.includes(word)))
        throw Error("作成前の共有範囲と注意");
      ui.click("#makeLink");
      const url=$("#linkText").value;
      if(!url.includes("#replay=") || $("#linkText").hidden || JSON.stringify(ui.data())!==before) throw Error("リンク作成");
      const expected=ui.data().profiles[0].storyReplay;
      if(expected.typed!==actual || actual===expected.questions) throw Error("別綴り");
      const canvas=$("#linkQR"),toggle=$("#showLinkQR"),notice=$("#linkStatus");
      if(copies.length || shares.length || !canvas.hidden) throw Error("明示操作前の共有");
      ui.click("#shareLink");
      $("#shareLink").click();
      await Promise.resolve();
      if(JSON.stringify(shares)!==JSON.stringify([{url}])) throw Error("渡す内容と連打");
      ui.click("#shareLink");
      await Promise.resolve();
      if(!notice.textContent.includes("取り消し")) throw Error("共有の取消");
      ui.click("#shareLink");
      await Promise.resolve();
      if(!notice.textContent.includes("コピー")) throw Error("共有拒否の案内");
      // 実際の速度により物語戦の長さは変わる。長すぎる場合も切り取らない。
      ui.click("#showLinkQR");
      if(url.length>858) {
        if(!canvas.hidden || !notice.textContent.includes("長い")) throw Error("長いURL");
      } else {
        if(canvas.hidden || !canvas.width || toggle.getAttribute("aria-expanded")!=="true") throw Error("再生用QR");
        ui.click("#showLinkQR");
        if(!canvas.hidden || canvas.width) throw Error("QR消去");
      }
      if(shares.length!==3 || copies.length) throw Error("自動送信");

      ui.click("#copyLink");
      await Promise.resolve();
      if(copies.length!==1 || copies[0]!==url) throw Error("リンク全文のコピー");
      Object.defineProperty(navigator,"clipboard",{value:undefined,configurable:true});
      ui.click("#copyLink");
      await Promise.resolve();
      const field=$("#linkText");
      if(field.selectionStart!==0 || field.selectionEnd!==url.length || !$("#linkStatus").textContent.includes("手動"))
        throw Error("手動コピー");
      document.execCommand=cmd=>{
        if(cmd!=="copy") return false;
        const event=new ClipboardEvent("copy",{clipboardData:new DataTransfer(),cancelable:true});
        field.dispatchEvent(event);
        copies.push(event.clipboardData.getData("text/plain"));
        return event.defaultPrevented;
      };
      ui.click("#copyLink");
      if(copies.length!==2 || copies[1]!==url || !$("#linkStatus").textContent.includes("コピーしました"))
        throw Error("同期コピー");
      ui.click("#closeLink");
      Object.defineProperty(navigator,"share",{configurable:true,value:undefined});
      ui.click("#bossResult .shareReplay");
      if(field.value || !canvas.hidden || !$("#linkActions").hidden) throw Error("前回の残留");
      ui.click("#makeLink");
      if(!$("#shareLink").hidden || field.value!==url) throw Error("共有機能なし");
      if(replayLink.decode(new URL(url).hash).call!==undefined) throw Error("匿名が初期");
      for(const [selector,value] of [["#replayCall","pair"],["#callSky","1"],["#callEmblem","1"]]){
        $(selector).value=value;
        $(selector).dispatchEvent(new Event("change"));
      }
      if(field.value || $("#callPreview").value!=="月影の飛龍") throw Error("共有前の呼び名");
      ui.click("#makeLink");
      const named=field.value;
      if(named!==replayLink.url("story",expected,193) || copies.length!==2 || shares.length!==3)
        throw Error("番号だけで呼び名を付与・自動送信なし");
      ui.click("#closeLink");
      const after=ui.data();
      if(after.profiles[0].replayCall!==193) throw Error("組み合わせ番号の保存");
      delete after.profiles[0].replayCall;
      if(JSON.stringify(after)!==before) throw Error("呼び名以外の変化");
      return {url:named,expected};
    });
    delete require.cache[require.resolve("./results.cjs")];
    require("./results.cjs").checkInChrome(next=>receive(next,url,expected));
  });
});
