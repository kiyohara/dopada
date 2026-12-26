// node tests/voyage.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

// 表とは独立に一文節ずつ照合。語中の n と、んの nn を区別する。
const answers={
  21:"a i u e o ao ie umi akai hana aoi umi koneko umineko uminekomo nekokana",
  23:"umi siosai umineko sakana siroi kai hosiakari hosinoumi takaramono hunanori asahi yuuhi",
  24:"huneha hayai umiha aoi hosiwo miru sorawo wataru namini noru simahe mukau",
  25:"hikariwo mituketa uminekomo mituketa siroi haneha sorawo mau hosiwo tayorini hunewo susumeyou",
  26:"aibouga pikapika migino sorani onazi hikarida pitarito tomaru areha dareda bokuramo tewohuru",
  27:"sinngouga hikatta gunngunn tikaduku ookina kagega sutto tomatta aibouga waratta gutto tewonigiru",
};

function library(files) {
  const game={$:()=>null};
  const src=[...files,"romaji","drive","boss"].map(file=>
    fs.readFileSync(require.resolve("../public/js/"+file+".js"),"utf8")).join("\n");
  vm.runInNewContext(src+"\nconst romaji=createRomaji(); this.api={romaji,phrases,"+files.slice(1).join(",")+"};",game);
  return Object.assign(game,game.api);
}

function inspect(game,lesson,expected) {
  const {romaji,phrases}=game;
  const keys=expected.toUpperCase().split(" ");
  const sequence=keys.join("");
  const r={...lesson,sequence};
  assert.equal(lesson.steps.join(""),sequence,lesson.name);
  let n=0;
  const ends=keys.map(word=>n+=word.length);
  assert.deepEqual(Array.from(romaji.ends(r)),ends);
  const plan=game.lessonDrive(r);
  assert.equal(plan.length,8);
  assert.ok(plan.every(s=>s.span>0 && (!s.at || ends.includes(s.at))));
  assert.ok(plan.at(-1).at<sequence.length);
  const course=phrases.course(r);
  assert.ok(course.sentences.every(s=>s.units.length===2 && s.units.every(u=>u.word.length<=12)));
  for(let count=0;count<=sequence.length;count++) {
    r.count=count;
    const at=Math.min(sequence.length-1,count);
    const {start,size,strike}=romaji.target(r);
    const token=course.positions[at];
    assert.ok(size>=1 && size<=3 && start+strike===at && strike<size && strike>=0);
    assert.ok(token.start===start && start+size===token.end);
    assert.equal(romaji.beat(r).word,ends.includes(count));
    assert.equal(romaji.beat(r).kana,count>0 && course.positions[count-1].end===count);
  }
  console.log(lesson.name,keys.length+"文節",sequence.length+"打",plan.map(p=>p.at).join("/"));
}

