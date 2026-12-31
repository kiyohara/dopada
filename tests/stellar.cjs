// node tests/stellar.cjs [Chrome実行ファイル]  保存領域は一時プロファイルに限定する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

const levels={
  dragon:[8,28,60,100], disco:[5,18,33,57,91], confetti:[0,10,24,46,68,88],
  sticks:[0,13,31,54,82], fireworks:[12,36,79]
};
const ids=Array.from({length:10},(_,n)=>Math.floor(n/5)+"-"+n%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");
function scores(total) {
  return Object.fromEntries(ids.slice(0,Math.ceil(total/3)).map((id,i)=>[id,Math.min(3,total-3*i)]));
}

async function audio({load,read,tap,run}) {
  const state=()=>read('document.querySelector("#sound").getAttribute("aria-pressed")');
  assert.equal(await state(),"false","初回は消音");
  // 通常の検査で行う起動時の消音を外して、設定が復元された直後に読む。
  for(const enabled of ["true","false"]) {
    await tap("#sound");
    assert.equal(await state(),enabled);
    await load(false,{mute:false,opening:true});
    assert.equal(await state(),enabled,"再読込時の音設定");
    await run(()=>{
      const sound=window.dopadaSound;
      window.cues=[];
      window.dopadaSound=(type,data)=>{ cues.push(type); sound(type,data); };
    });
    await tap("#openingStart");
    await tap("#brand");
    await tap("#openingPlayer");
    await tap("#players .close");
    assert.equal(await read('cues.filter(t=>t==="enable").length'),Number(enabled==="true"),
      "保存した音の設定を初回操作で一度だけ反映");
  }
  console.log("初回消音・オンとオフ両方の復元 OK");
}

function hud(ui) {
  const el=s=>document.querySelector(s);
  const check=(ok,label)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+label);};
  const box=s=>{
    const b=el(s),r=b.getBoundingClientRect();
    check(b.checkVisibility() && r.width>0 && r.height>0 && r.left>=-1 && r.top>=-1 &&
      r.right<=innerWidth+1 && r.bottom<=innerHeight+1,"表示範囲 "+s);
    return r;
  };
  const apart=(a,b)=>a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top;
  ui.click("#start"); ui.click("#modes button:last-child");
  check(el(".status #progress + #combo") && document.querySelectorAll("#combo").length===1,"進行バーとコンボを一つずつ表示");
  for(let n=1;n<=46;n++) {
    ui.press(ui.nextKey());
    check(!el(".key.active,.key.base") && el("#target .current.masked")?.textContent==="?" &&
      !el("#recallHint").checkVisibility(),"想起の答えを先に出さない "+n);
    if(![4,8,16,20,24,28,32,46].includes(n)) continue;
    const combo=box("#combo"), progress=box("#progress"), target=box("#target");
    check(ui.text("#combo")===n+"COMBO" && +ui.text("#count")===n,"連続正解 "+n);
    check(apart(combo,progress) && apart(combo,target) && apart(combo,box("#romajiReading")),"コンボの重なり");
    if(n!==46) {
      check(el("#levelUp.hit") && ui.text("#levelUp")==="LEVELUP!","昇格 "+n);
      // 軌道の中央に揃え、画面外の開始位置だけで重なりを判定しない。
      const up=el("#levelUp"), motion=up.getAnimations().find(a=>a.effect.target===up);
      check(motion,"昇格の動き");
      motion.pause();
      motion.currentTime=motion.effect.getTiming().duration/2;
      const r=up.getBoundingClientRect();
      check(r.left<innerWidth/2 && r.right>innerWidth/2 && +getComputedStyle(up).opacity>0 &&
        !apart(r,el("#keyboard").getBoundingClientRect()) && apart(target,r) &&
        apart(box("#romajiReading"),r),"昇格と次のお題");
      motion.finish();
      check(innerWidth<=visualViewport.width+1 && innerHeight<=visualViewport.height+1,
        "昇格後に表示範囲が拡大 "+n);
    }
  }
  ui.press("z");
  check(ui.text("#combo")==="0COMBO" && ui.text("#lv")==="Lv.8MAX" &&
    el(".mistyped")?.dataset.key==="Z" && el("#target .current.masked"),"昇格後の誤打");
  ui.press(ui.nextKey());
  check(ui.text("#combo")==="1COMBO" && +ui.text("#count")===47 && !el(".mistyped"),"訂正");
  ui.click("#back");
}

