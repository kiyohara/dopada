"use strict";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const guide = $("#guide"), finish = $("#finish"), sound = $("#sound");
const shareGame = $("#shareGame"), shareDialog = $("#shareDialog");
const icon = id => '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#' + id + '"/></svg>';

// id は保存済みの記録と地図が共有する。島を移動しても変更・再利用しない。
const sky = [
  { id:"0-0", name: "はじまりの島", keys: "FJ", intro: "人さし指で f と j の突起を探す。", symbol: "summit" },
  { id:"0-1", name: "風の森", keys: "DK", intro: "中指で d と k を打つ。", symbol: "wind" },
  { id:"0-2", name: "紅蓮の塔", keys: "SL", intro: "薬指で s と l を打つ。", symbol: "flame" },
  { id:"0-3", name: "氷晶の峰", keys: "A;", intro: "小指で a と ; を打つ。", symbol: "ice" },
  { id:"0-4", name:"天空城", symbol:"crown", intro:"人さし指で g と h へ。中段10キーの総合練習。",
    steps:["GF","HJ","GF","HJ"], solo:"DKSLA;GHFJAHLSG;JDKFDLKS" },
];
const ruins = [
  { id:"1-0", name:"時空の門", symbol:"summit", intro:"人さし指で r・u・t・y と f・j を往復",
    steps:["RF","UJ","TF","YJ","RF","UJ","TF","YJ"], solo:"RUTYRYUT" },
  { id:"1-1", name:"水の庭園", symbol:"wind", intro:"中指で e・i から d・k に戻って打つ。",
    steps:["ED","IK","ED","IK","ED","IK","ED","IK"], solo:"EIIEIEEI" },
  { id:"1-2", name:"紫水晶の神殿", symbol:"gem", intro:"薬指で w・o から s・l に戻って打つ。",
    steps:["WS","OL","WS","OL","WS","OL","WS","OL"], solo:"WOOWOWWO" },
  { id:"1-3", name:"時計の塔", symbol:"ice", intro:"小指で q・p から a・; に戻って打つ。",
    steps:["QA","P;","QA","P;","QA","P;","QA","P;"], solo:"QPPQPQQP" },
  { id:"1-4", name:"星の観測所", keys:"RUEIWOQPTY", intro:"上段の10キーを1文字ずつ。30打で夜空に星が戻ります。", symbol:"crown" },
];

const home = "ASDFJKL;";
const lowerOrigin = { Z:"A", X:"S", C:"D", V:"F", B:"F", N:"J", M:"J" };
const centerOrigin = { G:"F", H:"J" };
const digitOrigin = {1:"A",2:"S",3:"D",4:"F",5:"F",6:"J",7:"J",8:"K",9:"L",0:";"};
const origin = { ...digitOrigin, ...centerOrigin, Q:"A", W:"S", E:"D", R:"F", T:"F", Y:"J", U:"J", I:"K", O:"L", P:";", ...lowerOrigin };
const fingers = ["小指", "薬指", "中指", "人さし指"];
// 星の航路へ移した島も、以前の記録と同じIDを使う。
const bridgeId = "extra-twin-bridge";
const romaji = createRomaji();
const orbit = [
  { id:"extra-lower", example:"vf　mj　bf　nj", name:"星風の駅", practice:"下段4キー", symbol:"wind",
    steps:["VF","MJ","BF","NJ","VF","MJ","BF","NJ"], solo:"VMBNNVBM" },
  { id:"extra-lower-all", example:"cd　xs　za　vf　mj　bf　nj", name:"七星の階段", practice:"下段7キー", symbol:"summit",
    steps:["CD","XS","ZA","VF","MJ","BF","NJ"], solo:"ZXCVBNMMCNXVZB" },
  { id:"extra-pair", example:"fj　dk　ki　so　te", name:"月影の灯台", practice:"中段・上段の2文字", symbol:"gem",
    tip:"中段と上段を行き来しながら、左から1文字ずつ入力します。ミスした文字だけ打ち直せます。",
    steps:["FJ","DK","KI","SO","TE","FF","RU","SL","HI","WE","JA","GG"] },
  { id:"extra-lower-pair", example:"vm　ne　mo　na　ku", name:"流星の滝", practice:"下段も使う2文字", symbol:"flame",
    tip:"下段からほかの段へ。同じ文字が続いたら、指をいったん離してもう一度打ちます。",
    steps:["VM","NE","MO","NA","KU","VV","ZA","BI","XE","CO","NY","MJ"] },
  { id:bridgeId, example:"gf　hj　gh　ru　ne　za", name:"双子星の橋", symbol:"crown",
    tip:"左右の人さし指で g と h を打つ。後半は上・中・下の3段で総仕上げ。",
    steps:["GF","HJ","FG","JH","GH","HG","RU","IK","SO","NE","VM","ZA"] },
  romaji.lessons[16], romaji.lessons[17], romaji.lessons[18], romaji.lessons[19], romaji.lessons[20],
];
const worlds = [
  { name:"天空の試練", stages:sky, colors:["#75ffe9","#62ffc9","#ff9169","#87daff","#ffde65"] },
  { name:"浮遊遺跡", stages:ruins, colors:["#75ffe9","#68cbff","#dc9cff","#ffac50","#ffde65"] },
  { name:"星の航路", stages:orbit, linear:true, colors:["#75ffe9","#ffca54","#9dccff","#ff9169","#ffde65","#59efff","#d3a0ff","#9bffd0","#ffe097","#9af5ff"] },
];
const chapters = Object.values(romaji.lessons).filter(s => s.romaji==="phrase");
const amber = [
  {id:"amber-31", number:31, name:"双星の発射台", practice:"中央の数字", example:"56　47",
    tip:"4・5 は左、6・7 は右の人さし指で打ちます。打ったら左は f、右は j に戻します。",
    groups:["56","65","47","74","4567","7654","5467","6754"]},
  {id:"amber-32", number:32, name:"両翼の回廊", practice:"左右の数字", example:"12　90　38",
    tip:"両手の小指・薬指・中指で、数字段の両端へ。0 は右の小指。",
    groups:["12","90","38","83","1209","0932","1289","3081"]},
  {id:"amber-33", number:33, name:"光の数列", practice:"数字段の往復", example:"12345　09876",
    tip:"数字の列を左右に移動します。下線の数字を打つたびに、指を元の位置に戻します。",
    groups:["12345","67890","09876","54321","2468","1357"]},
  {id:"amber-34", number:34, name:"銀河の通信局", practice:"英字と数字", example:"star5　m2n3",
    tip:"英字と数字で通信文を打ちます。スペースや Enter は不要です。",
    groups:["a1","j7","f4","k8","star5","nova6","m2n3","sky90"]},
];
for (const [index,name] of ["銀河の庭","星雲の彼方","琥珀の機関星","双光の星域","符号の星雲"].entries()) {
  const stages = index===4 ? symbolStages : index===3 ? twinStages : index===2 ? amber : chapters.slice(index*5,index*5+5);
  if (!stages.length) continue;
  const button = $('[data-region="2"]').cloneNode(true);
  button.dataset.region = worlds.length;
  button.querySelector("small").textContent = "WORLD 0"+(worlds.length+1);
  $("#regions").append(button);
  const colors=stages===symbolStages ? ["#95eeff","#ffafd8","#ffce89","#8aeadd","#adc2ff","#ffe793"] :
    stages===twinStages ? ["#80fbfc","#d09cff","#77deff","#ffbce8","#ffe87d","#94ffef"] :
    stages===amber ? ["#ffdc65","#ffac63","#78fff4","#ffe396"] : worlds[2].colors.slice(index*5,index*5+5);
  worlds.push({name,stages,linear:true,colors});
}
const islandCount = worlds.reduce((n,w) => n+w.stages.length,0);
const maxStars = islandCount*3;
const atlas = $("#atlas");
const hint = $("#hint");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const saveKey = "dopada.profiles.v4";
const difficulty = $("#difficulty"), players = $("#players");
// 解放は各ステージの自己ベストだけで決まる。古いセーブにもそのまま適用できる。
const prizes = [
  { level:2, name:"虹色キーボード", effect:"rainbow", art:"assets/unlock-rainbow.svg" },
  { level:4, name:"ミラーボール", effect:"disco", art:"assets/unlock-disco.svg" },
  // 仲間の art はタイトル・選択・解放と再演・静止代替で共用。動く一覧・練習・ショー本体は3D。
  { name:"天空の飛龍", effect:"dragon", art:"assets/dragon.svg", watch:"watchDragon" },
  { level:5, name:"星空の大花火", effect:"fireworks", art:"assets/unlock-fireworks.svg" },
  { name:"天空のクジラ", effect:"whale", art:"assets/whale.svg", watch:"watchWhale" },
  { name:"天冠の飛龍", effect:"crown", art:"assets/dragon-crown.svg", watch:"watchCrown" },
  { name:"蒼穹のマンタ", effect:"manta", art:"assets/manta-azure.svg", watch:"watchManta" },
  { name:"天輪の獅子", effect:"lion", art:"assets/lion-i.svg", watch:"watchLion" },
].map(p => ({ ...p, stars:p.effect === "crown" ? itemSteps.dragon[1] : itemSteps[p.effect][0] }));
const evolvedForm = {
  lion:{art:"assets/lion-ii.svg"},
  whale:{name:"星海のクジラ",art:"assets/whale-crown.svg"},
  manta:{name:"星環のマンタ",art:"assets/manta.svg"},
};
const finalForm = {
  lion:{art:"assets/lion-iii.svg"},
  crown:{name:"日輪の飛龍",art:"assets/dragon-iii.svg"},
  whale:{name:"極光のクジラ",art:"assets/whale-iii.svg"},
  manta:{name:"天球のマンタ",art:"assets/manta-iii.svg"},
};
const fourthForm = {
  lion:{art:"assets/lion-iv.svg"},
  crown:{name:"星核の飛龍",art:"assets/dragon-iv.svg"},
  whale:{name:"銀河のクジラ",art:"assets/whale-iv.svg"},
  manta:{name:"双極のマンタ",art:"assets/manta-iv.svg"},
};
const kiiboNames=["キーボ","翼のキーボ","ガラスのキーボ","星冠のキーボ"];
function companionRank(effect,total) {
  return itemLevel(effect==="crown" ? "dragon" : effect,total);
}
const lionPowers=["","登場","発光装甲","光の航跡","日食咆哮"];
function companionForm(p,rank) {
  if (p.special) {
    const art={ensemble:rank===2?"assets/ensemble-2.svg":"assets/ensemble-1.svg",
      nova:"assets/nova.svg",diadem:"assets/diadem.svg",aurora:"assets/aurora.svg"};
    return {...p,art:art[p.effect]};
  }
  if (p.effect==="kiibo" && rank>1) return {...p,name:kiiboNames[rank-1],stars:itemSteps.kiibo[rank-1],rank};
  if (p.effect==="dragon" && rank>=2) p=prizes.find(item=>item.effect==="crown");
  const form = rank===4 ? fourthForm[p.effect] : rank===3 ? finalForm[p.effect] : rank===2 ? evolvedForm[p.effect] : null;
  if (!form) return p;
  const steps=itemSteps[p.effect==="crown" ? "dragon" : p.effect];
  return {...p,...form,stars:steps[rank-1],rank};
}
const dragonPrize = prizes.find(p => p.effect === "dragon");
const specials = [
  {effect:"ensemble",name:"星空の共演"},
  {effect:"nova",name:"星雲の大花火"},
  {effect:"diadem",name:"キーボの特別な冠"},
  {effect:"aurora",name:"極光の星空"},
].map(p=>({...p,special:true}));
// 一覧と図鑑の成長段階は同じ種類から作る。飛龍の進化前後は一枠。
const collectionItems = [
  {effect:"kiibo",name:"キーボ"},
  {effect:"confetti",name:"紙吹雪"},
  {effect:"sticks",name:"サイリウム"},
  {effect:"pulse",name:"鍵盤の波紋"},
  ...prizes.filter(p=>p.effect!=="crown"),
  ...specials,
];
const milestones = collectionItems.flatMap(p =>
  itemSteps[p.effect].map((stars,i) => ({...companionForm(p,i+1),stars,rank:i+1}))
).sort((a,b) => a.stars-b.stars);
function earnedRank(p,total) {
  return companionRank(p.effect,total)>=(p.rank || (p.effect==="crown" ? 2 : 1));
}
function newRewards(before,total) {
  return milestones.filter(p=>before<p.stars && p.stars<=total && !earnedRank(p,before));
}
const starCount = (scores = records) => Object.values(scores).reduce((a,b)=>a+b,0);
const modes = {
  always: { title:"ノーマル" },
  delay: { title:"ハード" },
  none: { title:"マスター" },
};
const modeList=Object.values(modes);
function levelName(level) {
  if (!level) return "未クリア";
  const badge=document.createElement("span");
  badge.className="levelName";
  badge.dataset.rank=level;
  badge.textContent=modeList[level-1].title;
  return badge;
}
// 説明文専用。プレイヤー名・お題・保存内容は走査しない。
function levelParts(text) {
  return text.split(/(ノーマル|ハード|マスター)/).map(part=>{
    const index=modeList.findIndex(m=>m.title===part);
    return index<0 ? part : levelName(index+1);
  });
}
// ODの説明専用。仲間や練習のLv.、プレイヤー名などには適用しない。
function odLabel(text) {
  const label=document.createElement("span"), mark=document.createElement("span");
  label.className="odLabel";
  mark.className="odMark";
  mark.setAttribute("aria-hidden","true");
  label.append(mark,text);
  if (text.startsWith("OD")) {
    label.setAttribute("role","img");
    label.setAttribute("aria-label",text.replace("OD","オーバードライブ"));
  }
  return label;
}
function odParts(text) {
  return text.split(/(オーバードライブ|OD Lv\.\d+|OD|Lv\.\d+)/).map((s,i)=>i%2 ? odLabel(s) : s);
}
// 島の固定教材だけを対象に、例の空きと実際に打つ空白（␣）を分ける。
function islandKeys(keys) {
  const group=document.createElement("span");
  group.className="islandKeys";
  for (const key of keys) {
    const cap=document.createElement("kbd");
    cap.textContent=key;
    if (key==="␣") cap.setAttribute("aria-label","半角スペース");
    group.append(cap);
  }
  return group;
}
function wrapUnit(...parts) {
  const unit=document.createElement("span");
  unit.className="wrapUnit";
  unit.append(...parts);
  return unit;
}
function islandParts(text) {
  // 案内中のキー名・運指・綴りだけ。別綴りの区切り「 / 」や助数詞付きの数は本文。
  const pattern=/(Caps Lock|Shift|Enter|スペース(?=を|や)|[a-z]+|\d+(?=[ ・、])|[;!?+=@:\-␣]|\/(?=）))/u;
  return text.split(pattern).flatMap((part,i)=>{
    if (!(i%2)) return levelParts(part);
    return islandKeys(["Shift","Caps Lock","Enter","スペース"].includes(part) ? [part] : part);
  });
}
// 地図・レベル選択・成績で同じ島の練習内容を使う。
function islandTopic(s,i,w) {
  if (!worlds[w].linear && branches.includes(i)) {
    const letters=s.keys || [...new Set(s.steps.map(pair=>pair[0]))].join("");
    const finger=["","中指","薬指","小指"][i];
    return finger+"　"+[...letters.toLowerCase()].join("　");
  }
  return ({"0-0":"人さし指の練習　f　j","0-4":"中段10キー　g　h","1-0":"上段4キー　r　u　t　y","1-4":"上段10キー",
    "extra-lower":"下段4キー　v　m　b　n","extra-lower-all":"下段7キー　z　x　c",
    "extra-twin-bridge":"3段の総復習"})[s.id] || s.practice || s.example || s.keys.toLowerCase();
}

