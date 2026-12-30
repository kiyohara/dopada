// node tests/replay-link.cjs
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const root="http://example.invalid:8080/game/";
const location={href:root+"?test=1#start"};
const game={URL,location,atob,btoa,$:()=>null};
const source=["phrases","voyage","story","romaji","spelling","growth-plan","drive","orrery","boss","replay","replay-link"]
  .map(file=>fs.readFileSync(require.resolve("../public/js/"+file+".js"),"utf8")).join("\n");
// 製品の公開APIを増やさず、従来の出力と短縮版を同じ入力で比較する。
vm.runInNewContext(source.replace("return {encode,decode,url,","return {encode,decode,url,encodeVersion,")+"\nconst romaji=createRomaji();this.api={growthPlan,romaji,story,replayLink,replayCaps};",game);
const {romaji,story,replayLink:link,replayCaps}=game.api;
const prefix="#replay=";
const plain=obj=>JSON.parse(JSON.stringify(obj));

function recording(questions,typed) {
  let ms=0;
  const events=[];
  for(let i=0;i<(typed ?? questions).length;i++) {
    if(i%31===3) events.push([ms+=123,replayCaps.indexOf("Space")]);
    if(i===28) events.push([ms,1],[ms,-2]);
    events.push([ms+=150+(i*73%251),0]);
  }
  return {v:1,stars:37,mode:"delay",questions,events,...(typed===undefined ? {} : {typed})};
}