async function exercise(api) {
  const {run,load,seeds,send}=api;
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  async function setup(...totals) {
    seeds.splice(0,seeds.length,...totals.map((total,i)=>({
      name:"Test"+i,growth:{v:1,floor:{}},style:"D",world:total>=30?2:total>=15?1:0,records:scores(total)
    })));
    await load(true);
  }
  await size(1194,834);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await audio(api);
  for(const [effect,thresholds] of Object.entries({...levels,manta:[26,50,85,110],whale:[15,42,75,105]})) {
    const actual=await run((ui,effect)=>Array.from({length:maxStars+1},(_,stars)=>itemLevel(effect,stars)),effect);
    assert.deepEqual(actual,actual.map((_,n)=>thresholds.filter(t=>t<=n).length),effect+"の上限");
  }
  console.log("★0〜上限で成長5種の上限とマンタの解放 OK");
  for(const [w,h] of [[1194,834],[834,1194],[390,844]]) {
    await size(w,h);
    await setup(54);
    await run(hud);
  }
  console.log("縦横・狭幅の昇格とコンボ・マスターの想起と訂正 OK");
  await size(1194,834);
  await rewards(api,setup);
  await reset(api,setup);
}

async function rewards({run,load,key,delay},setup) {
  // 1回の完走で初解放と既存演出の強化を同時に越える。通知を閉じる操作は1回だけ。
  await setup(11);
  await run(ui=>{
    ui.map(11,"0-4");
    ui.play("#start","0-4",3,32);
  });
  await delay(450);
  await run(ui=>{
    ui.cutin();
    if(!document.querySelector("#unlockMore").checkVisibility() ||
      ui.text("#unlockMore")!=="★13サイリウムLv.2") throw Error("★13も同時に通知");
  });
  await key("Enter",true);
  await run(ui=>{
    ui.result("#routes button");
    if(!ui.detailText("#prizeResult").includes("サイリウムLv.2")) throw Error("結果の強化名");
    ui.click("#return"); ui.map(14,"0-4");
    ui.play("#start","0-4",3,32); ui.result();
    ui.click("#return"); ui.map(14);
  });
  await load();
  await run(ui=>ui.map(14));
  console.log("★11→14の花火とサイリウム・同点での再通知なし OK");

  for(const total of [0,8,23,24,31,32,57,60]) {
    await setup(total);
    await run((ui,total,levels)=>{
      const el=s=>document.querySelector(s);
      ui.map(total);
      const next={0:"あと★2虹色キーボード",8:"あと★2紙吹雪Lv.2",23:"あと★1紙吹雪Lv.3",
        24:"あと★2蒼穹のマンタLv.1",31:"あと★2ミラーボールLv.3",32:"あと★1ミラーボールLv.3",
        57:"あと★3日輪の飛龍Lv.3",60:"あと★3鍵盤の波紋Lv.5"};
      if(!el("#nextReward").checkVisibility() || !ui.text("#nextReward").includes(next[total]))
        throw Error("地図の次の目標 "+ui.text("#nextReward"));
      if(ui.text("#prizes")!=="★"+total+"コレクション"+next[total]) throw Error("コレクション入口");
      ui.click("#nextReward");
      if(ui.text("#collectionTitle")!=="コレクション" || !ui.text("#starRule").includes("全"+islandCount+"島で最大★"+maxStars) ||
        el("#showcase").children.length!==11) throw Error("コレクションと★上限");
      for(const [effect,steps] of Object.entries(levels)) {
        const row='#showcase > [data-effect="'+effect+'"]';
        const n=steps.filter(t=>t<=total).length;
        if(!el(row)?.checkVisibility() || ui.text(row+" strong")!==(n?"Lv."+n:"未解放") ||
          ui.text(row+" .rewardGoal")!==(steps[n] ?
            "次はLv."+(n+1)+"合計★"+steps[n]+"あと★"+(steps[n]-total) : "MAX"))
          throw Error("コレクション ★"+total+" "+effect+" "+el(row)?.textContent);
      }
      if(!!el("#dragonWatch")!==(total>=8) || !!el("#crownWatch")!==(total>=28))
        throw Error("飛龍の個別鑑賞");
      if(!!el("#mantaWatch")!==(total>=26)) throw Error("マンタの個別鑑賞");
      ui.click("#collection .close");
      if(el('[data-stage="0-0"]').getAttribute("aria-pressed")!=="true") ui.click('[data-stage="0-0"]');
      ui.click("#start");ui.click("#modes button");
      for(let i=1;i<=19;i++) {
        ui.press(ui.nextKey());
        const visible=s=>el(s).checkVisibility();
        if(visible("#mantaSky")!==(total>=26 && (total>=38 ? i>=12 && i<16 : i>=16)) ||
          visible("#flight")!==(i>=2 && total>=8 && total<28 && (total<15 || i<(total>=26?9:12))) ||
          visible("#crownSky")!==(i>=2 && total>=28 && i<(total>=38?7:9)) || visible("#whaleSky")!==(total>=15 && (total>=38 ? i>=7 && i<12 : total>=26 ? i>=9 && i<16 : i>=12)))
          throw Error("平面の仲間 ★"+total+" "+i+"打");
      }
      ui.click("#back"); ui.map(total);
    },total,levels);
  }
  console.log("地図・コレクションの上限と次の目標、体験での飛龍の進化 OK");
}