function exampleParts(text) {
  return text.split(/(\s+)/u).map(part=>/^[!-~␣]+$/u.test(part) ? islandKeys(part) : part);
}
function islandDescription(s) {
  if (!s.example) return islandParts(s.intro);
  return [...islandParts(s.practice || "キー例"),"　",...exampleParts(s.example)];
}
// 地図では横並びで比べられる長さに。選択画面では題名にキーがなければ教材から例を添える。
function practiceTopic(s,i,w) {
  if (s.pool) return "かな"+s.pool[0].length+"文字の想起";
  return islandTopic(s,i,w).replaceAll("　"," ");
}
function missionTopic(s) {
  // 最初の島は突起の案内に左右のキーが出る。往復・指別の島は題名にキーがある。
  if (s.id==="0-0") return [islandTopic(s,selected,world).split("　")[0]];
  const parts=islandParts(practiceTopic(s,selected,world));
  if (s.solo || s.keys?.length===2) return parts;
  // 想起では読みだけ。2文字の総合練習には段をまたぐ例も添える。
  const examples=s.example?.split("　");
  const example=s.pool?.[0] || examples?.[0] || s.keys?.slice(0,4).toLowerCase();
  if (example) parts.push("　",...exampleParts(example));
  const mixed={"extra-pair":2,"extra-lower-pair":1,"extra-twin-bridge":3}[s.id];
  if (mixed) parts.push("　",islandKeys(examples[mixed]));
  return parts;
}
let round = null, selected = 0;
function id(i = selected, w = world) { return worlds[w].stages[i].id; }
// 橋より先に島を追加しても、前提は元の14島に固定する。
const bridgeKeys = [
  "0-0","0-1","0-2","0-3","0-4","1-0","1-1","1-2","1-3","1-4",
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair",
];
const bridgeReady = scores => bridgeKeys.every(key => scores[key]);
// 星は数量を描く場所だけで作る。名前・教材・保存データを置換しない。
function starSymbol(empty=false, hidden=false) {
  const mark=document.createElement("span");
  mark.className=empty ? "starSymbol isEmpty" : "starSymbol";
  if (hidden) mark.setAttribute("aria-hidden","true");
  else {
    mark.setAttribute("role","img");
    mark.setAttribute("aria-label","スター");
  }
  return mark;
}
function starValue(n,hidden=false) {
  const value=document.createElement("span");
  value.className="starValue";
  value.append(starSymbol(false,hidden),String(n));
  return value;
}
// 固定の画面テンプレートで使う場合も、値はテキストとして組み立てる。
function starHTML(n) { return starValue(n).outerHTML; }
// 受信専用画面は端末のプロフィールと音設定を読み書きしない。
const receivingReplay=globalThis.location?.hash?.startsWith("#replay=");
function readRaw(key) {
  if (receivingReplay) return null;
  try { return localStorage.getItem(key); } catch { return null; }
}
function parseSave(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}
function read(key) { return parseSave(readRaw(key)); }
const revisedIsland=key=>/^twin-(38|39|40)$/.test(key);
function makePlayer(name, data, old) {
  // 同じIDを使う旧3島の成績だけを読み飛ばす。新しい成績と版は必ず一緒に保存する。
  const revised=data?.course===2;
  const relearn=!revised && Object.keys(data?.records || {}).some(revisedIsland);
  const records = {};
  for (let w=0; w<worlds.length; w++) {
    for (let i=0; i<worlds[w].stages.length; i++) {
      const key = id(i,w);
      if (!revised && revisedIsland(key)) continue;
      const best = data?.records?.[key];
      if ([1,2,3].includes(best)) records[key] = best;
      else if (Array.isArray(old) && old.some(n => Number.isInteger(n) && key==="0-"+n)) records[key] = 1;
    }
  }
  // 旧版で観測所まで進んだプレイヤーも、次の未クリア島から始められる。
  let region = !records["0-4"] || data?.world === 0 ? 0 : records["1-4"] ? 2 : 1;
  if (bridgeReady(records) && orbit.every(s=>records[s.id])) {
    region=worlds.findIndex((w,i)=>i>=3 && w.stages.some(s=>!records[s.id]));
    if (region<0) region=worlds.length-1;
  }
  const firstVisit = bridgeReady(records) && orbit.some(s => !records[s.id]);
  const lastIsland = typeof data?.lastIsland === "string" &&
    (revised || !revisedIsland(data.lastIsland)) ? data.lastIsland : undefined;
  // 次の世界が開いた後も、再挑戦中の島と一致する保存済みの世界を保つ。
  // 買い物や計算室の報酬だけで現在地を書き換えない。
  if (Number.isInteger(data?.world) && data.world>=3 && data.world<region &&
      worlds[data.world].stages.some(s=>s.id===lastIsland)) region=data.world;
  // 自己ベスト（0点を含む）がない旧記録では、検証済みの完走録画から補い、録画の削除後も残す。
  const bossBest=bossRecords(data?.bossBest), replays=battleReplays(data,maxStars);
  const clears=Object.keys(bossGates).filter(key=>!bossBest?.[key] &&
    (replays[battles[key].slot] || (Array.isArray(data?.bossClears) && data.bossClears.includes(key))));
  return { name, records, lastIsland, course:revised || relearn ? 2 : undefined,
    relearn:relearn || data?.relearn===true || undefined,
    replayCall:data?.replayCall && replayLink.callName(data.replayCall) ? data.replayCall : undefined,
    days:window.practiceDays ? practiceDays.profile(data?.days) : data?.days,
    dopa:data?.dopa ? dopa.wallet(data.dopa) : undefined, vowelFirst:data?.vowelFirst===true || undefined,
    newRoute:typeof data?.newRoute==="boolean" ? data.newRoute : undefined,
    bossBest, bossClears:clears.length ? clears : undefined, ...replays, world:firstVisit ? 2 : region, style:"D" };
}
let lastSave = readRaw(saveKey);
const saved = parseSave(lastSave);
let saveConflict = false;
const conflictNotice = "別の画面で記録が変わったため、保存を停止しました。ページを読み直してください。";
const profiles = Array.isArray(saved?.profiles) ? saved.profiles
  .filter(p => typeof p?.name === "string").map(p => makePlayer(p.name,p)) : [];
