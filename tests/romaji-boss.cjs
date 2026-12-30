// node tests/romaji-boss.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function fullBattle(ui) {
  const el=s=>document.querySelector(s);
  const check=(ok,label)=>{if(!ok) throw Error(label);};
  const words=[],centers=[];
  let next="",letters="";
  const before=JSON.stringify(ui.data());
  for(let i=0;i<216;i++) {
    const word=ui.text("#romajiReading"), prompt=ui.text("#message");
    if(i%6===0) {
      check(word.length===3 && (!i || word===next) && word!==words.at(-1),"予告 "+i);
      words.push(word);
      check(prompt.startsWith(words.length+"/36"),"問数 "+i);
      next=prompt.split("次は")[1];
      check(i===210 ? !next && prompt.endsWith("最後のことば") : next?.length===3,"次の語 "+i);
    }
    check(word===words.at(-1) && ui.text("#romajiReading .current")===word[Math.floor(i%6/2)],"文字位置 "+i);
    const pos=[...el("#romajiReading").children].map(c=>Math.round(c.getBoundingClientRect().x));
    if(!i) centers.push(...pos);
    check(String(centers)===String(pos),"位置が移動 "+i);
    check(Number(ui.text("#remaining").slice(2,-1))===216-i && +ui.text("#count")===i,"残り打数 "+i);
    check(!el(".key.active,.key.base") && ui.text("#target .current")==="?" &&
      el("#recallHint").hidden && el("#romajiReward").hidden,"マスターの非開示 "+i);
    check((ui.text("#lv")==="Lv.20MAX")===(i>=156),"OD "+i);
    const k=ui.nextKey();
    letters+=k;
    ui.press(k);
    if(i<215) check(JSON.stringify(ui.data())===before && !el("#bossResult").open,"途中保存");
  }
  for(const deck of [words.slice(0,18),words.slice(18)]) check(new Set(deck).size===18,"語の偏り");
  check(el("#bossResult").open && ui.text("#bossScore")==="10,000点" &&
    Number(ui.text("#remaining").slice(2,-1))===0 && ui.text("#bossTip").includes("108秒"),"完走と速さ満点");
  const data=ui.data();
  check(data.profiles[0].wordsReplay.questions===letters.toUpperCase(),"保存した出題");
  return data;
}

