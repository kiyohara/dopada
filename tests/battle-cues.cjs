// 実戦では合図を短縮しない。開始前・最終打・成績の3点で同じ録画と保存を追う。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,read,run,key,send,tap,delay})=>{
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,records,lastIsland:"0-4",newRoute:false});
  await load(true,{countdown:true,islandFinish:true});
  async function waitFor(condition) {
    for(let i=0;i<150;i++) {
      if(await read(condition)) return;
      await delay(30);
    }
    assert.fail(condition);
  }
  const hide=()=>read('Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"))');
  const show=()=>read('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))');
  await run(()=>{
    window.events=[];
    const audio=window.dopadaSound;
    window.dopadaSound=(type,data)=>{
      if(data.boss && ["start","finish","resume"].includes(type)) events.push(type);
      audio?.(type,data);
    };
    window.writes=0;
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value) {
      if(name==="dopada.profiles.v4") writes++;
      return save.call(this,name,value);
    };
  });
  for(const [name,width,height] of [["keys",1194,834],["words",834,1194],["story",568,320],
    ["signal",320,568],["orrery",667,375],["eclipse1",390,844]]) {
    const reduced=name==="signal" || name==="orrery";
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
    await run((ui,name)=>{
      ui.click("#lab");ui.click("#arenaBoss");ui.click('[data-battle="'+name+'"]');
      window.steps=[];
      const watch=new MutationObserver(()=>{
        if(!startCue.hidden) steps.push([startCue.textContent,performance.now()]);
        if(!round || !round.pendingStart) watch.disconnect();
      });
      watch.observe(startCue,{childList:true});
      events.length=writes=0;
      ui.click("#bossModes [data-mode=delay]");
      ui.press("x");
      ui.press(" ");
    },name);
    assert.deepEqual(await read('[startCue.textContent,round.time,round.since,round.log.length,round.count,round.mistakes,round.shown,events.length,$("#target").textContent,!!$(".key.active"),attempts().has(battle.key)]'),
      ["3",0,null,0,0,0,false,0,"",false,false],name);
    if(reduced) assert.equal(await read('getComputedStyle($("#startCue span")).animationName'),"none");
    if(name==="keys") {
      await hide();
      assert.ok(await read('startCue.hidden && !$("#bossBreak").open && !round.reason'));
      await show();
      await run(ui=>ui.click("#help"));
      await key("Escape");
      assert.equal(await read("startCue.textContent"),"3");
    }
    await waitFor('startCue.textContent==="START!"');
    await run(ui=>{
      const cue=startCue.getBoundingClientRect();
      const target=$("#romajiReading").hidden ? $("#target") : $("#romajiReading");
      if(!target.textContent || cue.bottom>target.getBoundingClientRect().top+1)
        throw Error(battle.key+" 開始合図と出題 "+cue.bottom+" / "+target.getBoundingClientRect().top);
      if(round.shown || round.reason || !round.since || events.join()!=="start" || !attempts().has(battle.key))
        throw Error("初問のヒント・中断・開始音");
      const last=steps.slice(-4);
      if(last.map(x=>x[0]).join()!=="3,2,1,START!" || last[3][1]-last[0][1]<1450) throw Error("開始順 "+JSON.stringify(last));
      document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"x",code:"KeyX",repeat:true,bubbles:true}));
      if(round.count || round.mistakes) throw Error("長押し");
      const elapsed=performance.now()-round.since;
      answer(round.spell?.view().next ?? round.sequence[0]);
      if(Math.abs(round.log[0][0]-elapsed)>30 || round.log[0][1]!==0) throw Error("初打の録画時刻");
      for(let i=0;i<600 && !round.finished;i++) answer(round.spell?.view().next ?? round.sequence[round.count]);
      const b=battles[battle.key], data=ui.data().profiles[0], replay=data[b.slot];
      if(!round.finished || writes!==1 || !replay || Math.abs(replay.events.at(-1)[0]-round.time)>1 ||
         replay.events.length!==round.combo || data.bossBest[battle.key].delay!==bossScore(0,round.time,b.total))
        throw Error(battle.key+" 最終打の保存・録画・得点");
      const cut=$("#islandFinish:modal");
      if(!cut || $("#bossResult").open || cut.querySelector(".skyBird") || ui.text(".finishPlace")!==b.name ||
        ui.text(".finishWord")!=="FINISH!" || events.join()!=="start,finish") throw Error("完走合図");
      for (const el of cut.children) {
        const r=el.getBoundingClientRect();
        if(r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight) throw Error("見切れ "+b.name);
      }
      window.saved=JSON.stringify(data);
    });
    if(reduced) assert.equal(await read('$("#islandFinish").getAnimations({subtree:true}).length'),0);
    if(name==="keys") {
      await hide();
      await delay(1600);
      assert.ok(await read('!!$("#islandFinish:modal")'));
      await show();
    } else if(name==="words") await tap("#islandFinish");
    else await key("Enter",true);
    await waitFor('$("#bossResult").open');
    await run(ui=>{
      ui.focus("#bossReturn");
      if($("#islandFinish") || writes!==1 || window.saved!==JSON.stringify(ui.data().profiles[0])) throw Error("重複保存");
      ui.click("#bossResult .watchReplay");
      if(!round.playback || startCue.hidden || startCue.textContent!=="3" || round.since!=null) throw Error("再生の予告");
      ui.click("#stopReplay");
      if(!startCue.hidden || !$("#bossResult").open) throw Error("予告中の停止");
      ui.click("#bossAgain");ui.click("#bossModes button");
      if(startCue.textContent!=="3" || round.since!=null) throw Error("再戦");
    });
    await key("Escape");
    assert.ok(await read('!round && startCue.hidden && !attempts().has(battle.key) && writes===1'));
    console.log(name,"開始・完走・時刻・得点・一度の保存・再生・再戦 OK");
  }
  await run(ui=>{ui.click("#bossGate");ui.click("#bossModes button");});
  await waitFor('round.since!=null');
  await run(ui=>{
    ui.press(ui.nextKey());ui.click("#back");ui.click("#bossLeave");
    ui.click("#bossGate");ui.click("#bossModes button");ui.click("#replaceAttempt");
  });
  await key("Escape");
  await run(ui=>{
    ui.click("#bossGate");ui.click("#bossContinue");
    if(round.count!==1 || !startCue.hidden || !round.reason || round.since==null) throw Error("中断分の維持");
  });
  await delay(1600);
  assert.ok(await read('round.count===1 && startCue.hidden && !$("#islandFinish")'));
});
