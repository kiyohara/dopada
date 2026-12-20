// node tests/spelling.cjs
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const game={$:()=>null};
const source=["phrases","voyage","story","romaji","spelling","drive","boss"].map(name=>
  fs.readFileSync(require.resolve("../public/js/"+name+".js"),"utf8")).join("\n");
vm.runInNewContext(source+"\nconst romaji=createRomaji();this.api={spelling,phrases,story,romaji};",game);
const {spelling,phrases,story,romaji}=game.api;
function sample(...readings) {
  const {steps}=phrases.compile(readings,story.spellings);
  return {readings,steps};
}
function run({readings,steps},input,legacy=false) {
  const state=spelling.create(readings,steps,{legacy});
  const events=[];
  for(const letter of input) {
    const v=state.view();
    assert.ok(!v.done && v.choices.includes(letter.toUpperCase()),input+" "+state.typed);
    assert.equal(v.next,v.keys[v.index]);
    assert.ok(v.choices.includes(v.next) && v.index<4);
    const hit=state.hit(letter);
    assert.equal(hit.key,letter.toUpperCase());
    assert.equal(hit.strike,v.optionalN && hit.key==="N" ? 1 : v.index);
    assert.equal(hit.hits,events.length+1);
    assert.ok(hit.progress>=v.progress && hit.progress<=v.progress+2);
    if(legacy) assert.equal(hit.progress,hit.hits);
    events.push(hit);
  }
  assert.equal(state.typed,input.toUpperCase());
  assert.equal(state.view().done,true);
  assert.equal(state.view().progress,steps.join("").length);
  assert.equal(state.view().choices.length,0);
  assert.equal(state.hit("A"),null);
  assert.equal(events.filter(e=>e.kana).length,steps.length);
  assert.equal(events.filter(e=>e.word).length,readings.join(" ").split(" ").length);
  const restored=spelling.restore(readings,steps,state.typed,{legacy});
  assert.deepEqual(restored.view(),state.view());
  assert.equal(restored.typed,state.typed);
  return events;
}

for(const [kana,base,...others] of [
  ["ふ","hu","fu"],["し","si","shi"],["ち","ti","chi"],["つ","tu","tsu"],["じ","zi","ji"],
  ["しゃ","sya","sha"],["しゅ","syu","shu"],["しょ","syo","sho"],
  ["ちゃ","tya","cha","cya"],["ちゅ","tyu","chu","cyu"],["ちょ","tyo","cho","cyo"],
  ["じゃ","zya","ja","jya"],["じゅ","zyu","ju","jyu"],["じょ","zyo","jo","jyo"],
]) {
  const s=sample(kana);
  assert.equal(s.steps.join(""),base.toUpperCase());
  for(const input of [base,...others]) {
    run(s,input);
    run(sample("っ"+kana),input[0]+input);
  }
}
run(sample("ふしちつ","じしゃしゅしょ","ちゃじゃじゅじょ"),"FUsiCHItuZIsyaSHUsyoCHAjyaJUzyo");
// 促音から次のかなまでを一列で示し、選択した綴りと実際の押下位置を保つ。
for (const [kana,keys,legacy=false] of [
  ["っこ","KKO"],["っつ","TTU",true],["っつ","TTSU"],["っちゃ","CCHA"],
  ["っちゃ","TCHA"],["っちゃ","TTYA"],["っし","SSHI"],["っじ","JJI"],
]) {
  const {readings,steps}=sample(kana);
  const state=spelling.create(readings,steps,{legacy});
  const slots=phrases.course({readings}).slots;
  for(const [i,key] of Array.from(keys).entries()) {
    const v=state.view();
    assert.equal(v.index,i);
    assert.equal(v.keys.slice(0,i),keys.slice(0,i));
    assert.ok(v.keys.length<=slots && v.keys.length>=3);
    if(i===0) assert.equal(v.keys,steps.join(""));
    assert.equal(state.hit("X"),null);
    assert.deepEqual(state.view(),v);
    assert.equal(state.hit(key).strike,i);
  }
  assert.equal(state.view().progress,steps.join("").length);
  assert.equal(state.view().keys,keys);
  assert.ok(spelling.restore(readings,steps,keys,{legacy}));
}
run(sample("まっちゃ あっち"),"matchaatchi");
run(sample("みっつの きっぷ"),"mittsunokippu");
for(const [kana,bad] of [["っふ","hfu"],["っふ","fhu"],["っち","cti"],["っちゃ","ctya"],
  ["っじ","jzi"],["し","sh"],["し","shii"],["じゅ","zyuU"],["ち","cyi"]]) {
  const s=sample(kana);
  assert.equal(spelling.restore(s.readings,s.steps,bad.toUpperCase()),null,bad);
}

