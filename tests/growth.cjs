// node tests/growth.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const {checkInChrome} = require("./results.cjs");

const limits = {
  kiibo:[0,6,20,70], lion:[38,65,95,117], pulse:[3,22,34,48,63,73,98,108], rainbow:[2], disco:[5,18,33,57,91], dragon:[8,28,60,100], crown:[28], whale:[15,42,75,105], manta:[26,50,85,110],
  confetti:[0,10,24,46,68,88], sticks:[0,13,31,54,82], fireworks:[12,36,79],
};
const ids = Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
  "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");

function player(total,index) {
  const records = {};
  // 11個のときは第2世界へ進めるように5島に分ける。
  const count = total===11 ? 5 : Math.ceil(total/3);
  for (let i=0;i<count;i++) {
    records[ids[i]] = Math.min(3,total-(count-i-1));
    total -= records[ids[i]];
  }
  return {name:"Test"+index,growth:{v:1,floor:{}},world:count<5 ? 0 : count<10 ? 1 : 2,records};
}

// 順番の変更や新しい島の挿入で、旧記録が別の課題へ移らないこと。
function checkIslandIds() {
  const names=["はじまりの島","風の森","紅蓮の塔","氷晶の峰","天空城",
    "時空の門","水の庭園","紫水晶の神殿","時計の塔","星の観測所"];
  const all=worlds.flatMap(w=>w.stages.map(s=>s.id));
  if(all.some(key=>typeof key!=="string" || !key) || new Set(all).size!==all.length)
    throw Error("島のIDが未設定または重複");
  const original=worlds.slice(0,2).map(w=>w.stages);
  try {
    original.forEach((stages,w)=>{
      worlds[w].stages=[{id:"sample-"+w},...stages.slice().reverse()];
    });
    const saved=makePlayer("Test",{records:{"0-2":3,"1-4":2},lastIsland:"1-4"},[0,4]);
    const expected={"0-0":1,"0-2":3,"0-4":1,"1-4":2};
    for(const [n,name] of names.entries()) {
      const w=Math.floor(n/5), i=worlds[w].stages.findIndex(s=>s.name===name);
      const key=w+"-"+n%5;
      if(i<0 || id(i,w)!==key || saved.records[key]!==expected[key]) throw Error("旧記録 "+name);
    }
    if(saved.lastIsland!=="1-4" || starCount(saved.records)!==7) throw Error("島の追加と旧記録");
  } finally {
    original.forEach((stages,w)=>{worlds[w].stages=stages;});
  }
}

function checkGuide(ui,limits) {
  const guide=ui.text("#guide");
  const {dragon,whale,manta,lion}=limits;
  const expected=[
    "★"+dragon[0]+"で飛龍、★"+whale[0]+"でクジラ、★"+manta[0]+"でマンタ、★"+lion[0]+"で天輪の獅子が合流",
    "★"+dragon[1]+"で飛龍、★"+whale[1]+"でクジラ、★"+manta[1]+"でマンタが進化",
  ];
  const levels=(stars,arena)=>driveLineup(stars,arena).map(p=>p.entryLevel);
  const two=levels(whale[0],false), three=levels(manta[0],false);
  const arenaTwo=levels(whale[0],true), arenaThree=levels(manta[0],true);
  expected.push("飛龍はODLv."+two[0]+"で登場",
    "2体ならクジラは通常練習でLv."+two[1]+"、アリーナでLv."+arenaTwo[1]+"から",
    "3体ならクジラとマンタが通常練習でLv."+three.slice(1).join("・")+"MAX、アリーナでLv."+
      arenaThree.slice(1).join("・")+"に登場し、Lv."+bossDrive(bossLength).at(-1).level+"でMAX",
    "4体なら飛龍、クジラ、マンタ、獅子の順に、通常練習はLv."+levels(lion[0],false).join("・")+"、アリーナはLv."+levels(lion[0],true).join("・")+"で登場");
  for(const text of expected) if(!guide.includes(text)) throw Error("遊び方 "+text);
  if(three.at(-1)!==practiceDrive.at(-1).level) throw Error("島のMAX");

  for(let n=0;n<=maxStars;n++) {
    const active=prizes.filter(p=>p.watch && p.stars<=n && !(p.effect==="dragon" && n>=dragon[1]));
    const normal=driveLineup(n,false), arena=driveLineup(n,true);
    if(active.length!==normal.length || active.length!==arena.length) throw Error("仲間の数 ★"+n);
    for(const prize of active) {
      const effect=prize.effect;
      const a=normal.find(p=>p.partner===effect), b=arena.find(p=>p.partner===effect);
      if(!a || !b || timingLabel(prize,n)!=="通常練習 OD Lv."+a.entryLevel+"　アリーナ OD Lv."+b.entryLevel)
        throw Error("コレクションの案内 "+effect+" ★"+n);
    }
  }
}

