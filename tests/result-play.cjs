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
      if(!document.querySelector("#finish:modal .celebrateAccuracy").checkVisibility()) throw Error("成績");
    },ids[n-1],mode,fail);
  }
  const shown=selector=>read('document.querySelector('+JSON.stringify(selector)+')?.checkVisibility() ?? false');
  const visibleText=selector=>run((ui,s)=>{
    const element=document.querySelector(s);
    if(!element?.checkVisibility()) throw Error("非表示 "+s);
    return element.innerText.replace(/\s+/g,"");
  },selector);
  for (const n of [1,6]) {
    await finish(n);
    assert.equal(await visibleText("#resultMode"),"NORMALCLEAR");
    assert.equal(await visibleText(".celebrateAccuracy"),"今回の正確さ100%");
    assert.equal(await visibleText("#resultMiss"),"MISS0");
    assert.equal(await visibleText(".celebrateCombo"),"最高24COMBO");
    assert.match(await visibleText("#playTime"),/^プレイ時間\d+\.\d秒$/);
    assert.equal(await visibleText("#earned"),"★");
    assert.equal(await visibleText("#repeatIsland"),"この島をもう一度");
    assert.equal(await shown("#encoreStart"),false);
    assert.ok(await shown("#resultChange .isleArt[data-isle]"));
    assert.ok(await visibleText("#summary strong"));
    assert.deepEqual(await read('[...document.querySelectorAll("#routes .isleArt")].map(e=>e.dataset.isle)'),ids.slice(n,n+3));
    assert.equal(await visibleText("#routes .routeKeys"),n===1?"中指dk":"中指ei");
    await run(ui=>{ui.focus("#routes button");ui.click("#resultMore");});
    assert.match(await visibleText("#record"),/平均\d+\.\d{2}秒/);
    assert.equal(await visibleText(".grade.reached"),"★1自己最高NORMALなど、どの難易度でも完走で獲得");
    assert.match(await visibleText("#driveSummary"),/OD.*ドパ/);
    assert.match(await visibleText("#prizeResult"),/合計★\d+（\+1）コレクション/);
    await delay(400);
    await key("Escape");
    await delay(60);
    assert.equal(await read('document.activeElement.id'),"resultMore");
    await run(ui=>{ui.focus("#resultMore");ui.click("#again");ui.focus("#modes button:nth-child(2)");});
  }
  // 氷晶の峰を最後にクリアしたときと、同じ島の自己最高だけを更新したとき。
  async function retryFourth(mode,index) {
    assert.equal(await visibleText("#routes small"),"第5島");
    assert.equal(await visibleText("#again"),"第4島で"+mode+"に挑戦");
    assert.equal(await visibleText("#repeatIsland"),"この島をもう一度");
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
  await retryFourth("HARD",2);
  await finish(4,4,2);
  assert.match(await visibleText("#resultBest"),/自己最高更新/);
  assert.equal(await visibleText("#summary"),"氷晶の峰をクリア小指の練習a;");
  assert.equal(await visibleText("#routeTitle"),"次の島へ");
  assert.equal(await visibleText("#routes strong"),"天空城");
  assert.equal(await shown("#routeNote"),false);
  await retryFourth("MASTER",3);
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
  assert.equal(await visibleText("#again"),"第1島でMASTERに挑戦");
  await run(ui=>{ui.focus("#again");ui.click("#resultMore");});
  assert.equal(await read('document.querySelectorAll(".grade.reached").length'),1);
  assert.match(await visibleText(".grade.reached"),/^★2自己最高HARD.*MASTER/);
  await run(ui=>{ui.click("#resultDetails .close");ui.click("#again");ui.focus("#modes button:nth-child(3)");});
  await finish(1,1,2,1,true);
  assert.match(await visibleText("#resultBest"),/未保存.*★2/);
  assert.doesNotMatch(await visibleText("#summary"),/自己最高更新/);
  assert.match(await run(ui=>ui.detailText("#driveSummary")),/ドパ未保存/);
  await load();
  assert.equal(await run(ui=>ui.data().profiles[0].records["0-0"]),1);
  console.log("3分岐と画像・時間・詳細と復帰・光翼と予告・自己最高からの再挑戦・保存失敗 OK");
});
