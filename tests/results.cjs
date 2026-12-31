// node tests/results.cjs [Chrome実行ファイル]  通信ポートを開かず、専用プロファイルで操作する。
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {spawn} = require("node:child_process");
const assert = require("node:assert/strict");

const prizes = [
  [2,"rainbow","虹色キーボード",2], [5,"disco","ミラーボール",6],
  [8,"dragon","天空の飛龍",2], [12,"fireworks","星空の大花火",8],
  [15,"whale","天空のクジラ",6], [28,"crown","天冠の飛龍",2],
  [26,"manta","蒼穹のマンタ",8]
];
// 既存の初解放を優先し、同じ完走で通過した強化も区別する。
const upgrades=[
  [60,"crown","日輪の飛龍",2],[75,"whale","極光のクジラ",4],[85,"manta","天球のマンタ",6],
  [50,"manta","星環のマンタ",6],[42,"whale","星海のクジラ",4],[38,"lion","天輪の獅子",8],
  ...Object.entries({kiibo:["キーボ",6,20,70],pulse:["鍵盤の波紋",3,22,34,48,63,73,98,108],
    confetti:["紙吹雪",10,24,46,68,88],sticks:["サイリウム",13,31,54,82],
    disco:["ミラーボール",18,33,57,91],fireworks:["星空の大花火",36,79]})
    .flatMap(([effect,[name,...steps]])=>steps.map(step=>[step,effect,name])).sort((a,b)=>a[0]-b[0])
];
const storage="dopada.profiles.v4";
// 各閾値の直前から、別々のプレイヤーで +1 と +3 を試す。
const startingStars=prizes.map(([stars])=>stars-1);
const seeds=[0,...startingStars,...startingStars].map((total,i)=>{
  const records={};
  // 第2世界では入口までの5島を必ずクリアする。
  const count=total===11?5:Math.ceil(total/3);
  for(let n=0;n<count;n++) {
    const score=Math.min(3,total-(count-n-1));
    records[n===10?"extra-lower":Math.floor(n/5)+"-"+n%5]=score;
    total-=score;
  }
  return {name:"Test"+i,...(count===9?{growth:{v:1,floor:{}}}:{}),world:count>10?2:Number(count>=5),style:"A",records};
});

