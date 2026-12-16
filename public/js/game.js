"use strict";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const guide = $("#guide"), finish = $("#finish"), sound = $("#sound");
const shareGame = $("#shareGame"), shareDialog = $("#shareDialog");
const icon = id => '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#' + id + '"/></svg>';

// ここで島の名前、練習するキー、手に入る紋章を決める。
const sky = [
  { name: "はじまりの島", x: 50, y: 76, keys: "FJ", intro: "左右の人さし指で F と J を打とう。", symbol: "summit" },
  { name: "風の森", x: 17, y: 50, keys: "DK", intro: "中指で D と K を打ち、風の紋章を手に入れろ。", symbol: "wind", reward: "風" },
  { name: "紅蓮の塔", x: 50, y: 50, keys: "SL", intro: "薬指で S と L を打ち、炎の紋章を手に入れろ。", symbol: "flame", reward: "炎" },
  { name: "氷晶の峰", x: 83, y: 50, keys: "A;", intro: "小指で A と ; を打ち、氷の紋章を手に入れろ。", symbol: "ice", reward: "氷" },
  { name: "天空城", x: 50, y: 20, keys: "FJDKSLA;", intro: "8本の指を使う最後の試練。32文字で天空城を制覇！", symbol: "crown" },
];
const ruins = [
  { name:"時空の門", keys:"RUTY", intro:"人さし指を伸ばして R・U、さらに T・Y へ。", symbol:"summit" },
  { name:"水の庭園", keys:"EI", intro:"中指で E と I を打ち、水の紋章を集めよう。", symbol:"wind", reward:"水" },
  { name:"紫水晶の神殿", keys:"WO", intro:"薬指で W と O を打ち、光の紋章を集めよう。", symbol:"gem", reward:"光" },
  { name:"時計の塔", keys:"QP", intro:"小指で Q と P を打ち、時の紋章を集めよう。", symbol:"ice", reward:"時" },
  { name:"星の観測所", keys:"RUEIWOQPTY", intro:"上段の全10キー。30文字で夜空に星を取り戻せ！", symbol:"crown" },
].map((s,i) => ({...s, x:sky[i].x, y:[77,51,51,51,22][i]}));