// 解放と一覧は同じ順序・表記。編成による具体的な登場Lv.は図鑑に残す。
function checkEntries(ui) {
  const saved=records;
  try {
    finish.showModal();
    const special={
      ensemble:["仲間が交代すると","星環に残る"],nova:["ODが最大になると","光が開く"],
      diadem:["星冠のキーボが同行すると","光羽が加わる"],aurora:["ODが最大になると","極光が広がる"]
    };
    const all=milestones.filter(p=>p.stars>0);
    if(all.filter(p=>p.watch).length!==16 || all.length!==50) throw Error("全段階");
    for(const p of all) {
      const total=p.stars;
      records={test:total};
      const others=newRewards(Math.max(0,total-3),total).filter(q=>q.stars!==total);
      setUnlock(p,others);
      const id=p.effect==="crown" ? "dragon" : p.effect;
      const level=special[id] && id!=="ensemble" ? "" : "Lv."+p.rank;
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      const name=rect("unlockName"), rank=rect("unlockRank"), entry=rect("unlockLevel");
      if (ui.text("#unlockRank")!==level || ui.text("#unlockName")!==p.name ||
          (level && (!rank.width || rank.left<name.right || rank.top>=name.bottom)) ||
          entry.top<Math.max(rank.bottom,name.bottom)-.5 || !finish.getAttribute("aria-labelledby").includes("unlockRank") ||
          rect("unlockHint").bottom>innerHeight+1 || cutin.scrollHeight>innerHeight+1 ||
          [name,rank,entry,rect("unlockMore")].some(r=>r.left<-.5 || r.right>innerWidth+.5))
        throw Error(innerWidth+" ★"+total+" 解放の見切れ");
      if(innerWidth!==1194) continue;
      drawCollection(total);
      const lines=[$("#unlockLevel"),...$$("#unlockMore > span")];
      if(lines.length!==1+others.length) throw Error("複数解放の数");
      for(const [i,q] of [p,...others].entries()) {
        const key=q.effect==="crown" ? "dragon" : q.effect;
        const row=lines[i], trigger=row.querySelector(".trigger"), action=row.lastElementChild;
        const od=trigger.textContent.startsWith("OD");
        if(!action.textContent || /Lv\.|undefined/.test(action.textContent) ||
           !!trigger.querySelector('[aria-label="オーバードライブ"] .odMark[aria-hidden=true]')!==od)
          throw Error("条件・効果・読み上げ "+q.stars);
        if(i && ui.text("#unlockMore > span:nth-child("+i+") > b")!=="★"+q.stars+q.name+"Lv."+q.rank)
          throw Error("同時解放の名称と段階 "+q.stars);
        if(special[key]) {
          const [when,what]=special[key];
          if(trigger.textContent!==when || !action.textContent.includes(what)) throw Error("特別な演出 "+key);
        } else {
          const card=$('#showcase > [data-effect="'+key+'"]');
          if(card.querySelector("b").textContent!==q.name ||
             card.querySelector(".effect").innerHTML!==trigger.outerHTML+action.outerHTML)
            throw Error("コレクションとの不一致 "+q.stars);
        }
      }
      if(p.watch) {
        const at=boss=>driveLineup(total,boss).find(slot=>slot.partner===p.effect).entryLevel;
        const detail=albumEntries(total).find(q=>q.at===total).trigger;
        for(const n of [at(false),at(true)]) if(!detail.includes("Lv."+n)) throw Error("図鑑の登場条件");
      }
    }
  } finally {
    finish.close();
    setUnlock(null);
    records=saved;
  }
}

