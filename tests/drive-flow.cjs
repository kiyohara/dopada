// node tests/drive-flow.cjs [Chrome実行ファイル]  旧記録から18・19島を実際に打って進む。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");
const records=n=>Object.fromEntries(ids.slice(0,n).map(id=>[id,3]));
const trio={こねこ:"koneko",はなみ:"hanami",なかま:"nakama",もなか:"monaka",なまこ:"namako",せなか:"senaka",こねぎ:"konegi",みなみ:"minami",なかみ:"nakami",はかま:"hakama",こはく:"kohaku",こくご:"kokugo"};
const pool={ねこ:"neko",はな:"hana",くも:"kumo",かぎ:"kagi",ごま:"goma",みせ:"mise",
  かみ:"kami",こま:"koma",はこ:"hako",かご:"kago",はね:"hane",せみ:"semi"};

// 各打の直後に確認する。入力の正解はゲーム内の出題配列に依存しない。
function install(ui,trio,pool) {
  const el=s=>document.querySelector(s);
  const {click,text,press}=ui;
  const check=(ok,msg)=>{if(!ok) throw Error(msg+" ("+text("#count")+"打)");};
  function meter(n,combo) {
    const steps={48:[0,4,8,16,20,24,28,32],72:[0,6,12,24,30,36,42,48],24:[0,2,4,7,9,12,14,16],28:[0,2,5,8,11,15,17,19],30:[0,2,5,8,11,16,18,21],32:[0,2,5,9,12,17,20,22]}[+el("#progress").ariaValueMax], od=steps.filter(x=>n>=x).length;
    const strength=[1,2,4,6,8].filter(v=>od>=v).length;
    check(+text("#count")===n && text("#lv")==="Lv."+od+(od===8?"MAX":"") &&
      text("#combo")===combo+"COMBO" && +el("#drive").dataset.count===n,"正解数・Lv・コンボ");
    const span=od===8 ? steps[7]-steps[6] : steps[od]-steps[od-1], charge=od===8?span:n-steps[od-1];
    check(+el("#gauge").ariaValueNow===charge && +el("#gauge").ariaValueMax===span &&
      Math.abs(parseFloat(el("#gauge i").style.width)-100*charge/span)<.01,"メーター");
    check(+document.body.dataset.lv===strength,"演出の強度");
  }
  function start(id,mode,draw) {
    if(id) {
      const button='#islands [data-stage="'+id+'"]';
      if(!el(button)?.matches('[aria-pressed="true"]')) click(button);
      click("#start");
    }
    // 同じレベルの再挑戦も、開始操作の中で一度だけ抽選する。
    const recall=romaji.recall;
    let draws=0;
    if(draw!=null) romaji.recall=(player,lesson)=>{
      draws++;
      const random=Math.random;
      let index=0;
      try {
        Math.random=()=>Array.isArray(draw)?draw[index++]??0:draw;
        return recall(player,lesson);
      } finally { Math.random=random; }
    };
    try {
      click(!id?"#repeatIsland":mode?"#modes button:nth-child("+mode+")":"#continue");
    } finally { romaji.recall=recall; }
    if(draw!=null) check(draws===(mode?1:0),"新規・再挑戦は1回だけ抽選し、中断再開は再抽選しない");
    check(!el("dialog[open]") && !el("#run").hidden,"開始 "+id);
  }
  function recall(mode,shown=false) {
    const k=ui.nextKey(), glyph=el("#target .current");
    const expected=shown?k:"?";
    check(document.body.matches(".romaji.recall") && glyph.textContent===expected &&
      glyph.dataset.glyph===expected && glyph.matches(".masked")===!shown,"現在の1打の開示");
    const future=el("#target .upcoming");
    if(+text("#count")%2===0) check(future?.matches(".masked") && future.textContent==="?" &&
      future.dataset.glyph==="?","2打目の先出し");
    check(el("#recallHint").checkVisibility()===(mode!==3 && !shown),"ヒント操作");
    if(shown) check(text("#keyboard .active b")===k && /[左右]手/.test(text("#finger")),"ヒント位置");
    else check(!el("#keyboard .active,#keyboard .base,#glass:not([hidden])") &&
      !el("#motion").checkVisibility() && !/[左右]手|[a-z]/i.test(text("#message")+text("#finger")),"指の漏れ");
  }
  function play(words,mode,from=0,end=words[0].length*24,missAt=-1) {
    const size=words[0].length===3?6:4, dict=size===6?trio:pool;
    for(let n=from;n<end;n++) {
      const pos=Math.floor(n/size), word=words[pos], offset=n%size;
      const k=dict[word][offset];
      check(text("#romajiReading")===word && text("#romajiReading .current")===word[Math.floor(offset/2)] &&
        el("#romajiReading").querySelectorAll(".done").length===Math.floor(offset/2),"読みと順番 "+word);
      if(size===4 || document.body.dataset.lesson==="20") recall(mode);
      else check(text("#target")===dict[word].slice(offset-offset%2,offset-offset%2+2) &&
        text("#target .current")===k && !el("#recallHint").checkVisibility(),"3文字の綴り");
      if(n===missAt) {
        press("z");
        meter(n,0);
        check(el(".key.mistyped")?.dataset.key==="Z" && text("#romajiReading")===word,"誤打と読み");
        if(size===4 || document.body.dataset.lesson==="20") recall(mode,mode!==3);
      }
      press(k);
      meter(n+1,missAt>=0 && n>=missAt?n+1-missAt:n+1);
      check(el("#finish").open===(n===size*12-1) && !el(".mistyped"),"即時受付と終端");
      if(offset===size-1 && n<size*12-1) check(el("#romajiReward").checkVisibility() &&
        text("#romajiReward span")===word && (size===6 && Object.keys(trio).indexOf(word)>=6 ? !el("#romajiReward img") : el("#romajiReward img").getAttribute("src")==="assets/romaji-"+dict[word]+".svg"),
        "完成絵の切替 "+word);
    }
  }
  async function gallery(words,first,best) {
    const dict=words[0].length===3?trio:pool;
    check(el("#finish.romajiResult:modal") && !el("#finish").matches(".allComplete") &&
      (first?text("#routes strong")==="青の入り江":!/全\d+島クリア/.test(text("#summary"))) && !el("#romajiReward").checkVisibility() &&
      !el("#recallHint").checkVisibility(),"初回達成とヒント終了");
    check(ui.detailText("#driveSummary").includes("ODLv.8MAX") && ui.detailText(".celebrateCombo b")===String(best),"結果の最高コンボ");
    const images=Array.from(document.querySelectorAll("#romajiGallery img"));
    check([...document.querySelectorAll("#romajiGallery figcaption")].map(el=>el.textContent).join()===words.join(),"全語の順番");
    if(dict===trio) words=words.filter(w=>Object.keys(trio).indexOf(w)<6);
    check(images.length===words.length && new Set(words).size===words.length,"絵の枚数と重複");
    await Promise.all(images.map(image=>image.decode()));
    images.forEach((img,i)=>check(img.checkVisibility() && img.naturalWidth &&
      img.getAttribute("src")==="assets/romaji-"+dict[words[i]]+".svg" &&
      img.closest("figure").querySelector("figcaption").textContent===words[i],"完成絵 "+words[i]));
  }
  window.flow={start,play,recall,meter,gallery};
}

