// node tests/score.cjs
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const context = {};
vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/drive.js"),"utf8"),context);
vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/boss.js"),"utf8"),context);
const {bossScore,bossQuestions,driveLineup,bossRecords} = context;
for (const [ms,miss,score] of [
  [200000,0,8500], [150000,0,9000], [150000,10,8163],
  [100000,0,10000], [50000,0,10000], [100000,200,2500],
  [100001,3,9707], [600000,0,7500]
]) assert.equal(bossScore(miss,ms),score);
for (let i=0;i<200;i++) {
  assert.ok(bossScore(i,170500)>=bossScore(i+1,170500));
}
for(const [stars,expected] of [
  [7,[]],[10,[[2,"dragon"]]],
  [15,[[2,"dragon"],[14,"whale"]]],
  [24,[[2,"dragon"],[14,"whale"]]],
  [28,[[2,"crown"],[10,"whale"],[19,"manta"]]],
  [32,[[2,"crown"],[10,"whale"],[19,"manta"]]]
]) {
  const changes=Array.from(driveLineup(stars,true),slot=>[slot.entryLevel,slot.partner]);
  assert.deepEqual(changes,expected);
}
const home = "ASDFGHJKL;", upper = "QWERTYUIOP";
const decks = new Set();
for (let tries=0;tries<20;tries++) {
  const seq = bossQuestions();
  decks.add(seq.join(""));
  assert.equal(seq.length,200);
  for(let i=0;i<5;i++) {
    const act = seq.slice(40*i,40*i+40);
    const set = i===0 ? home : i===1 ? upper : home+upper;
    for(const k of set) assert.equal(act.filter(x=>x===k).length,40/set.length);
    if(i===2 || i===3) act.forEach((k,j)=>{
      assert.equal("ASDFGQWERT".includes(k),Math.floor(j/(i-1))%2===0);
    });
  }
}
assert.ok(decks.size>1);
const keys=new Set();
for (let i=0;i<10;i++) {
  const sequence=bossQuestions("keys");
  assert.equal(sequence.length,200);
  for(const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ;")
    assert.ok([7,8].includes(sequence.filter(c=>c===letter).length));
  keys.add(sequence.join(""));
}
assert.ok(keys.size>1);
assert.equal(bossRecords({eclipse1:{always:10001,none:"123",delay:-1}}),undefined);
assert.equal(JSON.stringify(bossRecords({eclipse1:{none:10000,other:23}})),'{"eclipse1":{"none":10000}}');
console.log("ボス戦の配分、左右の順、採点例・上限・自己ベスト値 OK");