checkInChrome(async ({send,run,read,key,load,seeds,delay})=>{
  const cases = [
    [7,"dragon","天空の飛龍","紙吹雪","星空の大花火"],
    [9,"fireworks","星空の大花火","紙吹雪","サイリウム"],
    [11,"fireworks","星空の大花火","サイリウム","天空のクジラ"],
    [17,"disco","ミラーボール","キーボ","波紋"],
    [23,"manta","蒼穹のマンタ","紙吹雪","天冠の飛龍"],
    [25,"manta","蒼穹のマンタ","天冠の飛龍","サイリウム"],
    [27,"crown","天冠の飛龍","","サイリウム"],
    [30,"sticks","サイリウム","ミラーボール","波紋"],
    [35,"lion","天輪の獅子","星空の大花火","星海のクジラ"],
    [47,"manta","星環のマンタ","波紋","サイリウム"],
    [51,"sticks","サイリウム","","ミラーボール"],
    [54,"disco","ミラーボール","","日輪の飛龍"],
  ];
  seeds.splice(0,seeds.length,...[0,...cases.map(c=>c[0])].map(player));
  const size = (width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(1194,834);
  await load(true);
  await run(checkIslandIds);
  await run(checkGuide,limits);
  console.log("島ID・旧版からの移行・合流と進化・遊び方・ODの案内 OK");
  await run((ui,limits)=>{
    for (let n=0;n<=maxStars;n++) {
      for (const [effect,steps] of Object.entries(limits)) {
        if (itemLevel(effect,n)!==steps.filter(t=>n>=t).length) throw Error(effect+" ★"+n);
      }
    }
    ui.map(0,"0-0");
    ui.click("#nextReward");
    if (!ui.text("#starGoal").includes("合計★0") || ui.text("#showcase [data-effect=rainbow] .progress")!=="未解放" || document.querySelector("#dragonWatch")) throw Error("初期目標");
    ui.click("#collection .close");
  },limits);

  // 全段階を架空の記録で表示。長い目標でも合計と同じ入口で読めること。
  for(const [w,h] of [[320,568],[390,844],[568,320],[667,375],[736,640],[834,1194],[1194,834]]) {
    await size(w,h);
    await run(checkEntries);
    await run(()=>{
      const el=s=>document.querySelector(s), button=el("#prizes"), old=records;
      if(el("#relics,#badges") || !button.contains(el("#starTotal")) || !button.contains(el("#nextReward")))
        throw Error("合計と目標の集約");
      try {
        for(let n=0;n<=maxStars;n++) {
          records={test:n}; updatePrizes();
          const b=button.getBoundingClientRect(), goal=el("#nextReward"), score=el("#starTotal");
          const g=goal.getBoundingClientRect(), a=score.getBoundingClientRect();
          if(b.left<0 || b.right>innerWidth || b.height<44 || b.bottom>el("#map").getBoundingClientRect().top+1 ||
             g.left<b.left-1 || g.right>b.right+1 || g.bottom>b.bottom+1 || a.top<b.top-1 ||
             (g.top<a.bottom && g.left<a.right) || button.scrollWidth>button.clientWidth+1 ||
             score.querySelectorAll(".starSymbol").length!==1 || score.textContent!==String(n) || !goal.textContent.includes(n===maxStars?"挑戦完了":"あと"))
            throw Error(innerWidth+" ★"+n+" 集約表示 "+goal.textContent);
        }
      } finally { records=old; updatePrizes(); }
    });
  }
  await size(1194,834);

  for (const [i,[before,effect,name,extra,next]] of cases.entries()) {
    if (i===2) await size(834,1194);
    if (i===4) await size(1194,834);
    await run((ui,index,before)=>{
      ui.player(index);
      ui.map(before);
      window.events=[];
      window.dopadaSound=(type,data)=>window.events.push({type,...data});
      ui.click("#start");
      ui.click("#modes button:nth-child(3)");
      for (let j=0;j<+document.querySelector("#progress").ariaValueMax;j++) {
        if (before===54 && (!document.querySelector("#target .current.masked") ||
            document.querySelector(".key.active,.key.base") || !document.querySelector("#recallHint").hidden))
          throw Error("想起マスターのヒント漏れ");
        ui.press(ui.nextKey());
      }
      const finish=window.events.at(-2);
      if (finish.type!=="finish" || finish.count!==Number(ui.text("#max").slice(1)) || window.events.at(-1).type!=="unlock" ||
          (before>=51 && (!finish.word || !finish.kana))) throw Error("最終打と解放の順序");
      ui.focus("#unlockCutin");
    },i+1,before);
    await read('document.querySelector("#unlockArt").decode()');
    // 昇格の文字が画面の外へ消えた後も、モバイルの表示幅を広げない。
    await delay(900);
    assert.ok(await read("Math.abs(innerWidth-visualViewport.width)<2 && Math.abs(innerHeight-visualViewport.height)<2"));
    const info = await run(ui=>[
      document.querySelector("#unlockCutin").dataset.effect,ui.text("#unlockName"),
      ui.text("#unlockMore"),ui.text("#unlockLevel"),window.events.filter(e=>e.type==="unlock").length,ui.text("#unlockRank"),
    ]);
    assert.equal(info[0],effect);
    assert.equal(info[1],name);
    assert.ok(extra ? info[2].includes(extra) : !info[2]);
    assert.equal(info[4],1);
    if (effect==="manta") assert.equal(info[3],"ODで出番が来ると翼を波打たせて滑空");
    if (effect==="crown") assert.equal(info[3],"ODで出番が来ると炎を吐いて舞う");
    if ([17,30,51].includes(before)) assert.match(info[5],/^Lv\.[2-4]$/);
    if (before===54) assert.equal(info[5],"Lv.4");
    await key("Enter",true);
    await run((ui,total,name,extra,next,limits)=>{
      const info = ui.detailText("#prizeResult");
      if (!document.querySelector("#finish[open] #unlockCutin[hidden]") ||
          ui.detailText("#resultStars")!==total+"（+3）" || ![name,extra,next].every(s=>info.includes(s)))
        throw Error("一括解放の結果 "+info);
      ui.click("#resultMore");ui.click("#prizeResult");
      for (const [effect,steps] of Object.entries(limits)) {
        if (steps.length===1) continue;
        const level=steps.filter(n=>total>=n).length;
        const row='#showcase > [data-effect="'+effect+'"]';
        if (ui.text(row+" .progress")!==(level ? "Lv."+level+(level===steps.length?"（MAX）":"") : "未解放"))
          throw Error("成長段階 "+effect);
      }
      if (!!document.querySelector("#mantaWatch")!==(total>=26)) throw Error("マンタの鑑賞条件");
      if (total>=28 && !document.querySelector("#dragonWatch")) throw Error("進化前の鑑賞");
      ui.click("#collection .close");
      ui.click("#resultDetails .close");
      ui.click("#return");
      ui.map(total);
      if (!ui.text("#nextReward").includes(next)) throw Error("地図の目標");
      ui.click("#start"); ui.click("#modes button");
      for (let j=0;j<+document.querySelector("#progress").ariaValueMax;j++) {
        ui.press(ui.nextKey());
        const scale=Number(document.querySelector("#progress").ariaValueMax)/24;
        const od=Number(document.body.dataset.od);
        if (document.body.matches(".manta")!==(total>=26 && j+1<24*scale && (total>=38 ? od>=6 && od<8 : od===8))) throw Error("マンタの交代 "+j);
        if (od===2 && document.body.matches(".dragon")!==(total<28)) throw Error("飛龍の交代");
        if (od===2 && document.body.matches(".crown")!==(total>=28)) throw Error("進化形の交代 "+total+" "+j);
      }
      if (window.events.filter(e=>e.type==="unlock").length!==1 || !document.querySelector("#unlockCutin").hidden) throw Error("再解放");
      ui.click("#return");
    },before+3,name,extra,next,limits);
  }
  await load();
  await run(ui=>{
    ui.map(57);
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    for (let i=0;i<100;i++) {
      ui.press(ui.nextKey());
      if (i===13 && !document.body.matches(".crown:not(.dragon)")) throw Error("体験の飛龍");
    }
    if (!document.querySelector("#bossResult").open || !document.querySelector("#unlockCutin").hidden)
      throw Error("体験の解放");
    ui.click("#bossReturn"); ui.map(57);
  });
  // サイリウムとミラーボールを別々の挑戦で順に解放する。マンタは強化時にも残る。
  seeds.splice(0,seeds.length,player(30,0));
  await load(true);
  await run(ui=>{
    ui.map(30,"extra-lower");
    ui.click("#start");ui.click("#modes button:nth-child(2)");
    for (let i=0;i<24;i++) ui.press(ui.nextKey());
    if (ui.text("#unlockName")!=="サイリウム" || ui.text("#unlockMore")) throw Error("★31のみ");
    ui.click("#unlockCutin");
    if (!ui.detailText("#prizeResult").includes("あと★1")) throw Error("次の強化まで");
    ui.click("#again");ui.click("#modes button:nth-child(3)");
    for (let i=0;i<24;i++) ui.press(ui.nextKey());
    if (ui.text("#unlockName")!=="ミラーボール" || ui.text("#unlockMore")) throw Error("★33のみ");
    ui.click("#unlockCutin");ui.click("#resultMore");ui.click("#prizeResult");
    if (ui.text("#collectionTitle")!=="コレクション" || !ui.text("#starSum").includes("全"+islandCount+"島で最大★"+maxStars))
      throw Error("コレクションと上限");
    ui.click("#theater");ui.click("#mantaWatch");ui.click("#mantaStill .close");
    ui.focus("#mantaWatch");ui.click("#showPicker .close");ui.focus("#theater");
    ui.click("#collection .close");ui.click("#resultDetails .close");ui.click("#return");ui.map(33,"extra-lower");
  });
  console.log("★0〜120・マンタの交代・同時解放・飛龍進化・再挑戦・体験・再読込 OK");
});
