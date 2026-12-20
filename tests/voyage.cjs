// node tests/voyage.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

// 表とは独立に一文節ずつ照合。語中の n と、んの nn を区別する。
const answers={
  22:"a i u e o ao ie ue ai aoi aoi ie",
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
    startStage(false,"none",resume);
    if(standalone) {
      round.recall=recall;
      round.plan=lessonDrive(round);
      updateMeter(true);
      drawTarget();
      drawHint();
    }
  };
  start(false);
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
}

function browser(files,answers,recall=[],extra) {
  checkInChrome(async({seeds,load,run,send})=>{
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      const numbers=Object.keys(answers).map(Number);
      for(const n of width===1194?numbers:[numbers.at(-1)]) {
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
  assert.throws(()=>game.phrases.compile(["ねっ"],game.voyage.spellings));
  assert.throws(()=>game.phrases.compile(["っあ"],game.voyage.spellings));
  assert.throws(()=>game.phrases.compile(["み み み"],game.voyage.spellings));
  browser(files,answers);
}
module.exports={library,inspect,browser};
