// node tests/growth-plan.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const {checkInChrome}=require("./results.cjs");
const scripts=["phrases","voyage","story","romaji","spelling","growth-plan","drive","orrery","boss","replay","replay-link"];
const game={atob,btoa,URL,$:()=>null};
vm.runInNewContext(scripts.map(id=>fs.readFileSync(require.resolve("../public/js/"+id+".js"),"utf8")).join("\n")+
  "\nconst romaji=createRomaji();this.api={growthPlan,itemSteps,romaji,story,replayLink,orrery};",game);
const {growthPlan:plan,itemSteps,romaji,story,replayLink,orrery}=game.api;
const plain=value=>JSON.parse(JSON.stringify(value));
const expected={
  kiibo:[0,6,20,70], dragon:[8,28,60,100], whale:[15,42,75,105],
  manta:[26,50,85,110], lion:[38,65,95,117], rainbow:[2], disco:[5,18,33,57,91],
  confetti:[0,10,24,46,68,88], sticks:[0,13,31,54,82], fireworks:[12,36,79],
  pulse:[3,22,34,48,63,73,98,108]
};
// 旧録画と移行前の取得段階は、旧配分を固定して本体とは独立に照合する。
const previous={
  kiibo:[0,6,20], dragon:[8,24,60], whale:[15,40,75], manta:[26,32,90],
  lion:[105,108,111,117], rainbow:[2], disco:[5,18,30,42,54],
  confetti:[0,10,21,33,45,57], sticks:[0,13,27,39,51], fireworks:[12,36,48], pulse:[]
};
const oldRanks=stars=>Object.fromEntries(Object.entries(previous).map(([id,steps])=>
  [id,steps.filter(n=>n<=stars).length]));
assert.deepEqual(plain(Object.fromEntries(Object.keys(expected).map(id=>[id,itemSteps[id]]))),expected);
for(let initial=0;initial<=120;initial++) {
  const prior=oldRanks(initial);
  assert.deepEqual(plain(plan.legacy(initial)),prior);
  for(let total=initial;total<=138;total++) {
    // 持越し分は旧録画だけで使う。現行の成長と同じ★でも区別して往復する。
    const fresh=plan.levels(total), active=plan.levels(total,prior);
    for(const id in expected) {
      assert.equal(fresh[id],expected[id].filter(n=>n<=total).length);
      assert.equal(active[id],Math.max(fresh[id],prior[id]));
    }
    const code=plan.code(total,active);
    assert.ok(code>=0 && code<256);
    assert.deepEqual(plan.decode(total,code),active);
    assert.equal(plan.code(total,fresh),0);
  }
}
assert.equal(plan.decode(139,0),undefined);
assert.equal(plan.decode(32,255),undefined);
assert.equal(plan.code(32,{...plan.levels(32),pulse:9}),-1);

const route=story.battle();
const alt=route.steps.map(k=>({SI:"SHI",TI:"CHI",TU:"TSU",HU:"FU",ZI:"JI",SYO:"SHO"})[k]||k).join("");
const sample=(stars,questions,typed)=>({v:1,mode:"always",stars,questions,
  events:Array.from(typed || questions,(_,i)=>[1000+i*200,0]),...(typed ? {typed} : {})});
for(const [key,questions,typed] of [["training",game.trainingKeys()],["keys",game.bossQuestions("keys").join("")],
  ["eclipse1",game.bossQuestions().join("")],["story",route.steps.join(""),alt],
  ["words",romaji.wordBattle().steps.join("")],["orrery",orrery.sequence]]) {
  const stars=key==="orrery" ? 114 : 42;
  const old=sample(stars,questions,typed);
  for(const data of [old,{...old,v:2,levels:plan.levels(stars)},{...old,v:2,levels:plan.levels(stars,oldRanks(stars))}]) {
    const hash=replayLink.encode(key,data);
    assert.ok(hash && hash.length<=32776,key);
    assert.deepEqual(plain(replayLink.decode(hash)),plain({key,data}));
    assert.deepEqual(plain(game.readBattleReplay(data,120,key)),plain(data));
    assert.equal(replayLink.encode(key,{...data,growth:{},name:"Test"}),hash);
  }
  const invalid={...old,v:2,levels:{...plan.levels(stars),extra:1}};
  assert.equal(replayLink.encode(key,invalid),null);
  assert.equal(game.readBattleReplay(invalid,120,key),undefined);
}
console.log("全配分・旧録画と新上限・旧新6戦の録画とリンク OK");