const worlds = [
  { name:"天空の試練", stages:sky, art:"assets/islands.png", colors:["#75ffe9","#62ffc9","#ff9169","#87daff","#ffde65"] },
  { name:"浮遊遺跡", stages:ruins, art:"assets/ruins.png", colors:["#75ffe9","#68cbff","#dc9cff","#ffac50","#ffde65"] },
];
const home = "ASDFJKL;";
const lowerOrigin = { Z:"A", X:"S", C:"D", V:"F", B:"F", N:"J", M:"J" };
const origin = { Q:"A", W:"S", E:"D", R:"F", T:"F", Y:"J", U:"J", I:"K", O:"L", P:";", ...lowerOrigin };
const fingers = ["小指", "薬指", "中指", "人さし指"];
const lab = { name:"指ガイド体験", keys:"RTYUEIWOQP", x:50, y:50 };
// 追加ステージは両世界で共通。選択中の島と攻略順は変えない。
const extras = [
  { id:"extra-lower", button:$("#lowerStage"), name:"下段", symbol:"wind",
    tip:"左の人さし指で v から f、右で m から j に戻ろう。",
    steps:["VF","MJ","VF","MJ","VF","VF","MJ","MJ","VF","MJ","MJ","VF"] },
  { id:"extra-lower-all", button:$("#lowerAllStage"), name:"下段7キー", symbol:"summit",
    tip:"下の段を打ったら、同じ指で元のキーを打とう。7キーを2周するよ。",
    // 1周目は左から順に。2周目は左右を切り替えながら場所を思い出す。
    steps:[..."ZXCVBNM", ..."MCNXVZB"].map(key => key+lowerOrigin[key]) },
  { id:"extra-pair", button:$("#pairStage"), name:"2文字", symbol:"gem", pair:true,
    tip:"左から1文字ずつ打とう。2文字目でまちがえても、そこから続けてね。",
    steps:["FJ","JF","DK","FF","KD","JJ","SL","LS","A;",";A","DF","JK"] },
  { id:"extra-lower-pair", button:$("#lowerPairStage"), name:"下段2文字", symbol:"flame", pair:true,
    tip:"左から1文字ずつ打とう。同じ文字が並んだら、指をいったん離してもう1回！",
    steps:["VM","NZ","CX","BF","MJ","ZA","VV","DN","XS","CD","JB","NM"] },
];
const atlas = $("#atlas");
const hint = $("#hint");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const saveKey = "dopada.profiles.v4";
const difficulty = $("#difficulty"), players = $("#players");
// 解放は各ステージの自己ベストだけで決まる。古いセーブにもそのまま適用できる。
const prizes = [
  { stars:2, level:2, name:"虹色キーボード", effect:"rainbow", art:"assets/unlock-rainbow.svg" },
  { stars:5, level:4, name:"ミラーボール", effect:"disco", art:"assets/unlock-disco.svg" },
  { stars:8, level:4, name:"天空の飛龍", effect:"dragon", art:"assets/dragon.svg", watch:"watchDragon" },
  { stars:12, level:5, name:"星空の大花火", effect:"fireworks", art:"assets/unlock-fireworks.svg" },
  { stars:15, level:5, name:"天空のクジラ", effect:"whale", art:"assets/whale.svg", watch:"watchWhale" },
  { stars:24, level:5, name:"天冠の飛龍", effect:"crown", art:"assets/dragon-crown.svg", watch:"watchCrown" },
];
const dragonPrize = prizes.find(p => p.effect === "dragon");
const starCount = (scores = records) => Object.values(scores).reduce((a,b)=>a+b,0);
const modes = {
  always: { title:"ノーマル", goal:n => "指ガイドを見ながら "+n+" 文字打とう" },
  delay: { title:"ハード", goal:n => "2秒後のヒントが出る前に "+Math.ceil(.6*n)+" 文字以上を一発正解" },
  none: { title:"マスター", goal:() => "ヒントなしで正確さ90%以上・平均2秒以内" },
};
let audio, round = null, selected = 0;
function id(i = selected, w = world) { return w+"-"+i; }
function stars(n) { return "★".repeat(n) + "☆".repeat(3-n); }
function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function makePlayer(name, data, old) {
  const records = {};
  for (const extra of extras) {
    const best = data?.records?.[extra.id];
    if ([1,2,3].includes(best)) records[extra.id] = best;
  }
  for (let w=0; w<worlds.length; w++) {
    for (let i=0; i<5; i++) {
      const key = id(i,w);
      const best = data?.records?.[key];
      if ([1,2,3].includes(best)) records[key] = best;
      else if (!w && Array.isArray(old) && old.includes(i)) records[key] = 1;
    }
  }
  return { name, records, world: records["0-4"] && data?.world !== 0 ? 1 : 0,
    style:["A","B","C","D"].includes(data?.style) ? data.style : "D" };
}
const saved = read(saveKey);
const profiles = Array.isArray(saved?.profiles) ? saved.profiles
  .filter(p => typeof p?.name === "string").map(p => makePlayer(p.name,p)) : [];
