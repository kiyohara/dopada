// node tests/shift.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({load,run,read,send,delay,tap})=>{
  const key=(code,key,modifiers=0,up=false,extra={})=>send("Input.dispatchKeyEvent",{
    type:up?"keyUp":"rawKeyDown",code,key,modifiers,...extra
  });
  const hit=async(code,k,mask=0)=>{
    await key(code,k,mask);
    await key(code,k,mask,true);
  };
  const resize=async(width,height)=>{
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:false,deviceScaleFactor:1});
    await delay(150);
  };
  await resize(1194,834);
  await load();
  await run(()=>{
    startStage();
    // 開始済みの練習に短い架空のお題を与え、ステージ構成や解放状態から切り離す。
    round.twin=true;
    round.sequence=[..."FJf@!Fj".padEnd(24,"a")];
    drawHint();
  });
  const check=async(count,cap,shift)=>{
    assert.deepEqual(await read(`[round.count,$("#keyboard .active")?.dataset.key??null,
      $(".needShift")?.dataset.side??null,$("#shiftLayout").textContent]`),[count,cap,shift,count>=4?"US":"JIS"]);
  };
  await check(0,"F","ShiftRight");
  assert.ok(await read('!!drawGlass && !canvas.hidden && lastMotion[3].from===";"'));
  await hit("KeyF","F"); // Caps Lock
  await key("ShiftLeft","Shift",8);
  await key("ShiftRight","Shift",8);
  assert.equal(await read('document.querySelectorAll(".heldShift").length'),2);
  await key("ShiftRight","Shift",8,true);
  await key("KeyF","F",8,false,{autoRepeat:true});
  await check(0,"F","ShiftRight");
  assert.equal(await read('round.mistakes'),1);
  await hit("KeyF","F",8); // 同じ側でも受理
  await check(1,"J","ShiftLeft");
  assert.equal(await read('$(".heldShift").dataset.side'),"ShiftLeft");
  await hit("KeyJ","J",8);
  await check(2,"F",null);
  await key("ShiftLeft","Shift",0,true);
  await hit("KeyF","f");
  await check(3,"@",null);
  await resize(375,812);
  await hit("Tab","Tab");
  await delay(300);
  assert.ok(await read(`(()=>{
    const b=$("#shiftLayout"),r=b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  })()`));
  await tap("#shiftLayout");
  assert.equal(await read('$(".key.active").dataset.key'),"2");
  await hit("Digit2",'"',8);
  assert.equal(await read('round.count'),3);
  await hit("Digit2","@",8);
  await check(4,"1","ShiftRight");
  await resize(375,812);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(let n=0;n<40 && !await read("reduced.matches && overlay.viewBox.baseVal.width===keyboard.clientWidth");n++) await delay(50);
  assert.ok(await read(`reduced.matches && $("#shiftLayout").getBoundingClientRect().right<=innerWidth &&
    $("#motion").viewBox.baseVal.width===keyboard.clientWidth && lastMotion[3].to==="ShiftRight"`));
  await run(()=>{
    for(const flag of ["repeat","isComposing","ctrlKey","metaKey","altKey"]) {
      if(shiftGuide.input({key:"!",[flag]:true})!==null) throw Error(flag);
    }
    for(const hint of ["delay","none"]) {
      round.hint=hint;
      round.questionStart=round.time;
      round.since=performance.now();
      drawHint();
      if($(".needShift,.key.active,.key.base") || !canvas.hidden || overlay.style.display!=="none")
        throw Error("ヒントが早い "+hint);
    }
    round.hint="always";
    drawHint();
    window.extension=canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    extension.loseContext();
  });
  for(let n=0;n<40 && !await read("canvas.hidden");n++) await delay(50);
  assert.ok(await read('canvas.hidden && !!$("#shiftFinger") && !!$("#movingFinger")'));
  await hit("Digit1","!",8);
  await check(5,"F","ShiftRight");
  await read("extension.restoreContext()");
  for(let n=0;n<30 && !await read("!!drawGlass");n++) await delay(80);
  assert.ok(await read('!canvas.hidden && !$("#shiftFinger") && lastMotion[3].to==="ShiftRight"'));
  await key("ShiftRight","Shift",8);
  await read("window.dispatchEvent(new Event('blur'))");
  assert.ok(await read('!$(".heldShift,.shifted")'));
  await key("ShiftRight","Shift",0,true);
  await run(ui=>ui.click("#back"));
  assert.ok(await read('!$("#shiftLayout,.twinKeys,.needShift,[data-us]")'));
  await run(()=>startStage());
  assert.ok(await read('!round.twin && !$("#shiftLayout") && !lastMotion[3]'));
  console.log("両手の案内・配列切替・入力・低減・WebGL復帰・通常練習への復帰 OK");
},true);
