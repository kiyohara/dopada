// node tests/stages.cjs [Chrome実行ファイル]  依存パッケージ・配信サーバー不要。
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {pathToFileURL} = require("node:url");
const {execFileSync} = require("node:child_process");
const {createHash} = require("node:crypto");

const chrome = process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const site = path.resolve(__dirname,"../public");
// 公開版への完全一致をオフラインで復号確認済み。更新時は付随情報も再点検する。
const qr = fs.readFileSync(path.join(site,"assets/dopada-qr.png"));
if(createHash("sha256").update(qr).digest("hex")!=="b1f2892bb797c785f03714d34521f76737cb62141830b8530f89e19ea75c78f4")
  throw Error("公開版QRの画像またはメタデータが変化");
const storage = "dopada.profiles.v4";
const original = Object.fromEntries([3,2,1,1,1,1,1,1,1,1].map((stars,i)=>
  [Math.floor(i/5)+"-"+i%5,stars])); // 既存10島、合計13
const seed = {current:0,profiles:[
  {name:"New",world:0,style:"A",records:{}},
  {name:"Old",world:1,style:"D",records:original},
  {name:"Retry",world:0,style:"A",records:{"0-0":1}},
  // 追加前の全12ステージをクリア済み。★13 と ★36 からの加算を別々に検査する。
  {name:"Near",world:1,style:"D",records:{
    ...Object.fromEntries(Object.keys(original).map(id=>[id,1])),"extra-lower":1,"extra-pair":2}},
  {name:"Full",world:0,style:"D",records:{
    ...Object.fromEntries(Object.keys(original).map(id=>[id,3])),"extra-lower":3,"extra-pair":3}},
  {name:"Pause",world:2,style:"A",records:{
    ...Object.fromEntries(Object.keys(original).map(id=>[id,1])),
    "extra-lower":1,"extra-lower-all":1,"extra-pair":1,"extra-lower-pair":1}},
  {name:"Legacy",world:0,style:"A",records:{
    "0-0":1,"extra-lower":1,"extra-lower-all":1,"extra-pair":1,"extra-lower-pair":1}}
]};