if (!profiles.length) profiles.push(makePlayer("プレイヤー1",read("dopada.worlds.v3"),read("dopada.sky.v1")));
let current = Number.isInteger(saved?.current) && profiles[saved.current] ? saved.current : 0;
let { records, style, world } = profiles[current];
const sessions = new Map();
function attempts() {
  if (!sessions.has(current)) sessions.set(current,new Map());
  return sessions.get(current);
}
function save() {
  Object.assign(profiles[current],{style,world});
  try { localStorage.setItem(saveKey,JSON.stringify({ profiles,current })); }
  catch { /* 保存できない環境ではこのページ内でのみ記録する */ }
}
function switchPlayer(index) {
  current = index;
  ({ records,style,world } = profiles[index]);
  $("#showcase").replaceChildren();
  players.close();
  save();
  showMap(nextStage());
}
$("#player").onclick = () => {
  $("#profiles").replaceChildren();
  profiles.forEach((p,i) => {
    const button = document.createElement("button");
    button.className = "slate";
    button.textContent = (i === current ? "✓ " : "") + p.name;
    const total = document.createElement("strong");
    total.textContent = "★ "+starCount(p.records);
    button.append(total);
    button.onclick = () => switchPlayer(i);
    $("#profiles").append(button);
  });
  $("#newName").value = "";
  $("#newName").setCustomValidity("");
  players.showModal();
};
$("#newName").oninput = event => event.target.setCustomValidity("");
$("#addPlayer").onsubmit = event => {
  event.preventDefault();
  const input = $("#newName"), name = input.value.trim();
  if (!name || profiles.some(p => p.name === name)) {
    input.setCustomValidity("新しい名前を入れてね");
    return input.reportValidity();
  }
  profiles.push(makePlayer(name));
  switchPlayer(profiles.length-1);
};
$$(".close").forEach(b => b.onclick = () => b.closest("dialog").close());
shareGame.onclick = () => {
  if (round || $("#world").inert || $("dialog[open]")) return;
  // タップでも、ダイアログを閉じたときのフォーカス復帰先をそろえる。
  shareGame.focus({preventScroll:true});
  shareDialog.showModal();
};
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
function nextPrize(total, allUnlocked = "すべての演出を解放！") {
  const prize = prizes.find(p => total < p.stars);
  return prize ? prize.name+" まで あと★"+(prize.stars-total) : allUnlocked;
}
function updatePrizes() {
  const total = starCount();
  $("#theater").hidden = total < dragonPrize.stars;
  $("#starTotal").textContent = "★ "+total;
  $("#prizes").title = nextPrize(total);
}
// ★1 の島を優先し、同じ星なら今の世界から選ぶ。
function replayIsland() {
  for (const best of [1,2]) {
    for (const w of [world,1-world]) {
      if (w === 1 && !records["0-4"]) continue;
      const i = worlds[w].stages.findIndex((_,i) => records[id(i,w)] === best);
      if (i !== -1) return {w,i,best};
    }
  }
}
function openCollection() {
  const total = starCount(), collection = $("#collection");
  if (collection.open) return;
  $("#starGoal").textContent = "合計 ★"+total+"　／　"+nextPrize(total);
  const cards = $("#showcase");
  cards.replaceChildren();
  for (const prize of prizes) {
    const got = total >= prize.stars;
    const card = document.createElement("div");
    card.className = got ? "available" : "sealed";
    card.innerHTML = '<canvas width="420" height="254" aria-hidden="true"></canvas>'+
      '<strong>★ '+prize.stars+'</strong><b>'+prize.name+'</b><span>'+
      (got ? 'Lv.'+prize.level+' から発動' : icon("lock")+' あと★'+(prize.stars-total))+'</span>';
    if (prize.watch) card.classList.add("companion");
    if (got && prize.watch) {
      const watch = document.createElement("button");
      watch.id = prize.effect+"Watch";
      watch.setAttribute("aria-haspopup","dialog");
      watch.setAttribute("aria-label",prize.name+"を見る");
      watch.textContent = "▶ 見る";
      watch.onclick = () => {
        if (!collection.open || !cards.contains(watch) || starCount() < prize.stars) return;
        if ($("#cinema[open],.skyStill[open]")) return;
        watch.focus({preventScroll:true});
        if (!skyShow[prize.watch]?.()) $("#"+prize.effect+"Still").showModal();
      };
      card.querySelector("span").replaceChildren("Lv."+prize.level,watch);
    }
    cards.append(card);
  }
  const button = $("#challenge"), replay = replayIsland();
  button.hidden = finish.open || !replay;
  if (replay) {
    const {w,i,best} = replay;
    button.textContent = worlds[w].stages[i].name+"で ★"+(best+1)+" をねらう ≫";
    button.onclick = () => {
      collection.close();
      world = w;
      save();
      showMap(i);
      pickMode();
    };
  }
  collection.showModal();
  previewPrizes(total);
}
$("#prizes").onclick = $("#prizeResult").onclick = event => {
  event.currentTarget.focus({preventScroll:true});
  openCollection();
};
$$(".skyStill").forEach(dialog => {
  dialog.onclose = () => {
    if ($("#collection").open) previewPrizes(starCount());
  };
});
function choose(i) {
  selected = i;
  const s = stage();
  $$(".island").forEach((button,n) => button.setAttribute("aria-pressed", n === i));
  $("#stageNo").textContent = "WORLD 0"+(world+1)+"   /   STAGE 0"+(i+1);
  $("#name").textContent = s.name;
  $("#best").textContent = unlocked(i) ? stars(records[id()] || 0) : "";
  $("#desc").textContent = s.intro;
  const start = $("#start");
  const text = attempts().has(id()) ? "つづきから" : won(i) ? "再挑戦" : "挑戦する";
  start.innerHTML = text + icon("go");
}
function showMap(i, opened = []) {
  updatePrizes();
  for (const extra of extras) {
    extra.button.querySelector("small").textContent = stars(records[extra.id] || 0);
  }
  $("#nickname").textContent = profiles[current].name;
  $("#player").setAttribute("aria-label","プレイヤー切り替え　"+profiles[current].name);
  if (round) { pauseClock(); renderMotion("A"); skyShow.stop(); }
  $("#starscape").hidden = true;
  $("#strikes").replaceChildren();
  $("#repeatCue").hidden = true;
  delete document.body.dataset.lv;
  round = null;
  clearTimeout(hintTimer);
  document.body.className = "";
  $("#flight").classList.remove("hit");
  $("#world").hidden = $("#brand").hidden = shareGame.hidden = false;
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
  $("#fog").replaceChildren();
  worlds[world].stages.forEach((s,n) => {
    const button = document.createElement("button");
    button.className = "island";
    button.style.cssText = 'left:'+s.x+'%;top:'+s.y+'%;--mark:'+marks(n);
    button.onclick = () => {
      if (n === selected) pickMode();
      else choose(n);
    };
    const locked = !unlocked(n);
    button.disabled = locked;
    if (locked) {
      const shadow = document.createElement("i");
      shadow.style.cssText = "left:"+s.x+"%;top:"+(s.y-6)+"%";
      $("#fog").append(shadow);
    }
    button.classList.toggle("locked", locked);
    button.classList.toggle("opened",opened.includes(n));
    button.classList.toggle("cleared", won(n));
    const status = locked ? "未開放" : won(n) ? "星"+records[id(n)]+"個" : "挑戦可能";
    button.setAttribute("aria-label", s.name + " " + status);
    button.innerHTML = '<span class="seal">' + icon(locked ? "lock" : won(n) ? "tick" : s.symbol)
      + '</span><span class="label">' + s.name + '</span>'
      + (won(n) ? '<span class="mapStars">'+stars(records[id(n)])+'</span>' : "");
    if (!locked) {
      button.insertAdjacentHTML("afterbegin",'<i class="beacon"></i>');
      if (!won(n)) button.insertAdjacentHTML("beforeend",'<span class="ready">▶ 挑戦できる</span>');
    }
    $("#islands").append(button);
    if (opened.includes(n)) breakLock(button,opened.indexOf(n));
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
function pickMode(extra = null) {
  const s = extra || stage(), n = lengthOf(s);
  const key = extra?.id || id(), goalIndex = records[key] || 0;
  $("#mission").textContent = s.name+"　/　最高 "+stars(goalIndex);
  $("#missionTip").textContent = extra ? extra.tip : "★ 1つで次へ進めるよ。最高の星は残るよ。";
  const resume = $("#continue"), previous = attempts().get(key);
  resume.hidden = !previous;
  if (previous) {
    resume.textContent = "▶ つづきから　"+modes[previous.hint].title+"　"+previous.count+" / "+n;
    resume.onclick = () => { difficulty.close(); startStage(false,previous.hint,true,extra); };
  }
  $("#modes").replaceChildren();
  Object.entries(modes).forEach(([mode,m],i) => {
    const b = document.createElement("button");
    b.innerHTML = '<strong>'+stars(i+1)+'</strong><span><b>'+m.title+'</b>'+m.goal(n)+'</span>'+icon("go");
    b.classList.toggle("recommended",goalIndex === i);
    b.onclick = () => { difficulty.close(); startStage(false,mode,false,extra); };
    $("#modes").append(b);
  });
  $("#difficultyTitle").textContent = previous ? "つづきから？　やり直す？" : "どの星をねらう？";
  difficulty.showModal();
  (previous ? resume : $("#modes .recommended") || $("#modes button")).focus();
}
$("#start").onclick = () => pickMode();
for (const extra of extras) extra.button.onclick = () => pickMode(extra);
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
const keys = buildSanwa(keyboard);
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
  if (!round || round.lv < 3 || finish.open || guide.open || document.hidden ||
      sound.getAttribute("aria-pressed") !== "true") return;
  const melody = world ? [330,494,587,659,784,587,494,370] : [392,494,587,784,740,587,440,494];
  let beat = 0;
  musicTimer = setInterval(() => {
    play([melody[beat%8]], .032, .44, "triangle");
    if (round.lv >= 4 && beat%2 === 0) play([melody[beat%8]/4], .05, .53);
    if (round.lv === 5 && beat%2 === 1) play([melody[beat%8]*1.5,melody[beat%8]*2],.018,.22);
    beat++;
  }, round.lv === 5 ? 230 : 310);
}
function jump(el) {
  el.classList.remove("hit");
  void el.offsetWidth;
  el.classList.add("hit");
}

function lengthOf(s) {
  if (s.steps) return s.steps.join("").length;
  if (s === lab) return 20;
  return s.keys.length < 8 ? 24 : s.keys.length === 8 ? 32 : 30;
}
function questions(s) {
  if (s.steps) return [...s.steps.join("")];
  // 最初は規則的に。2周目以降も各キーの出題数をそろえ、同じキーは2回まで。
  if (s === lab) return [...s.keys, ...Array.from(s.keys).reverse()];
  if (s.keys.length === 2) {
    const patterns = ["010110010101","100110100101","011001011010","100100110101"];
    const first = won(selected) ? Math.floor(Math.random()*patterns.length) : 0;
    return [...(patterns[first]+patterns[(first+1)%patterns.length])].map(i => s.keys[i]);
  }
  const sequence = s.keys === "RUTY" ? [..."RURUTYTY"] : [...s.keys];
  while (sequence.length < lengthOf(s)) {
    const shuffled = [...s.keys];
    for (let i = shuffled.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [shuffled[i],shuffled[j]] = [shuffled[j],shuffled[i]];
    }
    sequence.push(...shuffled);
  }
  return sequence;
}

let hintTimer;
function resetStrike() {
  const target = $("#target");
  target.classList.remove("hit");
  delete target.dataset.strike;
  target.dataset.power = "0";
}
function pauseClock(nextQuestion = false) {
  clearTimeout(hintTimer);
  if (!nextQuestion) {
    clearInterval(musicTimer);
    resetStrike();
  }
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

function startStage(trial = false, mode = "always", resume = false, extra = null) {
  if (!trial && !extra && !unlocked(selected)) return;
  $("#flight").classList.remove("hit");
  const s = trial ? lab : extra || stage(), key = extra?.id || id();
  $("#timing").hidden = !trial;
  $("#mode").hidden = trial;
  $("#mode").textContent = modes[mode].title;
  round = (resume && attempts().get(key)) || {
    trial, extra, stars:starCount(), sequence:questions(s), count:0, unaided:0, mistakes:0, time:0,
    since:null, questionStart:0, shown:false, missed:false, hint:mode,
  };
  if (!trial) attempts().set(key,round);
  resetStrike();
  hint.value = round.hint;
  $("#world").hidden = $("#brand").hidden = shareGame.hidden = true;
  $("#run").hidden = $("#back").hidden = false;
  document.body.classList.add("playing");
  $("#scenery").style.backgroundPosition = extra ? "center" : s.x+"% "+s.y+"%";
  $("#level").textContent = trial ? "TRAINING" : extra ? "EXTRA" : "WORLD 0"+(world+1)+" / 0"+(selected+1);
  $("#location").textContent = s.name;
  $("#progress").setAttribute("aria-valuemax",round.sequence.length);
  $("#max").textContent = "/ "+round.sequence.length;
  round.lv = null;
  updateMeter();
  drawTarget();
  resumeClock();
  play([330,494,659]);
}

function drawTarget() {
  const { sequence, count, extra } = round;
  const target = $("#target"), pair = !!extra?.pair;
  // 最終打鍵でも最後の組を残し、すべて正解済みとして描く。
  const index = Math.min(count,sequence.length-1);
  const start = pair ? index - index%2 : index;
  target.classList.toggle("pair",pair);
  target.replaceChildren();
  for (let i=start; i<start+(pair ? 2 : 1); i++) {
    const glyph = document.createElement("span");
    glyph.className = "glyph "+(i<count ? "done" : i===count ? "current" : "upcoming");
    glyph.textContent = sequence[i].toLowerCase();
    if (i!==count) glyph.setAttribute("aria-hidden","true");
    target.append(glyph);
  }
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
  document.body.classList.toggle("hologram",style === "D");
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
    key !== from ? from+" から "+(lowerOrigin[key] ? "下段の " : "")+key+" を打ち、"+from+" へ戻そう" :
    lowerOrigin[round.sequence[round.count-1]] === key ? $("#finger").textContent+"を "+key+" に戻して打とう" :
    round.extra?.pair && !round.count ? "左から1文字ずつ打とう" :
    round.count === 0 ? "左の人さし指は F、右は J。ほかの指も横に並べよう" :
    round.missed ? $("#finger").textContent+"で "+key+" を押そう" :
    round.count === round.sequence.length-1 ? "ラスト 1 文字！" : "指は元の位置に置いたまま打とう";
  const again = round.sequence[round.count-1] === key;
  const cue = $("#repeatCue");
  cue.hidden = !again || !visible;
  if (again) {
    $("#message").textContent = (round.missed ? "" : "正解！ ")+"続けてもう1回 "+key+" を打とう";
    if (visible) placeOnKey(cue,keys.get(key));
  }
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
  hint.blur();
  drawHint();
};

function updateMeter() {
  const { count,sequence } = round;
  $("#count").textContent = count;
  $("#progress").setAttribute("aria-valuenow",count);
  // 最後の正解よりも早く上限に到達し、Lv.5 のまま打てる時間を確保する。
  const thresholds = [0,3,7,12,17];
  const level = thresholds.filter(n => count >= n).length;
  const full = level === thresholds.length;
  const max = full ? 1 : thresholds[level]-thresholds[level-1];
  const value = full ? 1 : count-thresholds[level-1];
  document.body.dataset.lv = level;
  $("#lv").textContent = "Lv."+level + (full ? " MAX" : "");
  $("#gauge").setAttribute("aria-valuemax",max);
  $("#gauge").setAttribute("aria-valuenow",value);
  $("#gauge i").style.width = (value/max*100)+"%";
  if (level !== round.lv) {
    if (round.lv) {
      jump($("#drive"));
      if (!full && !reduced.matches) $("#gauge i").animate(
        [{width:"100%"},{width:"100%",offset:.65},{width:"0%"}],{duration:180});
    }
    for (const prize of prizes) {
      document.body.classList.toggle(prize.effect,round.stars >= prize.stars && level >= prize.level);
    }
    round.lv = level;
    const use3d = skyShow.start(level);
    const flight = $("#flight");
    if (level === 4 && !use3d && document.body.classList.contains("dragon")) jump(flight);
    else flight.classList.remove("hit");
    setSky(level,use3d);
  }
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
  if (r.hint === "none" && n/(n+r.mistakes) >= .9 && r.time/n <= 2000) return 3;
  return r.unaided / n >= .6 ? 2 : 1;
}
let opened = [];
const cutin = $("#unlockCutin"), panel = $("#resultPanel");
let ignoreTapUntil = 0;
function setUnlock(prize) {
  cutin.hidden = !prize;
  panel.hidden = !!prize;
  finish.classList.toggle("cutin",!!prize);
  finish.setAttribute("aria-labelledby",prize ? "unlockLabel unlockName" : "resultTitle");
  if (prize) {
    cutin.dataset.effect = prize.effect;
    $("#unlockArt").src = prize.art;
    $("#unlockLabel").textContent = "新規解放　条件 ★"+prize.stars;
    $("#unlockName").textContent = prize.name;
    const action = !prize.watch ? "発動" : prize.effect === "dragon" ? "登場" : "合流";
    $("#unlockLevel").textContent = "次の練習から Lv."+prize.level+" で"+action;
  } else {
    delete cutin.dataset.effect;
    $("#unlockArt").removeAttribute("src");
    $("#unlockLabel").textContent = $("#unlockName").textContent = $("#unlockLevel").textContent = "";
  }
}
function focusResult() {
  const action = round.advance ? $("#routes button") || $("#return") : $("#again");
  const button = cutin.hidden ? action : cutin;
  button.focus({preventScroll:true});
  // 低い画面で Enter の対象が隠れた場合だけ、必要な分だけスクロールする。
  if (cutin.hidden) button.scrollIntoView({block:"nearest",inline:"nearest"});
}
function revealResult() {
  if (!finish.open || cutin.hidden) return;
  setUnlock(null);
  focusResult();
}
// 背景も含め、解放画面のどこをタップしても結果へ。連続タップだけを短時間遮る。
finish.addEventListener("click", event => {
  const pointer = event.detail || event.pointerType;
  if (!cutin.hidden) {
    revealResult();
  } else {
    if (!pointer || performance.now() >= ignoreTapUntil) return;
    focusResult();
  }
  if (pointer) ignoreTapUntil = performance.now()+350;
  event.preventDefault();
  event.stopPropagation();
},true);
finish.onclose = () => {
  if (!finish.open && !cutin.hidden) setUnlock(null);
};

function complete() {
  if (round.finished) return;
  round.finished = true;
  document.body.classList.remove("dragon","whale","crown");
  $("#flight").classList.remove("hit");
  skyShow.stop();
  clearInterval(musicTimer);
  const { trial,extra,sequence,unaided,mistakes,time,hint:mode } = round;
  const s = trial ? lab : extra || stage(), n = sequence.length;
  const key = extra?.id || id(), score = rating(round);
  const island = !trial && !extra;
  round.advance = island && !won(selected);
  const before = starCount(), previous = records[key] || 0;
  const locked = worlds[world].stages.map((_,i) => !unlocked(i));
  if (!trial) {
    attempts().delete(key);
    records[key] = Math.max(score,previous);
    save();
    updatePrizes();
  }
  // 1回の増分は最大3、解放条件の間隔は3以上なので同時に越えるのは1つまで。
  const total = starCount(), gain = total-before;
  const prize = prizes.find(p => before < p.stars && p.stars <= total);
  const prizeButton = $("#prizeResult");
  prizeButton.classList.toggle("discovered",!!prize);
  prizeButton.hidden = $("#resultChange").hidden = trial;
  const notice = prize ? prize.name+" 解放！" : nextPrize(total,"解放済みの演出を見る");
  prizeButton.innerHTML = trial ? "" : '<b>合計 ★'+total+'（+'+gain+'）</b><span>'+notice+'</span>'+icon("go");
  opened = [1,2,3,4].filter(i => locked[i] && unlocked(i));
  const best = records[key];
  $("#rank").textContent = trial ? "ガイド体験" : "今回の成績";
  $("#resultTitle").textContent = trial ? "指ガイドの比較" : s.name;
  $("#earned").hidden = $("#resultBest").hidden = trial;
  $("#earned").textContent = trial ? "" : stars(score);
  $("#earned").setAttribute("aria-label",trial ? "" : "今回の星 "+score+"個");
  $("#resultBest").textContent = trial ? "" : "自己ベスト ★"+best;
  const detail = mode === "none" ? "正確さ "+Math.floor(100*n/(n+mistakes))+"%　平均 "+(Math.ceil(time/n/10)/100).toFixed(2)+"秒" :
    mode === "delay" ? "ヒント前に一発正解 "+unaided+" / "+n+" 文字" : n+" 文字　ミス "+mistakes+" 回";
  $("#record").textContent = trial ? "体験の成績は記録されません" : modes[mode].title+"　"+detail;
  const routes = $("#routes");
  routes.replaceChildren();
  const remaining = branches.filter(i => !won(i));
  const nextWorld = island && !world && !remaining.length && won(4);
  const choices = !island ? [] : remaining.length ? remaining : !won(4) ? [4] : nextWorld ? [0] : [];
  const changes = [];
  if (previous && gain) changes.push("自己ベスト更新");
  if (round.advance && s.reward) changes.push(s.reward+"の紋章を獲得");
  if (opened.length) changes.push(opened.map(i=>worlds[world].stages[i].name).join("・")+"への道が開いた");
  if (round.advance && selected === 4) changes.push(nextWorld ? "新しい世界「浮遊遺跡」を解放" : "2つの世界をクリア");
  $("#summary").textContent = changes.join("　");
  $("#summary").hidden = !changes.length;
  $("#goal").textContent = trial ? "数字キー 1〜4 でガイドを切り替え" :
    best === 1 ? "★2 ハード　"+modes.delay.goal(n) :
    best === 2 ? "★3 マスター　"+modes.none.goal(n) :
    choices.length ? "次のステージへ進むか、もう一度練習" : "もう一度練習するか、マップへ";
  for (const i of choices) {
    const b = document.createElement("button");
    const destination = worlds[nextWorld ? 1 : world].stages[i];
    b.className = "primary";
    b.innerHTML = destination.name + icon("go");
    b.onclick = () => {
      finish.close();
      if (nextWorld) { world = 1; save(); }
      const unlocks = nextWorld ? (round.advance && selected === 4 ? [0] : []) : opened;
      travelTo(i,unlocks,nextWorld);
    };
    routes.append(b);
  }
  $("#again").textContent = trial || best === 3 ? "もう1回" : "★"+(best+1)+" に再挑戦";
  $("#return").textContent = round.advance && nextWorld ? "世界地図" : "マップへ";
  $("#message").textContent = "CLEAR";
  renderMotion("A");
  ignoreTapUntil = 0;
  setUnlock(prize);
  finish.showModal();
  focusResult();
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
  if (!round.shown && !round.missed && (round.hint === "none" || round.time-round.questionStart < 2000)) round.unaided++;
  strikeKey(keys.get(key),round.lv);
  skyShow.pulse();
  // 次の組に進む前に、実際に打った側を記録する。
  const strike = round.extra?.pair ? round.count%2 : 0;
  round.count++;
  round.missed = round.shown = false;
  round.questionStart = round.time;
  const previous = round.lv;
  updateMeter();
  drawTarget();
  const target = $("#target");
  target.dataset.strike = strike;
  target.dataset.power = round.lv;
  jump(target);
  if (round.count === round.sequence.length) {
    $("#repeatCue").hidden = true;
    return complete();
  }
  if (round.lv !== previous) updateMusic();
  resumeClock(true);
  if (round.lv >= 3) burst(round.lv*3);
  const note = [392,440,494,523,587,659,784,880][home.indexOf(origin[key] || key)];
  play(round.lv > previous ? [note,784,988,1175] : round.lv >= 3 ? [note,880] : [note]);
}

window.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  if (finish.open && ["Enter","Escape"," "].includes(event.key)) {
    if (event.repeat || !cutin.hidden) {
      event.preventDefault();
      if (!event.repeat) revealResult();
      return;
    }
  }
  if (!$("#skipTrip").hidden) {
    event.preventDefault();
    if (!event.repeat && ["Escape","Enter"," "].includes(event.key)) $("#skipTrip").click();
    return;
  }
  if ($("dialog[open]") || event.target === hint) return;
  if (event.repeat) {
    if (["Space","Enter"].includes(event.code)) event.preventDefault();
    return;
  }
  const key = event.code === "Semicolon" ? ";" :
    /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.key?.toUpperCase();
  if (!round) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      let i = selected;
      do { i = (i + (event.key==="ArrowLeft" ? 4 : 1))%5; } while (!unlocked(i));
      choose(i);
      $$(".island")[selected].focus();
    } else if (event.key === "Enter" && !event.target.closest("button")) {
      event.preventDefault();
      pickMode();
    } else if (key === "F" && !world && !selected && !won(0) && !attempts().has(id())) {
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
  if (/^[1234]$/.test(key)) return changeStyle("ABCD"[Number(key)-1]);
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
  const atlasNext = round.advance && world === 0 && won(4);
  const discovered = selected === 4 && !records["1-0"];
  showMap(round.advance ? nextStage() : selected,opened);
  if (atlasNext) openAtlas(discovered);
}
$("#return").onclick = returnToMap;
finish.oncancel = event => {
  event.preventDefault();
  if (!cutin.hidden) revealResult();
  else returnToMap();
};
$("#again").onclick = () => {
  const {trial,extra} = round;
  finish.close();
  if (trial) startStage(true);
  else { showMap(selected); pickMode(extra); }
};
showMap(nextStage());
