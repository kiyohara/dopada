// node tests/phrases.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");
const src=["phrases","romaji","drive","boss"].map(file=>
  fs.readFileSync(require.resolve("../public/js/"+file+".js"),"utf8")).join("\n");
const game={ $:()=>null };
vm.runInNewContext(src+"\nconst romaji=createRomaji(); this.api=romaji;",game);
const {lessons,recall,wordBattle}=game.api;
const spell={か:"KA",こ:"KO",く:"KU",な:"NA",ね:"NE",ま:"MA",み:"MI",も:"MO",は:"HA",ぎ:"GI",ご:"GO",せ:"SE"};
const player={};
for(const number of [16,17,18,19,20,22]) {
  const s=lessons[number];
  const r=s.pool ? recall(player,s) : s;
  const units=r.readings.flatMap(text=>text.split(" "));
  assert.equal(units.length,12);
  if(s.pool) {
    const next=recall(player,s);
    assert.notDeepEqual(next.readings,r.readings);
    assert.deepEqual(new Set(r.readings),new Set(lessons[number-2].readings));
  }
  if(number<21) assert.equal(new Set(units).size,12);
  const sequence=r.steps.join("");
  const ends=[];
  let keys="";
  for(const word of units) {
    for(const kana of word) {
      assert.ok(spell[kana],kana);
      keys+=spell[kana];
    }
    ends.push(keys.length);
  }
  assert.equal(sequence,keys);
  const plan=game.lessonDrive({...r,sequence});
  assert.deepEqual(Array.from(plan,p=>p.at),[0,1,2,4,5,6,7,8].map(n=>n?ends[n-1]:0));
  const portions=[plan[4].at-plan[1].at,plan[7].at-plan[4].at,keys.length-plan[7].at];
  assert.ok(Math.max(...portions)-Math.min(...portions)<=6);
  for(let count=0;count<=keys.length;count++) {
    const beat=game.api.beat({...r,count});
    assert.equal(beat.kana,count>0 && count%2===0);
    assert.equal(beat.word,number!==16 && ends.includes(count));
  }
  console.log(number,keys.length+"打",portions.join("+"));
}
for(let n=8;n<=60;n++) {
  const plan=game.phraseDrive(Array.from({length:n},(_,i)=>(i+1)*4));
  assert.ok(plan.every(step=>step.span>0 && step.at%4===0 && step.at<n*4));
}
const old=["こねこ","はなみ","なかま","もなか","なまこ","せなか","こねぎ","みなみ","なかみ",
  "はかま","まねく","かくご","みなも","こまく","なごみ","こはく","こくご","みこみ"];
const tape=Array.from(old.join("").repeat(2),k=>spell[k]).join("");
assert.equal(wordBattle(tape).steps.join(""),tape);
assert.equal(wordBattle(tape).romaji,21);
assert.equal(wordBattle("X"+tape.slice(1)),null);
assert.notEqual(lessons[22].romaji,21);
assert.deepEqual(game.lessonDrive({boss:true,romaji:21,sequence:tape}),game.bossDrive(216));

