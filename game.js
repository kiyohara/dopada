"use strict";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const guide = $("#guide"), finish = $("#finish"), sound = $("#sound");
const icon = id => '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#' + id + '"/></svg>';

// ここで島の名前、練習するキー、手に入る紋章を決める。
const sky = [
  { name: "はじまりの島", x: 50, y: 76, keys: "FJ", intro: "左右の人さし指で F と J を打とう。", symbol: "summit" },
  { name: "風の森", x: 17, y: 50, keys: "DK", intro: "中指で D と K を打ち、風の紋章を手に入れろ。", symbol: "wind", reward: "風" },
  { name: "紅蓮の塔", x: 50, y: 50, keys: "SL", intro: "薬指で S と L を打ち、炎の紋章を手に入れろ。", symbol: "flame", reward: "炎" },
  { name: "氷晶の峰", x: 83, y: 50, keys: "A;", intro: "小指で A と ; を打ち、氷の紋章を手に入れろ。", symbol: "ice", reward: "氷" },
  { name: "天空城", x: 50, y: 20, keys: "FJDKSLA;", intro: "8本の指を使う最後の試練。16文字で天空城を制覇！", symbol: "crown" },
];
const ruins = [
  { name:"時空の門", keys:"RUTY", intro:"人さし指を伸ばして R・U、さらに T・Y へ。", symbol:"summit" },
  { name:"水の庭園", keys:"EI", intro:"中指で E と I を打ち、水の紋章を集めよう。", symbol:"wind", reward:"水" },
  { name:"紫水晶の神殿", keys:"WO", intro:"薬指で W と O を打ち、光の紋章を集めよう。", symbol:"gem", reward:"光" },
  { name:"時計の塔", keys:"QP", intro:"小指で Q と P を打ち、時の紋章を集めよう。", symbol:"ice", reward:"時" },
  { name:"星の観測所", keys:"RUEIWOQPTY", intro:"上段の全10キー。20文字で夜空に星を取り戻せ！", symbol:"crown" },
].map((s,i) => ({...s, x:sky[i].x, y:[77,51,51,51,22][i]}));