function roundTrip(key,data) {
  const before=plain(data);
  const hash=link.encode(key,data);
  assert.match(hash,/^#replay=[A-Za-z0-9_-]+$/);
  assert.deepEqual(plain(link.decode(hash)),{key,data});
  assert.equal(link.url(key,data),root+hash);
  assert.equal(link.encode(key,{...data,name:"Test",device:"Demo",id:23,savedAt:42,records:{}}),hash);
  assert.deepEqual(plain(data),before);
  if(data.typed===undefined) assert.ok(game.readBattleReplay(data,138,key),"従来の録画に適合");
  return hash;
}
const words=romaji.wordBattle().steps.join("");
const route=story.battle(), canonical=route.steps.join("");
const alt=route.steps.map(k=>({SI:"SHI",TI:"CHI",TU:"TSU",HU:"FU",ZI:"JI",SYO:"SHO"})[k]||k).join("");
const short=canonical.replace("NNDE","NDE");
assert.ok(short.length<canonical.length);
const training=recording(game.trainingKeys());
const old=recording(game.bossQuestions().join(""));
let count=0;
const rest=old.events.findIndex(([,code])=>code===0 && ++count===40);
old.events.splice(rest+1,0,[old.events[rest][0],-1]);
const examples=[
  ["training",{...training,mode:"always",stars:0}],
  ["eclipse1",old],
  ["keys",{...recording(game.bossQuestions("keys").join("")),mode:"none",stars:90}],
  ["words",recording(words)],["words",recording(words,words)],
  ["story",recording(canonical)],["story",recording(canonical,canonical)],["story",recording(canonical,alt)],
  ["story",recording(canonical,short)],
];
for(const [key,data] of examples) {
  const hash=roundTrip(key,data);
  const n=(data.typed ?? data.questions).length;
  const oldHash=link.encodeVersion(key,data,1);
  assert.deepEqual(plain(link.decode(oldHash)),{key,data});
  assert.deepEqual(plain(link.decode(link.encodeVersion(key,data,2))),{key,data});
  assert.ok(hash.length<oldHash.length);
  console.log(key,n+"打",root.length+oldHash.length,"→",root.length+hash.length,"文字（URL全体）");
  assert.ok(hash.length<2048);
  assert.equal(link.decode(hash.slice(0,-1)),null);
  for(const i of [8,13,Math.floor(hash.length/2),hash.length-1]) {
    assert.equal(link.decode(hash.slice(0,i)+(hash[i]==="A"?"B":"A")+hash.slice(i+1)),null);
  }
}

// 旧録画の「ふ」でFが誤打になった履歴は保持。新規の両綴りでは誤打にできない。
const past=recording(canonical);
const f=canonical.indexOf("HU");
assert.ok(f>0);
let hits=0;
const index=past.events.findIndex(([,c])=>c===0 && hits++===f);
past.events.splice(index,0,[past.events[index-1][0],replayCaps.indexOf("F")]);
roundTrip("story",past);
assert.equal(link.encode("story",{...past,typed:canonical}),null);
assert.equal(link.encode("story",recording(canonical,"X"+alt.slice(1))),null);
assert.equal(link.encode("story",recording(canonical,alt.slice(0,-1))),null);
assert.equal(link.encode("story",recording(canonical,alt+"X")),null);

// まばらな長い停止で64件単位の間隔が膨らむときは短い第1版を使う。
let elapsed=0;
const pauses={...training,events:Array.from({length:100},(_,i)=>[elapsed+=i%64===0 ? 30000 : 120,0])};
assert.ok(link.encodeVersion("training",pauses,2).length>link.encodeVersion("training",pauses,1).length);
assert.equal(roundTrip("training",pauses),link.encodeVersion("training",pauses,1));

// 同時打鍵、最長間隔、途中停止、最大イベント数。
const full=Array.from({length:4096-100},(_,i)=>[i*3,i%3===0?-2:1]);
for(let i=0;i<100;i++) full.push([i<35?12000:86400000,0]);
roundTrip("training",{...training,events:full});
assert.equal(link.encode("training",{...training,events:[[0,1],...full]}),null);
const zero={...training,events:Array.from({length:100},()=>[0,0])};
const reference=roundTrip("training",zero);
// 第1版では数字は誤打として記録できるが、正解の出題には含めない。
const digit = replayCaps.indexOf("0");
assert.equal(digit,28);
roundTrip("training",{...zero,stars:90,events:[[0,digit],...zero.events]});
const numeric={...zero,questions:"0"+zero.questions.slice(1)};
assert.equal(link.encode("training",numeric),null);
assert.ok(!game.readBattleReplay(numeric,90,"training"));
assert.ok(!game.readBattleReplay({...zero,stars:91},90,"training"));
for(const stars of [102,103,119,120]) roundTrip("training",{...zero,stars});
for(const patch of [{v:2},{stars:-1},{stars:121},{stars:1.5},{mode:"unknown"},{questions:"X".repeat(100)},
  {typed:training.questions},{events:null},{events:full.slice(1,-1)},{events:[...zero.events,[0,-2]]}]) {
  assert.equal(link.encode("training",{...training,...patch}),null);
}
for(const e of [[1.5,0],[-1,0],[86400001,0],[1,-3],[0,-1],[0,replayCaps.length],[0,2.5],
  [0,replayCaps.indexOf(training.questions[0])],[0,0,0],[1,0],["0",0]]) {
  assert.equal(link.encode("training",{...zero,events:[e,...zero.events.slice(e[1]===0?1:0)]}),null);
}
for(const [key,item] of examples.slice(1)) {
  assert.equal(link.encode(key,{...item,stars:0}),null);
  assert.equal(link.encode(key,{...item,questions:"A".repeat(item.questions.length)}),null);
}
assert.equal(link.encode("__proto__",training),null);
assert.equal(link.encode("training",null),null);
for(const bad of [null,{},true,"",prefix,"?"+reference.slice(1),reference+"=",reference+"#",
  reference+"&extra",reference+"\n",prefix+"A".repeat(32769)]) assert.equal(link.decode(bad),null);
location.href="file:///demo/index.html";
assert.equal(link.url("training",zero),null);
location.href="https://demo:demo@example.invalid/path/index.html?q=1#other";
assert.equal(link.url("training",zero),"https://example.invalid/path/index.html"+reference);
assert.equal(link.url("unknown",zero),null);

// 整合する検査値を付け直し、CRCだけに依存せず構造や上限を検査することを確認。
const table=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=n&1 ? 0xedb88320^(n>>>1) : n>>>1;
  return n;
});
function frame(body) {
  const sum=Buffer.alloc(4);
  const crc=body.reduce((n,b)=>table[(n^b)&255]^(n>>>8),-1);
  sum.writeUInt32LE(~crc>>>0);
  return prefix+Buffer.concat([Buffer.from(body),sum]).toString("base64url");
}
const body=[1,0,1,37,0,100,...Array(14).fill(0),100];
assert.equal(frame(body),link.encodeVersion("training",zero,1));
assert.deepEqual(plain(link.decode(frame(body))),{key:"training",data:zero});
const compact=[2,5,37,100,0,0,0,0,100];
assert.equal(frame(compact),reference);
for(const bad of [[3,...compact.slice(1)],[2,45,...compact.slice(2)],[2,3,37,6,...compact.slice(3)],
  [2,2,37,31,...Array(22).fill(0),...compact.slice(3)],[2,33,37,0,255,127],[2,33,37,0,1,0,53],
  [...compact,0],compact.slice(0,-1),[2,5,37,228,0,...compact.slice(4)]])
  assert.equal(link.decode(frame(bad)),null);
location.href=root;
for(const questions of story.replayRoutes) roundTrip("story",recording(questions));
const digest=require("node:crypto").createHash("sha256");
assert.equal(digest.update(JSON.stringify([romaji.replayWords,story.replayRoutes])).digest("hex"),
  "9430050a504db49ea7ffbb5646fb24f93ce6eb3e1dbf7ec3699622b6fef881e3","第2版の語と航路の順序");
