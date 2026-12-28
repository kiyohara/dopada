// node tests/lower-route.cjs [Chrome実行ファイル]  専用プロファイルの架空データだけを使う。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

// 旧版の指ガイド練習100打を5ms間隔・全問正解で符号化した固定例。
// 現在の配分表や符号化器から復号の期待値を作らない。
const old=[
  ["BQA2BWQFAAUAZPlzqAM",54,[3,1,5,2,2,2,1,5,5,3,4]],
  ["BQB4AGQFAAUAZIGMh20",120,[4,1,5,4,4,4,4,6,5,3,8]]
];
const effects="kiibo rainbow disco dragon whale manta lion confetti sticks fireworks pulse".split(" ");

checkInChrome(async({read,run,send,tap,key,delay,seeds,load})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const full={name:"Test0",course:2,records:Object.fromEntries(ids.map(id=>[id,3]))};
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const until=async expression=>{
    for(let i=0;i<100;i++){
      if(await read("!!("+expression+")")) return;
      await delay(40);
    }
    throw Error("状態が変わらない "+expression);
  };
  await size(1194,834);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const [body,stars,ranks] of old){
    const decoded=await run((ui,hash)=>replayLink.decode(hash),"#replay="+body);
    const levels=Object.fromEntries(effects.map((id,i)=>[id,ranks[i]]));
    assert.deepEqual(decoded,{key:"training",data:{v:2,stars,mode:"always",levels,
      questions:"RTYUEIWOQPPQOWIEUYTR".repeat(5),events:Array.from({length:100},(_,i)=>[5*(i+1),0])}});
    seeds.splice(0,seeds.length,{...full,trainingReplay:decoded.data});
    await load(true);
    const saved=await read("localStorage.getItem(saveKey)");
    const applied=await run((ui,ids)=>{
      ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");
      return [...ids,"ensemble"].map(id=>itemLevel(id,round.stars));
    },effects);
    assert.deepEqual(applied,[...ranks,0],"視聴側の共演や装備段階を混ぜない");
    await until('$("#bossMenu").open && !round?.playback');
    assert.equal(await read("itemLevel('ensemble',starCount())"),2);
    assert.equal(await read("localStorage.getItem(saveKey)"),saved);
  }
  console.log("旧録画2例の配分・実再生と保存分離 OK");

  seeds.splice(0,seeds.length,full);
  await load(true);
  await tap("#lab");
  // 「ん」の短縮で規定打数が一度に2進む章を避け、0〜28を1打ずつ観察する。
  const enter=async()=>{
    await read("window.originalRandom=Math.random;Math.random=()=>0;true");
    try { await tap("#endlessEntry"); }
    finally { await read("Math.random=window.originalRandom;delete window.originalRandom"); }
  };
  await enter();
  await run(ui=>{
    for(let n=0;n<=28;n++){
      if(n) ui.press(round.spell.view().next);
      const joined=n===28;
      if(round.count!==n || round.lv!==(n<12?1:2) ||
          skyEnsemble.layout(round).join()!==(joined?"crown":"") ||
          (skyLevel()>=3)!==joined || skyCanvas.hidden===joined)
        throw Error("初回共演の境界 "+n);
    }
  });
  console.log("無限演習の0〜27打は共演なし、28打で背景と共演を開始 OK");

  // 正解を打った直後からの手動表示と、時間が過ぎた後の自動表示を区別する。
  const status=()=>read('[round.count,round.mistakes,round.hint,!$("#recallHint").hidden,!!$("#keyboard .active"),$("#target .current").classList.contains("masked")]');
  const next=()=>run(ui=>ui.press(round.spell.view().next));
  const mode=async value=>{
    await key("Escape");
    await run((ui,value)=>{
      const choice=$("#endlessHint");
      choice.value=value;
      choice.dispatchEvent(new Event("change",{bubbles:true}));
    },value);
    await tap("#endlessResume");
  };
  for(const [w,h] of [[1194,834],[834,1194]]){
    await size(w,h);
    seeds.splice(0,seeds.length,{name:"Test0",records:{}});
    await load(true);
    await tap("#lab");await enter();
    assert.deepEqual(await status(),[0,0,"always",true,false,true]);
    await key(" ");
    assert.deepEqual(await status(),[0,0,"always",false,true,false]);
    await next();
    await tap("#recallHint");
    assert.deepEqual(await status(),[1,0,"always",false,true,false]);
    await next();
    await until('$("#keyboard .active")');
    await key(" ");
    assert.deepEqual(await status(),[2,0,"always",false,true,false]);
    await next();
    await mode("delay");
    await key(" ");
    assert.deepEqual(await status(),[3,0,"delay",false,false,true]);
    await until('$("#keyboard .active")');
    assert.deepEqual(await status(),[3,0,"delay",false,true,false]);
    await next();
    await key("x");
    assert.deepEqual(await status(),[4,1,"delay",false,true,false]);
    await next();
    await mode("none");
    await key(" ");await key("x");
    assert.deepEqual(await status(),[5,2,"none",false,false,true]);
    await next();
    await mode("always");
    assert.deepEqual(await status(),[6,2,"always",true,false,true]);
    await key("Tab");
    assert.ok(await read('$("#back").matches(":focus-visible")'));
    // Tab 直後の保護時間が過ぎても、Space はヒント、Enter は休憩。
    await until("performance.now()>=round.menuReady");
    assert.deepEqual(await status(),[6,2,"always",true,false,true]);
    await key(" ");
    assert.deepEqual(await status(),[6,2,"always",false,true,false]);
    assert.ok(await read('!$("#endlessReport").open && round.since!==null && document.activeElement===$("#back")'));
    await key("Enter");
    assert.ok(await read('$("#endlessReport").open && round.since===null'));
    await key("Enter");
    assert.ok(await read('!$("#endlessReport").open && round.since!==null'));
    assert.deepEqual(await status(),[6,2,"always",false,true,false]);
    await next();
    await key(" ");
    assert.deepEqual(await status(),[7,2,"always",false,true,false]);
    console.log(w,h,"無限演習のヒント・誤打・休憩と復帰 OK");
  }

  // 1島あたりの★によらず、第6島を越えたら第9島を先に選べる。
  await size(1194,834);
  for(const score of [1,3]){
    const records=Object.fromEntries(ids.slice(0,6).map(id=>[id,score]));
    seeds.splice(0,seeds.length,{name:"Test0",world:1,records,lastIsland:"1-1"});
    await load(true);
    assert.equal(await read('$$(".island").length'),9);
    await tap('.island[data-stage="1-3"]');
    assert.ok(await read('id()==="1-3" && !$("#difficulty").open'));
    await key("Enter",true);
    assert.ok(await read('$("#difficulty").open && !round'));
    await key("Escape");
    assert.deepEqual(await read('ui.data().profiles[0].records'),records);
  }
  console.log("第6島後の自由選択と第10島の制限 OK");
  seeds.splice(0,seeds.length,full);
  await load(true);
  const xy=await read('(()=>{const r=$(".altitudeScale").getBoundingClientRect();return [r.x+r.width/2,r.y,r.height]})()');
  const touch=(type,p)=>send("Input.dispatchTouchEvent",{type,touchPoints:p==null?[]:[{x:xy[0],y:xy[1]+p*xy[2]}]});
  await touch("touchStart",.5);await touch("touchEnd");
  await until('$("#map").scrollTop>0 && $("#map").scrollTop<$("#map").scrollHeight-$("#map").clientHeight');
  await touch("touchStart",.5);await touch("touchMove",.02);await touch("touchEnd");
  await until('$("#map").scrollTop<$("#map").clientHeight');
  await key("End");
  await until('$("#map").scrollTop+$("#map").clientHeight>=$("#map").scrollHeight-1 && id()==="0-0"');
  await key("Home");
  await until('$("#map").scrollTop===0 && id()==="symbol-46"');
  await key("Enter",true);
  assert.ok(await read('$("#difficulty").open && id()==="symbol-46" && !round'));
  await key("Escape");
  assert.ok(await read('!$("dialog[open]") && $("#kiiboMap").closest(".island").dataset.stage===id()'));
  console.log("高度計のタップ・ドラッグ・上下端・Enter・Esc OK");
});