const worlds = [
  { name:"天空の試練", stages:sky, art:"islands.png", colors:["#75ffe9","#62ffc9","#ff9169","#87daff","#ffde65"] },
  { name:"浮遊遺跡", stages:ruins, art:"ruins.png", colors:["#75ffe9","#68cbff","#dc9cff","#ffac50","#ffde65"] },
];
const home = "ASDFJKL;";
const origin = { Q:"A", W:"S", E:"D", R:"F", T:"F", Y:"J", U:"J", I:"K", O:"L", P:";" };
const fingers = ["小指", "薬指", "中指", "人さし指"];
const lab = { name:"指ガイド体験", keys:"RTYUEIWOQP", x:50, y:50 };
const atlas = $("#atlas");
const hint = $("#hint");
const attempts = new Map();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const records = {};
const saveKey = "dopada.worlds.v3";
let style = "A", audio, round = null, selected = 0;
function id(i = selected, w = world) { return w+"-"+i; }
function stars(n) { return "★".repeat(n) + "☆".repeat(3-n); }
function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
const saved = read(saveKey);
const old = read("dopada.sky.v1");
for (let w=0; w<worlds.length; w++) {
  for (let i=0; i<5; i++) {
    const key = id(i,w);
    const best = saved?.records?.[key];
    if ([1,2,3].includes(best)) records[key] = best;
    else if (!w && Array.isArray(old) && old.includes(i)) records[key] = 1;
  }
}
if (["A","B","C"].includes(saved?.style)) style = saved.style;
let world = records["0-4"] && saved?.world !== 0 ? 1 : 0;
function save() {
  try { localStorage.setItem(saveKey,JSON.stringify({ style, records, world })); }
  catch { /* 保存できない環境ではこのページ内でのみ記録する */ }
}
const won = i => !!records[id(i)];
const stage = () => worlds[world].stages[selected];
const marks = i => worlds[world].colors[i];
const branches = [1,2,3];
function unlocked(i) {
  if (i === 0) return true;
  return i === 4 ? branches.every(won) : won(0);
}
function nextStage() {
  const next = worlds[world].stages.findIndex((_,i) => unlocked(i) && !won(i));
  return next < 0 ? 4 : next;
}
function choose(i) {
  selected = i;
  const s = stage();
  $$(".island").forEach((button,n) => button.setAttribute("aria-pressed", n === i));
  $("#stageNo").textContent = "WORLD 0"+(world+1)+"   /   STAGE 0"+(i+1);
  $("#name").textContent = s.name;
  $("#best").textContent = unlocked(i) ? stars(records[id()] || 0) : "";
  $("#desc").textContent = s.intro;
  const start = $("#start");
  start.disabled = !unlocked(i);
  if (start.disabled) {
    start.innerHTML = icon("lock") + (i === 4 ? "紋章を3つ集める" : "最初の島をクリア");
  } else {
    const text = attempts.has(id()) ? "つづきから" : won(i) ? "再挑戦" : "挑戦する";
    start.innerHTML = text + icon("go");
  }
}
function showMap(i) {
  if (round) { pauseClock(); renderMotion("A"); }
  delete document.body.dataset.lv;
  round = null;
  clearTimeout(hintTimer);
  document.body.className = "";
  $("#flight").classList.remove("hit");
  $("#world").hidden = $("#brand").hidden = false;
  $("#run").hidden = $("#back").hidden = true;
  $("#scenery").style.backgroundImage = "url("+worlds[world].art+")";
  $("#scenery").style.backgroundPosition = "center";
  $("#particles").replaceChildren();
  $("#total").textContent = branches.filter(won).length;
  $("#badges").innerHTML = branches.filter(won).map(n =>
    '<span style="color:'+marks(n)+'">' + icon(worlds[world].stages[n].symbol) + '</span>').join("");
  $("#relics").classList.toggle("collected",branches.some(won));
  $$("#roads path").forEach((p,n) => p.classList.toggle("lit", won(n+1)));
  $("#islands").replaceChildren();
  worlds[world].stages.forEach((s,n) => {
    const button = document.createElement("button");
    button.className = "island";
    button.style.cssText = 'left:'+s.x+'%;top:'+s.y+'%;--mark:'+marks(n);
    button.onclick = () => {
      if (n === selected && unlocked(n)) startStage();
      else choose(n);
    };
    const locked = !unlocked(n);
    button.classList.toggle("locked", locked);
    button.classList.toggle("cleared", won(n));
    const status = locked ? "未開放" : won(n) ? "星"+records[id(n)]+"個" : "挑戦可能";
    button.setAttribute("aria-label", s.name + " " + status);
    button.innerHTML = '<span class="seal">' + icon(locked ? "lock" : won(n) ? "tick" : s.symbol)
      + '</span><span class="label">' + s.name + '</span>'
      + (won(n) ? '<span class="mapStars">'+stars(records[id(n)])+'</span>' : "");
    $("#islands").append(button);
  });
  choose(i);
}
function openAtlas(discovered = false) {
  $("#atlasTitle").textContent = discovered ? "新たな世界を発見！" : "世界地図";
  $("#destination").textContent = !records["0-4"] ? "天空城をクリアすると、次の世界への道が開く。" :
    discovered ? "天空城の先に、浮遊遺跡が現れた。上の段へ指を伸ばそう！" : "行き先を選ぼう";
  $$("[data-region]").forEach((btn,w)=>{
    const sum = worlds[w].stages.reduce((n,s,i)=> n+(records[id(i,w)] || 0),0);
    btn.disabled = w === 1 && !records["0-4"];
    btn.querySelector("span").textContent = btn.disabled ? "未開放" : "★ "+sum+" / 15";
    btn.onclick = () => {
      world = w;
      atlas.close();
      save();
      showMap(nextStage());
    };
  });
  atlas.showModal();
}
$("#worlds").onclick = () => openAtlas();
$("#closeAtlas").onclick = () => atlas.close();
$("#start").onclick = () => startStage();
$("#lab").onclick = () => startStage(true);
$("#back").onclick = () => showMap(selected);