if (!profiles.length) profiles.push(makePlayer("プレイヤー1",read("dopada.worlds.v3"),read("dopada.sky.v1")));
let current = Number.isInteger(saved?.current) && profiles[saved.current] ? saved.current : 0;
let { records, world } = profiles[current];
// 再生中は視聴者の成長を混ぜない。結果で★が増えたときは最新の取得状況を使う。
// 録画の解放状況だけは収録時に固定。旧版の★120で新しい共演を出さない。
activeLevels=(effect,stars,rank)=>{
  if (!round?.levels || round.stars!==stars || round.finished && !round.playback) return rank;
  return round.levels[effect] ?? (round.playback && round.playback.v<3 ? 0 : rank);
};
// プレイヤーと同じ並びで中断分を持ち、削除時に同じ行を詰める。
const sessions = [];
function attempts() {
  return sessions[current] ??= new Map();
}
function afterRemoval(index) {
  return index===current ? 0 : index<current ? current-1 : current;
}
// 項目の並びや空白だけが違う再保存は競合にしない。プレイヤーの順番は区別する。
function sameSave(raw,previous) {
  if (raw === previous) return true;
  const ordered = text => JSON.stringify(JSON.parse(text),(_,value)=>{
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]]));
  });
  try { return ordered(raw) === ordered(previous); }
  catch { return false; }
}
// 同じ人の解放済みの島への移動だけなら、世界をまたいでも進捗の競合ではない。
// 他の人・記録・所持品等は生データで比較し、正規化で差を落とさない。
function movedLocation(raw) {
  const before = parseSave(lastSave), after = parseSave(raw);
  // 切替・追加では current はすでに新しい人。比較するのは保存時の人。
  const index = before?.current;
  if (!Number.isInteger(index) || after?.current !== index) return;
  const previous = before.profiles?.[index], player = after.profiles?.[index];
  if (!previous || typeof player?.lastIsland !== "string") return;
  const stage = ascentBands(worlds).flat().find(s => s.key === player.lastIsland);
  if (!stage || !unlocked(stage.i,stage.w,profiles[index]?.records || {})) return;
  if (player.world !== previous.world && player.world !== stage.w) return;
  const location = {lastIsland:player.lastIsland,world:player.world};
  player.lastIsland = previous.lastIsland;
  player.world = previous.world;
  if (sameSave(JSON.stringify(after),lastSave)) return {index,location};
}
function writeProfiles(next, action = "save", target = current) {
  if (receivingReplay) return false;
  // 全員分をまとめて保存するので、消去・切替・クリアのどれでも直前に照合する。
  // 読み書きの失敗と競合は区別し、失敗だけなら次回も保存を試みる。
  if (saveConflict) return false;
  const raw = localStorage.getItem(saveKey);
  const changed = !sameSave(raw,lastSave);
  const moved = changed && movedLocation(raw);
  if (changed && !moved) {
    saveConflict = true;
    $("#players > p").hidden = true; // 通常の「記録を残して」という案内を隠す。
    for (const parent of $$("#brief .details, #resultScore, #difficulty, #players")) {
      const notice = document.createElement("p");
      notice.setAttribute("role","alert");
      notice.style.color = "var(--sun)";
      notice.style.textWrap = "balance";
      notice.textContent = conflictNotice;
      parent.append(notice);
    }
    return false;
  }
  // 表示中と管理対象、保存時のプレイヤーは異なることがある。
  // 削除前の行番号で別タブの移動を反映し、保存に成功してから手元も更新する。
  const remove = action === "remove";
  const field = action==="rename" ? "name" : action==="call" ? "replayCall" : null;
  const inherit = moved && (action === "save" || field || moved.index !== target);
  const stored = parseSave(raw)?.profiles;
  let output = next;
  if (field && Array.isArray(stored) && stored.length===profiles.length &&
      stored.every((p,i)=>p?.name===profiles[i].name)) {
    // 対象の一項目以外は旧形式の記録や他の画面での移動も含め、保存済みのまま保つ。
    output = stored.slice();
    output[target] = {...stored[target],[field]:next[target][field]};
  } else if ((action === "select" || action === "reset" || remove) && Array.isArray(stored) &&
      stored.length === next.length && stored.every((p,i) => p?.name === next[i].name)) {
    // 読込時に計算し直した他の人の世界番号などを書き出さない。
    output = stored.slice();
    if (!remove) output[target] = next[target];
  } else if (inherit) {
    output = next.slice();
    output[moved.index] = {...next[moved.index],...moved.location};
  }
  if (remove) output = output.filter((_,i)=>i!==target);
  const json = JSON.stringify({profiles:output,current:remove ? afterRemoval(target) : current});
  localStorage.setItem(saveKey,json);
  if (inherit) {
    Object.assign(profiles[moved.index],moved.location);
    Object.assign(next[moved.index],moved.location);
  }
  lastSave = json;
  return true;
}
function save(action) {
  // まだ本線が届かない島の再挑戦では、再開する世界を変えない。
  if (onRoute(0)) profiles[current].world = world;
  try { writeProfiles(profiles,action); }
  catch { /* 保存できない環境ではこのページ内でのみ記録する */ }
}
function switchPlayer(index, persist = true) {
  if (resetScope.open || resetDialog.open) return;
  current = index;
  ({ records,world } = profiles[index]);
  $("#showcase").replaceChildren();
  $("#showChoices").replaceChildren();
  $("#crewImages").replaceChildren();
  $("#routes").replaceChildren();
  players.close();
  if (persist) save();
  restoreMap();
}
const resetScope = $("#resetScope"), resetDialog = $("#resetDialog");
let managed = null, resetTarget = null;
function playerLabel(index) {
  const {name}=profiles[index];
  return profiles.some((p,i)=>i!==index && p.name===name) ? name+"（"+(index+1)+"番目）" : name;
}
function managePlayer(event,index) {
  if (!players.open || resetScope.open || resetDialog.open) return;
  managed = profiles[index];
  $("#managedPlayer").replaceChildren(playerLabel(index)+"　",starValue(starCount(managed.records)));
  $("#deletePlayer").disabled = profiles.length===1;
  $("#lastPlayer").hidden = profiles.length!==1;
  event.currentTarget.focus({preventScroll:true});
  guardRepeat(event,resetScope);
  resetScope.showModal();
}
function nameError(input) {
  const name = input.value.trim();
  if (!name || input.value.length>input.maxLength) return "名前を1〜10文字で入力してください。";
  if (profiles.some(p=>p.name===name)) return "すでに使われている名前です。";
  return "";
}
const renameDialog = $("#renameDialog"), renameName = $("#renameName");
let composingName = false;
$("#renamePlayer").onclick = event => {
  const index = profiles.indexOf(managed);
  if (!players.open || !resetScope.open || resetDialog.open || renameDialog.open || index<0) return;
  $("#renameTarget").textContent = "現在の名前　"+playerLabel(index);
  renameName.value = managed.name;
  $("#renameError").hidden = true;
  composingName = false;
  event.currentTarget.focus({preventScroll:true});
  guardRepeat(event,renameDialog);
  renameDialog.showModal();
  renameName.select();
};
renameName.oninput = () => $("#renameError").hidden = true;
renameName.addEventListener("compositionstart",()=>composingName=true);
renameName.addEventListener("compositionend",()=>composingName=false);
renameDialog.oncancel = event => { if (composingName) event.preventDefault(); };
$("#renameCancel").onclick = event => {
  guardRepeat(event,resetScope);
  renameDialog.close();
};
$("#renameSave").onclick = event => guardRepeat(event,players);
$("#renameForm").onsubmit = event => {
  event.preventDefault();
  const index = profiles.indexOf(managed);
  if (composingName || !renameDialog.open || !resetScope.open || !players.open || index<0) return;
  const name = renameName.value.trim();
  let error = name===managed.name ? "現在と違う名前を入力してください。" : nameError(renameName);
  if (!error) {
    const updated = profiles.slice();
    updated[index] = {...managed,name};
    try {
      if (!writeProfiles(updated,"rename",index)) error = conflictNotice;
    } catch {
      error = "保存できませんでした。名前は変わっていません。";
    }
  }
  if (error) {
    $("#renameError").textContent = error;
    $("#renameError").hidden = false;
    renameName.focus();
    return;
  }
  managed.name = name;
  $("#newName").setCustomValidity("");
  renameDialog.close();
  resetScope.close();
  drawProfiles();
  showPlayerName();
  $$(".managePlayer")[index].focus();
};
function askReset(event) {
  const index = profiles.indexOf(managed);
  if (!players.open || !resetScope.open || renameDialog.open || resetDialog.open || index<0) return;
  const islands = event.currentTarget === $("#resetIslands");
  const remove = event.currentTarget === $("#deletePlayer");
  if (remove && profiles.length===1) return;
  resetTarget = {player:managed,index,islands,remove};
  $("#resetTitle").textContent = remove ? "プレイヤーを削除しますか？" :
    islands ? "島の進行をやり直しますか？" : "すべてやり直しますか？";
  $("#resetTarget").replaceChildren(playerLabel(index)+"　",starValue(starCount(managed.records)));
  $("#resetWarning span").textContent = remove
    ? "名前とすべての記録が消えます。島の進行、スター、成績、リプレイ、中断分、練習日数と報酬、ドパ、購入品、装備も失われます。"+
      (index===current ? "削除後は一覧の先頭の人に切り替わります。" : "選択中の人は変わりません。")
    : islands ? "島の進行、スター、仲間や演出の成長、中断中の練習と戦いが消えます。ドパ、購入品、装備、練習日数とその報酬は残ります。ボスの自己ベスト、完走記録、リプレイは再解放後に使えます。"
    : "このプレイヤーは名前だけが残ります。島の進行、スター、成長、練習日数と報酬、成績、リプレイ、中断中の練習と戦い、ドパ、購入品、装備が消えます。";
  $("#resetConfirm").textContent = remove ? "削除する" : islands ? "島の進行を消す" : "全記録を消す";
  $("#resetError").hidden = true;
  event.currentTarget.focus({preventScroll:true});
  guardRepeat(event,$("#resetConfirm"));
  resetDialog.showModal();
  $("#resetCancel").focus();
}
$("#resetIslands").onclick = $("#resetPlayer").onclick = $("#deletePlayer").onclick = askReset;
resetScope.onclose = () => {
  if (!resetScope.open) managed = null;
};
$("#resetCancel").onclick = () => resetDialog.close();
resetDialog.onclose = () => {
  if (!resetDialog.open) resetTarget = null;
};
$("#resetConfirm").onclick = event => {
  if (!resetDialog.open || !resetScope.open || !players.open || !resetTarget) return;
  const {player,index,islands,remove} = resetTarget;
  if (player!==managed || profiles[index]!==player || (remove && profiles.length===1)) return;
  // 保存できるまで、島の進行も中断した練習もそのまま残す。
  const updated = profiles.slice();
  if (!remove) updated[index] = makePlayer(player.name);
  if (islands) {
    const {days,dopa,bossBest,bossClears,replayCall} = player;
    Object.assign(updated[index],{days,dopa,bossBest,bossClears,replayCall},battleReplays(player,maxStars));
    // 旧戦を持つ人は再び10島に到達したときに戻す。再到達前の再初期化でも保持する。
    updated[index].newRoute = !player.newRoute && clearedThrough(10,player.records) ? false : player.newRoute;
  }
  try {
    if (!writeProfiles(updated,remove ? "remove" : "reset",index)) {
      $("#resetError").textContent = conflictNotice;
      $("#resetError").hidden = false;
      $("#resetCancel").focus();
      return;
    }
  } catch {
    $("#resetError").textContent = "保存できませんでした。記録は消えていません。";
    $("#resetError").hidden = false;
    $("#resetCancel").focus();
    return;
  }
  const active = index===current;
  if (remove) {
    current = afterRemoval(index);
    profiles.splice(index,1);
    sessions.splice(index,1);
  } else {
    profiles[index] = updated[index];
    delete sessions[index];
  }
  guardRepeat(event,document);
  resetDialog.close();
  resetScope.close();
  if (active) {
    opened = [];
    switchPlayer(current,false);
    $("#start").focus({preventScroll:true});
  } else {
    drawProfiles();
    $("#players .close").focus({preventScroll:true});
  }
};
function drawProfiles() {
  $("#profiles").replaceChildren();
  profiles.forEach((p,i) => {
    const button = document.createElement("button");
    button.className = "slate";
    button.textContent = (i === current ? "✓ " : "") + playerLabel(i);
    button.setAttribute("aria-pressed",String(i === current));
    const total = document.createElement("strong");
    total.append(starValue(starCount(p.records)));
    button.append(total);
    button.onclick = () => switchPlayer(i);
    const menu = document.createElement("button");
    menu.className = "managePlayer";
    menu.textContent = "管理";
    menu.setAttribute("aria-label",playerLabel(i)+"の管理");
    menu.setAttribute("aria-haspopup","dialog");
    menu.onclick = event => managePlayer(event,i);
    const row = document.createElement("div");
    row.className = "profileRow";
    row.append(button,menu);
    $("#profiles").append(row);
  });
}
$("#player").onclick = () => {
  drawProfiles();
  $("#newName").value = "";
  $("#newName").setCustomValidity("");
  players.showModal();
};
$("#newName").oninput = event => event.target.setCustomValidity("");
$("#addPlayer").onsubmit = event => {
  event.preventDefault();
  if (resetScope.open || resetDialog.open) return;
  const input = $("#newName"), error = nameError(input);
  if (error) {
    input.setCustomValidity(error);
    return input.reportValidity();
  }
  profiles.push(makePlayer(input.value.trim()));
  switchPlayer(profiles.length-1);
};
$$(".close").forEach(b => b.onclick = () => b.closest("dialog").close());
shareGame.onclick = () => {
  if (round || receivingReplay || !$("#opening[open]") || $("dialog[open]:not(#opening)")) return;
  // タップでも、ダイアログを閉じたときのフォーカス復帰先をそろえる。
  shareGame.focus({preventScroll:true});
  shareDialog.showModal();
};
const won = i => !!records[id(i)];
const stage = () => worlds[world].stages[selected];
const marks = i => worlds[world].colors[i];
const branches = [1,2,3];
// 本線の解放と、以前にクリアした島への再挑戦は分けて判定する。
function amberReady(scores) {
  return bridgeReady(scores) && orbit.every(p=>scores[p.id]) && chapters.every(p=>scores[p.id]);
}
function onRoute(i,w = world,scores = records) {
  const s = worlds[w].stages[i];
  if (s.twin) return amberReady(scores) && amber.every(p=>scores[p.id]) &&
    (w!==7 || twinStages.every(p=>scores[p.id])) &&
    worlds[w].stages.slice(0,i).every(p=>scores[p.id]);
  if (worlds[w].stages===amber) return amberReady(scores) && amber.slice(0,i).every(p=>scores[p.id]);
  if (s.id === bridgeId) return bridgeReady(scores);
  if (s.romaji==="phrase") return bridgeReady(scores) && orbit.every(p=>scores[p.id]) &&
    // 23・24はどちらも22までが前提。25以降は両方の記録が必要。
    (chapters.slice(0,chapters.indexOf(s)).every(p=>scores[p.id] ||
      (s.id===gardenPaths[1] && p.id===gardenPaths[0])) ||
      // 旧順で星環の頂を終えた人は、すでに開いた星路にも戻れる。
      (s.id==="romaji-phrase" && profiles.some(p=>p.records===scores && !p.vowelFirst)));
  if (s.romaji) {
    return bridgeReady(scores) && orbit.slice(0,i).every(previous => scores[previous.id]);
  }
  const previous = worlds[w-1];
  if (previous && !scores[id(previous.stages.length-1,w-1)]) return false;
  const {linear,stages} = worlds[w];
  if (linear) return stages.slice(0,i).every(s => scores[s.id]);
  if (!i) return true;
  return !!scores[id(0,w)] && (i !== stages.length-1 || branches.every(n => scores[id(n,w)]));
}
function unlocked(i,w = world,scores = records) {
  const key = id(i,w);
  return onRoute(i,w,scores) || !!(worlds[w].linear && bridgeKeys.includes(key) && scores[key]);
}
function nextStage() {
  const stages = worlds[world].stages;
  const next = stages.findIndex((_,i) => onRoute(i) && !won(i));
  if (next >= 0) return next;
  // 過去の記録に抜けがあり、航路の最後の島だけ開いていない場合もある。
  for (let i=stages.length-1; i>=0; i--) if (unlocked(i)) return i;
  return 0;
}
// 位置はプレイヤーごとの永続IDで持つ。未解放・旧版は従来の進行順へ。
function restoreMap() {
  const player = profiles[current];
  const saved = ascentBands(worlds).flat().find(s => s.key === player.lastIsland);
  if (saved && unlocked(saved.i,saved.w)) {
    world = saved.w;
    showMap(saved.i);
  } else {
    delete player.lastIsland;
    showMap(nextStage());
  }
}
function rememberIsland(i = selected) {
  const player = profiles[current], key = id(i);
  // 初回はどの画面でも同じ島。位置だけの初期データは作らず成績と同時に記録する。
  if (!Object.keys(records).length) return;
  if (player.lastIsland === key && parseSave(lastSave)?.profiles?.[current]?.lastIsland === key &&
      sameSave(readRaw(saveKey),lastSave)) return;
  player.lastIsland = key;
  save("select");
}
function rewardTitle(p) {
  return p.name+(p.rank > 1 || itemSteps[p.effect]?.length > 1 ? " Lv."+p.rank : "");
}
// 総合戦は仲間の成長と同じ地図で予告する。コレクションの枠は増やさない。
function upcomingReward(total) {
  const prize=milestones.find(p=>total<p.stars && !earnedRank(p,total));
  const {min,name}=battles.orrery;
  if (total<min && (!prize || min<prize.stars)) return {stars:min,name};
  return prize;
}
function nextPrizeParts(total,format=starValue) {
  const prize = upcomingReward(total);
  if (prize) return [rewardTitle(prize)+" まで あと",format(prize.stars-total)];
  return total < maxStars ? ["全島マスターまで あと",format(maxStars-total)] : ["全島マスター　挑戦完了！"];
}
function nextPrizeDisplay(total) {
  return nextPrizeParts(total).flatMap(p=>typeof p==="string" ? levelParts(p) : p);
}
function nextPrize(total) {
  return nextPrizeParts(total,n=>n+"スター").join("");
}
function updatePrizes() {
  const total = starCount();
  $("#theater").hidden = total < dragonPrize.stars;
  $("#starTotal").replaceChildren(starValue(total,true));
  $("#prizes").setAttribute("aria-label","コレクション　合計"+total+"スター　"+nextPrize(total));
  $("#prizes").title = nextPrize(total);
  const next = upcomingReward(total);
  $("#nextReward").innerHTML = total < maxStars ?
    "<b>あと "+starValue((next?.stars ?? maxStars)-total,true).outerHTML+"</b><span>"+(next ? rewardTitle(next) : "スター全獲得")+"</span>" :
    "<b>MAX</b><span>挑戦完了！</span>";
}
function entryLevels(prize,total) {
  // 未解放ならその仲間を迎えた時点、解放済みなら現在の編成で案内する。
  const at=earnedRank(prize,total) ? total : Math.max(total,prize.stars || 0);
  const level=boss=>{
    if (prize.watch) return driveLineup(at,boss).find(slot=>slot.partner===prize.effect)?.entryLevel;
    const plan=boss ? bossDrive(bossLength) : practiceDrive;
    return prize.level ? plan.find(step=>step.power===prize.level).level : 2;
  };
  return [level(false),level(true)];
}
function timingLabel(prize,total) {
  if (prize.effect==="kiibo") return "いつも一緒";
  if (prize.effect==="pulse") return "正解するたびに光る";
  if (prize.watch && prize.rank && prize.rank<companionRank(prize.effect,total)) return "進化前・個別鑑賞のみ";
  const [normal,arena]=entryLevels(prize,total);
  if (!normal) return "進化前・個別鑑賞のみ";
  return "通常練習 OD Lv."+normal+"　アリーナ OD Lv."+arena;
}
function rewardArt(effect,rank) {
  if (effect==="pulse") return window.keyPulse?.art?.(rank) || festivalEmblem(effect);
  return festivalEmblem(effect);
}
function albumEntries(total) {
  const entries=milestones.map(p=>{
    const earned=earnedRank(p,total);
    const former=(p.watch || p.effect==="kiibo") && p.rank<companionRank(p.effect,total);
    const trigger=former ? (p.watch ? "進化前・個別鑑賞のみ" : "進化前・図鑑での再演のみ") :
      p.special ? "" : cardTiming(p,total);
    return {id:p.effect==="crown" ? "dragon" : p.effect,at:p.stars,rank:p.rank,name:p.name,trigger,
      art:p.art || "",earned,former,carried:earned && p.stars>total};
  });
  const {min,name}=battles.orrery;
  entries.push({id:"arena",at:min,name,rank:1,art:"",earned:total>=min,carried:false},
    {id:"triumph",at:maxStars,name:"全島の凱旋",rank:1,art:"assets/star-medal.svg",
      earned:total===maxStars,carried:false});
  return entries.sort((a,b)=>a.at-b.at);
}
$("#starBook")?.addEventListener("click",()=>{
  if (!$("#collection").open) return;
  const total=starCount();
  window.starAlbum?.({total,entries:albumEntries(total)});
});
// スターで得た段階とは別に、練習中の出番を示す。
function cardTiming(item,total) {
  if (item.effect==="kiibo" || item.effect==="pulse") return timingLabel(item,total);
  const [normal,arena]=entryLevels(item,total);
  const hit=item.effect==="confetti" || item.effect==="sticks";
  return "オーバードライブ\n"+(normal===arena ?
    "通常練習・アリーナ\nLv."+normal+"から"+(hit ? "（正解時）" : "") :
    "通常練習 Lv."+normal+"\nアリーナ Lv."+arena);
}
// 一覧と解放では条件と画面で起きることを分ける。編成ごとの詳細なODは図鑑の再演へ。
function collectionEffect(effect,level) {
  const up="ODが上がると", hit="OD上昇後に<wbr>正解すると", turn="ODで<wbr>出番が来ると";
  const rank=level || 1;
  switch(effect) {
    case "kiibo": return ["いつも一緒","打鍵に合わせて<wbr>応援"];
    case "confetti": return [hit,"紙吹雪が舞う"];
    case "sticks": return [hit,"左右の光が<wbr>揺れる"];
    case "pulse": return ["正解のたびに",[
      "押したキーに<wbr>光の輪","同じ段の<wbr>隣まで光る","上下の段まで<wbr>光る","約3キー先まで<wbr>光る",
      "光の輪が二重に<wbr>広がる","左右に広く<wbr>光が届く","もう一つの輪が<wbr>後を追う","鍵盤全体に<wbr>光が広がる"
    ][rank-1]];
    case "rainbow": return [up,"鍵盤とゲージが<wbr>虹色に"];
    case "disco": return [up,rank>1 ? "回る光の球が<wbr>増える" : "光の球が回る"];
    case "fireworks": return ["ODが<wbr>最大のときに<wbr>正解すると","花火が開く"];
    case "crown":
    case "dragon": return [turn,"炎を吐いて舞う"];
    case "whale": return [turn,"ひれを広げて<wbr>空を泳ぐ"];
    case "manta": return [turn,"翼を波打たせて<wbr>滑空"];
    case "lion": return [turn,[
      "跳び込んで<wbr>衝撃波を放つ","発光装甲が輝く","光の航跡を<wbr>引いて跳ぶ","日食咆哮で<wbr>大きな衝撃波"
    ][rank-1]];
    case "ensemble": return ["仲間が交代すると","前の仲間が最大"+rank+"体、<wbr>星環に残る"];
    case "nova": return ["ODが最大になると","左右に花の形の<wbr>光が開く"];
    case "diadem": return ["星冠のキーボが<wbr>同行すると","冠に金色の光羽が<wbr>加わる"];
    case "aurora": return ["ODが最大になると","背景に極光が広がる"];
  }
}
// ゲーム内の定型文だけを使用。印と略称を合わせて一度だけ読み上げる。
function effectMarkup(effect,level) {
  const [when,what]=collectionEffect(effect,level);
  const kind=effect==="kiibo" ? "mate" : effect==="pulse" ? "press" : "boost";
  return '<span class="trigger '+kind+'">'+when.replace("OD",()=>odLabel("OD").outerHTML)+'</span><span>'+what+'</span>';
}
function drawCollection(total) {
  const list=$("#showcase");
  list.replaceChildren();
  for(const item of collectionItems) {
    const effect=item.effect, steps=itemSteps[effect], level=itemLevel(effect,total);
    const current=companionForm(item,level);
    const rank=unlockRank(item,level);
    const max=rank && level===steps.length;
    const card=document.createElement("div");
    card.setAttribute("role","listitem");
    card.dataset.effect=effect;
    card.className=level ? "available" : "sealed";
    if(item.watch) card.classList.add("companion");
    const art=effect==="kiibo" ? "" : !level ? icon("lock") : prizes.includes(item) ?
      '<canvas width="420" height="254" data-effect="'+current.effect+'"></canvas>' :
      '<img alt="" src="'+(current.art || rewardArt(effect,level))+'">';
    card.innerHTML='<div class="rewardArt" aria-hidden="true">'+art+'</div>'+
      '<div class="rewardInfo"><div><b>'+current.name+'</b></div>'+
      '<div class="effect">'+effectMarkup(effect,level)+'</div>'+
      '<div class="progress"><b>'+(!level ? "未解放" : rank || "解放済み")+'</b>'+
      (max ? '<span class="max">（MAX）</span>' : '')+'</div></div>';
    if (effect==="kiibo") kiibo.mount(card.querySelector(".rewardArt"),level);
    if (current.watch && level) card.querySelector("canvas").style.setProperty("--art","url("+new URL(current.art,document.baseURI).href+")");
    list.append(card);
  }
}