// 結合前はテスト専用ページのメモリ内だけで、新しい入口と描画を接続する。
async function exercise(ui,number,expected,files,recall) {
  const standalone=!romaji.lessons[number];
  if(standalone) {
    for(const name of files) {
      if(document.querySelector('script[src="js/'+name+'.js"]')) continue;
      const script=document.createElement("script");
      script.src="js/"+name+".js";
      await new Promise((resolve,reject)=>{
        script.onload=resolve; script.onerror=reject; document.head.append(script);
      });
    }
    const source=number>=28 ? story : voyage;
    romaji.addPhraseLesson(source.lessons.find(l=>l.number===number),source.spellings);
    orbit.push(romaji.lessons[number]);
    drawTarget=strike=>romaji.drawTarget(round,strike==null ? null :
      romaji.target({...round,count:round.count-1}).strike);
  }
  const s=romaji.lessons[number];
  world=worlds.findIndex(w=>w.stages.includes(s));
  selected=worlds[world].stages.indexOf(s);
  const start=resume=>{
    startStage(false,number===21 ? "always" : "none",resume);
    if(standalone) {
      round.recall=recall;
      round.plan=lessonDrive(round);
      updateMeter(true);
      drawTarget();
      drawHint();
    }
  };
  start(false);
  const prior=number===21 ? ui.data().profiles[0].records : null;
  const r=round, sequence=expected.replaceAll(" ","");
  const check=(ok,msg)=>{if(!ok) throw Error(number+"島 "+r.count+"打 "+msg);};
  check(r.recall===recall && r.sequence.join("").toLowerCase()===sequence,"出題と想起");
  const panel=document.querySelector("#target"), reading=document.querySelector("#romajiReading");
  const rect=node=>node.getBoundingClientRect();
  const coords=()=>[reading,panel].flatMap(el=>{
    const b=rect(el); return [b.left,b.top,b.width,b.height];
  });
  const initial=coords();
  let last="",positions=[];
  for(let hit=0;hit<sequence.length;hit++) {
    const i=r.count;
    const extra=hit<i;
    check(!extra || (sequence[hit]==="n" && i===hit+1),"省略可能な n");
    const label=reading.getAttribute("aria-label");
    const nodes=Array.from(reading.querySelectorAll("span"));
    if(last!==label) { last=label; positions=nodes.map(rect); }
    const letters=nodes.filter(n=>n.classList.contains("current")).map(n=>n.textContent).join("");
    check(letters===phrases.course(r).positions[i].kana,"下線 "+letters);
    check(reading.querySelectorAll(".phraseUnit.active").length===1 && nodes.every((el,j)=>{
      const b=rect(el);
      return Math.abs(b.x-positions[j].x)<.25 && Math.abs(b.y-positions[j].y)<.25 &&
        b.left>=0 && (document.body.matches(".reading") ? b.bottom<=rect(panel).top+1 && b.right<=innerWidth+1 : b.right<=rect(panel).left+1);
    }),"文中の移動・重なり");
    check(coords().every((v,j)=>Math.abs(v-initial[j])<.25),"表示枠の移動");
    const current=panel.querySelector(".current");
    check(current.textContent===(recall?"?":sequence[i]),"今のキー");
    if(recall) check(!panel.querySelector(".current:not(.masked),.upcoming:not(.masked)") &&
      !document.querySelector(".key.active"),"正解の先出し");
    if(i===1 || letters.length===2 || letters==="っ" || (letters==="ん" && r.sequence[i-1]==="N")) {
      const before=panel.textContent, od=r.od, errors=r.mistakes;
      ui.press("x");
      check(panel.textContent===before && r.combo===0 && r.count===i && r.mistakes===errors+1 && r.od===od,"誤打");
      if(i===1) {
        ui.click("#back");start(true);
        check(round===r && r.count===1 && panel.textContent===before,"再開");
      }
    }
    const side=extra ? 1 : romaji.target(r).strike, combo=r.combo;
    ui.press(sequence[hit]);
    const advanced=letters==="ん" && sequence[hit+1]==="n" && !/[aiueony]/.test(sequence[hit+2] || "a");
    check(r.count===hit+1+Number(advanced) && r.combo===combo+1,"訂正・コンボ");
    if(!standalone) check(+panel.dataset.strike===side,"押下位置");
  }
  check(r.finished && r.od.full && document.querySelector("#finish").open,"完走");
  if(prior) {
    const after=ui.data().profiles[0].records;
    check(prior["voyage-vowels"]===3 && Object.keys(prior).length===Object.keys(after).length &&
      Object.entries(prior).every(([id,n])=>after[id]===n),"旧記録を保って再挑戦");
  }
}