// 手の甲を上から見る。右手では図形だけを反転し、キーの文字は正立させる。
function drawHand(side) {
  const mirror = side === "right";
  const tips = [[22,66],[53,42],[84,30],[115,43]];
  const group = mirror ? "translate(192 0) scale(-1 1)" : "";
  const glove = '<g transform="' + group + '"><path class="palm" d="M10 104L126 91L130 131L153 108Q162 100 171 107Q180 115 172 126L140 171L116 190H45L17 155Z"/><path class="plate" d="M30 126L110 116L115 148L91 168H55L32 149Z"/><path class="cuff" d="M40 177H120L117 200H42Z"/><path class="seam" d="M52 188H105M146 118L159 129"/></g>';
  const digits = tips.map(([x,y],idx)=>{
    const key = home[mirror ? 7-idx : idx];
    if (mirror) x = 192-x;
    return '<g class="digit" data-key="'+key+'" transform="translate('+x+' '+y+')">' +
      '<rect x="-13" y="0" width="26" height="'+(117-y)+'" rx="11"/>' +
      '<path class="seam" d="M-11 31H11"/><text y="22">'+key+'</text>' +
      '<path class="arrow" d="M-15 -23L0 -8L15 -23L8 -29L0 -21L-8 -29Z"/></g>';
  }).join("");
  $("#"+side).innerHTML = '<svg viewBox="0 -8 192 216">'+glove+digits+'</svg>';
}
drawHand("left");
drawHand("right");
const keyboard = $("#keyboard");
const keys = new Map();
const rows = [
  "` 1 2 3 4 5 6 7 8 9 0 - = delete:2",
  "tab:1.5 Q W E R T Y U I O P [ ] \\:1.5",
  "caps:1.8 A S D F G H J K L ; ' return:2.2",
  "shift:2.3 Z X C V B N M , . / shift:2.7",
  "fn ctrl option:1.25 ⌘:1.4 space:5.7 ⌘:1.4 option:1.25 ← ↑↓ →",
];
for (const row of rows) {
  const line = document.createElement("div");
  line.className = "row";
  for (const label of row.split(" ")) {
    const [name, width] = label.split(":");
    const el = document.createElement("span");
    el.className = "key";
    el.textContent = name;
    if (width) el.style.setProperty("--width", width);
    if (name.length > 1 || "←→⌘".includes(name)) el.classList.add("special");
    if (home.includes(name) || origin[name]) {
      if ("FJ".includes(name)) el.classList.add("home");
      keys.set(name, el);
    }
    line.append(el);
  }
  keyboard.append(line);
}
function play(notes, volumeLevel = .105, duration = .23, wave = "sine") {
  if (sound.getAttribute("aria-pressed") !== "true") return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state !== "running") audio.resume().catch(() => {});
  notes.forEach((pitch, i) => {
    const start = audio.currentTime + .105 * i;
    const oscillator = audio.createOscillator();
    oscillator.type = wave;
    const volume = audio.createGain();
    oscillator.frequency.value = pitch;
    volume.gain.setValueAtTime(.001, start);
    volume.gain.exponentialRampToValueAtTime(volumeLevel, start + .01);
    volume.gain.exponentialRampToValueAtTime(.001, start + duration);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + .01);
  });
}
// Lv.3 から旋律を重ね、飛龍の登場で低音を足す。
let musicTimer;
function updateMusic() {
  clearInterval(musicTimer);
  if (!round || round.lv < 3 || round.lv === 5 || guide.open || document.hidden ||
      sound.getAttribute("aria-pressed") !== "true") return;
  const melody = world ? [330,494,587,659,784,587,494,370] : [392,494,587,784,740,587,440,494];
  let beat = 0;
  musicTimer = setInterval(() => {
    play([melody[beat%8]], .032, .44, "triangle");
    if (round.lv === 4 && beat%2 === 0) play([melody[beat%8]/4], .05, .53);
    beat++;
  }, 310);
}
function jump(el) {
  el.classList.remove("hit");
  void el.offsetWidth;
  el.classList.add("hit");
}