// 終幕は保存済みの島の成績から判定。追加の解放フラグは持たない。
function journeyComplete() {
  return worlds.every(w=>w.stages.every(s=>records[s.id]));
}
function watchEnding(kind,fromResult=false) {
  if ($("#finale[open]")) return;
  const stars=starCount();
  if (!journeyComplete() || (kind==="perfect" && stars!==maxStars)) return;
  if (!fromResult && !$("#showPicker").open) return;
  const trigger=document.activeElement;
  let started=false;
  window.playFinale?.(kind,{
    stars,level:itemLevel("kiibo",stars),
    onStart:()=>{
      soundOnly("finale",{kind,restart:started});
      started=true;
    },
    onSkip:()=>soundOnly("finaleSkip"),
    onClose:()=>{
      soundOnly("finaleClose");
      if (fromResult && finish.open) {
        ignoreTapUntil=performance.now()+350;
        round.resultReady=new Event("ready").timeStamp+350;
        focusResult();
      } else if ($("#showPicker").open) trigger?.focus({preventScroll:true});
    },
  });
}
$("#watchClear").onclick=()=>watchEnding("clear");
$("#watchPerfect").onclick=()=>watchEnding("perfect");
function drawShows(total) {
  const clear=journeyComplete();
  $("#endingChoices").hidden=!clear;
  $("#watchClear").hidden=!clear;
  $("#watchPerfect").hidden=total!==maxStars;
  $("#pickerTitle").textContent=$("#theater").textContent=clear ? "3Dショーと終幕" : "3Dショー";
  const picker=$("#showPicker"), choices=$("#showChoices");
  choices.replaceChildren();
  $("#crewImages").replaceChildren();
  if(total<dragonPrize.stars) return;
  // 練習の登場順で種別ごとにまとめる。天冠以降も初代の飛龍と同じ枠。
  const earned=milestones.filter(p=>p.watch && earnedRank(p,total));
  const forms=drivePartners(total).map(effect=>earned
    .filter(p=>p.effect===effect || (effect==="crown" && p.effect==="dragon"))
    .sort((a,b)=>a.rank-b.rank));
  const team=forms.map(group=>group.at(-1));
  for(const prize of [null,...forms.flat()]) {
    const former=prize && !team.includes(prize);
    const button=document.createElement("button");
    const suffix=!former || prize.effect==="dragon" ? "" : prize.rank===3 ? "Third" : prize.rank===2 ? "Second" : "First";
    button.id=(prize?.effect || "all")+suffix+"Watch";
    button.setAttribute("aria-haspopup","dialog");
    const cast=prize ? [prize] : team;
    const level=prize ? "Lv."+prize.rank : "";
    button.innerHTML='<span>'+cast.map(p=>'<img alt="" src="'+p.art+'">').join("")+'</span>'+
      (prize ? "<b>"+prize.name+" <strong>"+level+(former ? " <em>進化前</em>" : "")+"</strong></b>" : "集合ショー");
    button.onclick=()=>{
      if(!picker.open || !$("#collection").open || !choices.contains(button) ||
         cast.some(p=>!earnedRank(p,starCount())) || $("#cinema[open],.skyStill[open]")) return;
      button.focus({preventScroll:true});
      if(prize) {
        const still=$("#"+prize.effect+"Still");
        const caption=prize.effect==="lion" ? (former ? "進化前・" : "")+lionPowers[prize.rank] :
          former ? "進化前・個別鑑賞" : timingLabel(prize,total);
        const label=still.querySelector(".eyebrow");
        if (label) label.replaceChildren(prize.stars>total ? "旧版で取得済み" : starValue(prize.stars),"　",...odParts(caption));
        still.querySelector("h2").textContent=prize.name+" "+level;
        still.querySelector(".close").setAttribute("aria-label",still.querySelector("h2").textContent+"の鑑賞を閉じる");
        still.querySelector("img").src=prize.art;
        still.querySelector("img").alt=prize.name;
        if(!skyShow[prize.watch](prize.rank || 1)) still.showModal();
      } else if(!skyShow.watchAll()) {
        $("#crewImages").replaceChildren(...team.map(p=>{
          const image=new Image();
          image.src=p.art;
          image.alt=p.name;
          return image;
        }));
        $("#crewStill").showModal();
      }
    };
    choices.append(button);
  }
}
$("#theater").onclick=()=>{
  const picker=$("#showPicker");
  if(!$("#collection").open || picker.open || starCount()<dragonPrize.stars) return;
  $("#theater").focus({preventScroll:true});
  picker.showModal();
  $("#allWatch").focus();
};
$("#showPicker").onclose=()=>{
  if($("#collection").open) previewPrizes(starCount());
};
// ★1 の島を優先し、同じ星なら今の世界から選ぶ。
function replayIsland() {
  for (const best of [1,2]) {
    for (let offset=0; offset<worlds.length; offset++) {
      const w = (world+offset)%worlds.length;
      const i = worlds[w].stages.findIndex((_,i) => unlocked(i,w) && records[id(i,w)] === best);
      if (i !== -1) return {w,i,best};
    }
  }
}
$("#starSum").replaceChildren(...levelParts("各島の自己最高レベルに応じたスターを合計。ノーマルからハードに上がると＋1。全"+islandCount+"島で最大"),starValue(maxStars),"！");
function openCollection() {
  const total = starCount(), collection = $("#collection");
  if (collection.open) return;
  $("#starGoal").replaceChildren("合計 ",starValue(total),"　解放と出番の詳細は成長図鑑へ");
  drawCollection(total);
  drawShows(total);
  const button = $("#challenge"), replay = replayIsland();
  button.hidden = finish.open || !replay;
  if (replay) {
    const {w,i,best} = replay;
    button.querySelector("b").replaceChildren(worlds[w].stages[i].name+"で ",levelName(best+1)," に挑戦 ≫");
    button.onclick = () => {
      collection.close();
      world = w;
      showMap(i);
      pickMode();
    };
  }
  collection.showModal();
  $("#showcase").scrollTop=0;
  previewPrizes(total);
}
$("#prizes").onclick = $("#prizeResult").onclick = event => {
  event.currentTarget.focus({preventScroll:true});
  openCollection();
};
// 結果から開いたときも背後の行き先を矢印で選択しない。
$$('#collection,#showPicker,.skyStill,#cinema,#resultDetails').forEach(dialog=>{
  dialog.addEventListener("keydown",event=>{
    event.stopPropagation();
    // 詳細と背後の成績が同じ Esc で閉じないよう、ここで一段だけ戻す。
    if (dialog.id==="resultDetails" && event.key==="Escape") {
      event.preventDefault();
      if (!event.repeat) dialog.close();
      return;
    }
    if(event.repeat && ["Enter"," ","Escape"].includes(event.key)) event.preventDefault();
    if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key)) return;
    if(event.target.id==="showcase") return;
    event.preventDefault();
    const buttons=[...dialog.querySelectorAll("button")].filter(b=>!b.disabled && b.getClientRects().length);
    const step=["ArrowUp","ArrowLeft"].includes(event.key) ? -1 : 1;
    buttons[(buttons.indexOf(document.activeElement)+buttons.length+step)%buttons.length]?.focus();
  });
});
function choose(i,w = world,center = true) {
  if (!unlocked(i,w)) return;
  selected = i;
  world = w;
  // 地図の再描画やスクロール停止時の中央選択では記録しない。
  if (center) rememberIsland();
  const s = stage();
  $$(".island").forEach(button => button.setAttribute("aria-pressed", button.dataset.stage === id()));
  $("#stageNo").textContent = onRoute(i) ? "WORLD 0"+(world+1)+"   /   STAGE "+String(i+1).padStart(2,"0") : "クリア済みの島　／　再挑戦";
  $("#name").textContent = s.name;
  const best=records[id()] || 0;
  $("#best").replaceChildren("自己最高レベル ",levelName(best));
  $("#best").setAttribute("role","img");
  $("#best").setAttribute("aria-label",$("#best").textContent);
  $("#desc").replaceChildren(...islandDescription(s));
  if (profiles[current].relearn && !center) {
    $("#desc").textContent="第38〜40島が新しくなり、旧3島のスターを除いて合計を再計算しました。";
  }
  const start = $("#start");
  const text = attempts().has(id()) ? "つづきから" : won(i) ? "再挑戦" : "挑戦する";
  start.innerHTML = text + icon("go");
  exams.sync(i,w);
  updateMapLink();
  if (center) centerAscent(id());
  kiibo.follow($('.island[aria-pressed="true"]'),starCount());
}
// 地図に戻るときと、画面を切り替えずに同じ島をやり直すときに共通の後始末。
function clearStage() {
  delete $("#difficulty .isleArt").dataset.isle;
  playMenu.hide();
  kiibo.stop();
  if (round) {
    pauseClock("stop");
    document.body.classList.remove("reading");
    if (round.romaji) romaji.reset();
    renderMotion("A");
    skyShow.stop();
  }
  $("#starscape").hidden = true;
  $("#strikes").replaceChildren();
  $("#repeatCue").hidden = true;
  delete document.body.dataset.lv;
  delete document.body.dataset.od;
  delete document.body.dataset.lesson;
  $("#recallHint").hidden = true;
  $("#finger").hidden = false;
  $("#driveSummary").textContent = "";
  round = null;
  clearTimeout(hintTimer);
  document.body.className = "";
  $("#flight").classList.remove("hit");
  $("#particles").replaceChildren();
}
function showPlayerName() {
  $("#nickname").textContent = profiles[current].name;
  $("#player").setAttribute("aria-label","プレイヤー切り替え　"+profiles[current].name);
}
function showMap(i, opened = [], from = null) {
  dopa.sync(!from);
  window.practiceDays?.sync();
  const returning = !!round;
  clearStage();
  updatePrizes();
  showPlayerName();
  $("#world").hidden = $("#brand").hidden = false;
  $("#run").hidden = $("#back").hidden = true;
  setMapAudio(true);
  drawAscent(opened);
  battle.placeGate();
  $("#bossFromResult").hidden = true;
  choose(i,world,false);
  if (!from && opened.length && !stage().example) {
    $("#desc").textContent = opened.length === 3 ? "新しい航路が開きました。3つの島はどこからでも挑戦できます。" :
      "新しい航路が開きました。次は上の島へ。";
  }
  window.syncAltitude(selectCentralIsland);
  updateRegions();
  if (from) travelTo(from,id(),() => pickMode());
  else {
    centerAscent(id());
    if (returning) $('.island[aria-pressed="true"]').focus({preventScroll:true});
  }
}

function updateRegions() {
  $$("[data-region]").forEach((btn,w) => {
    const available = onRoute(0,w);
    btn.hidden = btn.disabled = !available;
    btn.querySelector("strong").textContent = available ? worlds[w].name : "";
    btn.querySelector("span").textContent = "";
    const art = btn.querySelector(".isleArt");
    delete art.dataset.isle;
    if (!available) { btn.onclick = null; return; }
    art.dataset.isle = id(0,w);
    const sum = worlds[w].stages.reduce((n,s,i) => n+(records[id(i,w)] || 0),0);
    btn.querySelector("span").replaceChildren(starValue(sum)," / "+(3*worlds[w].stages.length));
    btn.onclick = () => {
      atlas.close();
      world = w;
      const next = nextStage();
      rememberIsland(next);
      showMap(next);
      $('.island[aria-pressed="true"]').focus({preventScroll:true});
    };
  });
}
$("#worlds").onclick = () => atlas.showModal();
$("#closeAtlas").onclick = () => atlas.close();
// 画面が切り替わった直後、前のボタンと同じ位置への連打だけを遮る。
function guardRepeat({detail,pointerType,clientX,clientY},target) {
  if (!detail && !pointerType) return;
  // 飛行中など、次の操作先がまだ開いていない間も押下を追う。
  const near=event=>Math.hypot(event.clientX-clientX,event.clientY-clientY)<36;
  function track(event) {
    if (!near(event)) return;
    clearTimeout(timer);
    timer=setTimeout(release,350);
  }
  function block(event) {
    if (!(event.detail || event.pointerType) || !near(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    track(event);
  }
  function release() {
    document.removeEventListener("pointerdown",track,true);
    target.removeEventListener("click",block,true);
  }
  let timer=setTimeout(release,420);
  document.addEventListener("pointerdown",track,true);
  target.addEventListener("click",block,true);
}

// 1かな・単語・文章の表示を独立させる。数字の21は旧アリーナの単語戦。
const layouts={kana:false,word:true,phrase:true};
function layoutControl(selector,lesson) {
  const label=$(selector), box=label.querySelector("input");
  const group=lesson==="phrase" ? "phrase" : lesson===16 ? "kana" : lesson>=17 && lesson<=21 ? "word" : null;
  label.hidden=!group;
  const apply=()=>{
    if (selector==="#layoutHelp") document.body.classList.toggle("reading",!!group && layouts[group]);
  };
  box.checked=!!layouts[group];
  box.onchange=()=>{ layouts[group]=box.checked; apply(); };
  apply();
}
// 開始を確定するまで、元のラウンドと出題順には触れない。
function confirmRestart(key,mode,menu,begin) {
  const pending=attempts().get(key);
  if (!pending) return begin();
  const prompt=$("#restartPrompt"), player=current;
  if (prompt.open) return;
  $("#restartNotice").replaceChildren(...levelParts(modes[pending.hint].title+"の続き（"+pending.count+" / "+
    pending.sequence.length+"打）を消して、"+modes[mode].title+"を最初から始めます。"));
  $("#keepAttempt").onclick=()=>prompt.close();
  $("#replaceAttempt").onclick=()=>{
    if (!prompt.open || !menu.open || document.hidden || current!==player || attempts().get(key)!==pending) return;
    prompt.close();
    begin();
  };
  prompt.showModal();
}
$("#restartPrompt").onkeydown=event=>{
  if (event.key==="Escape") {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) event.currentTarget.close();
    return;
  }
  if (event.repeat && ["Enter"," "].includes(event.key)) event.preventDefault();
  if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) (event.target===$("#keepAttempt") ? $("#replaceAttempt") : $("#keepAttempt")).focus();
  }
};
function pickMode(retryIndex) {
  const retry=retryIndex!=null;
  if (!retry) rememberIsland();
  $("#backToResult").hidden=!retry;
  layoutControl("#layoutOption",stage().romaji);
  const s = stage(), n = lengthOf(s);
  if (s.romaji >= 17) romaji.preload(s.romaji);
  const key = id(), goalIndex = records[key] || 0;
  $("#mission").textContent=s.name;
  $("#difficulty .sector").textContent="第"+(worlds.flatMap(w=>w.stages).indexOf(s)+1)+"島　／　"+n+"打";
  $("#difficulty .isleArt").dataset.isle=key;
  $("#islandBest").replaceChildren(levelName(goalIndex));
  $("#missionTopic").replaceChildren(...missionTopic(s));
  let tip = key==="0-0" ?
    "画面を見たまま、指で突起を探します。左の人さし指は f、右は j です。" : s.solo ?
    "最初の"+s.steps.length+"組は元のキーも同じ指で打ちます。1文字表示に変わったら、指を戻すだけです。" :
    s.tip || "完走でクリア。島ごとに最高記録を保存します。";
  if (key===gardenPaths[1] && !records[gardenPaths[0]]) {
    tip="「は・へ・を」は ha・he・wo。空白は不要です。「ふ」は hu / fu、「し」は si / shi。";
  }
  $("#missionTip").replaceChildren(...(Array.isArray(tip) ? tip.map(t=>wrapUnit(...islandParts(t))) : islandParts(tip)));
  if (s.focus) $("#missionTip").append(" ",wrapUnit("重点記号「",islandKeys(focusLabel(s.focus)),"」"));
  const resume = $("#continue"), previous = attempts().get(key);
  resume.hidden = !previous;
  if (previous) {
    resume.replaceChildren(...levelParts("▶ つづきから　"+modes[previous.hint].title+"　"+previous.count+" / "+n));
    resume.onclick = () => { difficulty.close(); startStage(false,previous.hint,true); };
  }
  const need=Math.ceil(.6*n);
  const focus=s.focus ? ["・重点記号ごとに","一発正解2回以上"] : [];
  const rules=[["最後まで打つ"],["一発正解 "+need+" / "+n+"打以上（6割）",...focus],
    ["正確さ90%以上","・平均1打2秒以内",...(s.focus ? ["・一発正解"+need+"打以上",...focus] : [])]];
  const recall=s.recall || s.pool || s.romaji===21;
  const hints=[recall ? "手動・自動ヒント" : "いつもヒント",recall ? "手動・2秒後かミスでヒント" : "2秒後かミスでヒント","ヒントなし"];
  const cards=Object.keys(modes).map((mode,i)=>{
    const b=document.createElement("button");
    b.dataset.level=i+1;
    b.innerHTML='<span class="choice"><b></b><small></small></span><span class="rule"></span>';
    b.querySelector("b").append(levelName(i+1));
    if (goalIndex===i) {
      b.classList.add("recommended");
      b.querySelector("b").insertAdjacentHTML("afterend",'<span class="tip">おすすめ</span>');
    }
    b.querySelector("small").textContent=hints[i];
    b.querySelector(".rule").append(...rules[i].map(text=>wrapUnit(text)));
    b.onclick = () => confirmRestart(key,mode,difficulty,()=>{
      difficulty.close();
      if (retry) returnToMap();
      startWithCountdown(mode);
    });
    return b;
  });
  $("#modes").replaceChildren(...cards);
  $("#difficultyTitle").textContent=previous ? "再開またはレベルを選択" : "チャレンジするレベル";
  difficulty.showModal();
  (previous ? resume : cards[retryIndex ?? Math.min(2,goalIndex)]).focus();
}
$("#start").onclick = () => { settleAscent(); pickMode(); };
$("#lab").onclick = () => { settleAscent(); openArena(); };
$("#back").onclick = () => round?.endless ? endless.pause() : round?.boss ? battle.pause("途中で中断した") : showMap(selected);

