"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,load,send,delay,key,tap})=>{
  const seed=async(n,stars)=>{
    await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",records:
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
  assert.deepEqual(await read('[starCount(),maxStars,id(),firstVoyage(true),journeyComplete(),$("#finale")===null]'),
    [102,120,"twin-35",true,false,true]);
  await tap("#prizes");
  await tap("#theater");
  assert.ok(await read('!earlyPerfect.hidden && !earlyClear.hidden && $("#watchPerfect").hidden && $("#watchClear").hidden'));
  await read('window.mountTriumph=()=>window.celebrated=true;earlyPerfect.click()');
  assert.ok(await read("!window.celebrated"));
  assert.equal(await read('$("#finale").dataset.kind'),"perfect");
  await seed(34,1);
  const expected=["FFJJDDKKSSLLAAGGHHFKDJSLAJ","fFjJdDkKsSlLaAgGhHjJFjJfDkKd",
    "SkyMoonStarBlueSunMarsNovaOrbit","aA!J?k.l,Go!Sky?Sun.Air,Hi!",'@22@(8)(9)"A""B"7+B(Go)@1!','Sky7!A1-B2Go(3)"OK"Sun9?V2.0End!'];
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
  assert.equal(await read('round.ending??$("#finale")?.dataset.kind'),"clear");
  await seed(40,3);
  assert.deepEqual(await read('[starCount(),journeyComplete(),id()]'),[120,true,"twin-40"]);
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
    assert.equal(await read('companionRank("lion",starCount())'),[1,2,3,3,4,4][i]);
    assert.equal(await read('calls.some(c=>c[2]==="lion")'),i>0);
    if([105,108,111,117].includes(total)){
      assert.ok(await read('!cutin.hidden && cutin.dataset.effect==="lion" && !cutin.textContent.includes("undefined")'));
      await read("revealResult()");
    }
    if(total===111) assert.match(await read('nextPrize(111)'),/星蝕の天球儀/);
    if(total===114) assert.ok(await read('!$("#bossFromResult").hidden && $("#bossFromResult").dataset.encounter==="orrery"'));
    if(total<120) await read("returnToMap()");
  }
  assert.equal(await read('calls.filter(c=>c[0]==="triumph").length'),1);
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
  for(const [island,symbol] of [[4,"+"],[5,"-"]]) for(const us of [false,true]) {
    await seed(40,3);
    await read("choose("+island+",6)");
    await click("#start");await click("#modes button:first-child");
    if(us) await click("#shiftLayout");
    const prefix=expected[island].split(symbol)[0];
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
