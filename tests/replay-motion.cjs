// node tests/replay-motion.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const assert=require("node:assert/strict");

checkInChrome(async ({read,run,send,load,seeds,delay})=>{
  const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
  const questions=await read('bossQuestions().join("")');
  const events=Array.from({length:200},(_,i)=>[300+i*40,0]);
  events.unshift([150,23]); // v は出題されない。実際に押した場所と正解の位置を分ける。
  seeds.splice(0,seeds.length,{name:"Test0",world:1,records,
    bossReplay:{v:1,stars:60,questions,events,mode:"none"}});
  async function size(width,height) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  }
  await size(1194,834);
  await load(true);
  const before=await run(ui=>ui.data());
  await run(ui=>{
    const light=window.dopadaLight, sound=window.dopadaSound;
    window.audio=[];
    window.light=[];
    window.dopadaSound=(type,data)=>{
      if(data.boss) audio.push([type,data.count,data.level,data.beat,data.combo,data.key,data.arrival]);
      sound(type,data);
    };
    window.dopadaLight=(type,data)=>{
      if(data.boss) window.light.push({
        cue:[type,data.count,data.level,data.beat,data.combo,data.key,data.arrival],
        partner:["manta","crown","whale","dragon"].find(id=>document.body.classList.contains(id)) || "",
        lv:ui.text("#lv"), combo:ui.text("#combo"),
        progress:+document.querySelector("#progress").ariaValueNow,
        charge:+document.querySelector("#gauge").ariaValueNow,
        glass:!document.querySelector("#glass").hidden,
        miss:document.querySelector(".mistyped")?.dataset.key,
        sky:!document.querySelector("#show3d").hidden,
      });
      light(type,data);
    };
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");ui.click("#bossMenu .watchReplay");
    if(document.querySelector("#glass").hidden || !document.querySelector("#contact")) throw Error("ガラスの手");
    if(lastMotion[2]!=="V") throw Error("誤打した指の位置");
  });
  for(let i=0;i<450 && !await read('document.querySelector("#bossMenu").open');i++) await delay(60);
  const {audio,light}=await read('({audio,light})');
  assert.deepEqual(light.map(x=>x.cue),audio);
  assert.equal(light[1].miss,"V");
  const hits=light.filter(x=>x.cue[0]==="hit" || x.cue[0]==="finish");
  assert.equal(hits.length,200);
  for(const [i,{cue,partner,glass,sky,miss}] of hits.entries()) {
    const count=i+1, beat=count;
    assert.deepEqual(cue,[count===200?"finish":"hit",count,[0,24,64,104,144].filter(n=>count>=n).length,beat,count,questions[i],
      ({8:"crown",72:"whale",136:"manta"})[count] || ""]);
    assert.equal(miss,undefined);
    const steps=[0,8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144];
    const level=steps.filter(t=>count>=t).length;
    assert.equal(hits[i].lv,"Lv."+level+(level===20?"MAX":""));
    assert.equal(hits[i].combo,count+"COMBO");
    assert.equal(hits[i].progress,count);
    assert.equal(hits[i].charge,level===20 ? 8 : count-steps[level-1]);
    assert.ok(glass,"マスターのガラスの手 "+count);

    assert.equal(partner,level<2 ? "" : level<10 ? "crown" : level<19 ? "whale" : "manta","登場 "+count);
    if(partner) assert.ok(sky,"3Dの仲間 "+count);
  }
  assert.ok(await read('$("#glass").hidden && !$(".key.down")'),"再生完了後の離鍵");
  assert.deepEqual(await run(ui=>ui.data()),before);
  console.log("連続200打・実キーと誤打・ガラスの手・音光同期と強度・仲間の交代 OK");

  for(const [width,height] of [[834,1194],[390,844],[844,390],[320,568]]) {
    await size(width,height);
    await run(ui=>{
      const el=s=>document.querySelector(s);
      ui.click("#bossMenu .watchReplay");
      if(el("#replayBar img").offsetWidth) throw Error("端末内の再生に共有ロゴ");
      const r=el("#replayBar").getBoundingClientRect();
      const stop=el("#stopReplay").getBoundingClientRect();
      if(r.top<el("#progress").getBoundingClientRect().bottom || r.left<0 || r.right>innerWidth || r.bottom>el("#target").getBoundingClientRect().top ||
         !el("#stopReplay").contains(document.elementFromPoint(stop.x+stop.width/2,stop.y+stop.height/2)))
        throw Error("停止ボタンの表示 "+innerWidth);
      if(el("#bossRest")) throw Error("再生中の休憩操作");
      ui.click("#stopReplay");
      ui.focus("#bossMenu .watchReplay");
    });
  }
  await run(ui=>{
    ui.click("#bossMenu .watchReplay");
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    if(!document.querySelector("#bossMenu").open || !document.querySelector("#glass").hidden) throw Error("非表示で停止");
  });
  await delay(500);
  assert.deepEqual(await run(ui=>ui.data()),before);
  console.log("縦横・狭幅・手動停止・非表示・再開先の保護 OK");

  // 現在は★60でも、記録時の★20ではマンタと天冠は未解放。
  seeds[0].bossReplay.stars=20;
  await size(1194,834);
  await load(true);
  await run(ui=>{
    const light=window.dopadaLight;
    window.wings=[];
    window.dopadaLight=(type,data)=>{
      if(type==="hit" && [7,8,72,103,104,136].includes(data.count))
        wings.push([[...document.body.classList].filter(c=>["manta","crown","dragon","whale"].includes(c)).join(),data.arrival]);
      light(type,data);
    };
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");ui.click("#bossMenu .watchReplay");
  });
  for(let n=0;n<400 && !await read("wings.length>=6");n++) await delay(50);
  assert.deepEqual(await read("wings"),[["",""],["dragon","dragon"],["dragon",""],["dragon",""],["whale","whale"],["whale",""]]);
  await run(ui=>ui.click("#stopReplay"));
},true);