// 誤打でも候補と位置は戻さない。規定の2打に対する3打、3打に対する2打を両方通す。
{
  const {readings,steps}=sample("し じゃ");
  const state=spelling.create(readings,steps);
  assert.equal(state.hit("s").progress,1);
  assert.deepEqual([...state.view().choices],["I","H"]);
  assert.equal(state.hit("h").progress,1);
  const before=state.view();
  assert.equal(before.keys,"SHI");
  assert.equal(before.index,2);
  for(const bad of ["i ","x","s","Shift","Enter","KeyI","い","ı",null,7]) {
    assert.equal(state.hit(bad),null);
    assert.deepEqual(state.view(),before);
  }
  assert.equal(state.typed,"SH");
  assert.equal(state.hit("I").word,true);
  assert.equal(state.hit("J").progress,3);
  assert.equal(state.view().keys,"JA");
  assert.deepEqual([...state.view().choices],["A","Y"]);
  assert.equal(state.hit("A").progress,5);
  assert.equal(state.view().hits,5);
  assert.deepEqual(run(sample("きょ"),"kyo").map(e=>e.strike),[0,1,2]);
}

// 空白・ページ送りを読みの終端と混同しない。な行や母音には次の1打を譲らない。
for(const [kana,keys] of [["あ","a"],["い","i"],["う","u"],["え","e"],["お","o"],
  ["な","na"],["に","ni"],["ぬ","nu"],["ね","ne"],["の","no"],["にゃ","nya"],
  ["や","ya"],["ゆ","yu"],["よ","yo"],["ん","nn"]]) {
  for(const s of [sample("ん"+kana),sample("ん "+kana),sample("ん",kana)]) {
    run(s,"nn"+keys);
    assert.equal(spelling.restore(s.readings,s.steps,("n"+keys).toUpperCase()),null);
  }
}
for(const s of [sample("んし"),sample("ん し"),sample("ん","し")]) {
  const short=run(s,"nshi"),long=run(s,"nnsi");
  assert.deepEqual(short.map(e=>e.progress),[2,3,3,4]);
  assert.deepEqual(long.map(e=>e.progress),[2,2,3,4]);
  const state=spelling.create(s.readings,s.steps);
  state.hit("n");
  assert.equal(state.view().next,"S");
  assert.equal(state.hit("X"),null);
  assert.equal(state.hit("N").kana,false);
  assert.equal(state.hit("N"),null);
}
const end=sample("ぐんぐん");
run(end,"gungunn");
run(end,"gunngunn");
for(const bad of ["GUNGUN","GUNNNGUNN","gungunn","",null,1,["GUNGUNN"]])
  assert.equal(spelling.restore(end.readings,end.steps,bad),null);
run(sample("ん っち"),"ncchi");

// 旧録画では今なら正解のキーも誤打になる。規定出題列は再生後も変わらない。
{
  const {readings,steps}=sample("ふんすい");
  const old=spelling.create(readings,steps,{legacy:true});
  assert.equal(old.hit("F"),null);
  assert.equal(spelling.restore(readings,steps,"FUNSUI",{legacy:true}),null);
  run({readings,steps},"hunnsui",true);
  run({readings,steps},"funsui");
}

assert.equal(spelling.restore([],[],""),null);
assert.equal(spelling.restore(["し"],["SI","I"],"SHI"),null);
assert.equal(spelling.restore(["っ"],["T"],"T"),null);

const player={};
for(const lesson of Object.values(romaji.lessons)) {
  const s=lesson.pool ? romaji.recall(player,lesson) : lesson;
  const canonical=s.steps.join("");
  run(s,canonical,true);
  run(s,canonical);
}
const words=romaji.wordBattle();
run(romaji.wordBattle(words.steps.join("")),words.steps.join(""),true);
// 物語戦の全6航路で別綴りを混ぜる。録画には航路判定用の規定列と、正解した英字列を分けて持つ。
const seen=new Set();
for(let i=0;i<6;i++) {
  game.Math=Object.create(Math);
  game.Math.random=()=>i===0 ? 0 : (i-.5)/5;
  const s=story.battle(), questions=s.steps.join("");
  seen.add(questions);
  const old=story.battle(questions);
  run(old,questions,true);
  const actual=s.steps.map(k=>({SI:"SHI",HU:"FU",TU:"TSU",ZI:"JI",SYA:"SHA",SYO:"SHO"})[k] || k).join("");
  assert.notEqual(actual.length,questions.length);
  assert.equal(story.battle(actual),null);
  const trace=run(s,actual);
  assert.deepEqual(run(story.battle(questions),actual),trace);
  assert.equal(game.bossScore(3,300000,trace.at(-1).progress),game.bossScore(3,300000,story.total));
  assert.notEqual(trace.at(-1).hits,trace.at(-1).progress);
  assert.equal(spelling.restore(s.readings,s.steps,actual.slice(1)),null);
  assert.equal(spelling.restore(s.readings,s.steps,actual+"A"),null);
  assert.equal(s.steps.join(""),questions);
}
assert.equal(seen.size,6);
console.log("別綴り・促音・ん・境界・誤打・3打・全かな島・旧録画・物語6航路 OK");
