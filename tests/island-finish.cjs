// 最終打から完走、解放、終幕、成績までを実際のダイアログと時計で確認する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,read,run,send,delay,key,tap})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  assert.equal(ids.length,46);
  async function open(records,lastIsland=ids[0]) {
    seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:true,records,lastIsland});
    await load(true,{islandFinish:true});
    await run(()=>{
      window.cues=[]; window.onFinish=[];
      const sound=window.dopadaSound;
      window.dopadaSound=(type,data)=>{
        if (["finish","unlock","finale"].includes(type)) cues.push(type);
        if (type==="finish") queueMicrotask(()=>window.onFinish=cues.slice());
        sound(type,data);
      };
    });
  }
  const visible=()=>read('document.querySelector("dialog[open]")?.id');
  async function play(retry=false,lag=0,reward=false) {
    return run((ui,retry,lag,reward)=>{
      if (retry) ui.click("#repeatIsland");
      else {
        ui.click("#start");
        ui.click("#modes button");
      }
      while(round.count<round.sequence.length-1) {
        const before=round.count;
        answer(round.sequence[before]);
        if (round.count===before) throw Error("途中で停止");
      }
      if ($("#islandFinish") || finish.open) throw Error("最終打の前に表示");
      const start=performance.now();
      window.arrivals=[];
      const observer=new MutationObserver(()=>{observer.disconnect();arrivals.push(performance.now()-start);});
      observer.observe(finish,{attributes:true,attributeFilter:["open"]});
      // 最終打から最初の描画機会までだけ遅延させる。
      const raf=window.requestAnimationFrame;
      if (lag) window.requestAnimationFrame=fn=>setTimeout(()=>raf.call(window,fn),lag);
      try {
        if (round.twin) answer(round.sequence[round.count]);
        else ui.press(ui.nextKey());
      } finally { window.requestAnimationFrame=raf; }
      if (!round.finished) throw Error("未完走");
      if (reward) {
        if ($("#islandFinish") || !$("#finish.cutin:modal") || cutin.hidden || !panel.hidden) throw Error("解放と完走の分離");
        ui.focus("#unlockCutin");
      } else {
        if (!$("#islandFinish:modal") || finish.open) throw Error("完走の順序");
        ui.focus("#islandFinish");
      }
      return ui.data();
    },retry,lag,reward);
  }
  async function automatic(ms) {
    for (let i=0;i<60 && !await read("finish.open");i++) await delay(50);
    const times=await read("arrivals");
    assert.equal(times.length,1);
    assert.ok(times[0]>=ms-20 && times[0]<ms+800,"表示時間 "+times);
    assert.equal(await read('!!$("#islandFinish")'),false);
  }

  await open({});
  const saved=await play();
  assert.equal(saved.profiles[0].records[ids[0]],1);
  await automatic(1500);
  assert.deepEqual(await read("cues"),["finish"]);
  assert.deepEqual(await run(ui=>ui.data()),saved);
  assert.ok(await read('finish.contains(document.activeElement)'));
  await play(true);
  await key("Enter",true);
  await key("Enter");
  assert.equal(await visible(),"finish");
  await delay(1650);
  assert.equal(await read("arrivals.length"),1);
  await play(true,430);
  await automatic(1930);
  await play(true);
  await delay(320);
  await read('Object.defineProperty(document,"hidden",{value:true,configurable:true}); document.dispatchEvent(new Event("visibilitychange"))');
  await delay(900);
  assert.equal(await visible(),"islandFinish");
  await read('delete document.hidden; document.dispatchEvent(new Event("visibilitychange"))');
  await automatic(2400);

  // 解放は通常の完走タイマーを経由しない。通知は同じ打鍵、強調は既存音の位置。
  const unlock=()=>play(false,0,true);
  const accent='$("#unlockFigure").getAnimations().filter(a=>a.animationName==="rewardAccent")';
  await open({[ids[0]]:1},ids[1]);
  await read('$("#quality").value="2"');
  const normal=await unlock();
  assert.deepEqual(await read("onFinish"),["finish","unlock"]);
  assert.deepEqual(await read('[$("#unlockFinish .finishPlace").textContent,$("#unlockFinish .finishWord").textContent,$("#unlockName").textContent]'),
    ["風の森","FINISH!","虹色キーボード"]);
  assert.deepEqual(await read(accent+".map(a=>a.effect.getTiming().delay)"),[1290]);
  await tap("#unlockCutin");
  assert.deepEqual(await read(accent+".length"),0);
  await tap("#repeatIsland");
  assert.ok(await read('finish.open && cutin.hidden && !$("#unlockFinish").children.length'));
  await run(ui=>ui.focus("#routes button"));
  assert.deepEqual(await run(ui=>ui.data()),normal);
  assert.deepEqual(await read("cues"),["finish","unlock"]);

  // 最後の世界で仲間の進化と全島クリアが同時に起こる。
  const almost=Object.fromEntries(ids.slice(0,45).map((id,i)=>[id,i<6?1:2]));
  await open(almost,ids.at(-1));
  const final=await unlock();
  assert.equal(final.profiles[0].records[ids.at(-1)],1);
  assert.deepEqual(await read("onFinish"),["finish","unlock"]);
  await delay(1950);
  assert.deepEqual(await read("cues"),["finish","unlock"]);
  assert.equal(await read('!cutin.hidden && $("#unlockName").textContent'),"天球のマンタ");
  assert.deepEqual(await read('[$("#unlockFinish .finishPlace").textContent,$("#unlockFinish .finishWord").textContent,$$("#unlockFinish .lit").length]'),
    ["WORLD 8　符号の星雲","WORLD CLEAR!",10]);
  assert.equal(await read('!!$("#finale[open]")'),false);
  await key("Enter",true);
  assert.equal(await read('$("#finale[open]").dataset.kind'),"clear");
  assert.deepEqual(await read("cues"),["finish","unlock","finale"]);
  await read('$("#finale").close()');
  assert.equal(await visible(),"finish");
  assert.ok(await read('!$("#unlockFinish").children.length && $$("#resultScore .skyBird .lit").length===10'));
  assert.deepEqual(await run(ui=>ui.data()),final);

  await open(almost,ids.at(-1));
  await read('$("#quality").value="0"');
  await unlock();
  assert.equal(await read(accent+".length"),0);
  await tap("#unlockCutin");
  assert.ok(await read('finish.open && cutin.hidden && !!$("#finale[open]")'));
  assert.deepEqual(await read("cues"),["finish","unlock","finale"]);

  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await open(almost,ids.at(-1));
  await unlock();
  assert.ok(await read('!cutin.getAnimations({subtree:true}).length'));
  for (const [width,height] of [[320,568],[430,320],[568,320],[834,1194],[1194,834]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(()=>{
      const nodes=$$("#unlockFinish > *,#unlockLabel,#unlockArt,#unlockTitle,#unlockLevel,#unlockHint");
      for(const [i,node] of nodes.entries()) {
        const r=node.getBoundingClientRect();
        if(!r.width || !r.height || r.top<0 || r.left<0 || r.right>innerWidth+1 || r.bottom>innerHeight+1)
          throw Error("見切れ "+innerWidth+" "+node.id);
        for(const other of nodes.slice(0,i)) {
          const o=other.getBoundingClientRect();
          if (r.left<o.right-1 && r.right>o.left+1 && r.top<o.bottom-1 && r.bottom>o.top+1)
            throw Error("重なり "+innerWidth+" "+node.id+" "+other.className);
        }
      }
    });
  }
  await open(Object.fromEntries(ids.map(id=>[id,3])));
  const shapes=new Set();
  for (const [width,height] of [[1194,834],[360,640],[640,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    for (const no of width===1194 ? ids.map((_,i)=>i+1) : [1,5,34,46]) {
      const shape=await run((ui,no)=>{
        const check=(value,msg)=>{if (!value) throw Error("第"+no+"島 "+msg);};
        const s=worlds.flatMap(w=>w.stages)[no-1];
        world=worlds.findIndex(w=>w.stages.includes(s));
        selected=worlds[world].stages.indexOf(s);
        startStage(false,"always");
        for (let i=0;i<300 && !round.finished;i++) answer(round.spell?.view().next ?? round.sequence[round.count]);
        const last=[5,10,20,25,30,34,40,46].includes(no);
        const view=$("#islandFinish:modal"), bird=$("#islandFinish > .skyBird");
        check(view && !finish.open && view.classList.contains("worldClear")===last,"表示");
        check(view.firstElementChild.textContent===(last?"WORLD "+(world+1)+"　"+worlds[world].name:s.name),"場所");
        check(view.lastElementChild.textContent===(last?"WORLD CLEAR!":"FINISH!"),"完走");
        check(last ? bird?.querySelectorAll(".lit").length===10 : !bird,"星座");
        check(!view.getAnimations({subtree:true}).length,"低減");
        for (const node of view.children) {
          const r=node.getBoundingClientRect();
          check(r.width && r.height && r.left>=0 && r.right<=innerWidth+1 && r.top>=0 && r.bottom<=innerHeight+1,"見切れ "+node.className);
        }
        ui.click("#islandFinish");
        check(finish.open && !$("#islandFinish") && cutin.hidden && !$("#finale[open]"),"再挑戦の成績");
        if (bird) check($("#resultScore > .skyBird")===bird,"星座の復帰");
        ui.click("#return");
        return bird?.querySelector(".birdGlass path").getAttribute("d");
      },no);
      if (shape) shapes.add(shape);
    }
  }
  assert.equal(shapes.size,8);
  await open({});
  await run(ui=>{
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    for (let i=0;i<100;i++) ui.press(ui.nextKey());
    if (!$("#bossResult:modal") || $("#islandFinish")) throw Error("模擬戦に島の演出が混入");
  });
  console.log("全46島・8星座・保存時点・自動送り・連打・離脱・再挑戦・解放と終幕・狭幅・動き低減 OK");
});
