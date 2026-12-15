"use strict";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const guide = $("#guide"), finish = $("#finish"), sound = $("#sound");
const icon = id => '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#' + id + '"/></svg>';

// ここで島の名前、練習するキー、手に入る紋章を決める。
const stages = [
  { name: "はじまりの島", x: 50, y: 76, keys: "FJ", intro: "左右の人さし指で F と J を打とう。", symbol: "summit" },
  { name: "風の森", x: 17, y: 50, keys: "DK", intro: "中指で D と K を打ち、風の紋章を手に入れろ。", symbol: "wind", reward: "風" },
  { name: "紅蓮の塔", x: 50, y: 50, keys: "SL", intro: "薬指で S と L を打ち、炎の紋章を手に入れろ。", symbol: "flame", reward: "炎" },
  { name: "氷晶の峰", x: 83, y: 50, keys: "A;", intro: "小指で A と ; を打ち、氷の紋章を手に入れろ。", symbol: "ice", reward: "氷" },
  { name: "天空城", x: 50, y: 20, keys: "FJDKSLA;", intro: "8本の指を使う最後の試練。16文字で天空城を制覇！", symbol: "crown" },
];
const home = "ASDFJKL;";
const fingers = ["小指", "薬指", "中指", "人さし指"];
const marks = ["#75ffe9", "#62ffc9", "#ff9169", "#87daff", "#ffde65"];
const storageKey = "dopada.sky.v1";
const won = new Set();
const attempts = new Map();
let audio, selected = 0, round = null;
function nextStage() {
  const next = stages.findIndex((s, i) => unlocked(i) && !won.has(i));
  return next < 0 ? 4 : next;
}
function unlocked(i) {
  if (i === 0) return true;
  if (i === 4) return [1, 2, 3].every(n => won.has(n));
  return won.has(0);
}
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  stages.forEach((stage, i) => {
    if (unlocked(i) && saved?.includes(i)) won.add(i);
  });
} catch { /* 保存できない環境でも最後まで遊べる */ }

function choose(i) {
  selected = i;
  const s = stages[i];
  $$(".island").forEach((button, n) => button.setAttribute("aria-pressed", n === i));
  $("#stageNo").textContent = won.has(4) && i === 4 ? "ALL STAGES CLEAR" :
    "STAGE 0" + (i + 1) + (won.has(i) ? " / CLEAR" : "");
  $("#name").textContent = s.name;
  $("#desc").textContent = s.intro;
  const start = $("#start");
  start.disabled = !unlocked(i);
  if (start.disabled) {
    start.innerHTML = icon("lock") + (i === 4 ? "紋章を3つ集める" : "最初の島をクリア");
  } else {
    const text = attempts.has(i) ? "つづきから" : won.has(i) ? "再挑戦" : "挑戦する";
    start.innerHTML = text + icon("go");
  }
}
function showMap(i) {
  round = null;
  $("#world").hidden = $("#brand").hidden = false;
  $("#run").hidden = $("#back").hidden = true;
  document.body.classList.remove("playing");
  updateRelics();
  $("#particles").replaceChildren();
  $$("#roads path").forEach((p,n) => p.classList.toggle("lit", won.has(n+1)));
  stages.forEach((s, n) => {
    const button = $$(".island")[n];
    const locked = !unlocked(n);
    button.classList.toggle("locked", locked);
    button.classList.toggle("cleared", won.has(n));
    const status = locked ? "未開放" : won.has(n) ? "クリア済み" : "挑戦可能";
    button.setAttribute("aria-label", s.name + " " + status);
    button.innerHTML = '<span class="seal">' + icon(locked ? "lock" : won.has(n) ? "tick" : s.symbol)
      + '</span><span class="label">' + s.name + '</span>';
  });
  choose(i);
}
function updateRelics() {
  $("#total").textContent = [1,2,3].filter(n => won.has(n)).length;
  $("#badges").innerHTML = [1,2,3].filter(n => won.has(n)).map(n =>
    '<span style="color:'+marks[n]+'">' + icon(stages[n].symbol) + '</span>').join("");
  $("#relics").classList.toggle("collected",won.size > 1);
}
stages.forEach((s, i) => {
  const button = document.createElement("button");
  button.className = "island";
  button.style.cssText = 'left:'+s.x+'%;top:'+s.y+'%;--mark:'+marks[i];
  button.onclick = () => {
    if (i === selected && unlocked(i)) startStage();
    else choose(i);
  };
  $("#islands").append(button);
});
$("#start").onclick = () => startStage();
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
    if (home.includes(name)) {
      if ("FJ".includes(name)) el.classList.add("home");
      keys.set(name, el);
    }
    line.append(el);
  }
  keyboard.append(line);
}
function play(notes) {
  if (sound.getAttribute("aria-pressed") !== "true") return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state !== "running") audio.resume().catch(() => {});
  notes.forEach((pitch, i) => {
    const start = audio.currentTime + .105 * i;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.frequency.value = pitch;
    volume.gain.setValueAtTime(.001, start);
    volume.gain.exponentialRampToValueAtTime(.105, start + .01);
    volume.gain.exponentialRampToValueAtTime(.001, start + .23);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + .24);
  });
}
function jump(el) {
  el.classList.remove("hit");
  void el.offsetWidth;
  el.classList.add("hit");
}