function questions(s) {
  if (s === lab) return [...s.keys];
  if (s.keys.length === 2) {
    const routes = ["0101100101", "1001101010", "0110010110", "1001001101"];
    const order = won(selected) ? routes[Math.floor(Math.random()*routes.length)] : routes[0];
    return [...order].map(n => s.keys[n]);
  }
  if (s.keys === "RUTY") return [..."RURUTYTYRU"];
  const shuffled = [...s.keys];
  for (let i = shuffled.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [shuffled[i],shuffled[j]] = [shuffled[j],shuffled[i]];
  }
  return [...s.keys,...shuffled];
}

let hintTimer;
function pauseClock(nextQuestion = false) {
  clearTimeout(hintTimer);
  if (!nextQuestion) clearInterval(musicTimer);
  if (round?.since != null) {
    round.time += performance.now()-round.since;
    round.since = null;
  }
}
function resumeClock(nextQuestion = false) {
  if (!round || round.since != null || document.hidden || guide.open || finish.open) return;
  round.since = performance.now();
  if (nextQuestion !== true) updateMusic();
  drawHint();
}
document.addEventListener("visibilitychange", () => document.hidden ? pauseClock() : resumeClock());

function startStage(trial = false) {
  if (!trial && !unlocked(selected)) return;
  $("#flight").classList.remove("hit");
  const s = trial ? lab : stage();
  hint.value = trial ? "always" : (attempts.get(id())?.hint || "always");
  round = (!trial && attempts.get(id())) || {
    trial, sequence:questions(s), count:0, unaided:0, mistakes:0, time:0,
    since:null, questionStart:0, shown:false, missed:false, revealed:false, pure:true,
    hint:trial ? "always" : hint.value,
  };
  if (!trial) attempts.set(id(),round);
  hint.value = round.hint;
  $("#world").hidden = $("#brand").hidden = true;
  $("#run").hidden = $("#back").hidden = false;
  document.body.classList.add("playing");
  $("#scenery").style.backgroundPosition = s.x+"% "+s.y+"%";
  $("#level").textContent = trial ? "TRAINING" : "WORLD 0"+(world+1)+" / 0"+(selected+1);
  $("#location").textContent = s.name;
  $("#progress").setAttribute("aria-valuemax",round.sequence.length);
  $("#meter").innerHTML = "<i></i>".repeat(round.sequence.length);
  $("#max").textContent = "/ "+round.sequence.length;
  updateMeter();
  resumeClock();
  play([330,494,659]);
}