const keyboard = $("#keyboard");
const keys = buildSanwa(keyboard);
const feedback = keyboardFeedback(keyboard,keys);
// どちらかの演出が使えなくても、もう一方の演出と次の入力は続ける。
function soundOnly(type,data={}) {
  try { window.dopadaSound?.(type,data); } catch { /* 音源が使えなくても操作を続ける */ }
}
let mapAudio=false;
function setMapAudio(on) {
  if (on===mapAudio) return;
  mapAudio=on;
  soundOnly(on ? "mapEnter" : "mapLeave");
}
function emitCue(type,details = {}) {
  const count = round?.count ?? 0, lesson = round?.romaji || 0;
  const correct = type === "hit" || type === "finish";
  const arrival=type==="hit" && details.up ? round.arrival : "";
  const data = {
    level:round?.lv || 1, od:round?.od, count, total:round?.endless ? 0 : round?.sequence.length ?? 0,
    drive:count, beat:count, boss:!!round?.boss, endless:!!round?.endless,
    ...(round?.musicWorld != null ? {world:round.musicWorld} : {}),
    // 同じ練習にだけ曲の続きが戻るよう、地図を経由しても同じ目印を渡す。
    ...(round?.musicWorld===7 && (type==="stop" || type==="resume") ?
      {musicToken:round.musicToken ??= {}} : {}),
    ...(round?.orrery ? {music:"orrery",orrery:true} : {}),
    ...(round?.signal ? {music:"signal",signal:true} : round?.groups ? {music:round.twin ? "twin" : "amber"} : {}),
    levels:round?.levels, arrival, arrivalRank:arrival ? companionRank(arrival,round.stars) : 0,
    encore:type==="hit" && !!round?.encore,
    combo:round?.combo ?? 0, bestCombo:round?.bestCombo ?? 0,
    stars:round?.stars ?? starCount(),
    ...(correct || type==="miss" ? {tone:dopa.tone()} : {}),
    key:correct ? round.lastHit?.key ?? round.sequence[count-1] : "", up:false,
    ...(correct && lesson ? romaji.beat(round) : {kana:false,word:false}),
    romaji:lesson, active:round?.since != null && !document.hidden && !guide.open && !finish.open,
    ...details,
  };
  if (round?.boss && ["start","hit","miss","pause","resume","finish","stop"].includes(type)) {
    const art=round.orrery ? window.eclipseArt : window.bossArt;
    try { art?.(round.playback && type==="finish" ? "hit" : type,data); }
    catch { /* 背景が描けなくてもプレイを続ける */ }
  }
  for (const name of ["dopadaSound","dopadaLight","dopadaArrival","dopadaKeyArt","trainerArt"]) {
    try { window[name]?.(type,{...data}); }
    catch { /* 採点と表示を優先 */ }
  }
  if (round) kiibo.react(type,data);
}
function jump(el) {
  el.classList.remove("hit");
  void el.offsetWidth;
  el.classList.add("hit");
}