// ゲームの変数・関数には触れず、表示、フォーカス、保存データを照合する。
function harness(storage,prizes,mute) {
  const milestones=[...prizes].sort((a,b)=>a[0]-b[0]);
  let writes=0;
  const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key) {
    if(this===localStorage && key===storage) writes++;
    return original.apply(this,arguments);
  };
  const el=s=>document.querySelector(s);
  // 期待値の★と☆は、実際に描画する画像の位置と取得状態を表す。
  function text(s,visible=false) {
    const node=el(s), marks=node.querySelectorAll(".starSymbol");
    const plain=visible ? node.innerText : node.textContent;
    if (!marks.length) return plain.replace(/\s+/g,"");
    const copy=node.cloneNode(true);
    const icons=copy.querySelectorAll(".starSymbol");
    marks.forEach((mark,i)=>{
      const empty=mark.classList.contains("isEmpty"), style=getComputedStyle(mark);
      if (visible) check(mark.checkVisibility() && mark.getBoundingClientRect().width>0,"スター非表示 "+s);
      check(empty ? style.clipPath!=="none" : style.backgroundImage.includes("star-symbol.svg"),"スター画像 "+s);
      icons[i].replaceWith(empty?"☆":"★");
    });
    const value=copy.textContent.replace(/\s+/g,"");
    if (visible) check(value.replace(/[★☆]/g,"")===plain.replace(/\s+/g,""),"表示文字と一致 "+s);
    return value;
  }
  const check=(ok,label)=>{ if(!ok) throw Error(label); };
  const visible=s=>{
    const node=el(s), r=node.getBoundingClientRect();
    check(r.width>0 && r.height>0 && r.top>=-1 && r.left>=-1 && r.right<=innerWidth+1 &&
      r.bottom<=innerHeight+1 && getComputedStyle(node).visibility==="visible","表示範囲 "+s+" "+innerWidth+"×"+innerHeight+" "+[r.left,r.top,r.right,r.bottom]);
  };
  const click=s=>{
    const b=el(s);
    // 保存系の単体検査ではタイトルと同じ内部操作を呼ぶ。実際の入口は navigation で検査。
    if(s==="#player") return b.click();
    check(b && !b.disabled && b.getClientRects().length,"操作不可 "+s);
    b.click();
  };
  const data=()=>JSON.parse(localStorage.getItem(storage));
  const records=()=>data().profiles[data().current].records;
  const sum=()=>Object.values(records()).reduce((a,b)=>a+b,0);
  const focus=s=>check(document.activeElement===el(s),"フォーカス "+s);
  const press=key=>document.body.dispatchEvent(new KeyboardEvent("keydown",{
    key,code:key===";"?"Semicolon":"Key"+key.toUpperCase(),bubbles:true,cancelable:true
  }));
  // 想起練習は隠した綴りやゲームの内部配列を参照せず、表示中のかなを読む。
  function nextKey() {
    if(!document.body.classList.contains("recall")) return text("#target .current");
    const syllables={か:"ka",こ:"ko",く:"ku",な:"na",ね:"ne",ま:"ma",み:"mi",も:"mo",は:"ha",ぎ:"gi",ご:"go",せ:"se"};
    const kana=text("#romajiReading .current");
    check(Object.hasOwn(syllables,kana),"未習のかな "+kana);
    return syllables[kana][Number(text("#count"))%2];
  }
  function map(total,island) {
    check(!el("dialog[open]") && !el("#world").hidden && sum()===total && text("#starTotal")==="★"+total,"地図・合計★"+total);
    if(island!=null) check(el('#islands [aria-pressed="true"]')?.dataset.stage===island,"戻り先 "+island);
  }
  function player(i) {
    click("#player"); click("#profiles .profileRow:nth-child("+(i+1)+") [aria-pressed]");
    check(data().current===i && text("#nickname")==="Test"+i,"プレイヤー変更");
  }
  let finished;
  function play(button,id,score,n=({"romaji-word":48,"romaji-trio":72,"romaji-recall":48,"romaji-zenith":72}[id]||24),mode=score) {
    if(button==="#start") {
      const b=el('#islands [data-stage="'+id+'"]');
      if(b.getAttribute("aria-pressed")!=="true") b.click();
    }
    if(button && button!=="started") click(button);
    if(button==="#repeatIsland" || button==="started") {
      check(!el("dialog[open]") && text("#mode")===["","ノーマル","ハード","マスター"][mode] &&
        text("#count")==="0","同じレベルを直接開始 "+id);
    } else if(mode) click("#modes button:nth-child("+mode+")");
    const before=sum(), best=records()[id]||0, gain=Math.max(0,score-best);
    const saved=localStorage.getItem(storage), start=writes;
    check(!el("#finish").open && !el("#run").hidden,"練習開始");
    for(let i=0;i<n;i++) {
      if((i===1 && score===1) || (mode===3 && score===2 && i<3)) {
        press(nextKey()==="g"?"h":"g");
        check(+text("#count")===i,"誤打で進んだ");
      }
      check(writes===start && localStorage.getItem(storage)===saved && !el("#finish").open,"最終打前の確定");
      press(nextKey());
      check(+text("#count")===i+1,"打数 "+i);
    }
    check(el("#finish").matches(":modal") && el("#target.hit") &&
      el("#target").dataset.strike!=null,"最終打で即時確定");
    check(writes===start+(score?1:0) && sum()===before+gain,"保存回数・純増 "+id);
    if(score) check(records()[id]===Math.max(best,score),"自己ベスト保存 "+id);
    else check(localStorage.getItem(storage)===saved,"体験で記録が変化");
    finished={score,mode,best,gain,n,total:sum(),writes,saved:localStorage.getItem(storage),
      unlock:prizes.find(([threshold])=>threshold===26 && before<threshold && threshold<=before+gain) || prizes.find(([threshold])=>before<threshold && threshold<=before+gain)};
    const show=!!finished.unlock;
    check(el("#finish").classList.contains("cutin")===show &&
      el("#finish > #unlockCutin").hidden===!show && el("#finish > #resultPanel").hidden===show,
      "解放判定 "+before+"→"+sum());
  }
  function stable() {
    check(el("#finish").open && !el("dialog[open]:not(#finish)") && writes===finished.writes &&
      localStorage.getItem(storage)===finished.saved,"結果表示中に再保存・画面遷移");
  }
  function growth(threshold) {
    const [,effect,name]=milestones.find(([n])=>n===threshold);
    focus("#unlockCutin");
    check(el("#finish.cutin:modal") && el("#unlockCutin").dataset.effect===effect &&
      text("#unlockName").includes(name) && el("#resultPanel").hidden,"強化通知 ★"+threshold);
    click("#unlockCutin");
    check(el("#finish:modal") && el("#unlockCutin").hidden && !el("#resultPanel").hidden &&
      detailText("#prizeResult").includes(name),"強化後の結果 ★"+threshold);
  }
  function cutin() {
    stable();
    const [threshold,effect,name,od]=finished.unlock;
    const b=el("#finish.cutin > button#unlockCutin[type=button]"), art=el("#unlockArt");
    check(b && !b.hidden && b.dataset.effect===effect && el("#resultPanel").hidden,"カットイン "+effect);
    focus("#unlockCutin");
    for(const key of ["Label","Name","Level","Hint"]) visible("#unlock"+key);
    const companion=["dragon","crown","whale","manta","lion"].includes(effect);
    check(el("#unlockRank").hidden===!companion,"仲間のレベル表示");
    if(effect==="kiibo") {
      visible("#kiiboUnlock");
      const level=threshold===6?2:threshold===20?3:4;
      check(el("#kiiboUnlock").dataset.level===String(level) && text("#unlockLevel").includes("Lv."+level) &&
        text("#unlockLabel").includes("条件★"+threshold) && text("#unlockName")===["","","翼のキーボ","ガラスのキーボ","星冠のキーボ"][level] && art.hidden,"相棒の進化");
      return;
    }
    visible("#unlockArt");
    check(text("#unlockName")===name && Number(text("#unlockLabel").match(/条件★(\d+)/)?.[1])===threshold &&
      text("#unlockHint"),"解放内容 "+effect+" "+threshold);
    if(companion) {
      visible("#unlockRank");
      const rank=companionRank(effect,finished.total);
      const arena=driveLineup(finished.total,true).find(p=>p.partner===effect).entryLevel;
      const expected=od===arena ? "通常練習・アリーナともにオーバードライブがLv."+od+"になると登場" :
        "オーバードライブでの登場条件通常練習Lv."+od+"／アリーナLv."+arena;
      check(text("#unlockRank")==="Lv."+rank && text("#unlockLevel")===expected,"登場条件 "+effect);
    } else {
      const level=prizes.filter(([t,e])=>t<=threshold && e===effect).length+Number(["sticks","confetti"].includes(effect));
      check(text("#unlockLevel").includes(od ? "通常練習ODLv."+od : "Lv."+level),"演出の解放条件 "+effect);
    }
    if(effect==="crown") check(text("#unlockLabel").includes("進化"),"天冠への進化");
    const file=({60:"dragon-iii",75:"whale-iii",85:"manta-iii"})[threshold] ||
      (threshold===26?"manta-azure":threshold===42?"whale-crown":({manta:"manta",whale:"whale",dragon:"dragon",crown:"dragon-crown"})[effect] || "unlock-"+effect);
    const inline=effect==="sticks" || effect==="confetti" || effect==="pulse";
    const srcOK=inline ? art.currentSrc.startsWith("data:image/svg+xml,") :
      art.currentSrc===new URL("assets/"+file+".svg",location.href).href;
    check(srcOK && art.getAttribute("alt")==="" &&
      art.complete && art.naturalWidth>0 && art.getBoundingClientRect().width>100,"固有画像 "+effect);
    const label=el("#finish").getAttribute("aria-labelledby");
    check(el("#finish").getAttribute("aria-label") || label?.split(/\s+/).some(id=>b.contains(document.getElementById(id))),
      "解放中の読み上げ名");
  }
  // 説明は実際に詳細を開いて表示を確認し、元の選択へ戻す。
  function detailText(selector) {
    const trigger=document.activeElement;
    click("#resultMore");
    const node=el(selector);
    check(el("#resultDetails:modal") && node.checkVisibility() && node.getClientRects().length,"詳細 "+selector);
    const value=text(selector,true);
    click("#resultDetails .close");
    focus("#resultMore");
    trigger.focus({preventScroll:true});
    return value;
  }
  function result(initial) {
    stable();
    const {score,mode,best,gain,n,total,unlock}=finished;
    const highest=Math.max(best,score);
    const repeatOnly=highest===3 || highest+1===mode;
    initial ??= score<mode ? "#repeatIsland" : highest===3 ? "#routes button" : "#again";
    check(!el("#finish.cutin") && el("#unlockCutin").hidden && !el("#resultPanel").hidden &&
      !el("#unlockArt").hasAttribute("src") && !el("#unlockCutin").dataset.effect &&
      el("#finish").getAttribute("aria-labelledby")==="resultTitle","通常結果へ");
    focus(initial);
    for(const id of ["resultScore","resultChange","resultActions"]) check(el("#resultPanel #"+id),"結果区分 "+id);
    for(const s of ["#resultTitle","#resultMode","#repeatIsland","#return","#resultMore",initial,
      "#summary","#earned","#coins"]) visible(s);
    const labels=["","ノーマル","ハード","マスター"];
    check(text("#earned")==="★+"+gain && text("#resultMode")===labels[score]+"クリア" &&
      text("#repeatIsland")===labels[mode]+"に再挑戦","今回のクリアと報酬 "+score);
    check(el(".seal").hidden===(score!==mode) && el(".reason").hidden===(score===mode),"達成と理由の区別");
    check(detailText("#resultBest .levelName")===labels[highest],"今回と自己最高の分離");
    check(el("#again").hidden===repeatOnly,"次の難易度の有無");
    if(score===1) check(detailText("#resultMiss b")==="1回","ミス数");
    if(mode===2) check(detailText("#record").includes(n+"/"+n),"ヒント前の正解数");
    if(mode===3) check(detailText(".celebrateAccuracy").includes(score===3?"100%":"88%"),"正確さ");
    const info=detailText("#prizeResult");
    check(detailText("#resultStars")===total+"（+"+gain+"）","合計と純増 "+total);
    const next=milestones.find(([threshold])=>threshold>total);
    check(el("#prizeResult").classList.contains("discovered")===!!unlock && (!unlock || info.includes(unlock[2])),
      "新規解放名と一覧導線");
    if(!unlock && next) check(info.includes(next[2]) && info.includes("あと★"+(next[0]-total)),"次の目標 "+info+" 想定 "+next);
    check(el("#routes button") ? /次の島|への道が開いた|まであと[12]島/.test(text("#routeTitle")) : el("#routeTitle").hidden,"選べる行動");
    if(!gain) check(!/自己最高更新|記録更新/.test(text("#resultPanel")),"更新なしの誤祝い");
    if(score<best) check(!/★3達成/.test(text("#resultPanel")),"過去の記録で誤祝い");
  }
  if(mute && el("#sound").getAttribute("aria-pressed")==="true") click("#sound");
  return {click,press,nextKey,text,detailText,player,play,map,cutin,growth,result,focus,data};
}