function drawHint() {
  clearTimeout(hintTimer);
  const key = round.sequence[round.count];
  if (!key) return;
  const from = origin[key] || key;
  const n = home.indexOf(from);
  const age = round.time - round.questionStart + (round.since == null ? 0 : performance.now()-round.since);
  const visible = hint.value === "always" || (hint.value === "delay" && (age >= 2000 || round.missed));
  if (!visible && hint.value === "delay" && round.since != null) {
    hintTimer = setTimeout(drawHint, Math.ceil(2000-age));
  }
  round.shown ||= visible;
  if (hint.value !== "none") round.pure = false;
  $("#target").textContent = key;
  $("#finger").textContent = visible ? (n<4 ? "左手の" : "右手の")+fingers[n<4 ? n : 7-n] :
    hint.value === "delay" ? "どの指かな？" : "ヒントなし";
  for (const [name,el] of keys) {
    el.classList.toggle("active", visible && name === key);
    el.classList.toggle("base", visible && style !== "A" && name === from && from !== key);
  }
  $$(".digit").forEach(el => {
    const active = visible && el.dataset.key === from;
    el.classList.toggle("active",active);
    el.querySelector("text").textContent = active ? key : el.dataset.key;
  });
  $$("#styles button").forEach(b => b.setAttribute("aria-pressed",style === b.dataset.style));
  $("#message").textContent = !visible ? "画面を見たまま、自分のペースで打とう" :
    key !== from ? from+" から "+key+" に伸ばし、打ったら "+from+" へ戻そう" :
    round.count === 0 ? "F に左、J に右の人さし指を置いて、ほかの指を横に並べよう" :
    round.missed ? $("#finger").textContent+"で "+key+" を押そう" :
    round.count === round.sequence.length-1 ? "ラスト 1 文字！" : "指は元の位置に置いたまま打とう";
  renderMotion(visible ? style : "A",from,key);
}
function changeStyle(value) {
  style = value;
  save();
  drawHint();
}
$$("[data-style]").forEach(btn => btn.onclick = () => changeStyle(btn.dataset.style));
hint.onchange = () => {
  round.hint = hint.value;
  // 最初の打鍵前なら未開始のため、好きな条件から挑める。
  if (!round.count && !round.missed) {
    round.shown = false;
    round.pure = true;
    round.since = performance.now();
    round.time = round.questionStart = 0;
  }
  hint.blur();
  drawHint();
};

function updateMeter() {
  const { count,sequence } = round;
  $("#count").textContent = count;
  $("#progress").setAttribute("aria-valuenow",count);
  $$("#meter i").forEach((el,i) => el.classList.toggle("on",i<count));
  const charge = 4 * count / sequence.length;
  const level = Math.floor(charge)+1;
  document.body.dataset.lv = level;
  $("#lv").textContent = "Lv."+level;
  $(".bar i").style.width = (level === 5 ? 100 : (charge%1)*100)+"%";
  if (level === 4 && round.lv !== level) jump($("#flight"));
  round.lv = level;
}