async function exercise(ui,number,spell) {
  const check=(yes,msg)=>{ if(!yes) throw Error(number+"島 "+ui.text("#count")+"打 "+msg); };
  const lesson=romaji.lessons[number];
  // 地図と共通入力の結合前だけ、ページ内の仮の入口で同じ出題・昇格APIを使う。
  const isolated=!worlds.some(w=>w.stages.includes(lesson));
  const standalone=!worlds.some(w=>w.stages.includes(romaji.lessons[22]));
  if(isolated) orbit.push(lesson);
  world=worlds.findIndex(w=>w.stages.includes(lesson));
  selected=worlds[world].stages.indexOf(lesson);
  const start=resume=>{
    startStage(false,"none",resume);
    if(standalone) {
      round.plan=lessonDrive(round);
      updateMeter(true);
    }
  };
  start(false);
  const r=round, order=r.readings.slice(), ends=romaji.ends(r);
  const positions=()=>["#romajiReading","#target"].map(s=>{
    const b=document.querySelector(s).getBoundingClientRect();
    return [b.x,b.y,b.width,b.height];
  }).flat();
  const fixed=positions();
  const arrivals=[];
  const reading=document.querySelector("#romajiReading");
  const reward=document.querySelector("#romajiReward");
  const illustrated=number>=17 && number<=20;
  const art=word=>"assets/romaji-"+Array.from(word,k=>spell[k]).join("").toLowerCase()+".svg";
  let index=0, letters;
  const units=r.readings.map(text=>text.replaceAll(" ",""));
  for(let i=0;i<r.sequence.length;i++) {
    const ch=r.sequence[i].toLowerCase();
    const kana=units.join("")[Math.floor(i/2)];
    check(reading.querySelector(".current")?.textContent===kana,"現在かな "+kana);
    const box=reading.getBoundingClientRect();
    check(positions().every((v,k)=>Math.abs(v-fixed[k])<.25),"定位置 "+positions()+" / "+fixed);
    check((document.body.matches(".reading") ? box.bottom<=document.querySelector("#target").getBoundingClientRect().top : box.right<=document.querySelector("#target").getBoundingClientRect().left) && box.left>=0,"読みとキーの重なり");
    if(number===22) {
      const nodes=Array.from(reading.querySelectorAll("span"));
      const active=reading.querySelector(".active");
      check(active?.contains(reading.querySelector(".current")) && nodes.length===units[index].length,"文節");
      if(!letters) letters=nodes.map(node=>[node,node.getBoundingClientRect()]);
      for(const [j,node] of nodes.entries()) {
        const b=node.getBoundingClientRect(), [same,rect]=letters[j];
        check(same===node && b.x===rect.x && b.y===rect.y && b.right<=box.right+1,"文中の文字移動");
      }
    }
    if(i===1 || i===ends[1]+1) {
      ui.press("x");
      check(r.count===i && r.combo===0 && r.mistakes===(i===1?1:2),"誤打");
      if(i===1) {
        ui.click("#back");
        start(true);
        letters=null;
        check(r===round && r.readings.every((word,j)=>word===order[j]) && r.count===1,"再開");
      }
    }
    if(r.recall) check(ui.text("#target .current")==="?" && !document.querySelector(".key.active"),"想起の答え");
    const previous=r.od, combo=r.combo;
    ui.press(ch);
    check(r.count===i+1 && r.combo===combo+1,"打鍵とコンボ");
    check(r.od===previous || ends.includes(r.count),"途中昇格");
    if (r.arrival) arrivals.push([r.od.level,r.arrival]);
    if(number===22 && r.count%2===0 && r.count<r.sequence.length && ends.indexOf(r.count)%2===1) {
      index++;
      letters=null;
    }
    if(illustrated && ends.includes(r.count) && !r.finished) {
      const word=order[ends.indexOf(r.count)];
      const images=reward.querySelectorAll("img");
      check(!reward.hidden && reward.querySelector("span").textContent===word &&
        images.length===1 && images[0].getAttribute("src")===art(word),"完成語の絵と前問の残留 "+word);
    }
  }
  check(JSON.stringify(arrivals)===JSON.stringify([[2,"crown"],[4,"whale"],[6,"manta"],[8,"lion"]]),"主役の登場 "+arrivals);
  check(r.finished && r.od.full && document.querySelector("#finish").open,"完走");
  if(illustrated) {
    const gallery=document.querySelector("#romajiGallery");
    check(reward.hidden && !gallery.hidden && gallery.children.length===12,"完成表示の終了と結果の語数");
    const images=Array.from(gallery.querySelectorAll("img"));
    check(images.length===12,"結果の絵数");
    order.forEach((word,j)=>{
      const figure=gallery.children[j];
      check(figure.querySelector("figcaption")?.textContent===word &&
        figure.querySelector("img")?.getAttribute("src")===art(word),"結果の語と絵 "+word);
    });
    await Promise.all(images.map(image=>image.decode()));
  }
  check(Object.values(ui.data().profiles[0].records).filter(n=>n===3).length>=20,"旧記録");
}

checkInChrome(async({send,load,run,seeds})=>{
  seeds.splice(0,seeds.length,{name:"Test0",world:2,records:records(20)});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    for(const n of width===1194?[16,17,18,19,20,22]:[22]) {
      await load(true);
      await run(async()=>{
        if(romaji.lessons[22]) return;
        const script=document.createElement("script");
        script.src="js/phrases.js";
        await new Promise((resolve,reject)=>{
          script.onload=resolve; script.onerror=reject; document.head.append(script);
        });
        romaji.addPhraseLesson(phrases.bridge);
      });
      await run(exercise,n,spell);
      console.log(width+"×"+height,n+"島 完走・訂正・定位置 OK");
    }
  }
});
