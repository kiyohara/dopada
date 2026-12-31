// node tests/chart.cjs [Chrome実行ファイル]  旧19島の記録から3文字の想起練習へ。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {install,records}=require("./drive-flow.cjs");

const words={こねこ:"koneko",はなみ:"hanami",なかま:"nakama",もなか:"monaka",なまこ:"namako",せなか:"senaka",こねぎ:"konegi",みなみ:"minami",なかみ:"nakami",はかま:"hakama",こはく:"kohaku",こくご:"kokugo"};
const first=Object.keys(words), other=["せなか","なまこ","なかま","もなか","はなみ","こねこ",...first.slice(6)];
const draw=[.45,.3,0,0];

async function mapArt(ui,reduce) {
  ui.map(57,"romaji-zenith");
  const stage=document.querySelector('[data-stage="romaji-zenith"]');
  const art=stage.querySelector('[data-isle="romaji-zenith"]');
  if(!art || !stage.textContent.includes("星環の頂")) throw Error("第20島の地図");
  const url=new URL("assets/romaji-zenith-island.svg",document.baseURI).href;
  if(!getComputedStyle(art).backgroundImage.includes(url)) throw Error("星環の頂の島絵");
  const img=new Image();
  img.src=url;
  await img.decode();
  const meteor=getComputedStyle(document.querySelector("#islands"),"::before");
  for(const style of [meteor,getComputedStyle(art),getComputedStyle(art,"::after")]) {
    if(reduce ? style.animationName!=="none" : style.animationName==="none" || style.animationPlayState!=="running")
      throw Error("地図の流星・浮遊・明滅と視差低減");
  }
  if(!reduce && meteor.pointerEvents!=="none") throw Error("流星が操作を遮る");
}

checkInChrome(async ({send,load,seeds,run,key,delay,tap})=>{
  const resize=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const saved=()=>run(ui=>ui.data().profiles.map(p=>p.records));
  async function setup(...profiles) {
    seeds.splice(0,seeds.length,...profiles.map((records,i)=>({name:"Test"+i,style:"D",world:2,records})));
    await load(true);
    await run(install,words);
  }
  await resize(1194,834);
  const gap={...records(10),"extra-pair":3};
  await setup(records(19),gap,{},records(19));
  for(const value of ["reduce","no-preference"]) {
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
    await run(mapArt,value==="reduce");
  }
  await run(ui=>{
    for(const n of [1,2]) {
      ui.player(n);
      if(document.querySelector('[data-stage="romaji-zenith"]') || ui.text("#world").includes("星環の頂"))
        throw Error("別プレイヤーに未解放の島を表示");
      if(n===1) {
        ui.play("#start","extra-pair",3);
        if(ui.text("#routes") || document.querySelector("#finish.allComplete")) throw Error("飛び地から先取り");
        ui.click("#return");
      }
    }
    ui.player(0);
    flow.start("romaji-zenith",3,0);
  });
  // マスターではスペースを押してもヒントは出ず、打数も増えない。
  await key(" ");
  await run((ui,list)=>{
    flow.meter(0,0);
    flow.recall(3);
    flow.play(list,3,0,7);
    ui.click("#back");
    ui.player(3);
  },first);
  await run((ui,draw)=>flow.start("romaji-zenith",1,draw),draw);
  await key(" ");
  await run(ui=>{
    flow.recall(1,true);
    ui.press("s");
    flow.recall(1);
  });
  await delay(2150);
  await run(ui=>{
    flow.recall(1,true);
    ui.click("#back");
    ui.player(0);
    flow.start("romaji-zenith",0,.99);
    flow.meter(7,7);
  });
  await delay(2150);
  await run(async (ui,list)=>{
    flow.recall(3);
    flow.play(list,3,7,72,11);
    if (ui.text("#unlockName")!=="日輪の飛龍") throw Error("飛龍の進化");
    ui.click("#unlockCutin");
    await flow.gallery(list,true,61);
    if(ui.text("#routes strong")!=="青の入り江" || ui.text("#resultMode")!=="マスタークリア" || ui.detailText("#prizeResult").includes("挑戦完了"))
      throw Error("最終島の★60達成");
    ui.click("#return");
    ui.map(60,"romaji-zenith");
    ui.click("#worlds");
    if(ui.text('#atlas [data-region="2"] span')!=="★30/30") throw Error("星の航路の合計");
    ui.click("#closeAtlas");
    ui.player(3);
    flow.start("romaji-zenith",0,0);
    flow.recall(1,true);
  },first);
  await run(async (ui,list)=>{
    ui.press("e");
    flow.play(list,1,2,72,3);
    await flow.gallery(list,true,69);
    if(ui.text("#resultMode")!=="ノーマルクリア" || ui.detailText("#prizeResult").includes("挑戦完了")) throw Error("全島と★60の区別");
    ui.click("#return");
    ui.player(0);
  },other);
  await load();
  await run(ui=>{
    ui.map(60,"romaji-zenith");
    if(document.querySelector('[data-stage="romaji-phrase"]')) throw Error("短文の先取り");
    ui.click('[data-stage="voyage-vowels"]');
    ui.map(60,"voyage-vowels");
  });
  assert.deepEqual(await saved(),[records(20),gap,{},{...records(19),"romaji-zenith":1}]);
  await run(ui=>{
    ui.click("#start");ui.click("#modes button");
    for(const c of round.sequence) ui.press(c.toLowerCase());
    ui.click("#return");
  });
  await load();
  if(!await run(()=>!!document.querySelector('[data-stage="romaji-phrase"]'))) throw Error("母音後の短文");
  console.log("旧19島と飛び地・6語・個人別の問題順と中断・初回達成と★60・再読込 OK");

  await resize(834,1194);
  for(const guided of [28,29]) {
    await setup(records(19));
    await run(ui=>flow.start("romaji-zenith",2,0));
    await tap("#recallHint");
    await run(async (ui,list,guided)=>{
      flow.recall(2,true);
      ui.click("#back");
      flow.start("romaji-zenith",0,.99);
      for(let n=0;n<guided;n++) {
        if(n) { flow.recall(2); ui.click("#recallHint"); }
        flow.recall(2,true);
        ui.press(ui.nextKey());
      }
      flow.play(list,2,guided);
      await flow.gallery(list,true,72);
      if(!ui.detailText("#record").includes((72-guided)+"/72")) throw Error("自力正解の数");
    },first,guided);
    assert.deepEqual(await saved(),[{...records(19),"romaji-zenith":guided===28?2:1}]);

    // 同じ乱数列でも再抽選し、初回の認定にかかわらずハードで再挑戦する。
    // 初回がハードなら今回はノーマルで最高を保持、逆ならハードへ更新。
    await run(async (ui,list,hints)=>{
      flow.start(null,2,0);
      if(round.hint!=="delay") throw Error("再挑戦で難度が変化");
      const again=[list[1],list[0],...list.slice(2)];
      for(let n=0;n<hints;n++) {
        ui.click("#recallHint"); flow.recall(2,true); ui.press(ui.nextKey());
      }
      flow.play(again,2,hints);
      await flow.gallery(again,false,72);
      if(!ui.detailText("#record").includes((72-hints)+"/72")) throw Error("再挑戦の自力正解数");
      if(ui.text("#resultMode")!==(hints?"ノーマルクリア":"ハードクリア")) throw Error("再挑戦の今回の認定");
    },first,guided===28?29:0);
    assert.deepEqual(await saved(),[{...records(19),"romaji-zenith":2}]);
  }
  console.log("想起ヒントの手動・時間・誤打・禁止、採点境界、再抽選と最高★の保持 OK");
});