function burst(amount) {
  if (reduced.matches) return;
  for (let i=0;i<amount;i++) {
    const p=document.createElement("i");
    p.style.cssText = "left:"+(i%2 ? 90+Math.random()*10 : Math.random()*10)+"%;bottom:"+
      Math.random()*65+"%;background:"+(i%3 ? marks(selected) : "#ffdf65")+
      ";animation-delay:"+Math.random()*.2+"s";
    $("#particles").append(p);
    setTimeout(()=>p.remove(),1300);
  }
}
function rating(r) {
  const n = r.sequence.length;
  if (r.pure && n/(n+r.mistakes) >= .9 && r.time/n <= 2000) return 3;
  return r.unaided / n >= .6 ? 2 : 1;
}
let reveal = false;
function complete() {
  clearInterval(musicTimer);
  const { trial,sequence,unaided,mistakes,time } = round;
  const s = trial ? lab : stage();
  const fresh = !won(selected);
  const score = rating(round);
  reveal = !trial && fresh && !world && selected === 4;
  if (!trial) {
    attempts.delete(id());
    records[id()] = Math.max(score, records[id()] || 0);
    save();
  }
  const remaining = branches.filter(i => !won(i)).length;
  $("#rank").textContent = trial ? "TRAINING" : selected === 4 ? "WORLD CLEAR" : "STAGE CLEAR";
  $("#trophy").innerHTML = icon(s.symbol);
  $("#trophy").style.color = marks(selected);
  $("#resultTitle").textContent = trial ? "どのガイドが見やすかった？" :
    selected === 4 ? s.name+"を制覇！" :
    fresh && s.reward ? s.reward+"の紋章を獲得！" : s.name+" クリア！";
  $("#earned").textContent = trial ? "" : stars(score);
  $("#summary").textContent = trial ? "もう1回、同じ順番で比べられるよ。" :
    selected === 4 ? (world ? "2つの世界の試練をすべてクリア！" : "天空城の先に、新たな道が開いた！") :
    !remaining ? "3つの紋章がそろった。"+worlds[world].stages[4].name+"に挑戦しよう！" :
    selected === 0 ? "3つの道が開いた。次は好きな島を選ぼう。" :
    "あと"+remaining+"つの紋章で、最後の島への道が開く。";
  const n = sequence.length;
  const detail = round.pure ? "正確さ "+Math.floor(100*n/(n+mistakes))+"%　平均 "+(time/n/1000).toFixed(2)+"秒" :
    unaided ? "自力で "+unaided+" / "+n+" 文字" : n+" 文字クリア！";
  $("#record").textContent = trial ? "A グローブ　 B 矢印　 C 動く手" :
    "最高 "+stars(records[id()])+"　"+detail;
  $("#return").textContent = reveal ? "新しい世界へ" : "マップへ";
  $("#message").textContent = "CLEAR";
  renderMotion("A");
  finish.showModal();
  burst(64);
  play([392,494,587,784,988,1175]);
}
function answer(letter) {
  const key = round.sequence[round.count];
  if (letter !== key) {
    round.mistakes++;
    round.missed = true;
    drawHint();
    const arrow = $(".digit.active .arrow");
    if (arrow) jump(arrow);
    return;
  }
  pauseClock(true);
  if (!round.shown && !round.missed) round.unaided++;
  jump(keys.get(key));
  round.count++;
  round.missed = round.shown = false;
  round.questionStart = round.time;
  const previous = round.lv;
  updateMeter();
  if (round.count === round.sequence.length) return complete();
  if (round.lv !== previous) updateMusic();
  resumeClock(true);
  jump($("#target"));
  burst(round.lv*4);
  const note = [392,440,494,523,587,659,784,880][home.indexOf(origin[key] || key)];
  play(round.lv > previous ? [note,784,988,1175] : round.lv >= 3 ? [note,880] : [note]);
}

window.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  if (event.repeat) {
    if (["Space","Enter"].includes(event.code)) event.preventDefault();
    return;
  }
  if (guide.open || finish.open || atlas.open || event.target === hint) return;
  const key = event.code === "Semicolon" ? ";" :
    /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.key?.toUpperCase();
  if (!round) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      choose((selected + (event.key==="ArrowLeft" ? 4 : 1))%5);
      $$(".island")[selected].focus();
    } else if (event.key === "Enter" && !event.target.closest("button")) {
      event.preventDefault();
      startStage();
    } else if (key === "F" && !world && !selected && !attempts.has(id())) {
      event.preventDefault();
      startStage();
      answer(key);
    }
    return;
  }
  if (event.key === "Escape") return showMap(selected);
  if (event.key === " " && event.target.matches("button:focus-visible")) return;
  if (["Tab","Enter","CapsLock","Shift","Control","Alt","Meta"].includes(event.key)) return;
  event.preventDefault();
  if (/^[123]$/.test(key)) return changeStyle("ABC"[Number(key)-1]);
  if (key?.length === 1) answer(key);
});
sound.onclick = () => {
  const enabled = sound.getAttribute("aria-pressed") !== "true";
  sound.setAttribute("aria-pressed", enabled);
  sound.innerHTML = icon(enabled ? "soundIcon" : "muteIcon");
  updateMusic();
  if (enabled) play([659,880]);
};
$("#help").onclick = () => { pauseClock(); guide.showModal(); };
guide.onclose = resumeClock;
function returnToMap() {
  finish.close();
  showMap(round.trial ? selected : nextStage());
  if (reveal) openAtlas(true);
}
$("#return").onclick = returnToMap;
finish.oncancel = event => {
  event.preventDefault();
  returnToMap();
};
$("#again").onclick = () => {
  const trial = round.trial;
  finish.close();
  startStage(trial);
};
showMap(nextStage());