// ゲーム内部の出題配列や採点関数には触れず、表示された文字で操作する。
function exercise(test,storage,profiles) {
  const check=(condition,why)=>{ if (!condition) throw Error(why); };
  const all=s=>Array.from(document.querySelectorAll(s));
  const el=s=>{
    const node=document.querySelector(s);
    check(node,"要素なし "+s);
    return node;
  };
  const text=s=>el(s).textContent.trim();
  const orbit=["extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge"];
  const names=["星風の駅","七星の階段","月影の灯台","流星の滝","双子星の橋"];
  const practice=["下段4キー","下段7キー","中段・上段の2文字","下段も使う2文字","キー例"];
  const examples=["vfmjbfnj","cdxszavfmjbfnj","fjdkkisote","vmnemonaku","gfhjghruneza"];
  const entries=orbit.map(id=>'#islands [data-stage="'+id+'"]');
  const [lower,seven,pair,mixed,twin]=entries;
  const click=s=>{
    const button=el(s);
    check(!button.disabled && button.getClientRects().length,"操作不可 "+s);
    const i=entries.indexOf(s);
    if(i<0) return button.click();
    if(button.getAttribute("aria-pressed")!=="true") button.click();
    check(button.getAttribute("aria-pressed")==="true" && text("#name")===names[i] &&
      text("#desc").replace(/\s/g,"")===practice[i]+examples[i],"島の選択・練習内容とキー例 "+s);
    click("#start");
  };
  const press=(key,repeat=false)=>{
    const code=key.length>1 ? key : key===";" ? "Semicolon" : "Key"+key.toUpperCase();
    return document.body.dispatchEvent(new KeyboardEvent("keydown",{key,code,repeat,bubbles:true,cancelable:true}));
  };
  const records=i=>JSON.parse(localStorage.getItem(storage)).profiles[i].records;
  const count=()=>Number(text("#count"));
  const total=n=>check(text("#starTotal")===String(n) && all("#starTotal .starSymbol").length===1,"合計★"+n);
  function mapScore(s,n) {
    const label=["","ノーマル","ハード","マスター"][n];
    const badge=el(s+" .mapStars .levelName");
    check(badge?.dataset.rank===String(n) && badge.textContent===label &&
      el(s).ariaLabel.includes("自己最高レベル "+label),"地図の自己最高レベル "+s);
  }
  const islands=()=>all("#islands .island");
  const order=n=>{
    const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(orbit).slice(0,n);
    check(islands().map(b=>b.dataset.stage).join()===ids.join() && islands().every(b=>!b.disabled),
      "解放済みの島 "+ids);
  };
  const selected=(i,w=0)=>{
    const active=islands().filter(b=>b.getAttribute("aria-pressed")==="true");
    check(active.length===1 && active[0].dataset.stage===w+"-"+i,"島選択 "+w+"-"+i);
  };
  function select(i,w=0) {
    const selector='#islands [data-stage="'+w+'-'+i+'"]';
    if(el(selector).getAttribute("aria-pressed")!=="true") click(selector);
    selected(i,w);
  }
  const player=i=>{ click("#brand"); click("#openingPlayer"); click("#profiles .profileRow:nth-child("+(i+1)+") [aria-pressed]"); click("#openingStart"); };
  const target=el("#target");
  check(!document.querySelector("#lastHit"),"古い正解欄が残っている");
  // 共有は画面上の静的画像のみ。送信を試みた場合もテスト中は実行しない。
  let sent=false;
  const block=()=>{ sent=true; };
  window.fetch=window.open=navigator.share=navigator.sendBeacon=XMLHttpRequest.prototype.send=block;
  function resetCheck() {
    check(!target.classList.contains("hit") && !target.hasAttribute("data-strike") &&
      target.dataset.power==="0","前の正解の持ち越し");
  }
  resetCheck();
  function begin(mode=0) {
    check(el("#difficulty").open && all("#modes button").length===3,"難易度選択");
    click(mode==="resume" ? "#continue" : "#modes button:nth-child("+(mode+1)+")");
    if(mode!=="resume" && el("#restartPrompt").open) click("#replaceAttempt");
    check(!el("#run").hidden && !el("#difficulty").open,"練習開始");
    check(!el("#shareGame").getClientRects().length,"練習中のQRボタン");
    resetCheck();
  }
  function completeIsland(n,pairedHits=0) {
    for(let i=count();i<n;i++) {
      const key=prompt(i<pairedHits);
      hit(key,i+1===pairedHits);
      check(count()===i+1 && el("#finish").open===(i+1===n),"島の進捗 "+i);
    }
  }
  if(el("#sound").getAttribute("aria-pressed")==="true") click("#sound");

  if(test==="islands") {
    // 初回攻略。最初の島→3分岐→最終島、世界移動の順序を両世界で確認。
    const after=[4,4,4,5,6,9,9,9,10,11];
    const pairedHits=[[0,0,0,0,8],[16,16,16,16,0]];
    for(const [world,lengths] of [[0,[24,24,24,24,32]],[1,[24,24,24,24,30]]]) {
      for(let i=0;i<5;i++) {
        order(after[world*5+i-1] ?? 1);
        select(i,world);
        click("#start"); begin();
        completeIsland(lengths[i],pairedHits[world][i]);
        check(records(0)[world+"-"+i]===1,"既存の島の記録 "+world+"-"+i);
        click("#return");
        check(!document.querySelector("dialog[open]"),"マップへ戻るときに自動遷移");
        selected(i,world);
        order(after[world*5+i]);
      }
    }
    total(10);
    return;
  }
  if(test==="retry") {
    player(2);
    click("#islands button:first-child");
    if(!el("#difficulty").open) click("#start");
    begin();
    hit(prompt(false));
    check(count()===1,"再挑戦の1打目");
    press("Escape");
    selected(0);
    click("#start"); begin("resume");
    check(count()===1,"再挑戦の続き");
    completeIsland(24);
    check(all("#routes button").length>0,"再挑戦でも次の島を選べる");
    click("#return");
    selected(0);
    // 世界を制覇済みでも再挑戦で世界地図を自動的に開かない。
    player(1);
    click("#worlds"); click('[data-region="0"]');
    select(4);
    click("#start"); begin(); completeIsland(32,8);
    click("#return");
    check(!el("#atlas").open,"再挑戦後の世界地図");
    selected(4);
    total(13);
    return;
  }

  const homeFor={g:"F",h:"J",q:"A",w:"S",e:"D",r:"F",t:"F",y:"J",u:"J",i:"K",o:"L",p:";",
    z:"A",x:"S",c:"D",v:"F",b:"F",n:"J",m:"J"};
  const isPair=s=>s===lower ? count()<16 : s===seven ? count()<14 : true;
  function rect(s) {
    const node=el(s), r=node.getBoundingClientRect();
    check(r.width>0 && r.height>0 && r.left>=-1 && r.top>=-1 &&
      r.right<=innerWidth+1 && r.bottom<=innerHeight+1 && getComputedStyle(node).visibility==="visible",
      "表示範囲 "+s);
    return r;
  }
  function separate(a,b) {
    const r=rect(a), q=rect(b);
    check(r.bottom<=q.top || q.bottom<=r.top || r.right<=q.left || q.right<=r.left,"重なり "+a+" "+b);
  }
  function reachable(s) {
    const b=el(s), r=rect(s);
    check(!b.disabled && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),"タップ不可 "+s);
  }
  function share() {
    check(!el("#shareGame").getClientRects().length && !el("#player").getClientRects().length,"地図の管理・QR入口を撤去");
    for(const s of ["#worlds","#lab","#brand","#prizes","#wallet","#sound","#help"]) {
      reachable(s);
      separate("#brand",s==="#brand"?"#map":s);
    }
    click("#brand");
    const button=el("#opening .launchNav > button#shareGame"), dialog=el("body > dialog#shareDialog");
    const close="#shareDialog button.square.close", image="#shareDialog img";
    check(text("#shareGame")==="QR" &&
      button.getAttribute("aria-label")==="公開版のQRコード" && button.getAttribute("aria-haspopup")==="dialog",
      "公開版QRの入口");
    for(const s of ["#openingStart","#openingPlayer","#sound","#openingHelp"]) {
      reachable(s);
      separate("#shareGame",s);
    }
    check(!document.querySelector("#relics,#badges"),"旧紋章欄を撤去");
    const state=()=>JSON.stringify([localStorage.getItem(storage),text("#stageNo"),text("#nickname"),
      text("#starTotal"),text("#start"),islands().map(b=>b.getAttribute("aria-pressed"))]);
    const before=state();
    for(const cancel of [false,true]) {
      reachable("#shareGame");
      if(cancel) button.focus();
      else button.blur(); // タップ時にフォーカスが移らない場合も検査
      click("#shareGame");
      check(dialog.matches(":modal") && dialog.contains(document.activeElement),"QRをモーダルで開く");
      reachable(close);
      rect("#shareDialog h2"); rect("#shareDialog p");
      const img=el(image), r=rect(image);
      check(text("#shareDialog h2") && text("#shareDialog p") && dialog.textContent.includes("公開版") &&
        /QR/i.test(img.alt) && img.complete && img.naturalWidth===688 && img.naturalHeight===688 &&
        Math.abs(r.width-r.height)<1 && img.getAttribute("src")==="assets/dopada-qr.png" &&
        img.currentSrc===new URL("assets/dopada-qr.png",location.href).href && getComputedStyle(img).opacity==="1",
        "公開版QRの説明・静的画像");
      separate(image,close);
      const box=rect("#shareDialog");
      check(getComputedStyle(dialog).backgroundColor==="rgb(255, 255, 255)" &&
        r.left>box.left && r.right<box.right && r.top>box.top && r.bottom<box.bottom &&
        img===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),"QRの白地と表示範囲");
      check(!dialog.querySelector("a,canvas,iframe,form,[srcset]") && all("#shareDialog img").length===1 &&
        !/https?:|file:|localhost|dopada\.profiles|★/i.test(dialog.outerHTML) &&
        !profiles.some(p=>dialog.outerHTML.includes(p.name)),"QRに余計なリンク・記録・接続情報");
      for(const key of ["f","ArrowRight","Enter"]) {
        press(key);
        check(dialog.open && el("#opening").open && all("dialog[open]").length===2 && el("#run").hidden && state()===before,
          "QR表示中の誤操作 "+key);
      }
      if(cancel) {
        // 合成キーにはブラウザの既定動作がないので、Esc と同じキャンセル経路も通す。
        const allowed=press("Escape");
        if(dialog.open && allowed) dialog.requestClose();
      } else click(close);
      check(!sent,"公開版QRからの送信・外部起動");
      check(!dialog.open && document.activeElement===button && state()===before,"QRを閉じてタイトルへ復帰");
    }
    click("#openingStart");
    check(!el("#shareGame").getClientRects().length && state()===before,"地図へ復帰");
  }
  function map() {
    share();
    const current='#islands .island[aria-pressed="true"]';
    reachable(current);
    reachable("#start");
    check(!document.querySelector("#practiceIsles,#practiceMap,#extraStages"),"旧入口が残っている");
  }
  function prompt(isPair) {
    const g=all("#target span.glyph"), second=isPair && count()%2===1;
    check(g.length===(isPair?2:1) && el("#target").classList.contains("pair")===isPair,"お題の文字数");
    check(g.map(x=>x.textContent).join("")===text("#target") && /^[a-z;]+$/.test(text("#target")),"小文字表示");
    g.forEach((x,i)=>{
      const state=second ? (i?"current":"done") : (i?"upcoming":"current");
      check(x.matches("."+state) && ["current","done","upcoming"].filter(c=>x.classList.contains(c)).length===1,
        "入力順 "+state);
    });
    return text("#target .current");
  }
  function effects() {
    return target.getAnimations({subtree:true}).filter(a=>["keyPress","keyWave"].includes(a.animationName));
  }
  function strike(key,repeat=false) {
    // 描画で子要素が置き換わるので、親の hit 再始動も独立して調べる。
    const observer=new MutationObserver(()=>{});
    observer.observe(target,{attributeFilter:["class"],attributeOldValue:true});
    press(key,repeat);
    const changes=observer.takeRecords();
    observer.disconnect();
    const hasHit=value=>(value||"").split(/\s+/).includes("hit");
    const states=[...changes.map(c=>hasHit(c.oldValue)),target.classList.contains("hit")];
    return states.some((on,i)=>i>0 && on && !states[i-1]);
  }
  function noHit(key,repeat=false) {
    const n=count(), group=text("#target"), before=effects();
    check(!strike(key,repeat) && count()===n && text("#target")===group &&
      effects().every(a=>before.includes(a)),"ミス・長押しで正解しない "+n);
  }
  function hit(key,toSingle=false) {
    const n=count(), group=text("#target"), index=group.length===2 ? n%2 : 0;
    const sum=()=>Number(text("#starTotal").replace(/\D/g,""));
    const previous=sum();
    const before=effects();
    check(group[index]===key,"打鍵前の位置 "+n);
    check(strike(key),"正解ごとの hit 再始動 "+n);
    check(count()===n+1,"1打で1文字 "+n);
    const starts={24:[0,2,7,12,16],28:[0,2,8,15,19],30:[0,2,8,16,21],32:[0,2,9,17,22]};
    const power=starts[document.querySelector("#progress").ariaValueMax].filter(i=>n+1>=i).length;
    check(target.classList.contains("hit") && target.dataset.strike===String(index) &&
      target.dataset.power===String(power) && document.body.dataset.lv===String(power),"押した位置・更新後のレベル "+n);
    const glyphs=all("#target .glyph");
    const nextPair=group.length===2 && !toSingle;
    const slot=target.querySelector(".strikeSlot");
    check(glyphs.length===(nextPair?2:1) && target.querySelectorAll("*").length===group.length &&
      target.classList.contains("pair")===nextPair && !!slot===toSingle,"正解後のキー数 "+n);
    if(toSingle) check(index===1 && slot===target.lastElementChild && !slot.textContent,"往復最後の押下位置");
    // 以前のチェックマークは文字ではなく、回転させた左辺と下辺だった。
    for(const node of [target,...glyphs]) {
      for(const pseudo of ["::before","::after"]) {
        const style=getComputedStyle(node,pseudo);
        check(!/[✓✔]/.test(style.content) && !(style.borderLeftWidth!=="0px" && style.borderBottomWidth!=="0px" &&
          style.borderTopWidth==="0px" && style.borderRightWidth==="0px" && style.transform!=="none"),"旧正解印の残存");
      }
    }
    if(matchMedia("(prefers-reduced-motion:no-preference)").matches) {
      const animations=effects();
      const down=animations.filter(a=>a.animationName==="keyPress");
      const wave=animations.filter(a=>a.animationName==="keyWave");
      check(down.length===1 && animations.every(a=>!before.includes(a)),"押下の再始動 "+n);
      check((wave.length>0)===(power>=3),"強化時のみ波紋 "+n);
      check(animations.every(a=>a.effect.target===(slot || glyphs[index]) || (group.length===1 && a.effect.target===target)),
        "打った側だけを演出 "+n);
    }
    if(el("#finish").open) {
      check(glyphs.every(g=>g.matches(".done") && !g.matches(".current,.upcoming")) &&
        text("#target")===group,"最終打の正解表示");
      const crossed=[2,3,5,6,8,10,12,13,15,18,20,22,24,26,28,31,33,34,36,38,42,46,48,50,54,57,60].some(t=>previous<t && t<=sum());
      check(el("#finish").classList.contains("cutin")===crossed &&
        el("#unlockCutin").hidden===!crossed && el("#resultPanel").hidden===crossed,"今回の解放だけを通知");
      if(crossed) click("#unlockCutin");
      check(el("#finish").open && !el("#resultPanel").hidden && el("#unlockCutin").hidden,
        "結果画面を通過しない");
    } else {
      prompt(nextPair);
      if(group.length===2 && !index) check(text("#target")===group,"1打目の直後も同じ組");
    }
  }
  function guide(key) {
    const cap=key.toUpperCase(), base=homeFor[key] || cap;
    const fingers={A:"左手の小指",S:"左手の薬指",D:"左手の中指",F:"左手の人さし指",
      J:"右手の人さし指",K:"右手の中指",L:"右手の薬指",";":"右手の小指"};
    check(text("#finger")===fingers[base] && el("#keyboard .key.active").dataset.key===cap &&
      text("#keyboard .key.active b")===key,"指とキー "+key);
    check(document.body.classList.contains("hologram") && el("#motion").checkVisibility(),"手の案内 "+key);
    if(test==="stages") check(!el("#glass").hidden && el("#compat").hidden,"ホログラム "+key);
    else check(el("#glass").hidden && !el("#compat").hidden && el("#motion path"),"平面の手 "+key);
    if(homeFor[key]) {
      check(el("#keyboard .key.base").dataset.key===base &&
        text("#keyboard .key.base b")===base.toLowerCase() && text("#motion")===base.toLowerCase()+("zxcvbnm".includes(key)?key:""),"戻り先と指先 "+key);
    } else check(!document.querySelector("#keyboard .key.base"),"ホーム復帰 "+key);
  }
  function extra(s,mode=0,{interrupt=false,higher=false}={}) {
    const length=s===seven?28:24;
    click(higher?"#again":s);
    check(el("#continue").hidden,"中断記録の混入 "+s);
    begin(mode);
    check(text("#location")===names[entries.indexOf(s)],"選択した練習 "+s);
    check(count()===0 && Number(el("#progress").getAttribute("aria-valuemax"))===length,length+"打で開始 "+s);
    if(!mode) { noHit("q"); resetCheck(); }
    let seen="", previous="";
    for(let i=0;i<length;i++) {
      const two=isPair(s), key=prompt(two), group=text("#target");
      if(two && i%2) {
        check(group===previous,"2打目も同じ組");
        if(!mode && (i===1 || group[0]===key)) {
          if(group[0]===key) {
            check(!el("#repeatCue").hidden,"同字の案内");
            noHit(key,true);
          }
          noHit("q");
          check(prompt(true)===key && text("#target .done")===group[0],"ミス後に1打目を保持");
        }
      }
      if(interrupt && i===3) {
        press("Escape");
        resetCheck();
        click(s); begin("resume");
        check(count()===i && text("#target")===group && prompt(two)===key,"中断再開 "+s);
      }
      if(!mode) guide(key);
      if(mode===2) check(text("#finger")==="ヒントなし" && !document.querySelector("#keyboard .active"),"ヒントなし");
      hit(key,(s===lower && i===15) || (s===seven && i===13));
      check(el("#finish").open===(i===length-1),"終了タイミング "+i);
      previous=group;
      seen+=key;
    }
    const groups=seen.match(/../g);
    if(s===lower || s===seven) {
      const letters=s===seven ? "zxcvbnm" : "vmbn", split=s===seven ? 14 : 16;
      const lap=groups.slice(0,split/2), single=seen.slice(split);
      for(const k of letters) {
        const back=k+homeFor[k].toLowerCase();
        check(lap.filter(p=>p===back).length===(s===seven?1:2),"往復 "+back);
        check([...single].filter(c=>c===k).length===2,"単打 "+k);
      }
    } else if(s===mixed) {
      for(const k of "zxcvbnm") check(seen.includes(k),"未出題 "+k);
      for(const p of ["vm","ne","mo","na","ku","vv"]) check(groups.includes(p),"下段2文字 "+p);
    } else if(s===pair) {
      check(!/[zxcvbnm]/.test(seen) && groups.some(p=>p[0]===p[1]),"中段・上段と同字の組");
      for(const p of ["fj","dk","ki","so","te"]) check(groups.includes(p),"2文字 "+p);
    }
  }
  function pauseAll() {
    // 5つとも未完了のままにして、別プレイヤーの練習後に照合する。
    return entries.map((s,i)=>{
      click(s); begin();
      const n=[1,4,3,7,9][i];
      for(let j=0;j<n;j++) hit(prompt(isPair(s)));
      const state={s,n,group:text("#target"),key:prompt(isPair(s))};
      press("Escape");
      return state;
    });
  }
  function savedScores(i,a,b) {
    const expected={...profiles[i].records,"extra-lower-all":a,"extra-lower-pair":b};
    const saved=records(i);
    for(const [id,n] of Object.entries(expected)) check(saved[id]===n,"最高記録 "+i+" "+id);
    total(Object.values(expected).reduce((sum,n)=>sum+n,0));
    for(const [s,n] of [[seven,a],[mixed,b]]) mapScore(s,n);
  }
  map();
  if(test==="narrow") { player(1); map(); return; }
  if(test==="persist") {
    total(17);
    mapScore(lower,1); mapScore(pair,2);
    const saved=records(1);
    check(saved["extra-lower"]===1 && saved["extra-lower-all"]===1 && saved["extra-pair"]===2,"再起動後の最高記録");
    click("#prizes"); el("#whaleWatch"); click("#collection .close");
    player(0); total(1); order(4);
    check(records(0)["0-0"]===1 && !records(0)["extra-lower"],"別プレイヤーの記録");
    player(1); total(17);
    for(const [id,stars] of Object.entries(profiles[1].records)) check(records(1)[id]===stars,"既存記録 "+id);
    player(3); savedScores(3,1,2);
    player(4); savedScores(4,3,3);
    return;
  }
  player(5); order(15); total(14);
  const paused=pauseAll();
  share();
  player(3); map(); total(13);
  extra(seven); click("#return"); total(14);
  click("#prizes"); check(!document.querySelector("#whaleWatch"),"★14では未解放"); click("#collection .close");
  extra(mixed);
  click("#resultMore");
  check(text("#prizeResult").includes("天空のクジラ"),"下段2文字で★15");
  click("#prizeResult"); el("#whaleWatch"); click("#collection .close"); click("#resultDetails .close");
  extra(mixed,1,{higher:true}); click("#return"); savedScores(3,1,2);
  player(4); map(); total(36);
  extra(seven,2); total(39);
  click("#return"); extra(seven,0); click("#return"); total(39);
  extra(mixed,2); click("#return"); total(42); order(15);
  savedScores(4,3,3);
  player(5); order(15); total(14);
  for(const {s,n,group,key} of paused) {
    click(s);
    check(!el("#continue").hidden,"中断記録の消失 "+s);
    begin("resume");
    check(count()===n && text("#target")===group && prompt(isPair(s))===key,"独立した中断記録 "+s);
    hit(key); press("Escape");
  }
  if(test==="portrait") {
    player(6); total(5); select(1);
    click("#start"); begin();
    hit(prompt(false));
    const next=prompt(false);
    press("Escape");
    extra(pair,2,{interrupt:true}); click("#return"); total(7);
    extra(lower,2,{interrupt:true}); click("#return"); total(9);
    click("#worlds"); check(!document.querySelector('[data-region="1"]:not([hidden]),[data-region="1"]:enabled'),"下段練習では次世界を開かない");
    click("#closeAtlas"); select(1);
    click("#start"); begin("resume");
    check(count()===1 && prompt(false)===next,"追加練習後も通常の島を再開");
    // 中断中に合計が★5から★9へ増えても、解放が反映されるのは新しい練習から。
    for(const fresh of [false,true]) {
      if(fresh) { press("Escape"); click("#start"); begin(); }
      while(count()<12) hit(prompt(false));
      check(document.body.classList.contains("dragon")===fresh,"開始時の★で飛龍の登場を固定");
    }
    press("Escape");
    player(1); map();
    click(lower); begin(); hit(prompt(true)); press("Escape");
    return;
  }
  player(1); map(); total(13);
  click("#prizes"); check(!document.querySelector("#whaleWatch"),"★13では未解放"); click("#collection .close");
  extra(lower,0,{interrupt:true});
  check(records(1)["extra-lower"]===1,"下段★1");
  click("#return"); total(14);
  extra(seven);
  click("#resultMore");
  check(records(1)["extra-lower-all"]===1 && text("#prizeResult").includes("天空のクジラ"),"下段7キーで★15");
  click("#prizeResult"); el("#whaleWatch"); click("#collection .close"); click("#resultDetails .close");
  click("#return"); total(15); order(13);
  extra(pair,0,{interrupt:true});
  check(records(1)["extra-pair"]===1,"2文字で★16");
  click("#again"); begin(1);
  for(let i=0;i<24;i++) hit(prompt(true));
  check(el("#finish").open && records(1)["extra-pair"]===2,"再挑戦で★2");
  click("#return"); total(17);
  extra(pair);
  check(records(1)["extra-pair"]===2,"自己ベスト維持");
  click("#return"); total(17);
  player(0); total(0); order(1);
  click("#start"); begin(); completeIsland(24);
  click("#return"); total(1); order(4);
  click("#worlds"); check(!document.querySelector('[data-region="1"]:not([hidden]),[data-region="1"]:enabled'),"最初の島では次世界を開かない");
  click("#closeAtlas"); player(1); total(17);
}