// CDPのパイプ経由でブラウザの既定動作を含むEnter・Escとタップを送る。
const chrome=process.argv[2] || process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
let browser;
let serial=0, sessionId, buffer="";
const pending=new Map();
function send(method,params={}) {
  return new Promise((resolve,reject)=>{
    const id=++serial;
    pending.set(id,{resolve,reject});
    browser.stdio[3].write(JSON.stringify({id,sessionId,method,params})+"\0");
  });
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function read(expression) {
  const {result,exceptionDetails}=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
  if(exceptionDetails) throw Error(exceptionDetails.exception?.description?.split("\n")[0] || "ページ内エラー");
  return result.value;
}
async function run(fn,...args) {
  return read("("+fn.toString()+")(window.ui,..."+JSON.stringify(args)+")");
}
// 地図起点の検査だけタイトルを進める。起動そのものは opening.cjs が別途検査する。
async function enterMap() {
  await read('document.querySelector("#openingStart")?.click()');
}
async function load(seed=false,{mute=true,opening=false,countdown=false,islandFinish=false}={}) {
  if(seed) await read("localStorage.setItem("+JSON.stringify(storage)+","+JSON.stringify(JSON.stringify({current:0,profiles:seeds}))+")");
  // セーブを注入するのは初回のみ。ページ再読み込みでメモリ上の状態を破棄する。
  await read("window.ui=null");
  await send("Page.reload");
  for(let n=0;n<100;n++) {
    await delay(30);
    if(await read('document.readyState==="complete" && window.ui===undefined && !!document.querySelector("#nickname")?.textContent')) {
      // 同期で打鍵を進める検査は予告の時間だけ短縮。実時間は stage-countdown.cjs で検査する。
      if(!countdown) await read("window.playCountdown=done=>done();true");
      // 成績を同期で検査する場合も完走画面を実際に開き、タップで送る。自動送りは island-finish.cjs で検査。
      if(!islandFinish) await read(`(()=>{
        const play=playIslandFinish;
        window.playIslandFinish=done=>{ play(done); document.querySelector("#islandFinish").click(); };
      })()`);
      if(!opening) await enterMap();
      await read("window.ui=("+harness.toString()+")("+JSON.stringify(storage)+","+JSON.stringify([...prizes,...upgrades])+","+mute+");true");
      return;
    }
  }
  throw Error("起動待ち");
}
async function key(key,repeat=false) {
  const codes={Tab:9,Enter:13,Escape:27," ":32,PageUp:33,End:35,Home:36,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40};
  const params={key,code:key===" "?"Space":key,windowsVirtualKeyCode:codes[key]};
  const down=key==="Enter"?{...params,type:"keyDown",text:"\r"}:{...params,type:"rawKeyDown"};
  await send("Input.dispatchKeyEvent",down);
  if(repeat) await send("Input.dispatchKeyEvent",{...down,autoRepeat:true});
  await send("Input.dispatchKeyEvent",{...params,type:"keyUp"});
}
async function tap(selector) {
  // 格納中のメニューは一度余白をタップしてから、実際のボタン位置を検査する。
  if (["#help","#sound","#back"].includes(selector) &&
      await read('document.body.matches(".playing:not(.menuOpen)") && !document.querySelector("dialog[open]")')) {
    await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:8,y:8}]});
    await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  const point=await run((ui,s)=>{
    const b=document.querySelector(s), r=b.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
    // 画面外まで飛ぶ演出がレイアウトを広げても、見切れたボタンを成功扱いしない。
    const v=visualViewport;
    if(x<v.offsetLeft || x>=v.offsetLeft+v.width || y<v.offsetTop || y>=v.offsetTop+v.height)
      throw Error("タップ位置が表示範囲外 "+s);
    if(!b.contains(document.elementFromPoint(x,y))) throw Error("タップ不可 "+s);
    return {x,y};
  },selector);
  await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