// steps は左から順に打つ2文字のお題。solo があれば、その後は1文字ずつ出す。
function lengthOf(s) {
  if (s.groups) return s.groups.join("").length;
  if (s.pool) return s.draw*s.pool[0].length*2;
  if (s.steps) return s.steps.join('').length + (s.solo?.length || 0);
  return s.keys.length === 2 ? 24 : 30;
}
function questions(s) {
  if (s.groups) return [...(s.twin ? s.groups.join("") : s.groups.join("").toUpperCase())];
  if (s.steps) return [...s.steps.join(""), ...(s.solo || "")];
  // 最初は規則的に。2周目以降も各キーの出題数をそろえ、同じキーは2回まで。
  if (s.keys.length === 2) {
    const patterns = ["010110010101","100110100101","011001011010","100100110101"];
    const first = won(selected) ? Math.floor(Math.random()*patterns.length) : 0;
    return [...(patterns[first]+patterns[(first+1)%patterns.length])].map(i => s.keys[i]);
  }
  const sequence = [...s.keys];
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
const startCue=$("#startCue");
let cueTimer;
function clearStartCue() {
  if (startCue.hidden) return;
  clearTimeout(cueTimer);
  startCue.hidden=true;
  startCue.replaceChildren();
}
function flashStart() {
  startCue.className="go";
  startCue.textContent="START!";
  startCue.hidden=false;
  cueTimer=setTimeout(clearStartCue,600);
}
function startWithCountdown(mode,boss=false,recording=null,onStart) {
  const begin=prepareStage(false,mode,false,boss,recording);
  if (!begin) return;
  round.pendingStart=()=>{
    begin();
    onStart?.();
  };
  $("#target").replaceChildren();
  $("#returnGuide").hidden=true;
  $("#finger").textContent=$("#message").textContent="";
  for (const cap of keys.values()) cap.classList.remove("active","base");
  keyboard.classList.remove("homeStart");
  countIn();
}
// ヘルプ・非表示から戻ったら、出題前に限り3から仕切り直す。
function countIn() {
  if (!startCue.hidden || document.hidden || guide.open) return;
  const stage=round;
  playCountdown(()=>{
    if (stage!==round || !stage.pendingStart || document.hidden || guide.open) return;
    const begin=stage.pendingStart;
    delete stage.pendingStart;
    flashStart();
    begin();
  });
}
function playCountdown(done) {
  let n=3;
  function tick() {
    if (!n) return done();
    const digit=document.createElement("span");
    digit.textContent=n--;
    startCue.replaceChildren(digit);
    cueTimer=setTimeout(tick,500);
  }
  startCue.hidden=false;
  startCue.className="";
  tick();
}
function resetStrike() {
  const target = $("#target");
  target.classList.remove("hit");
  delete target.dataset.strike;
  target.dataset.power = "0";
}
function pulseKey(key) {
  try {
    if (key) window.keyPulse?.(key,round.levels.pulse);
    else window.keyPulse?.();
  } catch { /* 波紋が描けなくても入力を続ける */ }
}
function pauseClock(reason = "pause", now = performance.now()) {
  clearTimeout(hintTimer);
  if (reason!=="next") clearStartCue();
  if (reason === "stop") window.skyMeter?.stop();
  else if (reason !== "next") window.skyMeter?.pause();
  if (reason !== "next") {
    pulseKey();
    $("#levelUp").classList.remove("hit");
    $("#drive").classList.remove("hit");
    if (round?.romaji) romaji.clearReward();
    resetStrike();
    if (round?.twin || round?.mixed) shiftGuide.reset();
    if (reason === "guide") feedback.clearMiss();
    else feedback.reset();
  }
  if (round?.since != null) {
    round.time += now-round.since;
    round.since = null;
    if (reason !== "next" && reason !== "stop") emitCue("pause");
  }
  if (reason === "stop") emitCue("stop");
}
function resumeClock(cue = "resume", now = performance.now()) {
  if (!round || round.finished || round.since != null || document.hidden || guide.open || finish.open || (round.endless && $("#endlessReport").open) || $("#bossBreak").open) return;
  if (round.pendingStart) return countIn();
  round.since = now;
  if (cue==="resume") window.skyMeter?.resume();
  drawHint();
  if (cue) emitCue(cue);
}
document.addEventListener("visibilitychange", () => {
  if (round?.playback) {
    if (document.hidden) replay.stop();
  } else if (round?.boss) {
    if (document.hidden) battle.pause("画面を離れた");
    else if (!guide.open && !$("#bossBreak").open) battle.resume();
  } else if (document.hidden) pauseClock();
  else resumeClock();
});

function updateRomajiHelp() {
  const help=round.mixed ?
    "かなはローマ字で、数字は上の列で、記号は表示どおりに入力します。文節の間にスペースは不要です。記号の案内は上部の JIS・US で切り替えます。"+
    (round.hint==="none" ? "ヒントなし。" : "2秒後かミスでヒントが出ます。"+(round.hint==="always" ? "スペースでも確認できます。" : "")) :
    round.recall ?
    "下線のかなをローマ字で入力します。"+(round.hint === "none" ? "マスターはヒントなし。" :
    (round.boss || round.endless) && round.hint==="delay" ? "ハードでは2秒後かミスしたときに次の英字が表示されます。" :
    "次の英字は2秒後かミスしたときに表示されます。ヒントボタンかスペースキーでも確認できます。") :
    "英字を左から順に打ちます。かなの刻印は使いません。指は元のキーに置くだけです。変換や確定のためにスペースや Enter を押す必要はありません。";
  $("#romajiHelp").replaceChildren(...levelParts(help));
}

function startStage(...args) {
  prepareStage(...args)?.();
}
function prepareStage(trial = false, mode = "always", resume = false, boss = false, recording = null, session = null) {
  const infinite=!!session;
  if (boss ? !(receivingReplay && recording) && !bossReady(battle.key) : !unlocked(selected)) return;
  if (!boss && !infinite) rememberIsland();
  setMapAudio(false);
  $("#flight").classList.remove("hit");
  const key = session || (boss ? battle.key : id()), previous = resume && attempts().get(key);
  let s = infinite ? (previous || endless.fresh(key==="endlessMix")) : boss ? battles[key] : stage();
  if (boss && key==="story" && !previous) s={...s,...story.battle(recording?.questions)};
  if (boss && key==="words" && !previous) s={...s,...romaji.wordBattle(recording?.questions)};
  if (s.pool && !previous) s = romaji.recall(profiles[current],s);
  if (!boss && s.romaji >= 17) romaji.preload(s.romaji);
  $("#timing").hidden = !trial || !!recording;
  $("#mode").hidden = trial;
  $("#mode").replaceChildren(...levelParts(modes[mode].title));
  round = previous || {
    // 中断から再開するときも練習開始時の世界の曲を使う。
    musicWorld:boss || trial || infinite ? null : world,
    // 再生では視聴者の進み具合を参照しない。段階のない旧録画は初期表示。
    dayStage:recording ? recording.dayStage ?? 0 : window.practiceDays?.stage(profiles[current]) ?? 0,
    ...(infinite ? {endless:true,session,mixed:s.deck.mixed,name:s.name,deck:s.deck,offset:0,hits:0,paid:0,earned:0} : {}),
    boss, orrery:boss && key==="orrery", signal:boss && key==="signal",
    focus:s.focus, firsts:{}, twin:!!s.twin, groups:s.groups, readings:s.readings, combo:0, bestCombo:0, ratedCombo:0, ratedBest:0,
    reviewSteps:s.romaji ? s.steps : null,
    spell:infinite ? s.spell : s.romaji ? spelling.create(s.readings,s.steps,{legacy:!!recording && recording.typed==null}) : null,
    trial, romaji:s.romaji || 0, recall:!!s.recall || !!s.pool || s.romaji===21, stars:recording?.stars ?? starCount(),
    sequence:recording ? [...recording.questions] : boss && !s.steps ? bossQuestions(key) : questions(s),
    count:0, unaided:0, mistakes:0, time:0,
    playback:recording && {v:recording.v,events:recording.events,typed:recording.typed,index:0},
    log:boss && !recording ? [] : null,
    homeStart:key==="0-0" && !won(0),
    pairUntil:s.steps?.join('').length || 0,
    get phase() { return s.solo ? (this.pair ? "return" : "single") : null; },
    get pair() { return Math.min(this.count,this.sequence.length-1) < this.pairUntil; },
    since:null, questionStart:0, shown:false, missed:false, hint:mode,
  };
  round.levels ??= recording ? recording.levels ?? growthPlan.legacy(round.stars) :
    growthPlan.levels(round.stars);
  if (infinite) round.top=$("#map").scrollTop;
  feedback.clearMiss();
  resetStrike();
  hint.value = round.hint;
  kiibo.launch();
  // ダイアログが地図のボタンに戻したフォーカスを外す。直後の空白は想起ヒントに使う。
  if ($("#world").contains(document.activeElement)) document.activeElement.blur();
  $("#world").hidden = $("#brand").hidden = shareGame.hidden = true;
  $("#run").hidden = $("#back").hidden = false;
  playMenu.hide();
  document.body.classList.add("playing","hologram");
  window.practiceDays?.sync();
  $("#back").lastChild.textContent = infinite ? " 休憩・終了" : boss ? " 中断" : " 地図";
  document.body.classList.toggle("bossBattle",boss);
  document.body.classList.toggle("endless",infinite);
  document.body.classList.toggle("romaji",!!round.romaji);
  document.body.classList.toggle("recall",round.recall);
  layoutControl("#layoutHelp",round.romaji);
  if (round.romaji) document.body.dataset.lesson = round.romaji;
  updateRomajiHelp();
  $("#level").textContent = infinite ? "ENDLESS" : trial ? "TRAINING" : boss ? "BOSS" : round.romaji || round.groups ? "第"+(s.number || round.romaji)+"島" : !onRoute(selected) ? "再挑戦" :
    "WORLD 0"+(world+1)+" / 0"+(selected+1);
  $("#location").textContent = s.name;
  $("#progress").setAttribute("aria-valuemax",infinite ? 100 : round.sequence.length);
  $("#max").textContent = infinite ? "打" : "/ "+round.sequence.length;
  round.plan = lessonDrive(round);
  for (const effect of ["crown","whale","manta","lion"]) {
    const base=prizes.find(p=>p.effect===effect);
    $("#"+effect+"Sky").style.backgroundImage='url("'+companionForm(base,companionRank(effect,round.stars)).art+'")';
  }
  round.lineup = driveLineup(round.stars,round.boss || infinite);
  // 編成確定後に並行して準備する。読み込みに失敗しても入力を待たせない。
  try { window.skyPreload?.(round.stars)?.catch?.(() => {}); }
  catch { /* 既存描画を続ける */ }
  round.od = round.lv = null;
  updateMeter();
  // 最初の出題まで中断記録は置き換えず、計測とヒントもここから始める。
  return () => {
    if (!recording) attempts().set(key,round);
    if (!infinite) window.skyMeter?.start(!!recording, !!previous);
    drawTarget();
    resumeClock(resume ? "resume" : "start");
  };
}

function drawTarget(strike) {
  if (round.orrery) orrery.label(round.count);
  if (groupTarget.draw(round,strike)) return;
  // 長文は章内の位置だけを渡す。打数表示と演出は通算のまま。
  const page=round.endless ? {romaji:round.romaji,readings:round.readings,spell:round.spell,
    recall:true,count:round.count-round.offset} : round;
  if (romaji.drawTarget(page,strike)) return;
  const { sequence, count, pair, phase } = round;
  if (round.romaji) romaji.draw(round,strike != null);
  const target = $("#target");
  target.classList.remove("threeSlots");
  // 最終打鍵でも最後の組を残し、すべて正解済みとして描く。
  const index = Math.min(count,sequence.length-1);
  const start = pair ? index - index%2 : index;
  const returnGuide = $("#returnGuide");
  returnGuide.hidden = !phase;
  if (phase) {
    target.dataset.phase = phase;
    returnGuide.textContent = pair ? "2打　同じ指で打つ" : "1打　指を戻す";
  } else {
    delete target.dataset.phase;
    returnGuide.textContent = "";
  }
  target.classList.toggle("pair",pair);
  target.replaceChildren();
  for (let i=start; i<start+(pair ? 2 : 1); i++) {
    const glyph = document.createElement("span");
    glyph.className = "glyph "+(i<count ? "done" : i===count ? "current" : "upcoming");
    // 未入力の答えは文字にも data-glyph にも置かない。
    const masked = round.recall && i >= count;
    glyph.classList.toggle("masked",masked);
    setGlyph(glyph,masked ? "?" : round.twin ? sequence[i] : sequence[i].toLowerCase());
    if (i!==count) glyph.setAttribute("aria-hidden","true");
    target.append(glyph);
  }
  // 右を打ち終えて単打に変わる瞬間も、押下の光だけは元の位置で再生する。
  if (!pair && strike === 1) {
    const slot = document.createElement("span");
    slot.className = "strikeSlot";
    slot.setAttribute("aria-hidden","true");
    target.append(slot);
  }
}

function drawHint() {
  if (!round || round.pendingStart || round.finished || (round.boss && round.since == null)) return;
  clearTimeout(hintTimer);
  const key = round.playback?.typed?.[round.spell.typed.length] ??
    round.spell?.view().next ?? round.sequence[round.count];
  if (!key) return;
  const from = origin[key] || key;
  const n = home.indexOf(from);
  const age = round.time - round.questionStart + (round.since == null ? 0 : performance.now()-round.since);
  const recall = round.recall;
  const timed = !round.playback && (round.hint === "delay" || (recall && round.hint === "always"));
  const visible = !!round.playback || (timed ? age >= 2000 || round.missed || (recall && round.shown) : round.hint === "always");
  if (!visible && timed && round.since != null) {
    hintTimer = setTimeout(drawHint, Math.ceil(2000-age));
  }
  round.shown ||= visible;
  const firstKeys = round.homeStart && visible && round.count<=2;
  const switchToSingle = round.phase === "single" && round.count === round.pairUntil;
  keyboard.classList.toggle("homeStart",firstKeys);
  $("#message").classList.toggle("singleStart",switchToSingle);
  if (round.twin) return shiftGuide.draw(key,visible);
  if (round.mixed) shiftGuide.prepare();
  else shiftGuide.reset();
  const offer = recall && !visible && timed && !((round.boss || round.endless) && round.hint==="delay");
  $("#recallHint").hidden = !offer;
  $("#finger").hidden = offer;
  const extraN=round.playback && key==="N" && round.spell?.view().optionalN;
  if (recall && visible && !extraN) {
    const glyph = $("#target .current");
    glyph.classList.remove("masked");
    setGlyph(glyph,key.toLowerCase());
  }
  if (round.mixed && !/^[A-Z]$/.test(key)) {
    shiftGuide.draw(key,visible);
    $("#recallHint").hidden=!offer;
    $("#finger").hidden=offer;
    if (!visible) $("#message").textContent="数字・記号はそのまま入力";
    return;
  }
  $("#finger").textContent = visible ? (n<4 ? "左手の" : "右手の")+fingers[n<4 ? n : 7-n] :
    offer ? "" : round.hint === "delay" ? "ヒント待機中" : "ヒントなし";
  for (const [name,el] of keys) {
    el.classList.toggle("active", visible && name === key);
    el.classList.toggle("base", visible && name === from && from !== key);
  }
  const letter = key.toLowerCase(), base = from.toLowerCase();
  const previous = round.lastHit?.key ?? round.sequence[round.count-1];
  $("#message").textContent = extraN ? "直前の「ん」に n を追加" :
    firstKeys && !round.missed ? ["手元を見ずに、f と j の突起に人さし指を置く","f 正解！　次は右の突起の j","両手の位置、ばっちり！"][round.count] :
    switchToSingle ? "ここからは1文字だけ。打ったら指を戻すだけ" :
    round.mixed && !visible ? "かなはローマ字で　空白は不要" :
    recall && !visible ? (offer ? "ローマ字で入力　スペースでヒント" : "下線のかなをローマ字で入力") :
    round.romaji && !visible ? "英字を左から順に入力" :
    round.romaji ? (key === from ? letter+" を打つ" : letter+" を打ったら、"+base+" に指を置くだけ") :
    !visible ? "画面を見たまま、自分のペースで" :
    round.phase === "return" && round.count%2 ? "同じ指で "+letter+" に戻って打つ" :
    round.phase === "return" ? letter+" を打って、同じ指で "+base+" を打つ" :
    round.phase === "single" && key !== from ? letter+" を打ったら "+base+" に指を置くだけ" :
    digitOrigin[key] ? base+" から数字段の "+key+" を打ち、"+base+" へ戻す" :
    centerOrigin[key] ? base+" の"+(key === "G" ? "右" : "左")+"となりの "+letter+" を打ち、"+base+" へ戻す" :
    key !== from ? base+" から "+(lowerOrigin[key] ? "下段の " : "")+letter+" を打ち、"+base+" へ戻す" :
    round.pair && origin[previous] === key ? $("#finger").textContent+"を "+letter+" に戻して打つ" :
    round.pair && !round.count ? "左から1文字ずつ打つ" :
    round.count === 0 ? "左の人さし指は f、右は j。指を横に並べる" :
    round.missed ? $("#finger").textContent+"で "+letter+" を押す" :
    round.count === round.sequence.length-1 ? "ラスト 1 文字！" : "指は元の位置に置いたまま打つ";
  if (round.romaji===21) {
    const i=Math.floor(round.count/6), next=round.readings[i+1];
    $("#message").textContent=(i+1)+" / "+round.readings.length+"　"+(next ? "次は　"+next : "最後のことば");
  }
  const again = visible && previous === key;
  const cue = $("#repeatCue");
  cue.hidden = !again || !!extraN;
  if (again && !extraN) {
    $("#message").textContent = (round.missed ? "" : "正解！ ")+"続けてもう1回 "+letter+" を打つ";
    placeOnKey(cue,keys.get(key));
  }
  // 往復・想起・同字連打・指の助言には、声援をかぶせない。
  kiibo.advice(!firstKeys && !again && !switchToSingle && !round.romaji && !round.phase &&
    (!visible || (!round.pair && key===from && round.count>0 && !round.missed && round.count<round.sequence.length-1)));
  if (round.playback) {
    const [ms,code] = round.playback.events[round.playback.index] || [];
    const cap = replayCaps[code];
    const to = cap && (origin[cap] || home.includes(cap)) ? cap : key;
    round.moveEnd = ms;
    renderMotion("D",origin[to] || to,to);
  } else if (visible) renderMotion("D",from,key);
  else renderMotion("A");
}
function revealLetter() {
  if (!round?.recall || round.hint === "none" || round.since == null ||
      document.hidden || $("dialog[open]") || $("#recallHint").hidden) return;
  round.shown = true;
  drawHint();
}
$("#recallHint").onclick = revealLetter;

hint.onchange = () => {
  if (!round?.trial || round.playback || round.finished || round.since==null) return;
  feedback.clearMiss();
  round.hint = hint.value;
  hint.blur();
  drawHint();
};

function updateMeter(restore = false) {
  if (restore) window.skyMeter?.resume();
  const previous = round.od;
  const level = drawDrive(round);
  const {partner,entryLevel,turn} = driveSlot(round);
  const change = partner !== round.partner;
  // 1体だけの編成でも、周回の境界では同じ仲間がもう一度応える。
  round.encore = !!round.endless && !!previous?.full && round.lineup.length===1 &&
    turn!==round.lastTurn;
  round.lastTurn=turn;
  round.arrival = previous && (round.encore || (change && (round.endless || previous.level<round.od.level))) ? partner : "";
  const refreshStill = reduced.matches && previous?.mirrors !== round.od.mirrors;
  if (restore || level !== round.lv || change || refreshStill) {
    if (round.playback && (restore || change)) round.entryAt = round.time;
    round.partner = partner;
    round.entryLevel = entryLevel;
    for (const prize of prizes) {
      const active = prize.watch ? partner===prize.effect : level>=prize.level && earnedRank(prize,round.stars);
      document.body.classList.toggle(prize.effect,active);
    }
    round.lv = level;
    const use3d = skyShow.start(level);
    const flight = $("#flight");
    if ((change || restore) && !use3d && partner==="dragon") jump(flight);
    else flight.classList.remove("hit");
    setSky(skyLevel(),use3d);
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
// 結果表示も丸める前の値で、今回届かなかった条件だけを使う。
function masterGoals(r) {
  const n = r.sequence.length, goals = [];
  if (n/(n+r.mistakes) < .9) goals.push("accuracy");
  if (r.time/n > 2000) goals.push("time");
  return goals;
}
const focusLabel=text=>text.replaceAll(" ","␣");
function missingFocus(r) {
  return [...r.focus].filter(k=>(r.firsts[k] || 0)<2).join("");
}
function rating(r) {
  const n = r.sequence.length;
  if (r.focus && (r.unaided/n<.6 || missingFocus(r))) return 1;
  if (r.hint === "none" && !masterGoals(r).length) return 3;
  return r.unaided / n >= .6 ? 2 : 1;
}
// 増やせる星は自己最高、今回の課題は規定打数での判定から示す。
function starTip(r,score,best) {
  const n = r.sequence.length;
  if (score===3) return starCount()===maxStars ? "全島でマスタークリア！" : "この島はマスタークリア！ 次はほかの島へ。";
  const need=Math.ceil(n*.6);
  if (r.hint==="always" || (r.hint==="delay" && score===2)) {
    if (best===3) return "マスターでミスなしに挑戦";
    const focus=r.focus ? "、重点「"+focusLabel(r.focus)+"」も各2回以上" : "";
    if (best===2) return "マスターで正確さ90%以上・平均1打2秒以内"+
      (r.focus ? "。一発正解"+need+"打以上"+focus : "");
    return "ハードでヒント前に一発正解"+need+"打以上"+focus;
  }
  const prefix=(score===1 && !r.focus ? modes.delay : modes[r.hint]).title+"へ　";
  if (score===1) {
    if (r.focus && missingFocus(r)) return prefix+"「"+focusLabel(missingFocus(r))+"」を各2回"+(r.hint==="delay"?"ヒント前に":"")+"一発正解";
    const cue = r.hint==="delay" ? "ヒント前の一発正解" : "一発正解";
    return prefix+cue+"をあと"+(need-r.unaided)+"打（目標"+need+"打）";
  }
  const goals = masterGoals(r);
  if (goals.includes("accuracy")) {
    const limit = Math.floor(n/9);
    return prefix+(goals.length>1 ? "まず" : "")+"ミスをあと"+(r.mistakes-limit)+"回減らす（"+limit+"回以内）";
  }
  return prefix+"合計であと"+(Math.ceil((r.time-2000*n)/10)/100).toFixed(2)+"秒短く";
}
let opened = [];
const cutin = $("#unlockCutin"), panel = $("#resultPanel");
let ignoreTapUntil = 0;
function unlockRank(p,rank=p.rank) {
  return p.special && itemSteps[p.effect].length===1 ? "" : "Lv."+rank;
}
function setUnlock(prize, others = [], quiet = false) {
  const banner = $("#unlockFinish");
  const bird = banner.querySelector(".skyBird");
  if (bird) $("#resultScore").append(bird);
  banner.replaceChildren();
  if (prize) finishBanner(banner);
  else banner.removeAttribute("aria-label");
  const extra = $("#unlockMore");
  const rank = $("#unlockRank");
  rank.textContent = prize ? unlockRank(prize) : "";
  rank.hidden = !rank.textContent;
  const partner = prize?.effect==="kiibo";
  $("#unlockArt").hidden=partner;
  kiibo.evolve(partner ? prize.rank : 0);
  extra.hidden = !others.length;
  extra.replaceChildren(...others.map(p=>{
    const row=document.createElement("span");
    row.innerHTML=effectMarkup(p.effect,p.rank);
    const title=document.createElement("b");
    title.append(starValue(p.stars)," "+p.name+" "+unlockRank(p));
    row.prepend(title);
    return row;
  }));
  cutin.hidden = !prize;
  panel.hidden = !!prize;
  if (!prize && finish.open) kiibo.win();
  finish.classList.toggle("cutin",!!prize);
  finish.classList.toggle("quietReward",!!prize && quiet);
  finish.setAttribute("aria-labelledby",prize ? "unlockFinish unlockLabel unlockName unlockRank unlockLevel unlockMore" : "resultTitle");
  if (prize) {
    cutin.dataset.effect = prize.effect;
    const evolved = prize.effect === "crown" || (prize.watch && prize.rank>1);
    const title = prize.effect==="lion" ? (prize.rank===1 ? "新しい仲間" : "レベルアップ") :
      partner ? "キーボが進化" : evolved ? ({crown:"飛龍",manta:"マンタ",whale:"クジラ"}[prize.effect]+"が進化") : prize.rank > 1 ? "レベルアップ" : "新規解放";
    if (!partner) $("#unlockArt").src = prize.art || rewardArt(prize.effect,prize.rank);
    $("#unlockLabel").replaceChildren(title+"　条件 ",starValue(prize.stars));
    $("#unlockName").textContent = prize.name;
    $("#unlockLevel").innerHTML = effectMarkup(prize.effect,prize.rank);
  } else {
    delete cutin.dataset.effect;
    $("#unlockArt").removeAttribute("src");
    $("#unlockLabel").textContent = $("#unlockName").textContent = $("#unlockLevel").textContent = "";
  }
}
function resultAction() {
  if (!cutin.hidden) return cutin;
  if (round.challengeMissed) return $("#repeatIsland");
  if (!round.advance && !$("#again").hidden) return $("#again");
  return $("#routes button") || $("#starRoute:not([hidden])") || $("#return");
}
function focusResult() {
  const button = resultAction();
  button.focus({preventScroll:true});
  // 低い画面で Enter の対象が隠れた場合だけ、必要な分だけスクロールする。
  if (cutin.hidden) button.scrollIntoView({block:"nearest",inline:"nearest"});
}
function showEnding() {
  if (!round?.ending || !finish.open || !cutin.hidden) return;
  const kind=round.ending;
  delete round.ending;
  watchEnding(kind,true);
}
function revealResult() {
  if (!finish.open || cutin.hidden) return;
  setUnlock(null);
  focusResult();
  showEnding();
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

// 直近の島の出題だけを復習する。誤って押したキーは保持しない。
const encore=(()=>{
  const entry=document.createElement("button");
  entry.id="encoreStart";
  entry.className="slate";
  entry.textContent="ミスを復習";
  entry.setAttribute("aria-haspopup","dialog");
  entry.setAttribute("aria-describedby","encoreNote");
  entry.hidden=true;
  $("#return").after(entry);
  const panel=document.createElement("dialog");
  panel.id="encore";
  panel.setAttribute("aria-labelledby","encoreTitle");
  panel.setAttribute("aria-describedby","encoreNote");
  panel.innerHTML=`
    <h2 id="encoreTitle">キーボと復習</h2>
    <p id="encoreNote">ミスしたお題を約15打。成績はそのままです。</p>
    <div class="echoCrew"><span></span><strong role="status"></strong></div>
    <div class="echoCount"></div>
    <div class="echoText"></div>
    <div class="echoKeys" hidden></div>
    <p class="echoHelp"></p>
    <button class="slate">成績に戻る</button>`;
  document.body.append(panel);
  const find=s=>panel.querySelector(s);
  const reading=find(".echoText"), keyRow=find(".echoKeys");
  const waiting=document.createElement("span");
  waiting.className="echoWait";
  waiting.innerHTML='<span class="glyph masked" aria-hidden="true">？</span>ローマ字で入力';
  let deck,at,index,spell,done,total,timer,reaction,release;

  function miss(r) {
    if (r.boss || r.trial || r.endless || r.playback) return;
    const list=r.review ??= [];
    if (list.length===3) return;
    let target,example;
    if (r.spell) {
      // 拗音と促音を切らない。「ん」は次の音を含めて n / nn の条件を保つ。
      const kana=r.readings.join("").match(/[^ ][ゃゅょ]?/gu);
      let i=0,end=0;
      while (end+r.reviewSteps[i].length<=r.count) end+=r.reviewSteps[i++].length;
      if (kana[i-1]==="っ") i--;
      let j=i;
      while (j+1<kana.length && ["っ","ん"].includes(kana[j])) j++;
      const part=(a,b)=>({text:kana.slice(a,b).join(""),steps:r.reviewSteps.slice(a,b)});
      target=part(i,j+1);
      let start=Math.max(0,i-1);
      if (kana[start-1]==="っ") start--;
      let stop=j+1;
      if (!i && stop<kana.length) {
        while (stop+1<kana.length && ["っ","ん"].includes(kana[stop])) stop++;
        stop++;
      }
      example=part(start,stop);
    } else {
      const pos=r.count;
      const size=r.pair ? 2 : 1;
      const start=pos-pos%size;
      const part=(a,b)=>({text:r.sequence.slice(a,b).join("")});
      target=part(start,start+size);
      target.returning=r.phase==="return";
      const phrase=r.groups?.find(g=>g.length>1 && (r.twin?g:g.toUpperCase()).includes(target.text));
      example=phrase ? {text:r.twin?phrase:phrase.toUpperCase()} :
        start ? part(Math.max(0,start-size),start+size) : part(0,2*size);
    }
    if (!list.some(x=>x.target.text===target.text)) list.push({target,example});
  }
  function offer(r) { entry.hidden=!r.review?.length; }
  function size(card) { return card.steps?.join("").length ?? card.text.length; }
  function react(motion,message) {
    const model=find(".echoCrew span").firstElementChild;
    if (model) model.dataset.motion=motion;
    find("strong").textContent=message;
  }
  function row(node,parts,focus,keys) {
    node.dataset.length=parts.length;
    node.replaceChildren(...parts.map((char,i)=>{
      const cell=document.createElement("span");
      cell.className=i<focus?"done":i===focus?"current":"upcoming";
      if (keys) {
        cell.classList.add("glyph");
        setGlyph(cell,char);
      } else cell.textContent=char;
      return cell;
    }));
  }
  function clearReaction() {
    clearTimeout(release);
    reaction?.classList.remove("hit","miss");
    reaction=null;
  }
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) clearReaction();
  });
  function respond(cell,correct) {
    reaction=cell;
    reaction.classList.add(correct?"hit":"miss");
    release=setTimeout(clearReaction,300);
  }
  function render(assisted=false) {
    clearTimeout(timer);
    const card=deck[at], view=spell?.view();
    const timed=round.hint==="delay" || (round.recall && round.hint==="always");
    const visible=round.hint!=="none" && (!timed || assisted);
    const text=spell || round.twin ? card.text : card.text.toLowerCase();
    if (spell) {
      let focus=0,n=view.progress;
      while (n>=card.steps[focus].length) n-=card.steps[focus++].length;
      row(reading,text.match(/.[ゃゅょ]?/gu),focus,false);
      // 通常問題の綴りは見本。想起ではヒントを出すまで属性にも答えを残さない。
      if (round.recall && !visible) {
        delete keyRow.dataset.length;
        keyRow.replaceChildren(waiting);
      } else row(keyRow,[...view.keys.toLowerCase()],view.index,true);
    } else row(reading,[...text.replaceAll(" ","␣")],index,true);
    find(".echoCount").textContent=(card.apply?"応用":"復習")+"　"+done+" / "+total+" 打";
    const key=card.text[index];
    let help="";
    if (spell) {
      if (round.recall && !visible && timed) help="スペースでヒント";
    } else if (key===" ") help="␣ は半角スペース";
    else if (round.twin && /[A-Z]/.test(key) && visible) help="Shift ＋ "+key.toLowerCase();
    else if (round.groups && !round.twin) help="数字はキーボードの上の列";
    else if (card.returning) help="同じ指で戻って、両方打つ";
    find(".echoHelp").textContent=help;
    if (timed && !assisted && (round.recall || round.twin)) timer=setTimeout(()=>render(true),2000);
  }
  function next() {
    const card=deck[at];
    index=0;
    spell=card.steps ? spelling.create([card.text],card.steps) : null;
    render();
  }
  entry.onclick=()=>{
    if (!finish.open || !round?.review?.length) return;
    const list=round.review;
    deck=list.map(x=>x.target);
    total=deck.reduce((n,c)=>n+size(c),0);
    // 一文字だけの連打に偏らないよう、短い用例を挟む。最後まで組を切らない。
    const examples=list.map(x=>({...x.example,apply:true}));
    const cycle=[...deck,...examples];
    const last=examples.pop();
    total+=size(last);
    for (const card of examples) {
      if (total+size(card)<=17) {
        deck.push(card);
        total+=size(card);
      }
    }
    for (let i=0;total<15;i++) {
      const card=cycle[i%cycle.length];
      if (total+size(card)>17) break;
      deck.push(card);
      total+=size(card);
    }
    deck.push(last);
    at=done=0;
    panel.classList.remove("complete");
    panel.classList.toggle("kana",!!round.spell);
    keyRow.hidden=!round.spell;
    const stars=starCount();
    find(".echoCrew span").replaceChildren(KiiboArt.create(itemLevel("kiibo",stars),itemLevel("diadem",stars)>0));
    react("hello","いっしょにもう一度！");
    next();
    panel.showModal();
  };
  function back() {
    clearTimeout(timer);
    clearReaction();
    reading.replaceChildren();
    keyRow.replaceChildren();
    panel.classList.remove("complete","kana");
    panel.close();
    deck=spell=null;
    focusResult();
    round.resultReady=new Event("ready").timeStamp+350;
    ignoreTapUntil=performance.now()+350;
  }
  panel.oncancel=e=>{e.preventDefault();back();};
  find("button").onclick=back;
  function input(event) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.key==="Tab") return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.key==="Escape" || event.key==="Enter") return back();
    if (done===total || document.hidden) return;
    if (round.recall && event.key===" ") {
      if (round.hint!=="none") render(true);
      return;
    }
    const letter=round.twin ? shiftGuide.input(event) :
      round.groups && /^(Digit|Numpad)/.test(event.code) ? rowDigit(event) :
      event.code==="Semicolon" ? ";" : /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.key.toUpperCase();
    if (letter==null || letter.length>1) return;
    clearReaction();
    const extraN=letter==="N" && spell?.view().optionalN;
    const hit=spell?.hit(letter);
    const correct=spell ? !!hit : deck[at].text[index]===letter;
    if (sound.getAttribute("aria-pressed")==="true") soundOnly("encore",{tone:dopa.tone(),miss:!correct});
    if (!correct) {
      react("miss","ここからもう一度！");
      render(true);
      return respond(keyRow.querySelector(".current") || reading.querySelector(".current"),false);
    }
    const progress=hit ? hit.progress : index+1;
    done+=progress-index;
    index=progress;
    if (done===total) {
      clearTimeout(timer);
      panel.classList.add("complete");
      find(".echoCount").textContent=total+" / "+total+" 打";
      reading.textContent="クリア！";
      keyRow.replaceChildren();
      find(".echoHelp").textContent="Enter で成績に戻る";
      react("win","やったね、相棒！");
    } else if (index===size(deck[at])) {
      at++;
      react("cheer",deck[at].apply?"続けて打ってみて！":"その調子！");
      next();
    } else {
      react("idle","いいね！");
      render();
      // 同じ組に残った入力済みキーだけを押す。任意の n は前の音に属する。
      const struck=(spell ? keyRow : reading).children[hit ? hit.strike : index-1];
      if (!extraN && struck?.matches(".glyph.done")) respond(struck,true);
    }
  }
  function navigate(event) {
    if (panel.open) { input(event);return true; }
    return false;
  }
  return {miss,offer,navigate};
})();

