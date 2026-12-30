// node tests/recall.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const earlier=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge","romaji-kana","romaji-word");
const trio=["こねこ","はなみ","なかま","もなか","なまこ","せなか","こねぎ","みなみ","なかみ","はかま","こはく","こくご"];
const pool=["ねこ","はな","くも","かぎ","ごま","みせ","かみ","こま","はこ","かご","はね","せみ"];

function observe(ui,trio,pool) {
  const el=s=>document.querySelector(s);
  const check=(ok,why)=>{if(!ok) throw Error(why);};
  const spelling={か:"ka",こ:"ko",く:"ku",な:"na",ね:"ne",ま:"ma",み:"mi",も:"mo",は:"ha",ぎ:"gi",ご:"go",せ:"se"};
  const spell=word=>[...word].map(c=>spelling[c]).join("");
  const title=()=>ui.text("#romajiReading");
  const count=()=>+ui.text("#count");
  const key=()=>spell(title())[count()%spell(title()).length];
  const logs=[],light=window.dopadaLight;
  window.dopadaLight=(type,data)=>{logs.push({type,...data});light?.(type,data);};
  function masked(allow=true) {
    check(el("#recallHint").checkVisibility()===allow,"ヒントボタン");
    for(const g of document.querySelectorAll("#target .glyph:not(.done)"))
      check(g.matches(".masked") && g.textContent==="?" && g.dataset.glyph==="?","未入力の綴りが見える");
    check(el("#target .current.masked") && !el(".key.active,.key.base") &&
      !el("#motion").checkVisibility() && el("#glass").hidden && el("#repeatCue").hidden &&
      !/[a-z]/i.test(ui.text("#message")) && !/指/.test(ui.text("#finger")),"案内に答えが残った "+count());
  }
  function revealed() {
    check(ui.text("#target .current")===key() && el(".key.active")?.dataset.key===key().toUpperCase() &&
      el("#recallHint").hidden && ui.text("#finger").includes("指"),"現在の1打の案内");
    if(count()%2===0) check(ui.text("#target .upcoming")==="?","次の英字も開示");
  }
  function play(end=title().length*24) {
    while(count()<end) {
      const n=count(),word=title(),size=word.length*2;
      check((size===6?trio:pool).includes(word) && key(),"未習の語 "+word);
      check(ui.text("#romajiReading .current")===word[Math.floor(n%size/2)],"かな位置 "+n);
      if(size===6) check(word===trio[Math.floor(n/6)] && ui.text("#target .current")===key(),"3文字語の順番");
      const start=logs.length;
      ui.press(key());
      const e=logs[start];
      const unlock=n===size*12-1 && el("#finish.cutin");
      check(logs.length===start+(unlock?2:1) && (!unlock || logs.at(-1).type==="unlock"),
        "1打1通知・最終打の後に強化 "+n);
      check(count()===n+1 && e.type===(n===size*12-1?"finish":"hit") && e.kana===(count()%2===0) &&
        e.word===(count()%size===0) && e.romaji===(size===6?18:19),"完了の同期 "+n);
      if(e.word && n<size*12-1) check(!el("#romajiReward").hidden && ui.text("#romajiReward span")===word &&
        (trio.indexOf(word)>=6 ? !el("#romajiReward img") : el("#romajiReward img").getAttribute("src")==="assets/romaji-"+spell(word)+".svg") && title()!==word,"完成絵と次の出題");
    }
  }
  function gallery() {
    check(el("#finish.romajiResult:modal") && el("#romajiReward").hidden,"結果");
    const words=[...document.querySelectorAll("#romajiGallery figure")].map(f=>{
      const word=f.querySelector("figcaption").textContent;
      check(trio.indexOf(word)>=6 ? !f.querySelector("img") : f.querySelector("img").getAttribute("src")==="assets/romaji-"+spell(word)+".svg","絵と語");
      return word;
    });
    check(new Set(words).size===words.length,"同じ語の重複");
    return words;
  }
  window.lesson={masked,revealed,play,gallery,key,title};
}

