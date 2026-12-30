// node tests/zenith.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

const old = Object.fromEntries(Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall").map(id=>[id,3]));
const pool = ["こねこ","はなみ","なかま","もなか","なまこ","せなか","こねぎ","みなみ","なかみ","はかま","こはく","こくご"];

function observe(ui,pool) {
  const el = s=>document.querySelector(s);
  const check = (ok,msg)=>{ if (!ok) throw Error(msg); };
  const word = ()=>ui.text("#romajiReading");
  const count = ()=>Number(ui.text("#count"));
  const spell={こ:"ko",ね:"ne",は:"ha",な:"na",み:"mi",か:"ka",ま:"ma",も:"mo",せ:"se",ぎ:"gi",く:"ku",ご:"go"};
  const art=title=>"assets/romaji-"+[...title].map(c=>spell[c]).join("")+".svg";
  const logs = [];
  const light = window.dopadaLight;
  window.dopadaLight = (type,data)=>{ logs.push({type,...data}); light?.(type,data); };
  function masked(hints=true) {
    check(el("#recallHint").checkVisibility()===hints,"ヒントの表示");
    check(el("#target .current.masked") && !el(".key.active,.key.base") && el("#glass").hidden &&
      !el("#motion").checkVisibility() && el("#repeatCue").hidden &&
      !/[a-z]/i.test(ui.text("#message")) && !/指/.test(ui.text("#finger")),"正解ガイド "+count());
    for (const glyph of document.querySelectorAll("#target .glyph:not(.done)"))
      check(glyph.textContent==="?" && glyph.dataset.glyph==="?","未入力の英字");
  }
  function revealed() {
    check(ui.text("#target .current")===ui.nextKey() && el(".key.active")?.dataset.key===ui.nextKey().toUpperCase() &&
      el("#recallHint").hidden && ui.text("#finger").includes("指"),"1打だけのヒント");
    if (count()%2===0) check(ui.text("#target .upcoming")==="?","次の英字も開示");
  }
  function play(end=72,master=false) {
    while (count()<end) {
      const n=count(), current=word();
      check(pool.includes(current) && ui.text("#romajiReading .current")===current[Math.floor(n%6/2)],"3文字語の位置");
      if (master) masked(false);
      const before=logs.length;
      ui.press(ui.nextKey());
      const hit=logs[before];
      check(count()===n+1 && hit?.type===(n===71?"finish":"hit") && hit.romaji===20 &&
        hit.word===(count()%6===0) && hit.kana===(count()%2===0),"完成の同期 "+n);
      if (n<71 && hit.word) check(!el("#romajiReward").hidden && ui.text("#romajiReward span")===current &&
        el("#romajiReward img")?.getAttribute("src")===art(current) && word()!==current && ui.text("#target")==="??","完成絵と次の語");
    }
  }
  function result(stars,first) {
    check(el("#finish.romajiResult:modal") && el("#romajiReward").hidden && el("#routes button") &&
      ui.text("#resultMode")===["","ノーマルクリア","ハードクリア","マスタークリア"][stars.length] && !el("#finish").classList.contains("allComplete") &&
      (!first || ui.text("#routes strong")==="青の入り江"),"達成と採点 "+ui.text("#summary"));
    const words=[...document.querySelectorAll("#romajiGallery figure")].map(f=>{
      const title=f.querySelector("figcaption").textContent;
      check(f.querySelector("img")?.getAttribute("src")===art(title),"結果の絵 "+title);
      return title;
    });
    check(words.length===12 && new Set(words).size===12,"重複なし12問");
    return words;
  }
  window.zenith={masked,revealed,play,result,word};
}

checkInChrome(async({run,send,load,seeds})=>{
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  async function setup(...players) {
    seeds.splice(0,seeds.length,...players.map((records,i)=>({name:"Test"+i,world:2,records})));
    await load(true);
    await run(observe,pool);
  }
  await size(1194,834);
  await setup({...old,"extra-pair":0});
  assert.equal(await run(()=>!!document.querySelector('[data-stage="romaji-zenith"]')),false);
  await setup(old,old);
  await run(ui=>{
    ui.map(57,"romaji-zenith");
    if (!ui.text("#nextReward").includes("あと★"+(60-57)) || !ui.text("#stageNo").includes("STAGE10")) throw Error("旧版からの目標");
    Math.random=()=>0;
    ui.click("#start");ui.click("#modes button");
    zenith.masked(); ui.press(" "); zenith.revealed(); zenith.play(5);
    ui.press("x"); zenith.revealed();
    if (ui.text("#target .done")!=="k" || ui.text("#count")!=="5") throw Error("3文字目の誤打");
    ui.click("#back");ui.player(1);ui.click("#start");
    if (!document.querySelector("#continue").hidden) throw Error("別プレイヤーの続き");
    ui.click("#difficulty .close");ui.player(0);
    ui.click("#start");ui.click("#continue");zenith.revealed();
    if (ui.text("#count")!=="5" || zenith.word()!=="こねこ") throw Error("再開位置");
  });
  const first=await run(ui=>{
    zenith.play();
    if (!ui.detailText("#prizeResult").includes("あと★"+(60-58))) throw Error("残りの星");
    return zenith.result("★",true);
  });
  assert.deepEqual(first,pool);
  const again=await run(ui=>{
    ui.click("#again");ui.click("#modes button:nth-child(2)");
    zenith.masked();ui.click("#recallHint");zenith.revealed();zenith.play(1);zenith.masked();zenith.play();
    if (!ui.detailText("#record").includes("71/72")) throw Error("手動ヒントの採点");
    return zenith.result("★★",false);
  });
  assert.notDeepEqual(first,again);
  console.log("旧19島・未到達・3文字目の訂正と再開・別人・再抽選 OK");

  await size(834,1194);
  const third=await run(ui=>{
    ui.click("#again");
    Math.random=()=>.999;
    ui.click("#modes button:nth-child(3)");
    document.querySelector("#recallHint").click();
    ui.press("x");
    zenith.play(72,true);
    if (ui.text("#unlockName")!=="日輪の飛龍") throw Error("飛龍の進化");
    ui.click("#unlockCutin");
    const notice=ui.detailText("#prizeResult");
    if (!ui.detailText("#resultStars").startsWith("60（") || notice.includes("挑戦完了")) throw Error("★60の結果");
    const words=zenith.result("★★★",false);
    ui.click("#return");ui.map(60,"romaji-zenith");
    if (!ui.text("#nextReward").includes("あと★"+(63-60))) throw Error("★60の地図");
    return words;
  });
  // 別の固定乱数でも、出題順に12語の絵がそろう。
  const fourth=await run(async ui=>{
    let n=0;
    Math.random=()=>n<2 ? 4.5/(6-n++) : 0;
    ui.click("#start");ui.click("#modes button");zenith.play();
    await Promise.all([...document.querySelectorAll("#romajiGallery img")].map(img=>img.decode()));
    return zenith.result("★",false);
  });
  assert.deepEqual(new Set([...first,...third,...fourth]),new Set(pool));
  await load();
  assert.deepEqual(await run(ui=>ui.data().profiles.map(p=>p.records)),[{...old,"romaji-zenith":3},old]);
  console.log("全12語・マスター非開示・12枚の絵・★60・再挑戦と記録維持 OK");

  for (const mode of [1,2]) {
    await setup(old);
    await run((ui,mode)=>{
      const clock=performance.now;
      let now=performance.now();
      try {
        performance.now=()=>now;
        ui.click("#start");ui.click("#modes button:nth-child("+mode+")");
        for (let i=1;i<=2;i++) {
          now+=1999;drawHint();zenith.masked();
          now++;drawHint();zenith.revealed();
          zenith.play(i);zenith.masked();
        }
        zenith.play();
        zenith.result(mode===1?"★":"★★",true);
        if (mode===2 && !ui.detailText("#record").includes("70/72")) throw Error("2秒後の採点");
      } finally { performance.now=clock; }
    },mode);
  }
  console.log("ノーマル・ハードの各打1999/2000ms境界と採点 OK");
});
