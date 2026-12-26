// node tests/world-sound.cjs
// 音源と時計の接続だけを置き換え、各世界の譜面を待ち時間なしで通す。
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const read=name=>fs.readFileSync(require.resolve("../public/js/"+name+".js"),"utf8");
const win=new EventTarget(),doc=new EventTarget(),timers=new Set(),live=new Set();
let time=0, peak=0, starts=0, music=[];
const context={
  state:"running",get currentTime(){return time;},
  createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){}}};},
  createWaveShaper(){return {connect(){}};},
  createBuffer(n,length,sampleRate){
    const channels=Array.from({length:n},()=>new Float32Array(length));
    return {length,duration:length/sampleRate,getChannelData:c=>channels[c]};
  },
  createBufferSource(){
    return {
      connect(node){return node;},
      disconnect(){live.delete(this);},
      start(at){
        assert.ok(at>=time,"過去の拍を再生");
        starts++;
        live.add(this);
        peak=Math.max(peak,live.size);
        // 伴奏は32分音符または機関星の16分音符。効果音の長さと重ならない。
        if([1250,1607,1608,1500,2000,2250].includes(this.buffer.length))
          music.push({at,buffer:this.buffer});
      },
      stop(at=time){this.end=at;},
    };
  }
};
win.AudioContext=function(){return context;};
const install=new Function("window","document","setInterval","clearInterval",
  ["drive","star-tide","sound"].map(read).join("\n")+"\nreturn practiceDrive");
const drive=install(win,doc,fn=>{timers.add(fn);return fn;},fn=>timers.delete(fn));
const cue=win.dopadaSound;
function advance(seconds){
  const end=time+seconds;
  while(time<end){
    time=Math.min(end,time+.045);
    for(const v of live) if(v.end<=time){live.delete(v);v.onended?.();}
    for(const tick of timers) tick();
    assert.ok(timers.size<=1,"伴奏の重複");
  }
}
function energy(ch){
  let e=0;
  for(const x of ch) e+=x*x;
  return e/ch.length;
}
function quiet(){
  advance(.1);
  assert.ok(!timers.size && !live.size,"停止後の残音");
}
cue("start",{world:0});advance(.5);assert.equal(starts,0);
cue("enable",{active:false});
const tide=win.dopadaTide;
for(const tone of tide.tones){
  const normal=tide.get(context,tone).getChannelData(0);
  const fast=tide.get(context,tone,"rapid").getChannelData(0);
  assert.deepEqual(normal.slice(0,696),fast.slice(0,696),"連打時の初動 "+tone);
  assert.ok(energy(fast.slice(960))<energy(normal.slice(960))*.78,"連打時の余韻 "+tone);
}
const sizes=[1250,1607,1500,2000,1500,2250],opening=[];
for(const [world,frames] of sizes.entries()){
  function start(od){
    music=[];
    cue("start",{world,level:od.power,od});
    assert.equal(music[0].buffer.length,frames,"世界 "+world);
  }
  function sample(seconds){
    advance(seconds);
    const levels=music.map(({buffer})=>energy(buffer.getChannelData(0)));
    assert.ok(levels.every(Number.isFinite) && timers.size===1);
    for(let i=0;i<levels.length-8;i+=4)
      assert.ok(Math.max(...levels.slice(i,i+8))>1e-8,"途中の無音 "+world);
    return levels.reduce((s,x)=>s+x)/levels.length;
  }
  start(drive[0]);
  opening.push(music[0].buffer.getChannelData(0));
  const low=sample(5);
  start(drive.at(-1));
  const high=sample(5);
  assert.ok(high>low,"最高段の厚み "+world);
  start(drive[0]);
  for(const od of drive.slice(1)){
    advance(.34);
    cue("hit",{world,od,level:od.power,count:od.at,up:true,tone:"pulse"});
  }
  cue("miss",{world,od:drive.at(-1),level:5});
  music=[];
  sample(35); // 地図の全12小節を含め、一巡後も鳴り続ける。
  for(let i=1;i<music.length;i++){
    const a=music[i-1],b=music[i];
    assert.ok(Math.abs(a.at+a.buffer.duration-b.at)<1e-6,"拍の欠落・重複 "+world);
  }
  cue("pause");quiet();
  music=[];
  cue("resume",{active:true,level:5,od:drive.at(-1)});
  assert.equal(music[0].buffer.length,frames,"選曲保持");
  cue("disable");quiet();
  cue("hit",{tone:"cat"});quiet();
  cue("enable",{active:true,world,level:5,od:drive.at(-1)});
  advance(.5);
  assert.equal(music.at(-1).buffer.length,frames,"音の再開");
  cue("finish",{count:24,total:24,drive:24,tone:"blade"});
  const end=starts;
  cue("finish",{tone:"blade"});
  assert.equal(starts,end);
  advance(4);quiet();
  cue("stop");quiet();
}
assert.notDeepEqual(opening[2],opening[4],"星の航路と星雲の彼方の旋律");
for(const [data,expected] of [[{},2],[{boss:true,world:0},2],[{world:9},2],[{music:"amber"},5]]){
  music=[];
  cue("start",{...data,level:1,od:drive[0]});
  assert.deepEqual(music[0].buffer.getChannelData(0),opening[expected],"既定曲とアリーナ・数字");
  cue("stop");quiet();
}
assert.ok(peak<=24);
console.log("6世界の譜面・OD・連打・一巡・復帰・自然終止・既定曲 OK",{peak,starts});
