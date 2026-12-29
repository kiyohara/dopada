"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,run,send,seeds,load,key})=>{
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  assert.equal(ids.length,46);
  const seed=async(n,extra={})=>{
    const records=Object.fromEntries(ids.slice(0,n).map(id=>[id,3]));
    seeds.splice(0,seeds.length,{name:"Test",records,course:2,...extra});
    await load(true);
  };
  function type(key,target=document.body) {
    const code=key===" "?"Space":/[0-9]/.test(key)?"Digit"+key:/[a-z]/i.test(key)?"Key"+key.toUpperCase():"";
    const shiftKey=/[A-Z!?()+="]/.test(key);
    target.dispatchEvent(new KeyboardEvent("keydown",{key,code,shiftKey,bubbles:true,cancelable:true}));
  }
  const play=async(mode)=>read(`(async()=>{
    const type=${type};
    $("#start").click();
    $$("#modes button")[${mode-1}].click();
    const r=round;
    for(const [index,k] of r.sequence.entries()){
      const glyph=$("#target .current");
      if(glyph?.textContent!==focusLabel(k)) throw Error("お題 "+index+" "+k);
      if(r.hint==="none" && $("#keyboard .active, #keyboard .needShift")) throw Error("ヒント漏れ");
      if(r.hint==="always" && k===" " && (!keys.get("Space").classList.contains("active") ||
        !$("#finger").textContent.includes("親指"))) throw Error("スペースの指");
      type(k);
      if(r.count!==index+1) throw Error("入力 "+index+" "+k);
    }
    if (!$("#unlockCutin").hidden) ui.click("#unlockCutin");
    if ($("#finale")) {
      await new Promise(resolve=>setTimeout(resolve,400));
      ui.click("#finale [data-action=close]");
    }
    const report=ui.detailText("#resultDetails .focusReport");
    return [rating(r),records[id()],[...r.focus].every(k=>report.includes(focusLabel(k)))];
  })()`);
  await seed(40,{course:undefined,lastIsland:"twin-40",growth:{v:1,floor:growthPlanForTest()}});
  function growthPlanForTest(){return {kiibo:3,rainbow:1,disco:5,dragon:3,whale:3,manta:3,
    lion:4,confetti:6,sticks:5,fireworks:3};}
  assert.deepEqual(await read('[starCount(),maxStars,id(),itemLevel("lion",111),journeyComplete(),bossReady("orrery"),examAvailable(6)]'),
    [111,138,"twin-38",3,false,false,true]);
  assert.ok(await read('$("#desc").textContent.includes("再計算")'));
  assert.deepEqual(await play(3),[3,3,true]);
  await load();
  assert.deepEqual(await read('[records["twin-38"],starCount(),bossReady("orrery"),ui.data().profiles[0].course]'),[3,114,true,2]);
  assert.deepEqual(await read('newRewards(119,138).map(p=>p.stars)'),[120,124,128,132,135]);
  assert.deepEqual(await read('albumEntries(138).slice(-6).map(p=>p.at)'),[120,124,128,132,135,138]);
  assert.ok(await read('growthPlan.code(138,growthPlan.levels(138))===0'));
  const targets=[".,","!?","-/","()",'"',"+=","@:"," ","@: "];
  for(let n=38;n<=46;n++){
    const [width,height]=[[1194,834],[834,1194],[390,844]][n%3];
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await seed(n-1);
    assert.equal(await read("stage().focus"),targets[n-38],"指定記号 "+n);
    const mode=n===45?1:n===39?2:3;
    assert.ok(await read(`stage().number===${n} && lengthOf(stage())>=24 && lengthOf(stage())<=36 &&
      stage().groups.every(g=>g.length<=5) && [...stage().focus].every((k,i)=>
        stage().groups[i]===k && stage().groups[i+stage().focus.length]===k &&
        questions(stage()).filter(c=>c===k).length>=4)`),"配列 "+n);
    assert.deepEqual(await play(mode),[mode,mode,true],"成績 "+n);
    if(n===46) {
      assert.deepEqual(await read('[starCount(),journeyComplete(),$("#routeNote").innerText.includes("通信塔")]'),[138,true,true]);
      await run(ui=>{
        if(!document.querySelector("#endingAgain").checkVisibility() ||
           document.querySelector("#routes button")) throw Error("終幕と最後の進路");
        ui.click("#bossFromResult");
        if(!document.querySelector("#bossMenu:modal") || ui.text("#bossTitle")!=="星雲の通信塔")
          throw Error("任意の通信戦");
      });
    }
  }
  await seed(45);
  assert.deepEqual(await read(`(()=>{
    const type=${type};
    $("#start").click();$$("#modes button")[1].click();
    const r=round;
    for(const k of r.sequence){
      if(k===" " && r.firsts[" "]) type("x");
      type(k);
    }
    return [r.unaided/r.count>=.6,r.firsts[" "],rating(r),records[id()]];
  })()`),[true,1,1,1],"第46島の空白も一発正解が2回必要");
  await seed(41);
  await read('$("#start").click();$("#modes button").click()');
  assert.equal(await read('$("#keyboard .key.active").dataset.key'),"2");
  await read('$("#shiftLayout").click()');
  assert.equal(await read('$("#keyboard .key.active").dataset.key'),":");
  await seed(37);
  await read('$("#start").click();$$("#modes button")[1].click()');
  await read(`(()=>{
    const type=${type};
    type("x");type(".");type(",");
    round.time=round.questionStart+2000;type(".");
    $("#back").click();
  })()`);
  assert.deepEqual(await read('$("#start").click();$("#continue").click();[round.count,round.firsts]'),[3,{",":1}]);
  assert.deepEqual(await read(`(()=>{
    const type=${type};
    for(const k of round.sequence.slice(3)){
      if(k==="." && round.count<round.sequence.length-1) type("x");
      type(k);
    }
    return [round.unaided/round.count>=.6,round.firsts["."],rating(round),records[id()]];
  })()`),[true,1,1,1]);
  await seed(44);
  await read('$("#start").click();$("#modes button").click()');
  await key(" ");
  assert.equal(await read("round.count"),1);
  for(const w of [6,7]){
    for(const miss of [true,false]){
      await seed(w===6?34:40);
      const result=await read(`(()=>{
        const type=${type};
        $("#examHere").click();$("#exam [data-exam]").click();
        const seen={};
        for(let i=0;i<90;i++){
          const glyph=$("#examKeys .active");
          if(!glyph) break;
          const k=glyph.textContent==="␣"?" ":glyph.textContent;
          seen[k]=(seen[k]||0)+1;
          if(${miss} && k===${JSON.stringify(w===6?"/":" ")}) type("x",$("#exam"));
          type(k,$("#exam"));
        }
        return [$("#examTitle").textContent,starCount(),[...new Set(worlds[${w}].stages.map(s=>s.focus||"").join(""))].every(k=>seen[k]>=2)];
      })()`);
      assert.deepEqual(result,[miss?"もう一歩":"合格！",(w===6?102:120)+(miss?0:6),true]);
    }
  }
  console.log("記号9島・旧記録・解放・JIS/US・実空白・初打・再開・飛び級 OK");
});