checkInChrome(async({send,load,seeds,read,run,delay,tap})=>{
  const trainingReplay={v:1,stars:0,mode:"always",questions:"RTYUEIWOQPPQOWIEUYTR".repeat(5),
    events:Array.from({length:100},(_,i)=>[i*200,0])};
  seeds.splice(0,seeds.length,{name:"Test0",world:2,records:records(19),trainingReplay,bossBest:{keys:{none:7100}}},
    {name:"Test1",world:2,records:records(19)});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(ui=>{
      if(!document.querySelector("#wordGate").hidden) throw Error("未解放の地図");
      ui.click("#lab");
      ui.click("#arenaBoss");
      if(document.querySelector("[data-battle=words]") || bossReady("words")) throw Error("未解放のアリーナ");
      ui.click("#arena .close");
      ui.play("#start","romaji-zenith",3);
      ui.growth(60);
      ui.click("#bossFromResult");
      if(ui.text("#bossTitle")!=="星詠みの幻影") throw Error("結果の入口");
    });
    await tap("#bossModes button");
    await run(ui=>{
      const get=s=>document.querySelector(s).getBoundingClientRect();
      const nodes=["#romajiReading","#target","#recallHint","#remaining","#combo","#message","#keyboard"];
      for(const [i,s] of nodes.entries()) {
        const b=get(s);
        if(!b.width || b.left<0 || b.right>innerWidth+1 || b.bottom>innerHeight) throw Error("表示 "+s+" "+innerWidth);
        for(const t of nodes.slice(i+1)) {
          const a=get(t);
          if(a.left<b.right-1 && b.left<a.right-1 && a.top<b.bottom-1 && b.top<a.bottom-1)
            throw Error("重なり "+s+" "+t+" "+innerWidth);
        }
      }
      if(ui.text("#target .current")!=="?") throw Error("想起");
      ui.click("#recallHint");
      if(ui.text("#target .current")!==ui.nextKey()) throw Error("ヒント");
      ui.click("#back");ui.click("#bossLeave");
      ui.map(60,"romaji-zenith");
    });
  }
  await run(ui=>{
    ui.click("#wordGate");ui.click("#bossModes [data-mode=delay]");
    ui.focus("#keepAttempt");
    ui.click("#replaceAttempt");
    if(!document.querySelector("#recallHint").hidden || ui.text("#target .current")!=="?") throw Error("ハード");
  });
  await delay(2100);
  await run(ui=>{
    if(ui.text("#target .current")!==ui.nextKey()) throw Error("2秒ヒント");
    for(let i=0;i<5;i++) ui.press(ui.nextKey());
    const word=ui.text("#romajiReading"), preview=ui.text("#message"), k=ui.nextKey();
    ui.press("z");
    if(!document.querySelector(".mistyped") || ui.text("#target .current")!==k) throw Error("誤打の案内");
    ui.click("#back");ui.click("#bossLeave");
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=words]");ui.click("#bossContinue");
    if(ui.text("#count")!=="5" || word!==ui.text("#romajiReading") || preview!==ui.text("#message") ||
       ui.nextKey()!==k || !document.querySelector("#target .done")) throw Error("3文字目の再開");
    ui.press(k);
    if(ui.text("#count")!=="6" || !preview.endsWith(ui.text("#romajiReading"))) throw Error("訂正");
    for(let i=6;i<216;i++) ui.press(ui.nextKey());
    const p=ui.data().profiles[0];
    if(!document.querySelector("#bossResult.reference") || p.bossBest.words ||
       !p.wordsReplay.events.some(([,code])=>code===-2)) throw Error("中断後の参考点と再生");
    ui.click("#bossAgain");ui.click("#bossModes [data-mode=none]");
  });
  const data=await run(fullBattle);
  assert.deepEqual(data.profiles[0].records,records(20));
  assert.deepEqual(data.profiles[0].bossBest,{keys:{none:7100},words:{none:10000}});
  await load();
  await run(ui=>{
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=words]");ui.click("#bossMenu .watchReplay");
    if(!document.body.matches(".replaying.romaji") || !document.querySelector(".key.active")) throw Error("再生ガイド");
  });
  for(let i=0;i<300 && !await read('document.querySelector("#bossMenu").open');i++) await delay(50);
  assert.ok(await read('document.querySelector("#bossMenu").open && document.querySelector("#romajiReading").hidden'));
  assert.deepEqual(await run(ui=>ui.data()),data);
  await run(ui=>{
    ui.click("#bossMenu .eraseReplay");ui.click("#eraseConfirm");
    const p=ui.data().profiles[0];
    if(p.wordsReplay || p.bossBest.words.none!==10000 || p.bossBest.keys.none!==7100) throw Error("再生削除");
    ui.click("#bossMenu .close");ui.click("#arena .close");ui.player(1);ui.map(57);
    if(!document.querySelector("#wordGate").hidden) throw Error("別人の解放");
  });
  await load();
  assert.deepEqual(await read("ui.data().profiles[0].trainingReplay"),trainingReplay);
  const profile=data.profiles[0];
  profile.wordsReplay.questions=profile.wordsReplay.questions.slice(0,6).repeat(36);
  seeds[0]=profile;
  await load(true);
  await run(ui=>{
    ui.click("#wordGate");
    if(document.querySelector("#bossMenu .watchReplay").getClientRects().length ||
      !ui.text("#bossModes").includes("10,000")) throw Error("不正な再生データ");
  });
  console.log("20島解放・縦横狭幅・3難度・3文字目の訂正再開・36問216打・予告・得点・再生・破損・分離 OK");
});