// 一時コピーの file URL を実際のブラウザで起動。persist だけは直前のプロファイルを再利用する。
function run(root,name) {
  const size=name==="portrait"?"834,1194":name==="narrow"?"540,900":"1194,834";
  const profile=path.join(root,name==="persist"?"stages":name);
  const index=path.join(root,"public","index.html");
  const setup=name==="persist"?"":'localStorage.setItem('+JSON.stringify(storage)+','+
    JSON.stringify(JSON.stringify(seed))+');';
  const script='<script>'+setup+
    'window.addEventListener("error",e=>document.title="ERROR "+e.message);'+
    'window.addEventListener("load",()=>{try{window.playCountdown=done=>done();'+
      'const play=playIslandFinish;window.playIslandFinish=done=>{play(done);document.querySelector("#islandFinish").click()};'+
      'document.querySelector("#openingStart")?.click();('+exercise.toString()+')('+
    [name,storage,seed.profiles].map(x=>JSON.stringify(x)).join(",")+
    ');if(!document.title.startsWith("ERROR "))document.title="PASS"}'+
    'catch(e){document.title="FAIL "+e.message}});</script>';
  const html=fs.readFileSync(path.join(site,"index.html"),"utf8");
  fs.writeFileSync(index,html.replace("</body>",()=>script+"</body>"));
  const dump=execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
    "--user-data-dir="+profile,"--window-size="+size,
    "--force-device-scale-factor=1","--mute-audio","--dump-dom",
    ...(name==="stages"?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--disable-webgl"]),
    pathToFileURL(index).href],{encoding:"utf8",timeout:90000,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]});
  const result=dump.match(/<title>(.*?)<\/title>/)?.[1];
  if(result!=="PASS") throw Error(result||"検査結果なし");
  console.log(name,"OK");
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-stages-"));
try {
  fs.cpSync(site,path.join(root,"public"),{recursive:true});
  let canReload=false;
  for(const name of ["islands","retry","narrow","portrait","stages","persist"]) {
    if(name==="persist" && !canReload) {
      console.error("persist SKIP stages 未完了");
      continue;
    }
    try { run(root,name); }
    catch(e) {
      console.error(name,e.message.split("\n")[0]);
      process.exitCode=1;
      continue;
    }
    if(name==="stages") canReload=true;
  }
} finally {
  fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
}
