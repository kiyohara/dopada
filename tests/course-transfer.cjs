// 旧航路の最終3島と新しい同一IDを、完走・飛び級・再読込の順に区別する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,read,run,load})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  assert.equal(ids.length,46);
  const top=n=>Object.fromEntries(ids.slice(0,n).map(id=>[id,3]));
  const kit={owned:["blade","bolt","sun"],tone:"blade",keyboard:"bolt",partner:"sun",balance:320};
  const first={name:"Test0",lastIsland:"twin-40",world:6,records:top(40),dopa:kit,
    newRoute:true,growth:{v:1,floor:{}},bossBest:{orrery:{always:8500}}};
  const second={name:"Test1",course:2,records:top(40),lastIsland:"twin-40",world:6,newRoute:true};
  first.orreryReplay=await read(`({v:2,mode:"always",stars:120,levels:growthPlan.levels(120),
    questions:orrery.sequence,events:Array.from(orrery.sequence,(_,i)=>[200+i*200,0])})`);
  const save=()=>read("localStorage.getItem(saveKey)");
  const state=()=>read(`[starCount(),bossReady("orrery"),bossReady("signal"),journeyComplete(),
    $("#watchPerfect").hidden,!!$("#finale[open]")]`);
  const persisted=async()=>{
    const data=JSON.parse(await save());
    assert.deepEqual(data.profiles[1].records,second.records);
    const current=data.profiles[0];
    assert.equal(current.course,2);
    assert.deepEqual(Object.fromEntries(ids.slice(0,37).map(id=>[id,current.records[id]])),top(37));
    assert.deepEqual(current.dopa.owned,kit.owned);
    for(const k of ["tone","keyboard","partner"]) assert.equal(current.dopa[k],kit[k]);
    assert.equal(current.bossBest.orrery.always,8500);
    assert.deepEqual(current.orreryReplay,first.orreryReplay);
    return current;
  };
  seeds.splice(0,seeds.length,first,second);
  await load(true);
  assert.deepEqual(await read("records"),top(37));
  assert.equal(await read("starCount()"),111);
  assert.ok(await read('!bossReady("orrery") && !bossReady("signal") && !journeyComplete() && !$("#finale[open]")'));
  assert.ok(await read('unlocked(3,6) && !unlocked(4,6) && !unlocked(0,7) && itemLevel("lion",starCount())===3'));
  assert.equal(await read('profiles[0].dopa.balance'),320);
  const before=await save();
  assert.equal(await run(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error("保存不可")};
    try {return passExam(6);} finally {Storage.prototype.setItem=write;}
  }),null);
  assert.equal(await save(),before);
  assert.deepEqual(await read("records"),top(37));
  assert.equal(await read("passExam(6).gain"),3);
  const after=await persisted();
  assert.equal(after.dopa.balance,320);
  assert.deepEqual(ids.slice(37,40).map(id=>after.records[id]),[1,1,1]);
  await load();
  assert.deepEqual((await state()).slice(0,4),[114,true,false,false]);
  assert.equal(await read("passExam(6)"),null);
  await run(ui=>{
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=orrery]");ui.click("#bossMenu .watchReplay");
    if (!round.playback || round.stars!==120 || itemLevel("ensemble",120)!==0)
      throw Error("再解放後の旧総合戦");
  });
  await load();
  const next=await read("passExam(7)");
  assert.deepEqual([next.gain,next.total],[6,120]);
  await load();
  assert.deepEqual((await state()).slice(0,4),[120,true,true,true]);
  assert.ok(await read('!$("#finale[open]") && itemLevel("ensemble",120)===1'));
  assert.equal((await persisted()).dopa.balance,320);
  await run(ui=>ui.player(1));
  assert.deepEqual((await state()).slice(0,4),[120,true,false,false]);

  // 旧版で途中までだった場合も、再履修後に得た★は2回目以降取り除かない。
  seeds[0]={...first,records:top(39),lastIsland:"twin-39"};
  await load(true);
  await run(()=>{
    choose(3,6);
    startStage(false,"none");
    for(const key of round.sequence) window.dispatchEvent(new KeyboardEvent("keydown",{
      key,code:/[a-z]/i.test(key)?"Key"+key.toUpperCase():/[0-9]/.test(key)?"Digit"+key:key==="."?"Period":"Comma",
      bubbles:true,shiftKey:/[A-Z]/.test(key)
    }));
    if(!round.finished || round.mistakes || !$("#finish").open) throw Error("点の打ち分け");
  });
  const played=await persisted();
  assert.equal(played.records["twin-38"],3);
  assert.ok(played.dopa.balance>320);
  for(let i=0;i<2;i++) {
    await load();
    assert.deepEqual(await read("records"),top(38));
    assert.equal(await read("profiles[0].dopa.balance"),played.dopa.balance);
    assert.ok(await read('bossReady("orrery") && !bossReady("signal") && !$("#finale[open]")'));
  }
  console.log("旧38〜40島の再履修・購入・他プレイヤー・保存失敗・飛び級・再完走後の再読込 OK");
});