checkInChrome(async({run,load,seeds,key,delay,send})=>{
  const old=Object.fromEntries(earlier.map(id=>[id,3]));
  const garden={...old,"romaji-trio":3};
  async function setup(...records) {
    seeds.splice(0,seeds.length,...records.map((records,i)=>({name:"Test"+i,world:2,records})));
    await load(true);
    await run(observe,trio,pool);
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await setup({});
  assert.equal(await run(()=>document.querySelectorAll("#islands button").length),1);
  await setup({...garden,"0-1":0});
  assert.equal(await run(()=>!!document.querySelector('[data-stage="romaji-trio"],[data-stage="romaji-recall"]')),false);
  await setup(old);
  assert.deepEqual(await run(ui=>{
    ui.map(51,"romaji-trio");
    if(document.querySelector('[data-stage="romaji-recall"]')) throw Error("先取り");
    ui.click("#start");ui.click("#modes button:nth-child(3)");
    lesson.play(5);ui.press("x");
    if(ui.text("#target")!=="ko" || ui.text("#count")!=="5") throw Error("3文字目の保持");
    ui.click("#back");ui.click("#start");ui.click("#continue");
    lesson.play();
    if(document.querySelector("#unlockCutin").hidden || !ui.text("#unlockName").includes("サイリウム"))
      throw Error("★54でサイリウムを強化");
    ui.click("#unlockCutin");
    if(ui.text("#routes strong")!=="記憶の星図" || document.querySelector("#finish.allComplete")) throw Error("18島の進行");
    return lesson.gallery();
  }),trio);
  await run(ui=>{ui.click("#return");ui.map(54,"romaji-trio");});
  console.log("新規・飛び地・旧★51・3文字目の訂正と復帰・12語72打 OK");

  // 表示を更新する時刻を固定し、遅延ヒントの境界と各打での再計時を確かめる。
  for(const mode of [1,2]) {
    await setup(garden);
    await run((ui,mode)=>{
      let now=performance.now();
      const clock=performance.now;
      try {
        performance.now=()=>now;
        ui.click("#start");ui.click("#modes button:nth-child("+mode+")");
        for(let i=0;i<2;i++) {
          now+=1999;
          drawHint();
          lesson.masked();
          now++;
          drawHint();
          lesson.revealed();
          lesson.play(i+1);
          lesson.masked();
        }
      } finally { performance.now=clock; }
    },mode);
  }
  // ヒントが出た瞬間の1打だけが自力正解から外れる。次の文字には持ち越さない。
  for(const elapsed of [1999,2000]) {
    await setup(garden);
    await run((ui,ms)=>{
      const clock=performance.now, start=clock.call(performance);
      let now=start;
      try {
        performance.now=()=>now;
        ui.click("#start"); ui.click("#modes button:nth-child(2)");
        now+=ms;
        drawHint();
        if(ms===2000) lesson.revealed(); else lesson.masked();
        lesson.play(1); lesson.masked(); lesson.play();
        const expected=ms===2000?"47/48":"48/48";
        if(!ui.detailText("#record").includes(expected) || ui.text("#resultMode")!=="ハードクリア")
          throw Error(ms+"msの自力正解 "+ui.detailText("#record"));
      } finally { performance.now=clock; }
    },elapsed);
  }
  await setup(garden,garden);
  await run(ui=>{
    // 同じ抽選が繰り返されても直前の並びを避ける。
    window.drawRandom=Math.random;
    Math.random=()=>0;
    ui.click("#start");ui.click("#modes button");
    lesson.masked();ui.click("#recallHint");lesson.revealed();lesson.play(1);lesson.masked();
    ui.press("x");lesson.revealed();lesson.play(3);lesson.masked();
    ui.click("#back");ui.player(1);ui.click("#start");
    if(!document.querySelector("#continue").hidden) throw Error("他プレイヤーの中断");
    ui.click("#modes button");lesson.masked();ui.click("#back");ui.player(0);
    ui.click("#start");ui.click("#continue");lesson.masked();
    if(ui.text("#count")!=="3" || lesson.title()!=="ねこ") throw Error("中断中の出題");
  });
  const first=await run(ui=>{
    lesson.play();
    if(ui.text("#resultMode")!=="ノーマルクリア" || document.querySelector("#finish.allComplete") ||
      !ui.text("#routeTitle").includes("星環の頂") || ui.text("#routes strong")!=="星環の頂") throw Error("ノーマルと次の島");
    return lesson.gallery();
  });
  assert.deepEqual(first,pool);
  await run(ui=>{
    ui.click("#again");ui.click("#modes button:nth-child(2)");
    lesson.masked();ui.press(" ");lesson.revealed();
    ui.click("#back");ui.click("#start");ui.click("#continue");lesson.revealed();
    lesson.play(1);lesson.masked();
  });
  await delay(2150);
  const second=await run(ui=>{
    lesson.revealed();lesson.play(2);lesson.masked();
    ui.press("x");lesson.revealed();lesson.play(3);lesson.masked();
    for(let n=3;n<20;n++) {ui.click("#recallHint");lesson.revealed();lesson.play(n+1);}
    lesson.play();
    if(!ui.detailText("#record").includes("28/48") || ui.text("#resultMode")!=="ノーマルクリア" ||
        document.querySelector("#finish.allComplete")) throw Error("ヒント後の採点 "+ui.detailText("#record"));
    return lesson.gallery();
  });
  assert.notDeepEqual(first,second);
  await run(ui=>{
    ui.click("#repeatIsland");
    if(round.hint!=="delay" || round.count || document.querySelector("dialog[open]")) throw Error("認定後もハードで即開始");
    for(let n=0;n<19;n++) {ui.click("#recallHint");lesson.play(n+1);}
    lesson.play();
    if(!ui.detailText("#record").includes("29/48") || ui.text("#resultMode")!=="ハードクリア") throw Error("ハードの境界");
  });
  console.log("想起・手動/2秒/誤打ヒント・プレイヤー別の再開・再抽選・28打と29打の境界 OK");

  await run(ui=>{
    ui.click("#again");
    // 各回で未選択部分の先頭から6つ先を引き、追加した6語もすべて確認する。
    let offset=0;
    Math.random=()=>offset<6 ? 6.5/(12-offset++) : window.drawRandom();
    try { ui.click("#modes button:nth-child(3)"); }
    finally { Math.random=window.drawRandom; }
    lesson.masked(false);document.querySelector("#recallHint").click();lesson.masked(false);
    ui.press(" ");lesson.masked(false);
    if(round.mistakes || round.count || round.shown) throw Error("マスターでの空白");
    ui.press("x");lesson.masked(false);
    ui.click("#help");
  });
  await key("Escape");
  await delay(2100);
  const added=await run(ui=>{
    for(let n=1;n<=48;n++) {lesson.masked(false);lesson.play(n);}
    if(document.querySelector("#unlockCutin").hidden || !ui.text("#unlockName").includes("ミラーボール"))
      throw Error("★57でミラーボールを強化");
    ui.click("#unlockCutin");
    if(ui.text("#resultMode")!=="マスタークリア" || !ui.detailText("#resultStars").startsWith("57（")) throw Error("マスター");
    const result=lesson.gallery();
    ui.click("#return");ui.map(57,"romaji-recall");
    return result;
  });
  assert.deepEqual(added.slice(0,6),pool.slice(6));
  await load(false);
  assert.deepEqual(await run(ui=>ui.data().profiles.map(p=>p.records)),[{...garden,"romaji-recall":3},garden]);
  console.log("全12語と絵・マスターでの全打の非開示・第19島まで★57・旧記録維持 OK");
  const all=await run(()=>Object.fromEntries(worlds.flatMap((w,j)=>w.stages.map((_,i)=>[id(i,j),3]))));
  for(const battle of ["words","story"]) {
    for(const mode of ["always","delay","none"]) {
      await setup(all);
      await run((ui,battle,mode)=>{
        ui.click("#lab");ui.click("[data-battle="+battle+"]");ui.click("#bossModes [data-mode="+mode+"]");
        if(!round.recall || round.shown) throw Error("想起開始");
      },battle,mode);
      await key(" ",true);
      const oldReplay=await run((ui,mode)=>{
        if(round.shown!==(mode==="always") || round.mistakes || round.count || round.log.length)
          throw Error("ボスでの空白 "+mode);
        return {v:1,stars:90,mode:"none",questions:round.sequence.join(""),
          events:[[0,replayCaps.indexOf("Space")],...round.sequence.map((_,i)=>[10000+i,0])]};
      },mode);
      if(mode!=="none") continue;
      // 旧録画ではマスターの空白も誤打。再生時の空白操作は従来どおり停止。
      seeds[0][battle+"Replay"]=oldReplay;
      await load(true);
      await run((ui,battle)=>{
        ui.click("#lab");ui.click("[data-battle="+battle+"]");ui.click("#bossMenu .watchReplay");
      },battle);
      await delay(180);
      await run(ui=>{
        if(!round.playback || round.mistakes!==1 || round.count) throw Error("旧録画の空白");
      });
      await key(" ");
      assert.equal(await run(()=>!!round?.playback),false);
    }
  }
  await setup({});
  await run(ui=>{
    ui.click("#start");ui.click("#modes button");ui.press(" ");
    if(round.mistakes!==1) throw Error("単打の空白");
  });
  console.log("両日本語ボスの3難度・長押し・旧録画の空白・通常の誤打 OK");
});