// 解放の有無にかかわらず、完走の見出しと同じ完成星座を使う。
function finishBanner(host) {
  const last=!round?.boss && selected===worlds[world].stages.length-1;
  const bird=last && $("#resultScore > .skyBird");
  const place=document.createElement("span"), word=document.createElement("strong");
  host.classList.toggle("worldClear",last);
  place.className="finishPlace";
  word.className="finishWord";
  place.textContent=round?.boss ? battles[battle.key].name :
    last ? "WORLD "+(world+1)+"　"+worlds[world].name : stage().name;
  word.textContent=last ? "WORLD CLEAR!" : "FINISH!";
  host.setAttribute("aria-label",place.textContent+(last ? " クリア" : " 完走"));
  host.append(place);
  if (bird) host.append(bird);
  host.append(word);
  return bird;
}

// 解放のない島とボスだけ、一定時間で成績へ進む。
function playIslandFinish(done) {
  const played=round;
  const dialog=document.createElement("dialog");
  dialog.id="islandFinish";
  // 最終打の反動は完走合図の背面で続ける。同じ本体を移し、早送り時も成績へ持ち越さない。
  const enemy=played.boss && $(played.orrery ? ".orrerySky > svg" : ".eclipseFace");
  const home=enemy && enemy.parentNode;
  if (home) dialog.append(enemy);
  const bird=finishBanner(dialog);
  document.body.append(dialog);

  let frame, timer, started, remaining=dialog.classList.contains("worldClear") ? 1600 : 1500;
  function pause() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    if (timer!=null) remaining-=performance.now()-started;
    frame=timer=null;
  }
  function dismiss() {
    pause();
    document.removeEventListener("visibilitychange",visibility);
    if (home) {
      for (const shot of enemy.getAnimations()) shot.cancel();
      home.prepend(enemy);
    }
    dialog.close();
    dialog.remove();
  }
  function advance(event) {
    if (!dialog.isConnected) return;
    dismiss();
    if (played!==round) return;
    if (bird) $("#resultScore").append(bird);
    if (event) {
      guardRepeat(event,document);
      round.resultReady=new Event("ready").timeStamp+350;
    }
    done();
  }
  function visibility() {
    if (document.hidden) return pause();
    if (frame!=null || timer!=null) return;
    // 初回とタブ復帰時は、描画の機会を一度挟んでから表示時間を計る。
    frame=requestAnimationFrame(()=>{
      frame=requestAnimationFrame(()=>{
        frame=null;
        if (document.hidden) return;
        started=performance.now();
        timer=setTimeout(advance,remaining);
      });
    });
  }
  dialog.onclick=advance;
  dialog.oncancel=event=>{event.preventDefault();advance(event);};
  dialog.onkeydown=event=>{
    if (event.metaKey || event.ctrlKey || event.altKey || !["Enter"," ","Escape"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat && !event.isComposing) advance(event);
  };
  dialog.showModal();
  document.addEventListener("visibilitychange",visibility);
  visibility();
  return dismiss;
}

