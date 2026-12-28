// node tests/story.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {library,inspect,browser}=require("./voyage.cjs");
const files=["phrases","voyage","story"];
const game=library(files);
const {story,romaji,phrases}=game;
const answers={
  28:"kyodaina kuzirada kyuuni kusyami sibukiga kirari tyuuwo maunoha kyakusennto tiisana senntyouno konekoda",
  29:"kuziranosenakani tyakutisita konekono senntyouga himitunotizuwo hirogeta donosimamo sakasamada "+
    "aibouga kururitomawaru turaretebokumo sakadatisita tizunosumide mittunosuzuga isseini naridasita",
  30:"mittunosuzuga hosininaru tokoroga soranomukoukara kuroikagega nobitekita hosiwopakurito nomikonnda "+
    "sizumarikaeru hosinoumi aibouga mimiwosumasu kasukanasuzuno otogasuru kagenonakade madanatteiru "+
    "konekoga kaziwokitta bokuraha kagenitobikonnda",
};
for(const {number} of story.lessons) {
  const s=romaji.lessons[number];
  inspect(game,s,answers[number]);
  assert.equal(!!s.recall,number===30);
}
const sample=phrases.compile(["きゃ きゅ","しゅ ちょ"],story.spellings);
assert.deepEqual(Array.from(sample.steps),["KYA","KYU","SYU","TYO"]);
assert.deepEqual(Array.from(sample.ends),[3,6,9,12]);

// どの航路も同じ文節を一度ずつ。再生は乱数を消費せず、直前の挑戦も変えない。
const intro="makkurana kagenonakani mittunotobiraga ukanndeita suzuwonarasite hosiwoyobou";
const paths=[
  "aoitobirano mukouhaumida kuziraga ookikuhaneru sionohasirade aoisuzuganaru",
  "akaitobiraha hinoyamada ryuuga honoowohuita toketakoorikara akaisuzuganaru",
  "siroitobiraha kumonoue aibouno kusyamide kumogatigirete siroisuzuganaru",
];
const ending="mittunootoga kasanatta kyodainakagega guraritoyureru kagenosyoutaiha nebosukenotukida "+
  "tukigaakubiwo hitotusuruto hosigaikkini tobidasita bokuranohuneni hosinoamegahuru";
const expected=new Map();
for(const order of ["012","021","102","120","201","210"]) {
  const text=[intro,...Array.from(order,i=>paths[i]),ending].join(" ");
  const questions=text.replaceAll(" ","").toUpperCase();
  expected.set(questions,text);
  assert.equal(questions.length,431);
  const s=story.battle(questions);
  assert.ok(s,order);
  assert.equal(s.total,story.total);
  assert.equal(s.readings.length,18);
  assert.equal(s.recall,true);
  inspect(game,s,text);
  const plan=game.lessonDrive({...s,sequence:questions,boss:true});
  assert.equal(plan.length,20);
  assert.ok(plan.at(-1).full && plan.at(-1).at<questions.length);
  assert.deepEqual(Array.from(story.battle(s.steps.join("")).readings),Array.from(s.readings));
}
const first=expected.keys().next().value;
for(const invalid of [null,"",0,[],first.toLowerCase(),first.slice(1),first+"X",
  first.slice(0,50)+"X"+first.slice(51),romaji.wordBattle().steps.join("")]) {
  assert.equal(story.battle(invalid),null);
}
game.Math={floor:Math.floor,random:()=>0};
const a=story.battle();
game.Math.random=()=>{ throw Error("再生で再抽選"); };
story.battle([...expected.keys()].at(-1));
game.Math.random=()=>0;
const b=story.battle();
assert.notDeepEqual(a.readings,b.readings);
assert.ok(expected.has(a.steps.join("")) && expected.has(b.steps.join("")));
assert.ok(romaji.wordBattle(romaji.wordBattle().steps.join("")));
assert.equal(romaji.lessons[21].romaji,"phrase");