for(const [i,b] of [[0,2],[1,5],[2,3],[3,121],[4,3],[5,0],[7,28],[20,101]]) {
  const bad=body.slice();
  bad[i]=b;
  assert.equal(link.decode(frame(bad)),null);
}
for(const bad of [[...body,0],body.slice(0,-1),[...body.slice(0,5),129,32],
  [...body.slice(0,5),228,0,...body.slice(6)],[...body.slice(0,6),255,255,255,255,0],
  [1,3,1,37,2,...Array(270).fill(0),255,127]]) assert.equal(link.decode(frame(bad)),null);
console.log("録画の往復・範囲・破損・余分な情報の除外 OK");

// 第3版は出題列を送らずに復元する。並びと24打ごとの境目を独立に照合。
const rings=[
  "FJDKSLA;GHJFKDLS;AHGFGHJ","TOQWERTYUIOPPOIUYTREWQYU","VMZMXNCBVMNZBCXVMNCZXBNM",
  "GHFJDKSLA;TYRUEIWOQPVMCH","NEKOHANAKUMOKAGIGOMAMISE","501928374656475812349067"
];
assert.ok(rings.every(r=>r.length===24));
const sequence=rings.join("");
assert.equal(game.bossQuestions("orrery").join(""),sequence);
for(const mode of ["always","delay","none"]) {
  const data={...recording(sequence),stars:114,mode};
  data.events.splice(-1,0,[data.events.at(-1)[0],digit]);
  const hash=roundTrip("orrery",data);
  assert.equal(atob(hash.slice(prefix.length).replace(/-/g,"+").replace(/_/g,"/")).charCodeAt(0),3);
  assert.equal(link.decode(hash+"x"),null);
  assert.equal(link.encodeVersion("orrery",data,2),null);
  roundTrip("orrery",{...data,stars:120});
  for(const change of [{stars:113},{stars:121},{questions:sequence.slice(0,-1)+"0"},{typed:sequence}]) {
    assert.equal(link.encode("orrery",{...data,...change}),null);
    assert.ok(!game.readBattleReplay({...data,...change},120,"orrery"));
  }
}
console.log("総合戦の固定6輪・誤打・3難度・解放境界・共有第3版 OK");

// 新版の通信戦は記号・実空白も固定の144打。総合戦や旧リンクに化けない。
const signal=game.bossQuestions("signal").join("");
assert.equal(signal.length,144);
assert.equal(signal,[
  "Go! A1, B2. OK? Yes! 01.", "Run (A) (B) (C) (D) End.",
  'Say "Hi" to "Yo" OK? Go!', "1+2=3, A+B=C. 4+5=9. OK!",
  "Sky@7:00 Go! Sun@8:30 OK", ' A1 (B2) 3+4=7. "OK" Go!'
].join(""));
for(const mode of ["always","delay","none"]) {
  for(const stars of [46,114,120,138]) {
    const data={...recording(signal),mode,v:3,stars,levels:plain(game.api.growthPlan.levels(stars))};
    const hash=roundTrip("signal",data);
    assert.equal(Buffer.from(hash.slice(prefix.length),"base64url")[0],9);
    assert.ok(hash.length<800);
    for(const patch of [{v:2},{stars:45},{stars:139},{questions:signal.replace(" ","A")},{typed:signal}]) {
      assert.equal(link.encode("signal",{...data,...patch}),null);
      assert.equal(game.readBattleReplay({...data,...patch},138,"signal"),undefined);
    }
    if(stars>=114) roundTrip("orrery",{...data,questions:sequence});
  }
}
console.log("通信戦と総合戦の分離・3難度・★138・未解放・不正な問題の拒否 OK");

// 登録した組み合わせだけを2バイトで復元。候補名は保存用の録画に含めない。
const equipped={...zero,v:4,levels:plain(game.api.growthPlan.levels(zero.stars)),dayStage:0,
  outfit:{keyboard:"default",partner:"default",tone:"mechanical"}};
const known=new Set();
let oldCode=0,woodCode=2450;
for(const keyboard of ["default","aurora","bolt","frost","plasma","nebula","quasar"])
  for(const partner of ["default","sun","lilac","ember","prism","orbit","quasar"])
    for(const tone of ["mechanical","classic","pulse","blade","cat","wood"])
      for(let dayStage=0;dayStage<=9;dayStage++) {
        const data={...equipped,dayStage,outfit:{keyboard,partner,tone}};
        const hash=link.encode("training",data);
        assert.deepEqual(plain(link.decode(hash)),{key:"training",data});
        const expected=tone==="wood"?woodCode++:oldCode++;
        assert.equal(Buffer.from(hash.slice(prefix.length),"base64url").readUInt16LE(4),expected);
        assert.equal(link.outfitCode(data),expected);
        known.add(hash);
      }
