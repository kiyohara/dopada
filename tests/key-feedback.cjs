// node tests/key-feedback.cjs [Chrome実行ファイル]  専用プロファイルで物理キーと表示を照合する。
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

async function exercise({send,run,read,load,key,tap,delay,seeds}) {
  const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
    .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair");
  // 解放演出の影響を避け、以前の最高★も照合する。
  seeds.splice(0,seeds.length,{name:"Test0",world:0,style:"A",records:Object.fromEntries(ids.map(id=>[id,2]))});
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await load(true);
  // 外部には接続せず、打鍵中の送信の試みだけを検知する。
  await send("Network.enable");
  await send("Network.setBlockedURLs",{urls:["http://*","https://*","ws://*","wss://*"]});
  await run(()=>{
    window.sent=false;
    function block() { window.sent=true;return false; }
    navigator.sendBeacon=block;
    window.fetch=async()=>{ block();return new Response(); };
    XMLHttpRequest.prototype.send=block;
    window.WebSocket=block;
  });

  async function start(id,mode=1) {
    await run((ui,id,mode)=>{
      const selector='#islands [data-stage="'+id+'"]';
      if(document.querySelector(selector).getAttribute("aria-pressed")!=="true") ui.click(selector);
      ui.click("#start");
      ui.click("#modes button:nth-child("+mode+")");
      if(document.querySelector("#restartPrompt").open) ui.click("#replaceAttempt");
    },id,mode);
    await clean();
  }
  const event=(type,code,key,options={})=>send("Input.dispatchKeyEvent",{type,key,code,...options});
  async function press(code,letter,options={}) {
    await event("rawKeyDown",code,letter,options);
    await event("keyUp",code,letter,{modifiers:options.modifiers||0});
  }
  const shift=(side,down)=>event(down?"rawKeyDown":"keyUp","Shift"+side,"Shift",
    {location:side==="Left"?1:2,modifiers:down?8:0});
  const text=s=>run((ui,s)=>ui.text(s),s);
  const count=()=>text("#count").then(Number);
  const prompt=()=>text("#target .current");
  async function correct(upper=false) {
    const k=await prompt();
    await press(k===";"?"Semicolon":"Key"+k.toUpperCase(),upper?k.toUpperCase():k,{modifiers:upper?8:0});
  }
  async function marks(expected) {
    assert.deepEqual(await run(()=>[...document.querySelectorAll("#keyboard .mistyped")].map(b=>b.dataset.key)),
      expected?[expected]:[],"誤打の位置 "+(expected||"解除"));
  }
  async function clean() {
    await marks();
    assert.equal(await read('document.querySelector("#keyboard").classList.contains("shifted")'),false,"Shift残留");
  }
  // WebGLの描画待ちで、次のブラウザ操作より先に消灯することがある。
  // 本体のkeydown処理の直後に全キーの印を採取し、消灯時刻は別途実時間で検査する。
  await run(()=>{
    window.addEventListener("keydown",()=>{
      const caps=[...document.querySelectorAll("#keyboard .key.mistyped")];
      const mark=window.markSnapshot={keys:caps.map(b=>b.dataset.key)};
      const cap=caps[0];
      if(!cap) return;
      const style=getComputedStyle(cap), badge=getComputedStyle(cap,"::before");
      const coral=[...style.boxShadow.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)]
        .some(([,r,g,b])=>r>200 && g>45 && g<170 && b<160);
      const legend=cap.querySelector("b");
      mark.visible=coral && badge.content!=="none" && parseFloat(badge.width)>0 && parseFloat(badge.height)>0 &&
        badge.backgroundImage.includes("gradient") && badge.opacity>0 && legend.checkVisibility();
      mark.animations=cap.getAnimations({subtree:true}).length;
      const above=[document.querySelector("#motion.above"),document.querySelector("#glass:not([hidden])")];
      mark.aboveHand=cap.matches(".base") && legend.textContent==="f" && getComputedStyle(legend).visibility==="visible" &&
        above.every(layer=>layer && layer.checkVisibility() && +style.zIndex>+getComputedStyle(layer).zIndex);
      const cue=document.querySelector("#repeatCue");
      const a=cue.getBoundingClientRect(), b=cap.getBoundingClientRect();
      mark.separate=cue.checkVisibility() && (a.right<=b.left || a.left>=b.right || a.bottom<=b.top || a.top>=b.bottom);
    });
  });
  let mistakes=0;
  async function miss(code,k,label) {
    const [before,current]=await run(ui=>{
      window.markSnapshot=null;
      return [+ui.text("#count"),ui.text("#target .current")];
    });
    await press(code,k);
    const mark=await read("window.markSnapshot");
    assert.deepEqual(mark?.keys,label?[label]:[],"誤打の位置 "+code);
    if(label) assert.ok(mark.visible,"誤打キーのコーラルの光・色以外の印・刻印 "+code);
    assert.equal(await count(),before,code+" で進んだ");
    assert.equal(await prompt(),current,code+" でお題が変わった");
    mistakes++;
    return mark;
  }

  // Shiftを離してもID・位置・かな・記号が変わらないこと。表示文字のCSS変換だけでは通さない。
  async function legends(upper) {
    return run((ui,upper)=>{
      const board=document.querySelector("#keyboard"),caps=[...board.querySelectorAll(".key")];
      if(board.classList.contains("shifted")!==upper) throw Error("Shift表示 "+upper);
      const letters=caps.filter(b=>/^[A-Z]$/.test(b.dataset.key));
      if(letters.map(b=>b.dataset.key).sort().join("")!=="ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        throw Error("英字26キーの固定ID");
      for(const b of letters) {
        const label=b.querySelector("b"), expected=upper?b.dataset.key:b.dataset.key.toLowerCase();
        if(label.textContent!==expected || label.dataset.glyph!==expected ||
          getComputedStyle(label).textTransform===(upper?"lowercase":"uppercase")) throw Error("英字刻印 "+expected);
      }
      for(const g of document.querySelectorAll("#target .glyph")) {
        if(g.dataset.glyph!==g.textContent || !/^[a-z;]$/.test(g.textContent)) throw Error("お題の表記");
      }
      return caps.map(b=>[b.dataset.key,b.style.left,b.style.top,b.querySelector("small")?.textContent,
        b.querySelector("sup")?.textContent,letters.includes(b)?"":b.querySelector("b").textContent]);
    },upper);
  }

  await start("0-0");
  const baseline=await legends(false), initial=await prompt();
  assert.match(initial,/^[fj]$/);
  assert.ok(baseline.every(([id,,,,,literal])=>id && (!literal||id===literal)));
  assert.equal(await text("#keyboard .active b"),initial);
  assert.doesNotMatch(await text("#message"),/[A-Z]/);
  for(const side of ["Right","Left"]) {
    await shift(side,true);
    assert.deepEqual(await legends(true),baseline);
    await shift(side==="Left"?"Right":"Left",true);
    await shift(side,false);
    assert.deepEqual(await legends(true),baseline);
    await shift(side==="Left"?"Right":"Left",false);
    assert.deepEqual(await legends(false),baseline);
  }
  await shift("Left",true);
  await read('window.dispatchEvent(new Event("blur"))');
  assert.deepEqual(await legends(false),baseline);
  await shift("Left",false);
  await shift("Right",true);
  await run(()=>{
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"});
    try { document.dispatchEvent(new Event("visibilitychange")); }
    finally { delete document.hidden;delete document.visibilityState; }
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.deepEqual(await legends(false),baseline);
  await shift("Right",false);
  await shift("Left",true);
  await correct(true);
  assert.equal(await count(),1);
  assert.deepEqual(await legends(true),baseline);
  await shift("Left",false);
  console.log("英字26キー・左右Shiftと同時押し・失焦・非表示・大文字入力 OK");

  for(const modifiers of [1,2,4]) await press("KeyQ","q",{modifiers});
  await press("KeyQ","q",{autoRepeat:true});
  await run(()=>document.body.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyQ",key:"q",bubbles:true,isComposing:true})));
  await marks();
  assert.equal(await count(),1);
  const stored=()=>run(ui=>({
    local:{...localStorage,"dopada.profiles.v4":ui.data()},session:{...sessionStorage}
  }));
  const before=await stored();
  // 旧ショートカットも他の数字と同様に誤打として扱う。
  assert.ok(await read('!document.querySelector("#styles,[data-style]")'));
  for(const n of ["1","2","3","4"]) {
    await miss("Digit"+n,n,n);
    assert.ok(await read('!!document.querySelector("body.hologram #glass:not([hidden])")'));
  }
  const cases=[
    ["KeyQ","z","Q"],["KeyM","m","M"],["KeyA","a","A"],["Semicolon",":",";"],["Space"," ","Space"],
    ["Digit8","(","8"],["Minus","-","-"],["Equal","=","^"],["IntlYen","¥","¥"],["BracketLeft","[","@"],
    ["BracketRight","]","["],["Quote","'",":"],["Backslash","}","]"],["Comma",",",","],
    ["Period",".","."],["Slash","/","/"],["IntlRo","\\","\\"],["Numpad8","8",null]
  ];
  for(const args of cases) await miss(...args);
  // code を取得できない場合だけ刻印を参照。テンキーは上段の数字と区別する。
  for(const [key,location,label] of [["+",0,";"],["8",3,null]]) {
    await run((ui,key,location)=>document.body.dispatchEvent(
      new KeyboardEvent("keydown",{key,code:"",location,bubbles:true,cancelable:true})),key,location);
    assert.deepEqual(await read("window.markSnapshot.keys"),label?[label]:[],"codeなしの誤打");
    mistakes++;
  }
  const active=await prompt();
  await miss("KeyZ",active,"Z"); // key だけなら正解になる入力
  assert.equal(await text("#keyboard .active b"),active);
  // キー本体だけでなく、縁と印を描く疑似要素のアニメーションも含める。
  // 3D描画中は2回の入力が同一フレームに届き得る。時刻の大小に頼らず、実体の再生成を照合する。
  await run(()=>{
    window.missAnimations=()=>document.querySelector(".mistyped").getAnimations({subtree:true})
      .filter(a=>a.animationName && a.effect.getTiming().duration>=500);
    window.firstGlow=window.missAnimations();
  });
  await delay(410);
  await miss("KeyZ","z","Z");
  assert.ok(await run(()=>{
    const next=window.missAnimations();
    return next.length>=2 && next.length===window.firstGlow.length &&
      next.every(a=>!window.firstGlow.includes(a) && a.playState==="running");
  }),"同じキーの光も再始動");
  await delay(540);
  await marks("Z"); // 最初のタイマーで2回目の表示が消えない
  await delay(330);
  await marks();
  assert.deepEqual(await stored(),before,"誤打を保存しない");
  await miss("KeyQ","q","Q");
  await correct();
  await marks();
  assert.equal(await count(),2);
  await miss("KeyV","v","V");
  await shift("Right",true);
  await key("Escape");
  await clean();
  await shift("Right",false);
  await tap("#start");
  await tap("#continue");
  await clean();
  assert.equal(await count(),2);
  for(let n=2;n<23;n++) await correct();
  await miss("KeyG","g","G");
  await shift("Left",true);
  await correct(true);
  await clean();
  await shift("Left",false);
  assert.equal(await text("#resultMode"),"ノーマルクリア");
  assert.equal(await run(ui=>ui.detailText("#resultMiss b")),mistakes+"回","除外キーとミス数");
  assert.equal(await run(ui=>ui.data().profiles[0].records["0-0"]),2);
  before.local["dopada.profiles.v4"].profiles[0].style="D";
  before.local["dopada.profiles.v4"].profiles[0].days=[
    await read("((d)=>d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate())(new Date())")
  ];
  before.local["dopada.profiles.v4"].profiles[0].dopa={
    balance:Math.round(24+24*24/(24+mistakes)+21),owned:[],keyboard:"default",partner:"default"
  };
  assert.deepEqual(await stored(),before,"旧ガイド設定と完走報酬・練習日だけを更新");
  await delay(450);
  await tap("#again");
  await tap("#modes button:first-child");
  await clean();
  assert.equal(await count(),0);
  await key("Escape");
  console.log("JIS配列・修飾/IME除外・再点灯・訂正・中断・最終打・採点 OK");

  // 幅の変更に伴うresizeと描画を済ませてから次の打鍵を送る。
  async function resize(width,height) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.deepEqual(await read("[innerWidth,innerHeight]"),[width,height]);
  }
  async function shape(selector,char) {
    assert.ok(await run((ui,s,c)=>{
      const b=document.querySelector(s);
      if(!b || b.textContent!==c || b.dataset.glyph!==c || !b.checkVisibility()) return false;
      const css=getComputedStyle(b);
      const sample=[...document.querySelectorAll("#target .glyph, .key:not(.special) b")];
      return document.querySelector('.key[data-key="1"] b').textContent==="1" &&
        css.fontFamily.includes("monospace") && !css.webkitTextFillColor.includes("rgba(0, 0, 0, 0)") &&
        sample.every(node=>{
          const style=getComputedStyle(node);
          return style.fontFamily===css.fontFamily && style.fontWeight===css.fontWeight &&
            (node.tagName!=="B" || style.backgroundImage==="none") && style.textTransform==="none";
        });
    },selector,char),"字形 "+selector+" "+char);
  }

  await start("1-1",2);
  assert.equal(await text("#finger"),"ヒント待機中");
  assert.equal(await read('document.querySelector("#keyboard .active")===null'),true);
  await delay(2100);
  assert.equal(await text("#keyboard .active b"),await prompt());
  await correct();
  const back=await prompt();
  assert.equal(back,"d");
  assert.equal(await text("#target .done"),"e");
  assert.equal(await text("#finger"),"ヒント待機中");
  await miss("KeyL","l","L");
  assert.equal(await text("#keyboard .active b"),back);
  assert.equal(await read('document.querySelector("#keyboard .base")===null'),true);
  await correct();
  const next=await prompt();
  assert.equal(next,"i");
  assert.equal(await text("#finger"),"ヒント待機中");
  await miss("KeyL","l","L");
  await shape('#keyboard [data-key="L"] b',"l");
  assert.equal(await text("#keyboard .active b"),next);
  assert.equal(await text("#keyboard .base b"),"k");
  assert.doesNotMatch(await text("#message"),/[A-Z]/);
  await shift("Right",true);
  await shape('#keyboard [data-key="I"] b',"I");
  await correct(true);
  await shift("Right",false);
  await clean();
  await key("Escape");

  await resize(834,1194);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await start("0-2");
  if(await prompt()==="s") await correct();
  await shape("#target .current","l");
  await shape("#keyboard .active b","l");
  // お題と刻印の実寸で、同じ幅の4字がそれぞれ異なる輪郭を持つか照合する。
  await run(()=>{
    for(const selector of ["#target .current",'.key[data-key="1"] b']) {
      const style=getComputedStyle(document.querySelector(selector));
      const canvas=document.createElement("canvas");
      const size=Math.ceil(parseFloat(style.fontSize)*2);
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext("2d");
      ctx.font=style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
      const shapes=new Set();
      for(const c of "lI1i") {
        if(Math.abs(ctx.measureText(c).width-ctx.measureText("m").width)>.1) throw Error("異なる字幅 "+selector);
        ctx.clearRect(0,0,size,size);
        ctx.fillText(c,1,size*.7);
        const pixels=ctx.getImageData(0,0,size,size).data;
        if(!pixels.some(v=>v)) throw Error("字形なし "+c);
        shapes.add(pixels.join());
      }
      if(shapes.size!==4) throw Error("似た英数字の字形が重複 "+selector);
    }
  });
  await key("Escape");

  await start("extra-lower");
  assert.equal(await prompt(),"v");
  assert.equal(await text("#keyboard .base b"),"f");
  assert.equal(await text("#keyboard .active b"),"v");
  assert.doesNotMatch(await text("#message")+await text("#motion"),/[A-Z]/);
  assert.equal((await miss("KeyF","f","F")).animations,0,"視差低減時は静止");
  assert.equal(await text("#keyboard .active b"),"v");
  await delay(400);
  assert.equal((await miss("KeyF","f","F")).animations,0,"視差低減中の再誤打");
  await delay(390);
  assert.equal(await read('document.querySelector(".mistyped")?.dataset.key'),"F","再誤打から表示時間を数える");
  // ガラスの手の下にある復帰位置を誤打しても刻印と印が隠れない。
  await resize(500,844);
  assert.ok((await miss("KeyF","f","F")).aboveHand,"ガラスの手と重なる誤打の表示");
  await correct();
  await clean();
  await key("Escape");
  console.log("2秒後と誤打後のヒント・上段と下段・字形・視差低減 OK");

  await start("extra-pair");
  for(let i=0;i<11;i++) await correct();
  assert.equal(await text("#target"),"ff");
  assert.ok((await miss("KeyR","r","R")).separate,"連打案内と上段の誤打キーが重ならない");
  await key("Escape");

  await start("extra-pair",3);
  const expected=await run(ui=>ui.data());
  expected.profiles[0].records["extra-pair"]=3;
  expected.profiles[0].world=2;
  expected.profiles[0].dopa.balance+=Math.round(24+24*24/26+23);
  assert.equal(await text("#target"),"fj");
  await correct();
  await miss("KeyF","f","F");
  assert.equal(await text("#target .done"),"f");
  assert.equal(await prompt(),"j");
  assert.equal(await text("#finger"),"ヒントなし");
  assert.equal(await read('document.querySelector("#keyboard .active,#keyboard .base,#glass:not([hidden])")===null'),true);
  await miss("KeyI","i","I");
  await correct();
  await clean();
  for(let i=2;i<24;i++) {
    if(i===14) {
      assert.equal(await text("#target"),"sl");
      await shape("#target .upcoming","l");
    }
    if(i===15) {
      await shape("#target .current","l");
      assert.equal(await text("#target .done"),"s");
    }
    await correct();
  }
  assert.equal(await text("#resultMode"),"マスタークリア");
  assert.match(await run(ui=>ui.detailText(".celebrateAccuracy")),/正確さ92%/);
  assert.equal(await run(ui=>ui.data().profiles[0].records["extra-pair"]),3);
  assert.deepEqual(await run(ui=>ui.data()),expected,"最高記録更新後の保存内容");
  await clean();
  assert.equal(await read("window.sent"),false,"打鍵の送信");
  console.log("ヒントなし・2文字の1打目保持・正確さと自己ベスト OK");

  // 新しい2文字練習では l は後ろにしか来ない。紅蓮の塔の初回最終打で完了形も確認。
  seeds[0].records={"0-0":1};
  await load(true);
  await start("0-2");
  await run(ui=>{for(let i=0;i<24;i++) ui.press(ui.text("#target .current"));});
  await shape("#target .done","l");

  // 地図での直接開始と難易度選択からの再開。練習に入る前から保持した左右の Shift も追跡する。
  seeds[0].records={};
  await load(true);
  await shift("Left",true);
  await press("KeyF","F",{modifiers:8});
  assert.equal(await count(),1);
  await legends(true);
  await correct(true);
  assert.equal(await count(),2);
  await legends(true);
  await shift("Left",false);
  await legends(false);
  await key("Escape");
  await tap("#start");
  await shift("Right",true);
  await tap("#continue");
  await legends(true);
  await tap("#help");
  assert.equal(await read('document.querySelector("#guide").open'),true);
  await tap("#guide form button.primary");
  assert.equal(await read('document.querySelector("#guide").open'),false);
  await legends(true);
  await shift("Right",false);
  await legends(false);
  await key("Escape");
  console.log("開始前の左右Shift・直接開始・再開 OK");
}
checkInChrome(exercise,true);
