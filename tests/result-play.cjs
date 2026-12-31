// 通常島の成績を実際に開き、画面上の数値・案内と遷移先を照合する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,read,run,seeds,load,key,delay})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  async function finish(n,done=n-1,mode=1,prior=1,fail=false) {
    const records=Object.fromEntries(ids.slice(0,done).map(k=>[k,prior]));
    seeds.splice(0,seeds.length,{name:"Test0",course:2,lastIsland:ids[n-1],records});
    await load(true);
    await run((ui,id,mode,fail)=>{
      const island=document.querySelector('#islands [data-stage="'+id+'"]');
      if(island.getAttribute("aria-pressed")!=="true") island.click();
      ui.click("#start");
      ui.click("#modes button:nth-child("+mode+")");
      const write=Storage.prototype.setItem;
      if(fail) Storage.prototype.setItem=()=>{throw Error("保存失敗");};
      try {
        const total=Number(document.querySelector("#progress").ariaValueMax);
        for(let i=0;i<total;i++) ui.press(ui.nextKey());
      } finally { Storage.prototype.setItem=write; }
      if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
      if(!document.querySelector("#finish:modal #resultMode").checkVisibility()) throw Error("成績");
    },ids[n-1],mode,fail);
  }
  const shown=selector=>read('document.querySelector('+JSON.stringify(selector)+')?.checkVisibility() ?? false');
  const visibleText=selector=>run((ui,s)=>{
    const element=document.querySelector(s);
    if(!element?.checkVisibility()) throw Error("非表示 "+s);
    return ui.text(s,true);
  },selector);
  for (const n of [1,6]) {
    await finish(n);
    assert.equal(await visibleText("#resultMode"),"ノーマルクリア");
    assert.ok(await shown(".seal"));
    assert.equal(await shown(".reason"),false);
    assert.equal(await shown(".celebrateAccuracy"),false);
    assert.equal(await visibleText("#earned"),"★+1");
    assert.equal(await visibleText("#coins"),"+72");
    assert.equal(await visibleText("#resultScore .earn + #resultMore"),"詳しい成績");
    assert.equal(await visibleText("#resultActions #routes + .local em"),"この島");
    assert.equal(await visibleText(".local #repeatIsland"),"ノーマルに再挑戦");
    assert.equal(await visibleText(".local #repeatIsland + #again"),"ハードに挑戦");
    assert.equal(await shown("#encoreStart"),false);
    assert.ok(await shown("#resultChange .isleArt[data-isle]"));
    assert.ok(await visibleText("#summary strong"));
    assert.deepEqual(await read('[...document.querySelectorAll("#routes .isleArt")].map(e=>e.dataset.isle)'),ids.slice(n,n+3));
    assert.equal(await visibleText("#routes .routeKeys"),n===1?"中指dk":"中指ei");
    await run(ui=>{ui.focus("#routes button");ui.click("#resultMore");});
    assert.equal(await visibleText(".celebrateAccuracy"),"正確さ100%");
    assert.equal(await visibleText("#resultMiss"),"ミス0回");
    assert.equal(await visibleText(".celebrateCombo"),"最高コンボ24");
    assert.match(await visibleText("#playTime"),/^プレイ時間\d+\.\d秒$/);
    assert.match(await visibleText("#record"),/平均1打\d+\.\d{2}秒/);
    assert.equal(await visibleText("#resultBest"),"ノーマル");
    assert.match(await visibleText("#driveSummary"),/OD/);
    assert.equal(await visibleText("#resultDopa"),"72（+72）");
    assert.match(await visibleText("#resultStars"),/^\d+（\+1）$/);
    assert.equal(await visibleText("#prizeResult b"),"コレクション");
    await delay(400);
    await key("Escape");
    await delay(60);
    assert.equal(await read('document.activeElement.id'),"resultMore");
    await run(ui=>{ui.focus("#resultMore");ui.click("#again");ui.focus("#modes button:nth-child(2)");});
  }
  // 氷晶の峰を最後にクリアしたときと、同じ島の自己最高だけを更新したとき。
  async function retryFourth(mode,index) {
    assert.equal(await visibleText("#routes small"),"第5島");
    assert.deepEqual(await read('[...document.querySelectorAll("#routes kbd")].map(k=>k.innerText)'),["g","h"]);
    assert.equal(await visibleText("#again"),mode+"に挑戦");
    assert.equal(await visibleText("#repeatIsland"),(index===2?"ノーマル":"ハード")+"に再挑戦");
    await run((ui,n)=>{
      ui.click("#again");
      ui.focus("#modes button:nth-child("+n+")");
      if(id()!=="0-3" || !ui.text("#mission").startsWith("氷晶の峰")) throw Error("再挑戦先が第4島と異なる");
    },index);
  }
  await finish(4);
  assert.equal(await visibleText("#summary"),"氷晶の峰をクリア小指の練習a;");
  assert.equal(await visibleText("#routeTitle"),"天空城への道が開いた");
  assert.equal(await shown("#routeNote"),false);
  await retryFourth("ハード",2);
  await finish(4,4,2);
  assert.match(await run(ui=>ui.detailText("#resultBest")),/ハード更新/);
  assert.equal(await visibleText("#summary"),"氷晶の峰をクリア小指の練習a;");
  assert.equal(await visibleText("#routeTitle"),"次の島へ");
  assert.equal(await visibleText("#routes strong"),"天空城");
  assert.equal(await shown("#routeNote"),false);
  await retryFourth("マスター",3);
  await finish(10);
  assert.ok(await shown("#resultScore .skyBird"));
  assert.match(await visibleText("#bossPreview"),/第12島.*星をのむ巨影/);
  assert.equal(await shown("#bossFromResult"),false);
  assert.equal(await visibleText("#routes small"),"第11島");
  await run(ui=>ui.focus("#routes button"));
  await finish(12);
  assert.match(await visibleText("#bossFromResult"),/星をのむ巨影/);
  await finish(10,12);
  assert.equal(await shown("#bossPreview"),false);
  await finish(1,1,1,2);
  assert.equal(await visibleText("#again"),"マスターに挑戦");
  await run(ui=>{ui.focus("#again");ui.click("#resultMore");});
  assert.equal(await visibleText("#resultBest"),"ハード");
  assert.equal(await visibleText("#resultStars"),"2（+0）");
  assert.match(await visibleText("#goal"),/マスター/);
  await run(ui=>{ui.click("#resultDetails .close");ui.click("#again");ui.focus("#modes button:nth-child(3)");});
  await finish(1,1,2,1,true);
  assert.match(await run(ui=>ui.detailText("#resultBest")),/ハード.*未保存/);
  assert.doesNotMatch(await visibleText("#summary"),/自己最高更新/);
  assert.match(await visibleText("#rewardWarning"),/未保存.*ドパ/);
  assert.equal(await visibleText("#coins"),"+0");
  await load();
  assert.equal(await run(ui=>ui.data().profiles[0].records["0-0"]),1);
  console.log("3分岐と画像・時間・詳細と復帰・光翼と予告・自己最高からの再挑戦・保存失敗 OK");
});