assert.equal(oldCode,2450);
assert.equal(woodCode,2940);
assert.equal(known.size,2940);
const anonymous=roundTrip("training",equipped);
assert.equal(link.encode("training",{...equipped,call:2,days:[20000229,20000227],balance:77}),anonymous);
for(const [key,example] of [...examples,["training",equipped]]) {
  for(const call of [0,1,link.calls.length-1]){
    const hash=link.encode(key,example,call);
    assert.deepEqual(plain(link.decode(hash)),{key,data:example,...(call?{call}:{})});
    assert.ok(hash.length<=link.encode(key,example).length+2);
  }
}
for(const call of [null,-1,1.1,link.calls.length,"Test"]) assert.equal(link.encode("training",equipped,call),null);
for(const patch of [{dayStage:10},{dayStage:-1},{dayStage:2.5},{outfit:null},{v:3},
    ...[{keyboard:"?"},{tone:"?"},{partner:"?"},{name:"Test"}].map(v=>({outfit:{...equipped.outfit,...v}}))]){
  const bad={...equipped,...patch};
  assert.equal(link.encode("training",bad),null);
  assert.equal(game.readBattleReplay(bad,138,"training"),undefined);
}
const raw=Buffer.from(anonymous.slice(prefix.length),"base64url").subarray(0,-4);
assert.equal(raw[0],11);
for(const call of [0,link.calls.length,255])
  assert.equal(link.decode(frame([139,...raw.slice(1,6),call,...raw.slice(6)])),null);
for(const code of [2449,2450,2939,2940,65535]){
  const decoded=link.decode(frame([...raw.slice(0,4),code&255,code>>8,...raw.slice(6)]));
  if(code>=2940) assert.equal(decoded,null);
  else assert.equal(decoded.data.outfit.tone,code===2449?"cat":"wood");
}
console.log("装備・外周の旧2450通りと木の粒490通り、旧版の匿名共有、候補外・不正値の拒否 OK");

// 番号は共有時だけ付ける。旧6候補は同じ1バイト、組み合わせは2バイト。
assert.deepEqual(plain(link.calls),["匿名","青い彗星","星の渡り鳥","光の航海士","銀河のしずく","月の探検家","流星の翼"]);
const names=new Set(link.calls);
for(let a=0;a<64;a++) for(let b=0;b<64;b++) {
  const code=link.callCode(a,b),name=link.callName(code);
  assert.equal(code,128+a*64+b);
  assert.equal(name,link.skies[a]+"の"+link.emblems[b]);
  assert.ok(!names.has(name));
  names.add(name);
  assert.equal(link.decode(link.encode("training",zero,code)).call,code);
}
assert.equal(link.callName(128),"蒼天の雷獅子");
assert.equal(link.callName(193),"月影の飛龍");
for(const bad of [-1,64,.5,"1",null]) {
  assert.equal(link.callCode(bad,0),-1);
  assert.equal(link.callCode(0,bad),-1);
}
for(const bad of [7,127,4224,128.5,"128","蒼天の雷獅子"]) {
  assert.equal(link.callName(bad),"");
  assert.equal(link.encode("training",zero,bad),null);
}
for(const bytes of [[127],[128,0],[129,0],[128,129,0],[128,33],[255,255,255,255]]) {
  assert.equal(link.decode(frame([139,...raw.slice(1,6),...bytes,...raw.slice(6)])),null);
}
for(let v=1;v<=4;v++) for(let version=1;version<=3;version++) {
  const key=version===3?"orrery":"training";
  const data={...zero,v,stars:114,...(version===3?{questions:sequence,events:sequence.split("").map(()=>[0,0])}:{})};
  if(v>=2) data.levels=plain(game.api.growthPlan.levels(114));
  if(v===4) Object.assign(data,{outfit:equipped.outfit,dayStage:1});
  const bytes=Buffer.from(link.encodeVersion(key,data,version).slice(prefix.length),"base64url").subarray(0,-4);
  assert.equal(bytes[0],(v-1)*3+version);
  const pos=(version===1?5:3)+(v>=2?1:0)+(v===4?2:0);
  for(const call of [1,2,3,4,5,6,128,193,4223]) {
    const extra=call<128?[call]:[128+(call%128),call>>7];
    const hash=frame([128+bytes[0],...bytes.slice(1,pos),...extra,...bytes.slice(pos)]);
    assert.equal(link.encodeVersion(key,data,version,call),hash);
    assert.deepEqual(plain(link.decode(hash)),{key,data,call});
  }
}
console.log("コールサイン4096組・旧6候補・全12形式と不正番号 OK");
