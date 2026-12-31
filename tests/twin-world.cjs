"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,load,send,delay,key,tap})=>{
  const seed=async(n,stars)=>{
    await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",course:2,records:
      Object.fromEntries(worlds.flatMap(w=>w.stages).slice(0,${n}).map(s=>[s.id,${stars}]))}]}))`);
    await load();
  };
  const click=s=>read('document.querySelector('+JSON.stringify(s)+').click()');
  const press=(key,code,modifiers=0)=>send("Input.dispatchKeyEvent",{type:"rawKeyDown",key,code,modifiers});
  const size=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(90);
  };
  await size(1194,834);
  await seed(33,3);
  assert.equal(await read('unlocked(0,6)'),false);
  await seed(34,3);
  assert.deepEqual(await read('[starCount(),maxStars,id(),journeyComplete(),$("#finale")===null]'),
    [102,138,"twin-35",false,true]);
  await tap("#prizes");
  await tap("#theater");
  assert.ok(await read('$("#endingChoices").hidden && $("#watchPerfect").hidden && $("#watchClear").hidden'));
  assert.ok(await read('$("#watchPerfect").click();$("#watchClear").click();!$("#finale")'));
  await seed(34,1);
  const expected=["FFJJDDKKSSLLAAGGHHFKDJSLAJ","fFjJdDkKsSlLaAgGhHjJFjJfDkKd",
    "SkyMoonStarBlueSunMarsNovaOrbit",".,.,a.b,1.2,Hi,No.Go,Sky.","!?!?a!b?Go!OK?Hi!Why?Up!Fly?","-/-/A-B/3-212/257-54/8A-1B/2"];
  for(let i=0;i<6;i++){
    await size(...[[1194,834],[834,1194],[390,844],[568,320],[320,568],[1024,768]][i]);
    await read("choose("+i+",6)");
    assert.equal(await read('id()'),"twin-"+(35+i));
    assert.equal(await read(`$$('.island[data-zone="6"]').length`),i+1);
    await click("#start");
    await click("#modes button:nth-child("+(i%3+1)+")");
    assert.equal(await read('round.sequence.join("")'),expected[i]);
    if(i===0){
      await press("f","KeyF");
      await press("F","KeyF");
      await press("F","KeyF",8);
      assert.deepEqual(await read('[round.count,round.mistakes,round.combo]'),[1,2,1]);
      await key("Escape");
      assert.equal(await read('!!$("#shiftLayout")'),false);
      await click("#start");await click("#continue");
      assert.equal(await read("round.count"),1);
    }
    if(i===4) await click("#shiftLayout");
    if(i%3) assert.equal(await read('!!$(".key.active,.needShift")'),false);
    const result=await read(`(()=>{
      const remaining=round.sequence.slice(round.count);
      for(const key of remaining){
        if($("#target .current")?.textContent!==key) return "お題 "+key;
        const shiftKey=/[A-Z!?@+()"]/.test(key);
        window.dispatchEvent(new KeyboardEvent("keydown",{key,shiftKey,code:/[a-z]/i.test(key)?"Key"+key.toUpperCase():/[0-9]/.test(key)?"Digit"+key:"Digit2",bubbles:true}));
      }
      return [round.finished,round.count,round.mistakes,records[id()],!!$("#shiftLayout")];
    })()`);
    assert.deepEqual(result,[true,expected[i].length,i===0?2:0,1+i%3,false]);
    if(i<5){
      await read('if(!cutin.hidden) revealResult();returnToMap()');
      await delay(70);
    }
  }
  assert.ok(await read('!round.ending&&!$("#finale")&&unlocked(0,7)'));
  await seed(40,3);
  assert.deepEqual(await read('[starCount(),journeyComplete(),id()]'),[120,false,"symbol-41"]);
  await seed(46,3);
  assert.ok(await read("starCount()===138&&journeyComplete()"));
  await click("#prizes");await click("#theater");await click("#watchPerfect");
  assert.equal(await read('$("#finale").dataset.kind'),"perfect");
  // 34島の全★から、6島をマスターで初回クリアして解放の境目を一つずつ確認。
  await seed(34,3);
  assert.equal(await read('bossReady("orrery")'),false);
  await read(`window.calls=[];
    const originalSound=window.dopadaSound;
    window.dopadaSound=(type,data)=>{calls.push([type,data.music,data.arrival]);originalSound?.(type,data)};
    window.mountTriumph=()=>calls.push(["triumph"]);
    window.eclipseArt=(type,data)=>calls.push(["art",type,data.count]);true`);
  for(let i=0;i<6;i++){
    await read("choose("+i+",6)");
    await click("#start");
    await click("#modes button:nth-child(3)");
    await read(`for(const key of round.sequence){
      const code=/[a-z]/i.test(key)?"Key"+key.toUpperCase():/[0-9]/.test(key)?"Digit"+key:"Digit2";
      window.dispatchEvent(new KeyboardEvent("keydown",{key,code,shiftKey:/[A-Z!?+()"]/.test(key)}));
    }`);
    const total=105+3*i;
    assert.equal(await read('starCount()'),total);
    assert.equal(await read('bossReady("orrery")'),total>=114);
    assert.equal(await read('companionRank("lion",starCount())'),[3,3,3,3,4,4][i]);
    assert.equal(await read('calls.some(c=>c[2]==="lion")'),true);
    const effect=({105:"whale",108:"pulse",111:"manta",117:"lion",120:"ensemble"})[total];
    if(effect){
      assert.ok(await read('!cutin.hidden && cutin.dataset.effect==='+JSON.stringify(effect)+' && !cutin.textContent.includes("undefined")'));
      await read("revealResult()");
    }
    if(total===111) assert.match(await read('nextPrize(111)'),/星蝕の天球儀/);
    if(total===114) assert.ok(await read(`!$("#bossFromResult").hidden && $("#bossFromResult").dataset.encounter==="orrery" &&
      ui.text("#routeNote",true).includes("★114でボス戦を解放") &&
      ui.text("#bossFromResult",true)==="ボス戦星蝕の天球儀" &&
      $("#resultActions").innerText.split(battles.orrery.name).length===2`));
    if(total<120) await read("returnToMap()");
  }
  assert.equal(await read('calls.filter(c=>c[0]==="triumph").length'),0);
  await load();
  await click("#prizes");await click("#theater");
  assert.equal(await read("new Set($$('#showChoices button[id^=lion]').map(b=>b.id)).size"),4);
  await read('window.seen=[];skyShow.watchLion=rank=>{seen.push(rank);return false};true');
  for(const suffix of ["First","Second","Third",""]){
    await click("#lion"+suffix+"Watch");
    assert.ok(await read('$("#lionStill").open'));
    await read('$("#lionStill").close()');
  }
  assert.deepEqual(await read("seen"),[1,2,3,4]);
  await load();
  await read(`window.calls=[];
    window.dopadaSound=(type,data)=>calls.push([type,data.music]);
    window.eclipseArt=(type,data)=>calls.push(["art",type,data.count]);
    battle.showMenu("orrery")`);
  await click("#bossModes button");
  await read(`for(const letter of round.sequence){
    const key=letter.toLowerCase(),code=/[0-9]/.test(key)?"Digit"+key:letter===";"?"Semicolon":"Key"+letter;
    window.dispatchEvent(new KeyboardEvent("keydown",{key,code}));
  }`);
  assert.deepEqual(await read('[round.orrery,round.count,round.mistakes,starCount(),$("#bossResult").open]'),[true,144,0,120,true]);
  assert.ok(await read('calls.some(c=>c[0]==="start" && c[1]==="orrery")'));
  assert.equal(await read('calls.filter(c=>c.join()==="art,finish,144").length'),1);
  console.log("獅子4段階・総合戦と数字段・凱旋 OK");
  // 同じ文字でも JIS の + は ;、US の + は = の上。- では Shift を離す。
  for(const [island,zone,symbol] of [[2,7,"+"],[5,6,"-"]]) for(const us of [false,true]) {
    await seed(46,3);
    await read("choose("+island+","+zone+")");
    await click("#start");await click("#modes button:first-child");
    if(us) await click("#shiftLayout");
    const prefix="";
    for(const k of prefix) await press(k,/[a-z]/i.test(k)?"Key"+k.toUpperCase():/[0-9]/.test(k)?"Digit"+k:"Digit2",/[A-Z!?()"]/.test(k)||us&&k==="@"?8:0);
    await press("+","NumpadAdd");
    await press("1","Numpad1");
    assert.deepEqual(await read("[round.count,round.mistakes]"),[prefix.length,0]);
    const plus=symbol==="+", code=plus?(us?"Equal":"Semicolon"):"Minus";
    const cap=plus?(us?"^":";"):"-";
    assert.deepEqual(await read('[round.count,$(".key.active")?.dataset.key,$(".needShift")?.dataset.side??null,ui.text("#finger")]'),
      [prefix.length,cap,plus?"ShiftLeft":null,plus?"右の小指＋左の小指":"右の小指"]);
    await press(plus?(us?"=":";"):"_",code,plus?0:8);
    assert.deepEqual(await read('[round.count,round.mistakes]'),[prefix.length,1]);
    await press(symbol,code,plus?8:0);
    assert.deepEqual(await read('[round.count,round.mistakes]'),[prefix.length+1,1]);
  }
  console.log("34島の功績・双光6島の出題と保存・大小・配列・3難度・中断・40島と★120 OK");
});