function browser(files,answers,recall=[],extra) {
  checkInChrome(async({seeds,load,run,send})=>{
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      const numbers=Object.keys(answers).map(Number);
      for(const n of numbers.filter(n=>width===1194 || n===21 || n===numbers.at(-1))) {
        seeds.splice(0,seeds.length,{name:"Test0",world:2,records:await run(()=>Object.fromEntries(
          worlds.flatMap(w=>w.stages).map(s=>[s.id,3]).filter(([id])=>id)))});
        Object.assign(seeds[0].records,records(20));
        await load(true);
        await run(exercise,n,answers[n],files,recall.includes(n));
        console.log(width+"×"+height,n+"島 完走・定位置・誤打 OK");
      }
    }
    if(extra) await extra({seeds,load,run,send});
  });
}
if(require.main===module) {
  const files=["phrases","voyage"],game=library(files);
  for(const s of game.voyage.lessons) inspect(game,game.romaji.lessons[s.number],answers[s.number]);
  const lessons=game.romaji.lessons, inlet=lessons[21];
  assert.equal(inlet.id,"voyage-vowels");
  assert.equal(game.voyage.lessons[0].number,21);
  assert.equal(game.voyage.lessons[1].number,23);
  const vowels="あいうえお", known=new Set([...lessons[16].readings,...vowels]);
  const text=inlet.readings.join("").replaceAll(" ","");
  assert.equal(text.slice(0,5),vowels);
  assert.ok([...text].every(c=>known.has(c)),"母音と既習のかなだけを使う");
  assert.ok(inlet.readings.slice(3).every(page=>[...page].some(c=>vowels.includes(c)) &&
    [...page].some(c=>lessons[16].readings.includes(c))),"短い語からは混合");
  const lengths=[21,22,23].map(n=>lessons[n].steps.join("").length);
  assert.equal(lengths[1],70);
  assert.equal(lengths[0],56);
  assert.equal(lengths[2],76);
  console.log("第21〜23島",lengths.join(" → "),"打");
  assert.throws(()=>game.phrases.compile(["ねっ"],game.voyage.spellings));
  assert.throws(()=>game.phrases.compile(["っあ"],game.voyage.spellings));
  assert.throws(()=>game.phrases.compile(["み み み"],game.voyage.spellings));
  browser(files,answers,[],async({seeds,load,run})=>{
    // 第21島までの旧記録から、初挑戦を終えるまでは第23島を見せない。
    seeds.splice(0,seeds.length,{name:"Test0",world:3,records:records(20),lastIsland:"romaji-phrase"});
    await load(true);
    assert.equal(await run(()=>stage().id),"romaji-phrase","旧順で解放済みの星路に戻れる");
    assert.deepEqual(await run(()=>destinations().map(s=>s.key)),["voyage-vowels"]);
    const old={...records(20),"romaji-phrase":3};
    seeds.splice(0,seeds.length,{name:"Test0",world:3,records:old});
    await load(true);
    await run((ui,keys)=>{
      const ids=()=>Array.from(document.querySelectorAll("#islands .island"),el=>el.dataset.stage);
      if(!ids().includes("voyage-vowels") || ids().includes("voyage-words"))
        throw Error("第21島の解放範囲");
      if(stage().id!=="voyage-vowels") throw Error("旧順の星路からの行き先");
      ui.click('[data-stage="romaji-phrase"]');
      if($("#nextBand").hidden || ui.text("#nextBand")!=="↓青の入り江") throw Error("旧順の星路から下の島への案内");
      ui.click("#nextBand");
      if(stage().id!=="voyage-vowels") throw Error("旧順からの移動");
      startStage(false,"none");
      for(const key of keys) ui.press(key);
      if(!round.finished || !ui.data().profiles[0].records["voyage-vowels"])
        throw Error("初回の保存");
    },answers[21].replaceAll(" ",""));
    await load();
    assert.equal(await run(()=>stage().id),"voyage-vowels");
    assert.equal(await run(ui=>ui.data().profiles[0].records["romaji-phrase"]),3);
    await run(ui=>ui.click('[data-stage="voyage-words"]'));
    assert.equal(await run(()=>stage().id),"voyage-words");
    console.log("旧記録から第21島に挑戦・初回保存・再読込後に第21島から第23島を選択 OK");
  });
}
module.exports={library,inspect,browser};