async function exercise({load,run,seeds,delay,key,tap,send}) {
  async function setup(...profiles) {
    seeds.splice(0,seeds.length,...profiles.map((records,i)=>({name:"Test"+i,...(i===0 && (records["romaji-word"]===3 || records["romaji-recall"]===1)?{growth:{v:1,floor:{}}}:{}),records,style:"D",world:2})));
    await load(true);
    await run(install,trio,pool);
  }
  const saved=()=>run(ui=>ui.data().profiles.map(p=>p.records));
  const first=Object.keys(pool);
  // 抽選の両端を含め、前半と後半の6語をそれぞれ確実に通す。
  const otherDraw=[.999,5.5/11,5.5/10,5.5/9,5.5/8,5.5/7];
  const second=first.slice();
  otherDraw.forEach((v,i)=>{const j=i+Math.floor(v*(12-i)); [second[i],second[j]]=[second[j],second[i]];});
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await setup(records(17),records(18));
  await run(async (ui,words)=>{
    ui.map(51,"romaji-trio");
    if(document.querySelector('[data-stage="romaji-recall"]')) throw Error("未解放の19島目");
    flow.start("romaji-trio",3);
    flow.meter(0,0);
    flow.play(words,3,0,72,5);
    ui.growth(54);
    await flow.gallery(words,false,67);
    if(ui.text("#routes strong")!=="記憶の星図") throw Error("19島目への進路");
    ui.click("#return");
    ui.map(54,"romaji-trio");
  },Object.keys(trio));
  assert.deepEqual(await saved(),[records(18),records(18)]);
  await run((ui,words,draw)=>{
    flow.start("romaji-recall",3,0);
    flow.play(words,3,0,7);
    ui.click("#back");
    ui.player(1);
    flow.start("romaji-recall",1,draw);
  },first,otherDraw);
  await key(" ");
  await run(ui=>{
    flow.recall(1,true);
    ui.press("s");
    flow.recall(1);
    ui.click("#back");
    ui.player(0);
    flow.start("romaji-recall",0,.999);
    flow.meter(7,7);
  });
  await delay(2150);
  await run(async (ui,words)=>{
    flow.recall(3);
    flow.play(words,3,7,48,19);
    ui.growth(57);
    await flow.gallery(words,false,29);
    if(ui.text("#routes strong")!=="星環の頂" || ui.text("#resultMode")!=="マスタークリア") throw Error("20島目への進路");
    ui.click("#return");
    ui.map(57,"romaji-recall");
    ui.click("#worlds");
    if(ui.text('#atlas [data-region="2"] span')!=="★27/30") throw Error("航路の最高記録");
    ui.click("#closeAtlas");
    ui.player(1);
    flow.start("romaji-recall",0,0);
    flow.meter(1,1);
    flow.recall(1);
  },first);
  assert.deepEqual(await saved(),[records(19),records(18)]);
  await delay(2150);
  await run(async (ui,words)=>{
    flow.recall(1,true);
    ui.press("e");
    flow.play(words,1,2,48,3);
    await flow.gallery(words,false,45);
    if(ui.text("#resultMode")!=="ノーマルクリア") throw Error("ノーマルの成績");
    ui.click("#return");
    ui.player(0);
  },second);
  await load();
  await run(ui=>{
    ui.map(57,"romaji-recall");
    ui.click('[data-stage="romaji-zenith"]');
    ui.map(57,"romaji-zenith");
  });
  assert.deepEqual(await saved(),[records(19),{...records(18),"romaji-recall":1}]);
  console.log("旧17島・全16語と絵・中断とプレイヤー分離・19島で★57 OK");

  // 48打のうち29打だけを自力で打てば★2。28打なら★1。表示したヒントを再開で取り消せない。
  await send("Emulation.setDeviceMetricsOverride",{width:834,height:1194,deviceScaleFactor:1,mobile:true});
  for(const guided of [19,20]) {
    await setup(records(18));
    await run(ui=>flow.start("romaji-recall",2,0));
    await tap("#recallHint");
    await run(async (ui,words,guided)=>{
      flow.recall(2,true);
      ui.click("#back");
      flow.start("romaji-recall",0,.999);
      flow.recall(2,true);
      for(let n=0;n<guided;n++) {
        if(n) { flow.recall(2); ui.click("#recallHint"); }
        flow.recall(2,true);
        ui.press(ui.nextKey());
      }
      flow.play(words,2,guided);
      await flow.gallery(words,false,48);
      if(!ui.detailText("#record").includes((48-guided)+"/48")) throw Error("自力正解の数");
    },first,guided);
    const best=guided===19?2:1;
    assert.deepEqual(await saved(),[{...records(18),"romaji-recall":best}]);
    await run(async (ui,words,draw)=>{
      flow.start(null,2,draw);
      if(round.hint!=="delay") throw Error("再抽選で難度が変化");
      for(let n=0;n<20;n++) {
        ui.click("#recallHint"); flow.recall(2,true); ui.press(ui.nextKey());
      }
      flow.play(words,2,20);
      await flow.gallery(words,false,48);
    },second,otherDraw);
    assert.deepEqual(await saved(),[{...records(18),"romaji-recall":best}]);
  }
  console.log("ヒント前後の採点境界・再挑戦で再抽選・自己ベスト OK");

  const prior=Object.fromEntries(ids.slice(0,19).map((id,i)=>[id,i<3?2:1]));
  await setup(prior);
  await run(ui=>{ui.map(22,"romaji-zenith"); ui.play("#start","romaji-zenith",3);});
  await delay(400);
  await run(ui=>ui.cutin());
  await key("Enter");
  await delay(400);
  await run(ui=>{
    ui.result("#routes button");
    if(document.querySelector("#finish.allComplete") || ui.text("#routes strong")!=="青の入り江" ||
      document.querySelectorAll("#romajiGallery img").length!==6) throw Error("解放後の達成");
    ui.click("#return");
    ui.map(25,"romaji-zenith");
  });
  assert.deepEqual(await saved(),[{...prior,"romaji-zenith":3}]);
  console.log("★24飛び越しと新航路への進行の両立 OK");

  await setup(records(19));
  await run(ui=>{
    for(const [id,total] of [["0-4",32],["1-4",30],["extra-lower-all",28],["0-0",24]]) {
      flow.start(id,1);
      flow.meter(0,0);
      const levelUp=document.querySelector("#levelUp");
      const changes=new MutationObserver(()=>{});
      changes.observe(levelUp,{attributes:true,attributeFilter:["class"],attributeOldValue:true});
      for(let i=1;i<=total;i++) {
        ui.press(ui.nextKey());
        flow.meter(i,i);
        const activated=changes.takeRecords().some(r=>!(r.oldValue||"").split(/\s+/).includes("hit"));
        if((activated && levelUp.classList.contains("hit"))!==({24:[0,2,4,7,9,12,14,16],28:[0,2,5,8,11,15,17,19],30:[0,2,5,8,11,16,18,21],32:[0,2,5,9,12,17,20,22]}[total].includes(i))) throw Error("節目 "+i);
      }
      changes.disconnect();
      if(!document.querySelector("#finish:modal") || !ui.detailText("#driveSummary").includes("ODLv.8MAX") || ui.detailText(".celebrateCombo b")!==String(total))
        throw Error("終端 "+total);
      ui.click("#return");
    }
  });
  assert.deepEqual(await saved(),[records(19)]);
  console.log("通常練習の全打数のLv・節目・コンボ・満タン維持 OK");
}
module.exports={install,records};
if(require.main===module) checkInChrome(exercise);