function complete() {
  clearStartCue();
  if (round.finished) return;
  round.finished = true;
  window.skyMeter?.finish(round.boss);
  // 録画は完了表示が消えるまで最終フレームと仲間を残す。片付けは replay.stop に集約。
  if (round.playback) {
    renderMotion("A");
    return emitCue("finish");
  }
  feedback.reset();
  if (round.twin) shiftGuide.reset();
  document.body.classList.remove("dragon","whale","crown","manta","lion");
  $("#flight").classList.remove("hit");
  const quietReward=$("#quality").value==="0" || document.body.classList.contains("lightFX");
  skyShow.stop();
  if (round.boss) {
    renderMotion("A");
    setSky(0,false);
    return battle.complete();
  }
  const s = stage();
  const key = id(), score = rating(round);
  const level = Object.keys(modes).indexOf(round.hint)+1;
  round.challengeMissed = score < level;
  round.advance = !won(selected);
  const before = starCount(), previous = records[key] || 0;
  const locked = ascentBands(worlds).flat().filter(({i,w}) => !unlocked(i,w));
  attempts().delete(key);
  // 旧版ですでに10島を終えた人だけが旧戦を持つ。新規到達は島と同時に保存する。
  const hadTen=clearedThrough(10), hadKeys=bossReady();
  if (!Object.keys(records).length) profiles[current].lastIsland = key;
  if (key==="romaji-zenith" && round.advance) profiles[current].vowelFirst=true;
  records[key] = Math.max(score,previous);
  if (s.focus) profiles[current].course=2;
  delete profiles[current].relearn;
  if (!hadTen && clearedThrough(10)) profiles[current].newRoute ??= true;
  // 獲得額とクリア記録は一度の書き込みで確定する。
  const player=profiles[current], amount=dopa.reward(round);
  const updated=profiles.slice();
  const days=window.practiceDays?.award(player,round) ?? player.days;
  updated[current]={...player,world:onRoute(0) ? world : player.world,dopa:dopa.credit(player,amount),days};
  let credited=false;
  try {
    if (writeProfiles(updated)) {
      Object.assign(player,updated[current]);
      credited=true;
    }
  } catch { /* 保存できない場合は記録のみこの画面で保持する */ }
  updatePrizes();
  const newBattle=before<battles.orrery.min && bossReady("orrery");
  const encounter=key==="symbol-46" ? "signal" : newBattle || key==="twin-40" ? "orrery" :
    key==="story-bells" ? "story" : key==="romaji-zenith" ? "words" : mapBattle;
  const challenge=$("#bossFromResult");
  challenge.dataset.encounter=encounter;
  challenge.textContent="ボス戦　"+battles[encounter].name;
  challenge.hidden = !bossReady(encounter) || (encounter===mapBattle && hadKeys && key !== "extra-lower-all");
  const total = starCount(), gain = total-before;
  const passed = newRewards(before,total);
  // 同時に条件を満たしたときは、新しい演出を主役にして1画面でまとめて祝う。
  const prize = passed.find(p => p.rank === 1) || passed.find(p => p.watch) || passed[0];
  const prizeButton = $("#prizeResult");
  prizeButton.classList.toggle("discovered",!!prize);
  prizeButton.hidden = false;
  const news = passed.map(p => rewardTitle(p)+(p.rank === 1 ? " 解放！" : " 達成！")).join("　");
  prizeButton.innerHTML = "<b></b><span></span>"+icon("go");
  prizeButton.querySelector("b").textContent="コレクション";
  const notice=prizeButton.querySelector(":scope > span");
  if (news) notice.append(news,document.createElement("br"));
  notice.append(...nextPrizeDisplay(total));
  opened = locked.filter(({i,w}) => unlocked(i,w)).map(s => s.key);
  const best = records[key];
  const choices = destinations();
  const gardenChoice = choices.length===2 && choices.every(c=>gardenPaths.includes(c.key));
  const arenaNews = [];
  if (newBattle) {
    const announcement=document.createDocumentFragment();
    // 通信戦と同時なら天球儀のボタンがないため、アリーナからの入口を案内する。
    announcement.append(starValue(battles.orrery.min),encounter==="orrery" ? "でボス戦を解放" :
      "で「"+battles.orrery.name+"」を解放（アリーナの「ボス」）");
    arenaNews.push(announcement);
  }
  const alphabetComplete = !hadKeys && bossReady();
  if (alphabetComplete) arenaNews.push("ボス戦「"+battles.keys.name+"」を解放");
  if (round.advance && key==="symbol-46") arenaNews.push("アリーナに「星雲の通信塔」が開いた");
  if (round.advance && key==="amber-32") arenaNews.push("アリーナに「軌道計算室」が開いた");
  const twinComplete = round.advance && key === bridgeId && bridgeReady(records);
  const allComplete = round.advance && journeyComplete();
  const starRoute = !round.advance || allComplete ? starDestination() : null;
  // 最後の島で★もそろったときは、上位の終幕だけを自動再生する。
  if (before<maxStars && total===maxStars) round.ending="perfect";
  else if (allComplete) round.ending="clear";
  finish.classList.toggle("twinComplete",twinComplete);
  finish.classList.toggle("allComplete",allComplete);
  function travel(event,{i,w}) {
    if (!finish.open || !unlocked(i,w)) return;
    guardRepeat(event,difficulty);
    const from = id();
    closeResult();
    world = w;
    rememberIsland(i);
    showMap(i,opened,from);
  }
  if (s.romaji) romaji.result(round);
  $("#message").textContent = "CLEAR";
  renderMotion("A");
  ignoreTapUntil = 0;
  encore.offer(round);
  emitCue("finish");
  function showResult() {
    setUnlock(prize,passed.filter(p => p !== prize),quietReward);
    finish.showModal();
    window.celebrateResult(round,{level,score,previous,best,credited,choices,starRoute,gardenChoice,travel,
      opened,arenaNews,alphabetComplete,allComplete,
      total,gain,coins:credited ? amount : 0,balance:dopa.wallet(player.dopa).balance,tip:starTip(round,score,best)});
    focusResult();
    showEnding();
  }
  if (prize) {
    // 解放音は完走音の開始から1.29秒後。通知を続けて渡し、同じ画面で待つ。
    emitCue("unlock",{upper:passed.some(p=>p.watch && p.rank===3)});
    showResult();
  } else playIslandFinish(showResult);
}
function answer(letter,event,acceptedAt,recordedMiss=false) {
  // ヘルプを閉じた直後は close 通知よりキー入力が先に届くことがある。
  if (round.pendingStart || round.finished || (round.boss && (round.since == null || document.hidden))) return;
  if (round.since == null) {
    resumeClock();
    if (round.since == null) return;
  }
  if (!round.playback) window.skyMeter?.input();
  const choices=round.spell?.view().choices;
  const accepted=round.spell?.hit(letter);
  const key=accepted?.key ?? round.sequence[round.count];
  if (recordedMiss || (round.spell ? !accepted : letter!==key)) {
    round.ratedCombo=0;
    round.combo = 0;
    drawCombo(round);
    encore.miss(round);
    round.mistakes++;
    round.missed = true;
    if (round.boss && !round.playback) {
      const cap=pressedCap(keys,event)?.dataset.key;
      recordBeat((choices ? choices.includes(cap) : !round.signal && cap===key) ? 1 : Math.max(1,replayCaps.indexOf(cap)),performance.now());
    }
    pulseKey();
    feedback.miss(event);
    drawHint();
    emitCue("miss");
    return;
  }
  feedback.clearMiss();
  acceptedAt ??= performance.now();
  pauseClock("next",acceptedAt);
  if (round.boss) recordBeat(0,acceptedAt);
  // 規定の綴りで評価し、受け付けた打鍵すべてに音・光・コンボで応える。
  const progress=accepted ? (round.offset || 0)+accepted.progress : round.count+1;
  const units=progress-round.count;
  // 同じ評価位置で別綴りを続けても、すでに出したヒントや誤打は取り消さない。
  round.assisted ||= round.shown || round.missed || (round.hint==="delay" && round.time-round.questionStart>=2000);
  if (round.hint!=="always" && !round.assisted) {
    round.unaided+=units;
    if (round.focus?.includes(key)) round.firsts[key]=(round.firsts[key] || 0)+1;
  }
  if (units) round.assisted=false;
  // 次の組に進む前に、実際に打った側を記録する。
  const strike=accepted?.strike ?? (round.pair ? round.count%2 : 0);
  round.lastHit=accepted;
  round.count=progress;
  if (round.endless) endless.advance(round,units);
  round.ratedCombo+=units;
  round.ratedBest=Math.max(round.ratedBest,round.ratedCombo);
  round.combo++;
  round.bestCombo = Math.max(round.bestCombo,round.combo);
  round.missed = round.shown = false;
  round.questionStart = round.time;
  const previous = round.od;
  updateMeter();
  const cap=round.twin || round.mixed ? shiftGuide.cap(key) : key;
  strikeKey(keys.get(cap),round.lv);
  pulseKey(cap);
  skyShow.pulse();
  drawTarget(strike);
  const target = $("#target");
  target.dataset.strike = target.dataset.groupStrike ?? strike;
  target.dataset.power = round.lv;
  jump(target);
  if (!round.endless && round.count === round.sequence.length) {
    $("#repeatCue").hidden = $("#recallHint").hidden = true;
    complete();
    // 結果の描画や保存に時間がかかっても、表示後から猶予を取る。
    round.resultReady = new Event("ready").timeStamp + 400;
    return;
  }
  // ボス戦では打鍵に伴う表示更新の時間も含めて連続で計る。
  resumeClock(null,round.boss ? acceptedAt : performance.now());
  emitCue("hit",{up:round.od !== previous || !!round.arrival});
  if (round.lv >= 3 && (!round.endless || $("#particles").childElementCount<180)) burst(round.lv*3);
}

window.addEventListener("keydown", event => {
  if ($("#finale[open]")) return;
  if (round?.playback) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat && !event.isComposing && ["Escape","Enter"," "].includes(event.key)) replay.stop();
    return;
  }
  // 地図の F 直接開始や難易度選択の前から押していた Shift も引き継ぐ。
  if (event.isComposing) return;
  if (!event.repeat && !finish.open && feedback.shift(event,true)) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if ($("#replayShare").open || receivingReplay) {
    if (event.repeat && ["Enter"," ","Escape"].includes(event.key)) event.preventDefault();
    return;
  }
  if (encore.navigate(event)) return;
  // 終端の打鍵に続いた決定キーを次の画面へ渡さない。選び直した後はすぐ決定可。
  const resultOpen = finish.open || $("#bossResult").open;
  if (resultOpen && round?.finished && event.timeStamp < round.resultReady &&
      ["Enter","Escape"," "].includes(event.key)) {
    event.preventDefault();
    return;
  }
  if (playMenu.navigate(event)) {
    if (!event.repeat && resultOpen && event.key.startsWith("Arrow")) round.resultReady=0;
    if (!event.repeat && event.key==="Tab" && round && !round.finished) round.menuReady=event.timeStamp+350;
    return;
  }
  // 無限演習中は上部にフォーカスを移してもスペースはヒント専用。
  // 休憩や設定のダイアログでは選択欄やボタンの標準操作を保つ。
  if (round?.endless && event.key===" " && !$("dialog[open]")) {
    event.preventDefault();
    if (!event.repeat) revealLetter();
    return;
  }
  if (event.key===" " && event.target.closest?.("header") && event.timeStamp < round?.menuReady) {
    event.preventDefault();
    return;
  }
  // キーの長押しで、次の画面の操作まで決定しない。
  if (event.repeat && (players.open || shareDialog.open) && ["Enter"," ","Escape"].includes(event.key)) {
    event.preventDefault();
    return;
  }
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
  if ($("dialog[open]") || event.target === hint || event.target.closest?.("#altitudeRail")) return;
  if (event.repeat) {
    if (["Space","Enter"].includes(event.code) || [" ","Enter"].includes(event.key)) event.preventDefault();
    return;
  }
  const key = event.code === "Semicolon" ? ";" :
    /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.key?.toUpperCase();
  if (!round) {
    // 停止待ちの間に確定した場合、以前の島やボス入口への既定のクリックを止める。
    const synced = settleAscent();
    if (synced && ["Enter"," "].includes(event.key) && event.target.closest?.("#map button,#nextBand")) {
      event.preventDefault();
      // キーボを決定したときは、移動先の島や相棒に操作を持ち越さない。
      if (event.target !== $("#kiiboTap")) pickMode();
      return;
    }
    if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) {
      event.preventDefault();
      navigateAscent(event.key);
    } else if (event.key === "Enter" && !event.target.closest?.("button")) {
      event.preventDefault();
      pickMode();
    } else if (key === "F" && !world && !selected && !won(0) && !attempts().has(id())) {
      event.preventDefault();
      startStage();
      answer(key,event);
    }
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    return $("#back").click();
  }
  if (round.pendingStart && !event.target.closest?.("header")) {
    event.preventDefault();
    return;
  }
  if (event.key === " " && event.target.matches("button:focus-visible") &&
      !(round.twin && round.sequence.includes(" "))) return;
  // 想起の空白は手動ヒント専用。旧録画の誤打は従来どおり answer で再生する。
  if (round.recall && event.key === " ") {
    event.preventDefault();
    if (!$("#recallHint").hidden) revealLetter();
    return;
  }
  if (key?.length === 1) playMenu.hide();
  if (["Tab","Enter","CapsLock","Control","Alt","Meta"].includes(event.key)) return;
  event.preventDefault();
  if (round.twin || (round.mixed && !/^Key[A-Z]$/.test(event.code))) {
    const letter=shiftGuide.input(event);
    if (letter!=null) answer(letter,event);
    return;
  }
  if ((round.groups || round.orrery) && (/^(Digit|Numpad)[0-9]$/.test(event.code) || /^[0-9]$/.test(key))) {
    const digit = rowDigit(event);
    if (digit) answer(digit,event);
    return;
  }
  if (key?.length === 1) answer(key,event);
});
const soundKey = "dopada.sound.v1";
function displaySound(enabled) {
  dopa.soundState(enabled);
  sound.setAttribute("aria-pressed",enabled);
  sound.innerHTML = icon(enabled ? "soundIcon" : "muteIcon");
}
let pendingSound = read(soundKey) === true;
displaySound(pendingSound);
// 自動再生を避け、保存済みのONは最初の操作で音源にも反映する。
function restoreSound(event) {
  if (!pendingSound || document.hidden) return;
  if ((event.composedPath().includes(sound) || event.composedPath().includes($("#shopSound"))) &&
      (event.type !== "keydown" || ["Enter"," "].includes(event.key))) return;
  pendingSound = false;
  emitCue("enable");
}
for (const type of ["keydown","touchend","click"]) window.addEventListener(type,restoreSound,true);
sound.onclick=toggleSound;
function toggleSound() {
  if (receivingReplay) return;
  const enabled = sound.getAttribute("aria-pressed") !== "true";
  pendingSound = false;
  displaySound(enabled);
  emitCue(enabled ? "enable" : "disable");
  try { localStorage.setItem(soundKey,JSON.stringify(enabled)); }
  catch { /* このページでは切り替えた状態を保つ */ }
};
$("#help").onclick = () => {
  guide.showModal();
  if (round?.boss) battle.pause("途中でヘルプを開いた");
  else pauseClock("guide");
};
guide.onclose = () => round?.boss ? battle.resume() : resumeClock();
// Esc直後の次打を非同期のclose通知待ちで落とさない。
guide.oncancel = event => {
  event.preventDefault();
  guide.close();
  guide.onclose();
};
function closeResult() {
  finish.close();
  finish.classList.remove("twinComplete","allComplete");
  $("#routes").replaceChildren();
  delete $("#resultTitle .isleArt").dataset.isle;
}
function returnToMap() {
  closeResult();
  showMap(selected,opened);
}
$("#return").onclick = returnToMap;
finish.oncancel = event => {
  event.preventDefault();
  if (!cutin.hidden) revealResult();
  else returnToMap();
};
// レベル選択中も完走済みのラウンドはそのまま。成績に戻っても再採点しない。
function chooseHigherLevel(button) {
  finish.close();
  pickMode(Math.min(2,records[id()]));
  $("#backToResult").onclick=()=>{
    difficulty.close();
    finish.classList.add("islandResult");
    finish.showModal();
    button.focus();
  };
}
function leaveLevelPicker() {
  difficulty.close();
  if (!$("#backToResult").hidden) returnToMap();
}
$("#difficulty .close").onclick=leaveLevelPicker;
difficulty.oncancel=event=>{
  event.preventDefault();
  leaveLevelPicker();
};
$("#again").onclick = event => chooseHigherLevel(event.currentTarget);
$("#repeatIsland").onclick = event => {
  if (!finish.open || !cutin.hidden || !round?.finished || document.hidden) return;
  // 認定や自己最高が異なる場合も、直前に選んだレベルで新しい問題を始める。
  const mode=round.hint;
  guardRepeat(event,$("#run"));
  closeResult();
  clearStage();
  startStage(false,mode);
  flashStart();
};
$("#endingAgain").onclick = () => watchEnding(starCount()===maxStars?"perfect":"clear",true);
$("#resultMore").onclick = event => {
  event.currentTarget.focus({preventScroll:true});
  const details=$("#resultDetails");
  details.showModal();
  details.scrollTop=0;
};
// 試験は練習のセッションを使わない。保存が確定するまで地図や解放状態も変えない。
function examAvailable(w) {
  return worlds[w] && onRoute(0,w) && worlds[w].stages.some(s=>!records[s.id]) &&
    worlds.slice(0,w).every(region=>region.stages.every(s=>records[s.id]));
}
function passExam(w) {
  if (!examAvailable(w) || receivingReplay || saveConflict) return null;
  const before=starCount(), scores={...records};
  for (const s of worlds[w].stages) scores[s.id] ||= 1;
  const total=starCount(scores);
  if (total===before) return {total,gain:0,news:[]};
  const next=profiles.slice(), player={...profiles[current],records:scores};
  if (!clearedThrough(10) && bridgeKeys.slice(0,10).every(key=>scores[key])) player.newRoute ??= true;
  if (!records["romaji-zenith"] && scores["romaji-zenith"]) player.vowelFirst=true;
  if (w>=6) {
    player.course=2;
    delete player.relearn;
  }
  next[current]=player;
  try { if (!writeProfiles(next)) return null; }
  catch { return null; }
  profiles[current]=player;
  records=scores;
  const news=newRewards(before,total).map(rewardTitle);
  if (w===7) news.push("アリーナ「星雲の通信塔」");
  if (before<battles.orrery.min && bossReady("orrery")) news.push(battles.orrery.name+"（アリーナの「ボス」）");
  return {total,gain:total-before,news};
}
const exams = createExams();
const playMenu = createPlayMenu();
const replay = createBattleReplay();
const battle = createBossBattle();
if (receivingReplay) replay.receive();
else restoreMap();
