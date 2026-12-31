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
  const length = 128;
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
    createBuffer:context.createBuffer.bind(context),
    createWaveShaper:context.createWaveShaper.bind(context),
    createGain:context.createGain.bind(context),
    createBufferSource() {
      const node = context.createBufferSource();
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
    for (const [id,timer] of timers) {
      if (stalled) timer.next = end;
      while (timers.has(id) && timer.next <= end) {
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
  // 合成検査用の架空の譜面。ゲームでのOD配分や主役の登場順とは独立。
  const counts = [];
  let normalPeak = 0;
  for (let count=1; count<=24; count++) {
    advance(count*.88);
    const up = [2,4,7,9,12,14,16];
    const level = 1+[2,7,12,16].filter(x => count>=x).length;
    const before = voices;
    const data = {count,drive:count,combo:count,total:24,level,od:{intensity:up.filter(x=>count>=x).length/up.length},up:up.includes(count),kana:count%2===0,
      word:count%4===0,romaji:17,stars:24,active:count<24};
    cue(count===24 ? "finish" : "hit",data);
    check([...active].some(v => v.at===time),"打鍵の遅延 "+count);
    counts.push(voices-before);
    normalPeak = Math.max(normalPeak,active.size);
    if (count !== 24) check(timers.size===1,"再生の中断");
  }
  check(counts[0]<counts[5] && counts[5]<counts[7] && counts[7]<counts[11],"かな・語・昇格の区別");
  const finalCount = voices;
  cue("finish");
  check(voices === finalCount && timers.size===1,"祝奏二重開始");
  const finaleVoices=new Set(active);
  cue("unlock");
  const rewardTimes=[...active].filter(v=>!finaleVoices.has(v)).map(v=>v.at-time);
  check(Math.abs(Math.min(...rewardTimes)-1.29)<.001,"完走音から解放の合図まで");
  const unlocked = voices;
  cue("unlock"); cue("resume",{active:false});
  check(unlocked>finalCount && voices===unlocked,"解放の重複");
  advance(24.14);
  quiet("祝奏が残る");

  cue("start");
  const missAt = time;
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
    cue("hit",{level:5,count:i+1,combo:i+1,romaji:i%2 ? 18 : 19,kana:true,word:true});
    check([...active].some(v => v.at===time),"連打中の打鍵音消失");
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

  // 同じ拍・同じ打鍵で条件だけ変える。後で合成済みの左右の波形を比較する。
  let next = 28;
  function sample(type, data, initialLevel=data.level || 1) {
    // 比較する波形の位相をそろえるため、128フレームの処理境界から開始。
    const at = Math.round(next*rate/128)*128/rate;
    next += .5;
    advance(at);
    cue("resume",{active:true,level:initialLevel});
    const before = voices;
    cue(type,data);
    check([...active].some(v => v.at===at),"発音の遅延 "+type+" "+at);
    if (data.word && type==="hit") check(voices-before===5,"語完成音の重複");
    advance(at+.45);
    cue("stop");
    quiet("比較区間の停止");
    return at;
  }
  const combos = [1,4,5,14,20].map(combo =>
    sample("hit",{count:21,drive:21,combo,bestCombo:20,level:5}));
  const words = [17,18,19,20].map(romaji =>
    sample("hit",{count:12,drive:12,level:4,kana:true,word:true,romaji}));
  const maxima = [24,28,30,32,200].map(total => [
    sample("finish",{count:total,total}),
    sample("finish",{count:total,total,drive:total,beat:total,boss:total===200,combo:total,level:5})
  ]);
  check(next<=38,"検査区間");

  // 入力を待っても各段階の終端から同じ区間へ戻る。2周目の出だしも実音で確認。
  const sections = [[38,4],[44,4],[50,6],[58,6],[66,8]];
  for (const [index,[at,duration]] of sections.entries()) {
    advance(at);
    cue("start",{level:index+1});
    advance(at+duration+1.9);
    check(timers.size===1 && active.size>0,"遅打ちのループ "+index);
    cue("stop");
    quiet("ループの停止");
  }

  // 通算の強度を保つ。中断の有無と無関係に、祝奏は200打目だけ。
  advance(76);
  cue("start",{boss:true,level:1});
  const samples = [];
  const promotions = [8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144];
  const guests = new Map([[2,"crown"],[8,"whale"],[14,"manta"]]);
  let peakStart;
  for (let count=1; count<=200; count++) {
    const level = [0,24,64,104,144].filter(n=>count>=n).length;
    const promotion = promotions.indexOf(count);
    const data = {boss:true,count,drive:count,beat:count,arrival:guests.get(promotion+2) || "",
      total:200,stars:32,combo:count,level,up:promotion>=0};
    advance(time+.09);
    if ((count-1)%40===0) samples.push(time);
    if (count===144) peakStart=time;
    const cut = stops;
    cue(count===200 ? "finish" : "hit",data);
    check(timers.size===1 && [...active].some(v=>v.at===time),"通算の打鍵 "+count);
    if ([41,81,121,161].includes(count)) check(cut===stops,"旧境界で伴奏の切断 "+count);
    if (count===46 || count===135) {
      cue("pause",data);
      quiet("中断");
      advance(time+.5);
      cue("resume",{...data,active:true});
    }
  }
  const bossEnd = time;
  advance(bossEnd+3.1);
  quiet("連続戦終了");
  cue("stop");

  // 曲の途中と区間の切替を同じ条件で比較。8打ずらすと打鍵の旋律は同じ位置に戻る。
  const comparisonStart=Math.ceil(100*rate/128)*128/rate;
  next=comparisonStart;
  const pairs=[];
  const compare=(a,b,different,label)=>pairs.push({a,b,different,label});
  const base={up:true,level:4,stars:60,count:5,beat:5,drive:5,arrival:""};
  for (const initial of [4,3]) {
    const hit=extra=>sample("hit",{...base,...extra},initial);
    const plain=hit({});
    const arrivals=[];
    for (const [arrival,stars] of [["dragon",8],["crown",28],["whale",15],["manta",26]]) {
      const at=hit({arrival,stars});
      compare(plain,at,true,"登場 "+arrival);
      compare(plain,hit({arrival,stars:stars-1}),false,"未解放 "+arrival);
      compare(at,hit({arrival,stars,boss:true,count:13,beat:13,drive:13}),false,"モード・打数 "+arrival);
      for (const prev of arrivals) compare(prev,at,true,"登場音の区別 "+arrival);
      if (arrival==="manta") for (const n of [31,32]) {
        compare(at,hit({arrival,stars:n}),false,"マンタの代替音 ★"+n);
      }
      if (arrival==="dragon") compare(plain,hit({arrival,stars:28}),false,"進化後の飛龍");
      arrivals.push(at);
    }
    compare(plain,hit({arrival:undefined}),false,"交代なし");
    compare(hit({up:false}),hit({up:false,arrival:"crown"}),false,"昇格なし");
  }
  for (const count of [12,16,20]) {
    const samePitch=count===16 ? 8 : 4;
    const without=n=>sample("hit",{...base,count:n,drive:n,beat:n});
    compare(without(count),without(samePitch),false,"登場通知なし "+count);
  }
  for (const type of ["resume","miss","finish"]) {
    compare(sample(type,{...base,up:false},3),sample(type,{...base,arrival:"crown"},3),false,type);
  }
  check(peak<=24 && next<length && bossEnd+3.1<comparisonStart,"予約上限・検査区間");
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
  const stages = [0,1.76,6.16,10.56,14.08,21.12];
  const levels = stages.slice(1).map((t,i) => energy(stages[i],t));
  check(levels.every(x=>x>.003) && levels[4]>levels[0]*1.8 && levels[4]>levels[3]*1.15,"展開不足 "+levels);
  for(let i=1;i<=24;i++) check(energy(i*.88,i*.88+.02)>.01,"打鍵音 "+i);
  check(energy(21.275,21.34)<.0001 && energy(21.38,21.6)>.01,"完走の間と決め");
  check(energy(23.4,23.7)>.0001 && energy(24.121,24.135)<.0001,"余韻と終止");
  check(energy(26.7,27.99)<.0001,"停止後の残音");
  function difference(a,b,from,to) {
    const startA = Math.round(a*rate), startB = Math.round(b*rate);
    let sum = 0;
    for (let i=Math.round(from*rate);i<Math.round(to*rate);i++) {
      for (const ch of [l,r]) sum += (ch[startA+i]-ch[startB+i])**2;
    }
    return Math.sqrt(sum/(2*(to-from)*rate));
  }
  for (const {a,b,different,label} of pairs) {
    const delta=difference(a,b,.005,.42);
    check(different ? delta>.001 : delta<.0001,label+" 波形差 "+delta);
  }
  const zenith = words.pop();
  check(difference(words[2],zenith,0,.24)<.0001,"想起2島の語完成音を共通にする");
  for (const group of [combos,words]) {
    for (const a of group) for (const b of group) if (b>a) {
      check(difference(a,b,0,.24)>.002,"コンボ・語の音が同一 "+a+" "+b);
    }
  }
  for (const [oldFinish,at] of maxima) {
    check(difference(at,oldFinish,.026,.09)>.003,"MAXの返し");
    check(energy(at+.15,at+.24)<.0001 && difference(at,oldFinish,.26,.43)<.0001,
      "MAXが間や祝奏に干渉");
  }
  // 同じ伴奏の冒頭で、誤打音が実際に出力へ届くことを確かめる。
  check(difference(missAt,sections[0][0],.004,.08)>.002,"誤打音が聞こえない");
  for (const [index,[at,duration]] of sections.entries()) {
    // 同じ長さのループでも節目の前後で音が変わる。
    if (index>0) check(difference(sections[index-1][0],at,.1,1.8)>.03,"隣り合う段階の伴奏が同じ "+at);
    check(difference(at,at+duration,.8,1.8)<.027,"小節の反復 "+at);
    for (let t=at;t<at+duration+1.5;t+=.25)
      check(energy(t,t+.25)>.001,"伴奏の途切れ "+t);
  }
  // 頂点では主拍に加えてその中間も低域のアタックが立つ。
  const bass = new Float32Array(l.length);
  for (let i=1;i<l.length;i++) bass[i] = bass[i-1]+.016*((l[i]+r[i])/2-bass[i-1]);
  function thump(t) {
    const from = Math.round(t*rate);
    let sum = 0;
    for (let i=from;i<from+.08*rate;i++) sum += bass[i]**2;
    return Math.sqrt(sum/(.08*rate));
  }
  for (let i=0;i<16;i++) check(thump(66+i*.25)>(i%2 ? .042 : .07),"低域の刻み "+i);
  const openings = samples.map(t=>energy(t,t+.95));
  check(openings.every(x=>x>.01) && openings[4]>openings[0]*1.5,"200打の展開 "+openings);
  for (let i=0;i<12;i++) check(thump(peakStart+i*.25)>(i%2 ? .03 : .06),"終盤の倍速 "+i);
  check(energy(bossEnd+.15,bossEnd+.24)<.0001 && thump(bossEnd+.255)>.07,"連続戦の決め");
  check(energy(bossEnd+3.01,comparisonStart)<.0001,"連続戦後の残音");
  check(energy(next,length)<.0001,"比較区間の停止後の残音");
  const db = x => (20*Math.log10(x)).toFixed(1);
  return {normalPeak,peak,voices,comparisons:pairs.length,db:db(max),levels:levels.map(db)};
}

if (require.main === module) checkInChrome(async ({read}) => {
  const result = await read("("+exercise+")("+JSON.stringify(source)+")");
  console.log("音声検査合格",result);
});
module.exports = {exercise,source};
