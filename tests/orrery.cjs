"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,seeds,load,read,run,tap,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  assert.equal(new Set(ids).size,46);
  const records=n=>Object.fromEntries(ids.map((id,i)=>[id,Math.min(3,n-3*i)]).filter(([,v])=>v>0));
  const gate="[data-battle=orrery]";
  seeds.splice(0,seeds.length,...[113,114,120].map((n,i)=>({name:"Test"+i,course:2,newRoute:true,records:records(n)})));
  await load(true);
  await tap("#lab");
  await tap("#arenaBoss");
  assert.ok(await read('starCount()===113 && $("#orreryGate").hidden && !bossReady("orrery") && !$("[data-battle=orrery]")'));
  await run(ui=>{ui.click("#arena .close");ui.player(1);});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await tap("#lab");
    await tap("#arenaBoss");
    await run(ui=>{
      if(ui.text("#lab")!=="アリーナ" || ui.text("#arenaBoss",true)!=="ボス" ||
        ui.text("[data-battle=orrery] > strong",true)!=="星蝕の天球儀" ||
        $("#arenaList [data-battle=orrery]").disabled) throw Error("図鑑から案内する入口");
      for(const b of document.querySelectorAll("#arenaList button")) {
        const box=b.getBoundingClientRect();
        if(box.top<0||box.bottom>innerHeight||box.height<43||b.scrollWidth>b.clientWidth+1)
          throw Error("入口の配置 "+innerWidth+" "+b.dataset.battle);
      }
      ui.click("#arena .close");
    });
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await run(ui=>{
    const art=window.eclipseArt, sound=window.dopadaSound;
    window.shots=[]; window.beats=[]; window.arrivals=[];
    window.eclipseArt=(type,data)=>{shots.push([type,data.count,data.playback]);art(type,data);};
    window.dopadaSound=(type,data)=>{
      if(data?.music==="orrery") {
        beats.push([type,data.count]);
        if(data.arrival) arrivals.push([!!round.playback,data.count,round.partner,data.arrival,companionRank("lion",round.stars)]);
      }
      sound(type,data);
    };
    window.playTo=end=>{
      const stroke=(key,code,repeat=false)=>document.body.dispatchEvent(new KeyboardEvent("keydown",
        {key,code,bubbles:true,cancelable:true,repeat}));
      const words=["ねこ","はな","くも","かぎ","ごま","みせ"];
      let level=round.od.level;
      for(let i=round.count;i<end;i++) {
        const k=ui.text("#target"), title=ui.text("#location");
        if(!title.startsWith("第"+(Math.floor(i/24)+1)+"輪") ||
           (i>=96&&i<120&&!title.includes(words[Math.floor((i-96)/4)]))) throw Error("輪・語 "+i);
        if(k!==orrery.sequence[i].toLowerCase()) throw Error("お題 "+i+" "+k);
        if(i===120) {
          const before=round.mistakes;stroke(k,"Numpad"+k);stroke(k,"Digit"+k,true);
          if(round.count!==120 || round.mistakes!==before) throw Error("数字の誤受理");
        }
        if(i>=120) stroke(k,"Digit"+k); else ui.press(k);
        if(round.count!==i+1 || round.od.level<level) throw Error("打数・OD "+i);
        level=round.od.level;
      }
    };
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=orrery]");ui.click("#bossModes [data-mode=always]");
    playTo(144);
    if(!$("#bossResult").open || !round.od.full || !round.finished) throw Error("終端");
    for(const series of [shots,beats]) {
      if(series.filter(([type])=>type==="finish").length!==1 ||
         !series.some(([type,n])=>type==="finish"&&n===144) ||
         series.filter(([type])=>type==="hit").length!==143) throw Error("演出・音の通知");
    }
  });
  assert.match(await read('$("#bossClear").textContent'),/六輪/);
  const after=await read("ui.data()");
  const p=after.profiles[1];
  assert.equal(p.dopa.balance,432);
  assert.deepEqual(p.records,records(114));
  assert.equal(p.bossBest.orrery.always,10000);
  assert.equal(p.orreryReplay.events.length,144);
  assert.equal(p.orreryReplay.stars,114);
  assert.ok(!after.profiles[0].orreryReplay && !after.profiles[2].orreryReplay);
  await run(ui=>ui.click("#bossResult .watchReplay"));
  for(let n=0;n<120 && !await read('$("#bossResult").open');n++) await delay(50);
  assert.ok(await read('$("#bossResult").open && shots.filter(([t,,replay])=>t==="finish"&&!replay).length===1 && shots.some(([t,n,replay])=>t==="finish"&&n===144&&replay) && shots.some(([t,n])=>t==="hit"&&n===144)'));
  assert.match(await read('$("#bossClear").textContent'),/六輪/);
  const entries=[[6,"crown"],[40,"whale"],[75,"manta"],[98,"lion"]];
  assert.deepEqual(await read("arrivals"),[false,true].flatMap(replay=>
    entries.map(([count,partner])=>[replay,count,partner,partner,3])));
  assert.deepEqual(await read("ui.data()"),after);
  await run(ui=>{
    ui.click("#bossAgain");ui.click("#bossModes [data-mode=delay]");
    playTo(24);ui.press("x");
    if(round.count!==24||round.mistakes!==1) throw Error("誤打の後退");
    ui.click("#back");ui.click("#bossLeave");ui.player(2);ui.click("#lab");
    ui.click("#arenaBoss");
    if(!bossReady("orrery") || document.querySelector("[data-battle=orrery]").classList.contains("pending")) throw Error("中断混在");
    ui.click("#arena .close");ui.player(1);ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=orrery]");ui.click("#bossContinue");
    if(round.count!==24||round.mistakes!==1||round.hint!=="delay") throw Error("中断復帰");
    playTo(144);
    if(ui.data().profiles[1].bossBest.orrery.delay!=null) throw Error("参考点を記録");
  });
  await run(ui=>{ui.click("#bossReturn");ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=keys]");});
  assert.match(await read('$("#bossClear").textContent'),/5つの星座/);
  await load();
  assert.ok(await read('starCount()===114 && profiles[current].orreryReplay.mode==="delay" && profiles[current].bossBest.orrery.always===10000'));
  // 別の入口から匿名で受け取る。録画時の編成を保ち、未解放の人の記録は一切変えない。
  const hash=await read('replayLink.encode("orrery",profiles[current].orreryReplay)');
  assert.match(hash,/^#replay=[A-Za-z0-9_-]+$/);
  const saved=await read('localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"Test",records:{"0-0":1}}]}));JSON.stringify(localStorage)');
  const url=await read('location.href.split("?")[0].split("#")[0]');
  await send("Page.navigate",{url:url+"?anonymous"+hash});
  for(let n=0;n<100;n++) {
    await delay(40);
    if(await read('!!document.querySelector("#replayViewer[open]")')) break;
  }
  assert.ok(await read('!location.hash && !bossReady("orrery") && $("#replayViewer").open && !$("#viewerPlay").hidden'));
  await read('$("#viewerPlay").click();true');
  assert.ok(await read('round.orrery && round.playback && round.stars===114 && round.sequence.length===144'));
  await read('$("#stopReplay").click();true');
  assert.equal(await read('JSON.stringify(localStorage)'),saved);
  console.log("総合戦の★境界、6輪144打、OD、通知、得点、ドパ、中断、再生、個人別保存 OK");
});