// 初回は左右を1回ずつ試す。最後の島では8本の指を2回ずつ使う。
function questions(s) {
  const letters = [...s.keys];
  if (letters.length === 2) {
    const routes = ["0101100101", "1001101010", "0110010110", "1001001101"];
    const order = won.has(selected) ? routes[Math.floor(Math.random()*routes.length)] : routes[0];
    return order.split("").map(n => letters[n]);
  }
  const shuffled = [...letters];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return letters.concat(shuffled);
}

function startStage() {
  if (!unlocked(selected)) return;
  const s = stages[selected];
  round = attempts.get(selected) || { sequence: questions(s), count: 0 };
  attempts.set(selected, round);
  $("#world").hidden = $("#brand").hidden = true;
  $("#run").hidden = $("#back").hidden = false;
  document.body.classList.add("playing");
  $("#scenery").style.backgroundPosition = s.x + "% " + s.y + "%";
  $("#level").textContent = "STAGE 0" + (selected+1);
  $("#location").textContent = s.name;
  $("#progress").setAttribute("aria-valuemax",round.sequence.length);
  $("#meter").innerHTML = "<i></i>".repeat(round.sequence.length);
  $("#max").textContent = "/ " + round.sequence.length;
  displayTarget();
  play([330,494,659]);
}

function displayTarget() {
  const {count,sequence} = round;
  $("#count").textContent = count;
  $("#progress").setAttribute("aria-valuenow",count);
  $$("#meter i").forEach((el,i) => el.classList.toggle("on",i<count));
  const key = sequence[count];
  if (!key) return;
  const n = home.indexOf(key);
  $("#target").textContent = key;
  $("#finger").textContent = (n < 4 ? "左手の" : "右手の") + fingers[n < 4 ? n : 7-n];
  for (const [name,el] of keys) el.classList.toggle("active",name === key);
  $$(".digit").forEach(el=>el.classList.toggle("active",el.dataset.key===key));
  const intro = [
    "F に左、J に右の人さし指を置こう",
    "人さし指は F と J に置いたまま、中指を使おう",
    "薬指は小指のとなり。左は S、右は L",
    "両手のいちばん外側。右の小指は L の右どなり",
    "F と J を目印に、両手の指を横に並べよう",
  ];
  $("#message").textContent = count === 0 ? intro[selected] :
    count === sequence.length-1 ? "ラスト 1 文字！" :
    count === sequence.length/2 ? "あと半分！ その調子" : "画面を見たまま、光る指で打とう";
}

// 正解が続くと、両端から舞い上がる光の粒を増やす。
function burst(amount) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i=0;i<amount;i++) {
    const p=document.createElement("i");
    p.style.cssText = "left:"+(i%2 ? 90+Math.random()*10 : Math.random()*10)+"%;bottom:"+
      Math.random()*65+"%;background:"+(i%3 ? marks[selected] : "#ffdf65")+
      ";animation-delay:"+Math.random()*.2+"s";
    $("#particles").append(p);
    setTimeout(()=>p.remove(),1300);
  }
}

function complete() {
  attempts.delete(selected);
  const fresh = !won.has(selected);
  won.add(selected);
  try { localStorage.setItem(storageKey, JSON.stringify([...won])); } catch { /* この回だけ保持 */ }
  const s = stages[selected];
  const remaining = [1,2,3].filter(i => !won.has(i));
  updateRelics();
  $("#rank").textContent = selected === 4 ? "ALL STAGES CLEAR" : "STAGE CLEAR";
  $("#trophy").innerHTML = icon(s.symbol);
  $("#trophy").style.color = marks[selected];
  $("#resultTitle").textContent = selected === 4 ? "天空城を制覇！" :
    fresh && s.reward ? s.reward+"の紋章を獲得！" : s.name+" クリア！";
  $("#summary").textContent = selected === 4 ? "8本の指のお題、全16文字をクリア。5つの島を制覇した！" :
    !remaining.length ? "3つの紋章がそろった。天空城に挑戦できる！" :
    selected === 0 ? "F と J を5回ずつクリア。次は好きな島を選ぼう。" :
    "天空城まで、あと"+remaining.length+"つの紋章。次の島へ進もう。";
  $("#message").textContent = "CLEAR";
  finish.showModal();
  burst(64);
  play([392,494,587,784,988,1175]);
}

function answer(letter) {
  const key = round.sequence[round.count];
  if (letter !== key) {
    $("#message").textContent = $("#finger").textContent+"で "+key+" を押そう";
    jump($(".digit.active .arrow"));
    return;
  }
  jump(keys.get(key));
  round.count++;
  displayTarget();
  if (round.count === round.sequence.length) return complete();
  jump($("#target"));
  burst(round.count*2);
  const note = [392,440,494,523,587,659,784,880][home.indexOf(key)];
  play(round.count % 3 ? [note] : [note,880,1046]);
}

window.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  if (event.repeat) {
    if (["Space","Enter"].includes(event.code)) event.preventDefault();
    return;
  }
  if (guide.open || finish.open) return;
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
    } else if (key === "F" && selected === 0 && !attempts.has(0)) {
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
  if (key?.length === 1) answer(key);
});

sound.onclick = () => {
  const enabled = sound.getAttribute("aria-pressed") !== "true";
  sound.setAttribute("aria-pressed", enabled);
  sound.innerHTML = icon(enabled ? "soundIcon" : "muteIcon");
  if (enabled) play([659,880]);
};
$("#help").onclick = () => guide.showModal();
function returnToMap() {
  finish.close();
  showMap(nextStage());
}
$("#return").onclick = returnToMap;
finish.oncancel = event => {
  event.preventDefault();
  returnToMap();
};
$("#again").onclick = () => {
  finish.close();
  startStage();
};
showMap(nextStage());