async function reveal(method,focus="#again") {
  await read('document.querySelector("#unlockArt").decode()');
  await delay(method==="tap"?1100:450);
  await run(ui=>{ ui.press("f"); ui.cutin(); });
  if(method==="tap") {
    await tap("#unlockCutin");
    await tap("#repeatIsland"); // すぐ続いたタップを次の画面で誤処理しない
    await tap("#return");
  } else await key(method,true);
  await delay(60);
  await run((ui,focus)=>ui.result(focus),focus);
}
async function journey() {
  await run(ui=>{
    ui.map(0,"0-0");
    ui.play("#start","0-0",1);
    ui.result("#routes button");
    if(!ui.text("#routeNote").includes("3島を完走すると天空城へ")) throw Error("3島の解放条件");
    for(const [i,label] of ["第2島おすすめ風の森中指dk","第3島紅蓮の塔薬指sl","第4島氷晶の峰小指a;"].entries())
      if(ui.text("#routes button:nth-child("+(i+1)+")")!==label) throw Error("新規の島 "+label);
  });
  await delay(450);
  await key("Enter");
  await run(ui=>{
    ui.click("#skipTrip"); ui.play(null,"0-1",1);
  });
  await reveal("Enter","#routes button");
  assert.equal(await run(ui=>ui.text("#routeTitle")),"天空城まであと2島");
  await key("Escape");
  await run(ui=>{
    ui.map(2,"0-1");
    for(const i of [2,3]) {
      ui.click('#islands [data-stage="0-'+i+'"]');
      ui.play("#start","0-"+i,1); if(i===2) ui.growth(3); ui.result("#routes button");
      if(i===2 && ui.text("#routeTitle")!=="天空城まであと1島") throw Error("残りの島");
      if(i===3 && (!ui.text("#routeTitle").includes("天空城への道が開いた") || ui.text("#routeTitle").includes("あと")))
        throw Error("最終島");
      ui.click("#return"); ui.map(i+1,"0-"+i);
    }
    ui.click('#islands [data-stage="0-4"]');
    ui.play("#start","0-4",1,32);
  });
  await reveal("Escape","#routes button");
  assert.match(await run(ui=>ui.text("#routeNote")),/浮遊遺跡/);
  await delay(450);
  await key("Enter");
  await run(ui=>{
    ui.click("#skipTrip");
    if(!ui.text("#mission").includes("時空の門")) throw Error("次世界の入口");
    ui.click("#difficulty .close"); ui.map(5,"1-0");
    ui.click("#lab"); ui.click("[data-battle=training]"); ui.click("#bossModes button");
    for(let i=0;i<100;i++) ui.press(ui.nextKey());
    ui.click("#bossReturn"); ui.map(5,"1-0");
  });
  console.log("初回の分岐・世界遷移・体験 OK");
}
async function thresholds() {
  const entries=["0-1","0-2","0-3","1-0","1-0","1-4","1-4"];
  const expected=seeds.map(p=>({...p.records}));
  for(const score of [1,3]) {
    for(const [i,[threshold,effect]] of prizes.entries()) {
      const id=entries[i], n=id==="1-4"?30:24, index=i+1+(score===1?0:prizes.length);
      await run((ui,index,before,id,score,n)=>{
        ui.player(index); ui.map(before); ui.play("#start",id,score,n);
      },index,threshold-1,id,score,n);
      if(effect==="manta" && score===3) await run(ui=>{
        if(!document.querySelector("#unlockMore").checkVisibility() ||
          ui.text("#unlockMore")!=="★28天冠の飛龍Lv.2通常練習・アリーナともにオーバードライブがLv.2になると登場")
          throw Error("マンタと飛龍の同時解放");
      });
      await reveal(["tap","Enter","Escape"][i%3],"#routes button");
      if(["dragon","whale","crown","manta"].includes(effect)) await run((ui,effect)=>{
        ui.click("#resultMore"); ui.click("#prizeResult"); ui.click("#theater");
        ui.click("#"+effect+"Watch"); ui.click("#"+effect+"Still .close");
        ui.focus("#"+effect+"Watch"); ui.click("#showPicker .close"); ui.focus("#theater");
        ui.click("#collection .close"); ui.focus("#prizeResult"); ui.click("#resultDetails .close"); ui.result("#resultMore");
      },effect);
      if(i===0) {
        // 連打の抑止が終われば、実際のタップで再挑戦できる。
        await delay(410);
        await tap("#repeatIsland");
        assert.ok(await read('!document.querySelector("dialog[open]") && !document.querySelector("#run").hidden'));
      }
      await run((ui,id,score,n,total,tapped)=>{
        ui.play(tapped?"started":"#repeatIsland",id,score,n); ui.result(); // 同点
        if(score===3) {
          if(tapped) { // マスターで3問誤打。難易度と今回の★は一致しない。
            ui.play("#repeatIsland",id,2,n,3); ui.result();
          }
          ui.click("#return"); ui.play("#start",id,1,n); ui.result(); // レベルを変えて自己ベストより低い結果
        }
        ui.click("#return"); ui.map(total);
      },id,score,n,threshold-1+score,i===0);
      expected[index][id]=score;
      console.log("★"+threshold+" 新規解放 +"+score+"・再挑戦 OK");
    }
  }
  await load();
  await run(ui=>ui.map(28));
  const saved=await run(ui=>ui.data());
  for(let i=1;i<seeds.length;i++) {
    assert.deepEqual(saved.profiles[i].records,expected[i],"再起動後の個人別記録 "+i);
  }
  // 最高★1を★3に更新しても、増分は2。既に越えた★2は再通知しない。
  await run(ui=>{
    ui.player(1); ui.map(2); ui.play("#start","0-1",3); ui.growth(3); ui.result();
    if(!ui.detailText("#resultBest").includes("更新！")) throw Error("記録更新");
  });
  await delay(450);
  // マスター達成後は未クリアの2島が先。再挑戦を明示的に選んで開始する。
  await key("ArrowRight");
  await run(ui=>ui.focus("#routes button:nth-child(2)"));
  await key("ArrowLeft");
  await run(ui=>ui.focus("#routes button"));
  await key("ArrowLeft");
  await run(ui=>ui.focus("#repeatIsland"));
  await key("Enter");
  await run(ui=>{
    if(document.querySelector("dialog[open]") || round.count!==0 || round.hint!=="none") throw Error("Enterでの即再挑戦");
    ui.click("#back");ui.map(4,"0-1");
  });
  await send("Emulation.setDeviceMetricsOverride",{width:540,height:900,deviceScaleFactor:1,mobile:true});
  await run(ui=>{
    ui.play("#start","0-0",2);
  });
  await reveal("Enter");
  await key("Escape");
  await run(ui=>ui.map(5,"0-0"));
  console.log("再起動・個人別記録・純増・再挑戦のEnter OK");
}
async function bridgeMilestone() {
  // 旧14島の記録から英字26キーを達成し、再挑戦・再起動を確認。
  const records={"extra-lower":3,"extra-lower-all":3,"extra-pair":3,"extra-lower-pair":3};
  for(let w=0;w<2;w++) for(let i=0;i<5;i++) records[w+"-"+i]=3;
  const index=seeds.length;
  seeds.push({name:"Test"+index,world:1,style:"A",records,growth:{v:1,floor:{}}});
  await load(true);
  await run((ui,index)=>{
    ui.player(index); ui.map(42,"extra-twin-bridge");
    ui.play("#start","extra-twin-bridge",3); ui.result("#routes button");
    if(!document.querySelector("#finish.twinComplete") || !ui.text("#summary").includes("双子星の橋をクリア3段の総復習") ||
      !ui.text("#routeTitle").includes("星を描く島") || /全\d+島クリア/.test(ui.text("#summary")) || ui.text("#routes strong")!=="星を描く島") throw Error("橋の初回");
    ui.play("#repeatIsland","extra-twin-bridge",3); ui.result();
    if(document.querySelector("#finish.twinComplete") || !document.querySelector("#summary").checkVisibility() || ui.text("#routes strong")!=="星を描く島") throw Error("橋の再挑戦");
    ui.click("#return"); ui.map(45,"extra-twin-bridge");
  },index);
  await load();
  await run(ui=>ui.map(45,"extra-twin-bridge"));
  assert.deepEqual((await run(ui=>ui.data())).profiles[index].records,{...records,"extra-twin-bridge":3});
  console.log("橋・再挑戦・15島後の再起動と星を描く島への案内 OK");
}
async function shortScreen() {
  await send("Emulation.setDeviceMetricsOverride",{width:500,height:320,deviceScaleFactor:1,mobile:true});
  await load(true);
  await run(ui=>ui.play("#start","0-0",1));
  await delay(320);
  assert.ok(await read(`(() => {
    const d=document.querySelector("#finish").getBoundingClientRect();
    const b=document.querySelector("#routes button"), r=b.getBoundingClientRect();
    return document.activeElement===b && r.top>=d.top && r.bottom<=d.bottom && d.bottom<=innerHeight;
  })()`),"小さい画面のEnterの対象");
  await delay(450);
  await key("Enter");
  await run(ui=>{ui.click("#skipTrip");ui.click("#difficulty .close");ui.map(1,"0-1")});
}
async function connect(entry=path.resolve(__dirname,"../public/index.html")) {
  const {targetInfos}=await send("Target.getTargets");
  const targetId=targetInfos.find(t=>t.type==="page").targetId;
  ({sessionId}=await send("Target.attachToTarget",{targetId,flatten:true}));
  await send("Page.enable");
  await send("Emulation.setTouchEmulationEnabled",{enabled:true});
  await send("Page.navigate",{url:pathToFileURL(entry).href});
  for(let n=0;n<100 && !await read('document.readyState==="complete" && !!document.querySelector("#nickname")?.textContent');n++)
    await delay(30);
  await enterMap();
}
async function main() {
  await load(true);
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await journey();
  await send("Emulation.setDeviceMetricsOverride",{width:834,height:1194,deviceScaleFactor:1,mobile:true});
  await thresholds();
  // 最高★3でも、通常島からは次の島を選べる。
  await load(true);
  await run(ui=>ui.play("#start","0-0",3));
  await reveal("Enter","#routes button");
  await bridgeMilestone();
  await shortScreen();
}
// 地図と結果の検査で同じ実ブラウザ操作を使う。読み込みだけでは起動しない。
function checkInChrome(test,webgl=false,entry) {
  const graphics=webgl ? ["--use-angle=swiftshader","--enable-unsafe-swiftshader"] : ["--disable-webgl"];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-results-"));
  browser=spawn(chrome,["--headless=new",...graphics,"--mute-audio","--no-first-run",
    "--disable-background-networking","--remote-debugging-pipe","--user-data-dir="+dir,"about:blank"],
    {stdio:["ignore","ignore","ignore","pipe","pipe"]});
  browser.stdio[4].setEncoding("utf8").on("data",chunk=>{
    const messages=(buffer+chunk).split("\0");
    buffer=messages.pop();
    for(const message of messages) {
      const {id,result,error}=JSON.parse(message);
      const job=pending.get(id);
      if(!job) continue;
      pending.delete(id);
      if(error) job.reject(Error(error.message)); else job.resolve(result);
    }
  });
  const timeout=setTimeout(()=>{console.error("検査時間超過");process.exitCode=1;browser.kill();},90000);
  browser.on("error",()=>{console.error("Chrome起動失敗");process.exitCode=1;});
  browser.on("close",()=>{
    clearTimeout(timeout);
    if(pending.size) process.exitCode=1;
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  });
  connect(entry).then(()=>test({send,read,run,load,key,tap,delay,seeds})).catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>browser.kill());
}
module.exports={checkInChrome};
if(require.main===module) checkInChrome(main);