async function reset({run,load,key,tap,delay},setup) {
  await setup(60,54);
  // 一人目の最初の島と二人目の想起練習を中断しておく。
  await run(ui=>{
    ui.player(1);
    ui.click("#start"); ui.click("#modes button:last-child");
    for(let n=0;n<5;n++) ui.press(ui.nextKey());
    ui.click("#back");
    ui.player(0);
    ui.click('[data-stage="0-0"]'); ui.click("#start"); ui.click("#modes button");
    ui.press(ui.nextKey()); ui.click("#back");
  });
  const before=await run(ui=>ui.data());
  const open=async()=>{
    await tap("#brand");
    await tap("#openingPlayer");
    await tap("#profiles [aria-pressed=true] + .managePlayer");
    await tap("#resetPlayer");
    await run(ui=>{
      ui.focus("#resetCancel");
      if(!document.querySelector("#resetDialog:modal") || ui.text("#resetTarget")!=="Test0★60")
        throw Error("リセット対象を明示");
    });
  };
  await open();
  await key("Enter");
  await delay(80);
  assert.deepEqual(await run(ui=>ui.data()),before,"初期選択で消去しない");
  await run(ui=>{
    ui.click("#resetScope .close");
    if(document.querySelector("#players[open]")) ui.click("#players .close");
    ui.click("#openingStart");
    ui.click("#start"); ui.click("#continue");
    if(ui.text("#count")!=="1") throw Error("取消後の中断位置");
    ui.click("#back");
  });
  await open();
  await run(()=>{
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v) {
      if(k==="dopada.profiles.v4") throw new DOMException("Full","QuotaExceededError");
      return save.call(this,k,v);
    };
    window.restoreSave=()=>{ Storage.prototype.setItem=save; };
  });
  await tap("#resetConfirm");
  await run(ui=>{
    window.restoreSave();
    if(!document.querySelector("#resetError").checkVisibility() || !ui.text("#resetError"))
      throw Error("保存失敗の通知");
  });
  assert.deepEqual(await run(ui=>ui.data()),before,"書き込めない場合の保護");
  await tap("#resetConfirm");
  await tap("#openingStart");
  const checkReset=()=>run(ui=>{
    ui.map(0,"0-0");
    if(ui.text("#nickname")!=="Test0" || document.querySelectorAll("#islands button").length!==1 ||
      document.querySelector("#theater").checkVisibility()) throw Error("リセット後の地図");
    ui.click("#start");
    if(document.querySelector("#continue").checkVisibility()) throw Error("中断の残留");
    ui.click("#difficulty .close");
    return ui.data().profiles;
  });
  const checkProfiles=async()=>{
    const profiles=await checkReset();
    assert.deepEqual(profiles[0].records,{});
    assert.deepEqual(profiles[1],before.profiles[1],"別の記録を維持");
  };
  await checkProfiles();
  await run(ui=>{
    ui.player(1); ui.map(54,"romaji-recall");
    ui.click("#start"); ui.click("#continue");
    if(ui.text("#count")!=="5" || !document.querySelector("#target .current.masked"))
      throw Error("別の中断を維持");
    ui.click("#back"); ui.player(0);
  });
  await load();
  await checkProfiles();
  console.log("取消・保存失敗・本人分のみの初期化・他プレイヤーの中断保護と再読込 OK");
}

checkInChrome(exercise);
