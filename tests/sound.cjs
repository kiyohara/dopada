// node tests/sound.cjs [Chrome実行ファイル]
// ゲーム本体の接続とは別に、実音の合成とオーディオの寿命を検査する。
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const {checkInChrome} = require("./results.cjs");
const source = fs.readFileSync(path.resolve(__dirname,"../public/js/sound.js"),"utf8");

async function exercise(source) {
  function check(ok,message) { if (!ok) throw Error(message); }
  const install = new Function("window","document","setInterval","clearInterval",source);
  const rate = 44100;
  const length = 28;
  const context = new OfflineAudioContext(2,length*rate,rate);
  const doc = new EventTarget(), win = new EventTarget();
  const active = new Set(), timers = new Map();
  let time = 0, serial = 0, opened = 0, resumes = 0, voices = 0, peak = 0;
  let stops = 0, disconnects = 0;
  let late = 0, duplicate = 0;
  const clock = {
    get currentTime() { return time; },
    state:"suspended",
    resume() { resumes++; this.state="running"; return Promise.resolve(); },
    destination:context.destination,
    createPeriodicWave:context.createPeriodicWave.bind(context),
    createWaveShaper:context.createWaveShaper.bind(context),
    createStereoPanner:context.createStereoPanner.bind(context),
    createGain:context.createGain.bind(context),
    createOscillator() {
      const node = context.createOscillator();
      const start = node.start.bind(node), stop = node.stop.bind(node);
      node.start = at => {
        if (at < time) late++;
        node.at = at;
        active.add(node);
        peak = Math.max(peak,active.size);
        voices++;
        start(at);
      };
      node.stop = end => {
        node.end = end ?? time;
        if (end == null) stops++;
        stop(node.end);
      };
      // 過去の配線はレンダー時にも必要。実際の発音区間は上のstopで切る。
      node.disconnect = () => { disconnects++; active.delete(node); };
      return node;
    }
  };
  function advance(end, stalled = false) {
    function move(t) {
      time = t;
      for (const v of active) {
        if (v.end > time) continue;
        active.delete(v);
        v.onended?.();
      }
    }
    for (const timer of timers.values()) {
      if (stalled) timer.next = end;
      while (timer.next <= end) {
        move(timer.next);
        timer.fn();
        timer.next += timer.interval;
      }
    }
    move(end);
  }
  win.AudioContext = function() { opened++; return clock; };
  install(win,doc,(fn,ms) => {
    if (timers.size) duplicate++;
    timers.set(++serial,{fn,interval:ms/1000,next:time+ms/1000});
    return serial;
  },id => timers.delete(id));
  const cue = win.dopadaSound;
  function quiet(label) {
    check(!active.size && !timers.size && stops === disconnects,label);
  }
  cue("start"); cue("hit",{count:1}); cue("stop");
  check(!opened,"初期OFF");
  cue("enable",{active:false});
  check(opened === 1 && resumes === 1 && !timers.size,"操作で音声開始");
  cue("start",{level:1});
  const counts = [];
  let normalPeak = 0;
  for (let count=1; count<=24; count++) {
    advance(count*.88);
    const up = [3,7,12,17];
    const level = 1+up.filter(x => count>=x).length;
    const before = voices;
    const data = {count,total:24,level,up:up.includes(count),kana:count%2===0,
      word:count%4===0,romaji:17,active:count<24};
    cue(count===24 ? "finish" : "hit",data);
    check([...active].some(v => v.at===time),"打鍵の遅延 "+count);
    counts.push(voices-before);
    normalPeak = Math.max(normalPeak,active.size);
    if (count !== 24) check(timers.size===1,"再生の中断");
  }
  check(counts[0]<counts[1] && counts[1]<counts[3] && counts[3]<counts[11],"かな・語・昇格の区別");
  const finalCount = voices;
  cue("finish");
  check(voices === finalCount && !timers.size,"祝奏二重開始");
  cue("unlock");
  const unlocked = voices;
  cue("unlock"); cue("resume",{active:false});
  check(unlocked>finalCount && voices===unlocked,"解放の重複");
  advance(24.1);
  quiet("祝奏が残る");

  cue("start");
  const startVoices = voices;
  cue("miss");
  const miss = voices;
  cue("miss");
  check(miss>startVoices && voices===miss,"誤打の連発");
  advance(24.25);
  cue("pause");
  quiet("ヘルプ");
  cue("hit");
  quiet("休止中");
  clock.state = "interrupted";
  cue("resume",{active:true,level:5});
  check(resumes===2 && timers.size===1,"割り込みからの復帰");
  advance(24.75,true);
  check(active.size>0,"負荷後の再開");
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  quiet("裏画面");
  doc.hidden = false;
  cue("resume",{active:true});
  advance(24.9);
  cue("disable");
  quiet("即時ミュート");
  cue("hit",{level:4}); cue("miss");
  quiet("OFF中の操作");
  cue("enable",{active:true,level:4});
  advance(25.1);
  check(timers.size===1 && active.size>0,"練習中に再度ON");
  for (let i=0; i<100; i++) {
    advance(25.1+i*.012);
    cue("hit",{level:5,count:i+1,kana:true,word:true});
  }
  check(peak<=24,"同時発音超過 "+peak);
  cue("finish"); cue("start");
  advance(26.55);
  cue("stop");
  quiet("祝奏中の再挑戦と地図");
  cue("travel",{opened:true});
  check(active.size>0 && !timers.size,"移動");
  win.dispatchEvent(new Event("pagehide"));
  quiet("ページ離脱");
  check(opened===1 && !late && !duplicate,"Contextの作り直し・過去の発音・BGM重複");
  for (const Context of [undefined,function(){throw Error("Unavailable");}]) {
    const unsupported = new EventTarget();
    unsupported.AudioContext = Context;
    install(unsupported,new EventTarget(),setInterval,clearInterval);
    for (const type of ["enable","start","hit","finish","disable"]) unsupported.dopadaSound(type);
  }

  const buffer = await context.startRendering();
  const l = buffer.getChannelData(0), r = buffer.getChannelData(1);
  function energy(a,b) {
    let sum = 0;
    for (let i=Math.round(a*rate); i<Math.round(b*rate); i++) sum += l[i]**2+r[i]**2;
    return Math.sqrt(sum/(2*(b-a)*rate));
  }
  let max = 0, stereo = 0;
  for (let i=0;i<l.length;i++) {
    max = Math.max(max,Math.abs(l[i]),Math.abs(r[i]));
    stereo += (l[i]-r[i])**2;
  }
  check(max>.1 && max<=.561 && stereo>1,"無音・上限・ステレオ "+max);
  const stages = [0,2.64,6.16,10.56,14.96,21.12];
  const levels = stages.slice(1).map((t,i) => energy(stages[i],t));
  check(levels.every(x=>x>.003) && levels[4]>levels[0]*1.8 && levels[4]>levels[3]*1.15,"展開不足 "+levels);
  for(let i=1;i<=24;i++) check(energy(i*.88,i*.88+.02)>.01,"打鍵音 "+i);
  check(energy(21.24,21.32)<.0001 && energy(21.35,21.6)>.01,"完走の間と決め");
  check(energy(23.4,23.7)>.0001 && energy(24,24.08)<.0001,"余韻と終止");
  check(energy(26.7,27.99)<.0001,"停止後の残音");
  const db = x => (20*Math.log10(x)).toFixed(1);
  return {normalPeak,peak,voices,db:db(max),levels:levels.map(db)};
}

if (require.main === module) checkInChrome(async ({read}) => {
  const result = await read("("+exercise+")("+JSON.stringify(source)+")");
  console.log("音声検査合格",result);
});
module.exports = {exercise,source};