// 本編接続前だけ、使い捨てのページ内で既存のことば戦を物語戦に差し替える。
// このプロファイルには他の戦いの記録を入れない。実際のキー入力から再生まで通す。
function runBattle(ui) {
  const check=(ok,label)=>{if(!ok) throw Error("物語戦 "+label);};
  if(document.querySelector("#finish.cutin")) ui.click("#unlockCutin");
  ui.click("#return");
  const integrated=!!battles.story;
  const key=integrated?"story":"words";
  if(!integrated) {
    Object.assign(battles.words,{name:story.name,total:story.total});
    romaji.wordBattle=story.battle;
    const original=startStage;
    startStage=(...args)=>{
      original(...args);
      round.recall=true;
      document.body.classList.add("recall");
      round.pairUntil=story.total;
      drawTarget();
      drawHint();
    };
  }
  battle.showMenu(key);
  ui.click("#bossModes [data-mode=none]");
  const r=round;
  check(r.boss && r.recall && r.sequence.length===story.total,"開始");
  const before=JSON.stringify(ui.data());
  const panel=document.querySelector("#target");
  const page=document.querySelector("#romajiReading");
  const box=node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    return [x,y,width,height];
  };
  const origin=[...box(panel),...box(page)];
  const course=phrases.course(r);
  let label,coords;
  const actual=r.sequence.join("").replaceAll("SI","SHI").replaceAll("HU","FU").replace(/NN(?=[^AIUEONY])/g,"N");
  for(let hit=0;hit<actual.length;hit++) {
    const i=r.count;
    const nodes=Array.from(page.querySelectorAll("span"));
    if(label!==page.getAttribute("aria-label")) {
      label=page.getAttribute("aria-label");
      coords=nodes.map(box);
    }
    check(nodes.every((node,j)=>box(node).every((v,k)=>v===coords[j][k])),"文中の移動 "+i);
    check([...box(panel),...box(page)].every((v,k)=>v===origin[k]),"表示枠 "+i);
    check(nodes.filter(el=>el.classList.contains("current")).map(el=>el.textContent).join("")===
      course.positions[i].kana,"下線 "+i);
    check(Number(ui.text("#remaining").slice(2,-1))===story.total-i && ui.text("#target .current")==="?" &&
      !document.querySelector(".key.active,.key.base"),"進行・想起 "+i);
    if(i===0 || i===story.total-1 || course.positions[i].kana.length===2) {
      const errors=r.mistakes;
      ui.press("x");
      check(r.count===i && r.mistakes===errors+1 && ui.text("#target .current")==="?","誤打 "+i);
    }
    if(i===story.total-1) check(JSON.stringify(ui.data())===before,"途中保存");
    ui.press(actual[hit].toLowerCase());
    check(r.spell.typed.length===hit+1 && r.count>=i && r.count<=i+2,"訂正 "+i);
  }
  check(document.querySelector("#bossResult").open && r.finished && r.od.full,"完走");
  const data=ui.data(),recording=data.profiles[0][battles[key].slot];
  check(recording.questions===r.sequence.join("") && recording.typed===actual && recording.events.length===actual.length+r.mistakes,"録画");
  const verify=data=>readBattleReplay(data,maxStars,key);
  const {levels,outfit,dayStage,...previous}=recording;
  check(levels && verify(recording) && verify({...previous,v:1,stars:90}),"現行と旧上限の録画");
  const legacy={...previous,v:1,stars:90,events:Array.from(recording.questions,()=>[100,0])};
  delete legacy.typed;
  const offset=legacy.questions.indexOf("HU");
  check(offset>=0,"ふの出題");
  legacy.events.splice(offset,0,[100,replayCaps.indexOf("F")]);
  check(verify(legacy) && !verify({...legacy,typed:legacy.questions}),"旧版だけがFを誤打にできる");
  check(!verify({...recording,typed:actual+"A"}) && !verify({...recording,typed:actual.toLowerCase()}),"実打の検証");
  const hint=drawHint;
  window.followed=0;
  drawHint=()=>{
    hint();
    if(round?.playback && !round.finished && round.since!=null) {
      const next=actual[round.spell.typed.length];
      check(document.querySelector(".key.active")?.dataset.key===next,"再生時の次の指 "+next);
      window.followed++;
    }
  };
  ui.click("#bossResult .watchReplay");
  check(round.playback && round.readings.join()===r.readings.join(),"録画と文の順");
  return {data,mistakes:r.mistakes};
}

browser(files,answers,[30],async({run})=>{
  const {data,mistakes}=await run(runBattle);
  let completed=false;
  for(let i=0;i<300;i++) {
    const state=await run(()=>({
      done:round.playback && round.finished && round.count===story.total && window.followed>=round.spell.typed.length,
      mistakes:round.mistakes, result:document.querySelector("#bossResult").open,
    }));
    if(state.done) {
      assert.equal(state.mistakes,mistakes);
      completed=true;
    }
    if(state.result) {
      assert.ok(completed,"録画を最終打まで再生");
      assert.deepEqual(await run(ui=>ui.data()),data);
      console.log("物語戦 431打・誤打・録画再生・記録不変 OK");
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw Error("リプレイが終わりません");
});