checkInChrome(async({seeds,load,run,read,key,send})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load();
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const scores=total=>Object.fromEntries(ids.slice(0,Math.ceil(total/3)).map((id,i)=>[id,Math.min(3,total-3*i)]));
  const dopa={balance:400,owned:["blade","bolt","sun"],tone:"blade",keyboard:"bolt",partner:"sun"};
  const fresh={v:1,floor:{}};
  seeds.splice(0,seeds.length,{name:"Test0",records:scores(32),lastIsland:"extra-lower",dopa},
    {name:"Test1",records:scores(32),growth:fresh},{name:"Test2",course:2,records:scores(138),growth:fresh});
  await load(true);
  const inspect=()=>read('albumEntries(starCount()).filter(e=>e.carried).map(e=>e.at)');
  assert.deepEqual(await inspect(),[]);
  assert.equal(await read('upcomingReward(32).stars'),33);
  assert.deepEqual(await read('newRewards(49,51).map(e=>e.stars)'),[50]);
  const initial=await run(ui=>ui.data());
  await run(ui=>{
    window.starAlbum=data=>{window.entries=data.entries;};
    ui.click("#prizes");ui.click("#starBook");
    ui.click("#theater");ui.click("#mantaWatch");
  });
  assert.equal(await read('entries.length'),55);
  assert.equal(await read('new Set(entries.map(e=>e.at)).size'),53);
  assert.equal(await read('entries.filter(e=>e.at<=40).length'),23);
  assert.equal(await read('!!entries.find(e=>e.id==="manta" && e.rank===2).carried'),false);
  assert.equal(await read('ui.text("#mantaStill h2")'),"蒼穹のマンタLv.1");
  assert.deepEqual(await run(ui=>ui.data()),initial);
  await load();
  await run(ui=>ui.player(1));
  assert.deepEqual(await read('newRewards(1,6).map(e=>e.stars)'),[2,3,5,6]);
  assert.deepEqual(await inspect(),[]);
  assert.equal(await read('upcomingReward(32).stars'),33);
  assert.equal(await read('itemLevel("manta",32)'),1);
  await run(ui=>ui.player(2));
  assert.deepEqual(await read('albumEntries(120).filter(e=>e.rank===4 && ["dragon","whale","manta","kiibo"].includes(e.id)).map(e=>e.name)'),
    ["星冠のキーボ","星核の飛龍","銀河のクジラ","双極のマンタ"]);
  assert.deepEqual(await read('albumEntries(138).filter(e=>e.at>=114).map(e=>e.at)'),[114,117,120,124,128,132,135,138]);
  await run(ui=>{ui.click("#prizes");ui.click("#theater");});
  assert.equal(await read('document.querySelectorAll("#showChoices button").length'),17);
  await load(true);
  await run(ui=>{
    ui.click("#start");ui.click("#modes button:nth-child(3)");
    for(let i=0;i<28 && !document.getElementById("finish").open;i++) ui.press(ui.nextKey());
  });
  const after=await run(ui=>ui.data().profiles[0]);
  assert.equal(after.growth,undefined);
  assert.equal(await read('itemLevel("manta",starCount())'),1);
  assert.equal(after.dopa.tone,dopa.tone);
  assert.equal(after.dopa.keyboard,dopa.keyboard);
  assert.equal(after.dopa.partner,dopa.partner);
  assert.deepEqual(after.dopa.owned,dopa.owned);
  assert.ok(after.dopa.balance>400);
  assert.equal(await read('document.querySelector("#finish").classList.contains("cutin")'),true);
  await load();
  assert.deepEqual(await inspect(),[]);
  await run(ui=>{ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");});
  assert.equal(await read('profiles[current].growth'),undefined);
  assert.equal(await read('itemLevel("manta",32)'),1);
  console.log("下限解除・図鑑接続・全形態・再解放・装備・個別消去 OK");

  // 未達に戻った演出は試験でも獲得できる。失敗時は元の記録から再試行できる。
  await load(true);
  const unchanged=await run(ui=>ui.data());
  assert.equal(await read(`(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error("保存できません");};
    try {return passExam(2);} finally {Storage.prototype.setItem=write;}
  })()`),null);
  assert.deepEqual(await run(ui=>ui.data()),unchanged);
  const exam=await read("passExam(2)");
  assert.equal(exam.total,41);
  assert.ok(exam.news.some(name=>name.includes("ミラーボール")));
  assert.ok(exam.news.some(name=>name.includes("天輪の獅子")));
  assert.deepEqual(await run(ui=>ui.data().profiles[0].dopa),dopa);
  await load();
  assert.equal(await read('itemLevel("whale",41)'),1);
  assert.equal(await read('itemLevel("manta",41)'),1);
  assert.equal(await read("passExam(2)"),null);

  seeds.splice(0,seeds.length,{name:"Test0",records:{}});
  await load(true);
  await run(ui=>{
    ui.click("#start");ui.click("#modes button:nth-child(3)");
    for(let i=0;i<24;i++) ui.press(ui.nextKey());
  });
  assert.equal(await run(ui=>ui.data().profiles[0].growth),undefined);
  assert.ok(await read('$("#finish").classList.contains("cutin") && ui.text("#unlockMore").includes("鍵盤の波紋")'));
  const cleared=await run(ui=>ui.data());
  await run(ui=>ui.click("#unlockCutin"));
  assert.equal(await read('$("#resultPanel").hidden'),false);
  assert.deepEqual(await run(ui=>ui.data()),cleared);
  console.log("試験の保存失敗・再試行・複数解放と新規開始 OK");

  const legacy=sample(42,game.trainingKeys());
  for (const data of [legacy,{...legacy,v:2,levels:plan.levels(42)},{...legacy,v:2,levels:plan.levels(42,oldRanks(42))}]) {
    seeds.splice(0,seeds.length,{name:"Test0",records:scores(42),growth:fresh,trainingReplay:data});
    await load(true);
    const snapshot=await run(ui=>ui.data());
    await run(ui=>{ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");});
    const ranks=data.levels || oldRanks(42);
    assert.deepEqual(await read("round.levels"),plain(ranks));
    assert.equal(await read('itemLevel("manta",42)'),ranks.manta);
    assert.equal(await read('round.lineup.some(s=>s.partner==="lion")'),!!ranks.lion);
    await key("Escape");
    assert.deepEqual(await run(ui=>ui.data()),snapshot);
  }
  await load(true);
  await run(ui=>{
    window.waves=[];
    window.keyPulse=(...args)=>waves.push(args);
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    ui.press(ui.nextKey());ui.press("z");ui.press(ui.nextKey());ui.click("#back");
  });
  assert.deepEqual(await read('waves.slice(-4)'),[["R",3],[],["T",3],[]]);
  console.log("再生中の実効段階と編成・正解の波紋と誤打・中断解除 OK");
});
