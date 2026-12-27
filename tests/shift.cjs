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
  await run(()=>{
    const body=document.body, skin=body.dataset.keyboard, classes=body.className;
    const skins=["default","aurora","bolt","frost","plasma","nebula","quasar"];
    const check=(node,face,glow)=>{
      const css=getComputedStyle(node), label=getComputedStyle(node.querySelector("b"));
      if(!css.backgroundImage.includes(face) || !css.boxShadow.includes(glow) ||
        label.color!=="rgb(22, 22, 50)" || label.webkitTextStrokeWidth!=="0px")
        throw Error([body.dataset.keyboard,body.className,node.dataset.side||node.dataset.key,css.backgroundImage,label.color].join(" "));
    };
    const test=held=>{
      for(const skin of skins) for(const swoop of [false,true]) {
        body.dataset.keyboard=skin;
        body.classList.toggle("swoop",swoop);
        const shift=$(".needShift");
        check(shift,held?"rgb(66, 233, 230)":"rgb(202, 255, 255)","rgb(54, 255, 235)");
        check($(".key.active"),"rgb(255, 212, 68)","rgb(255, 181, 37)");
        if((new DOMMatrixReadOnly(getComputedStyle(shift).transform).m42>0)!==held)
          throw Error("押下位置 "+skin);
      }
    };
    body.classList.add("rainbow");
    for(const [letter,code] of [["F","ShiftRight"],["J","ShiftLeft"]]) {
      shiftGuide.draw(letter,true);
      if($(".needShift").dataset.side!==code) throw Error("反対の小指");
      test(false);
      feedback.shift({code},true);
      if(!$("#message").textContent.includes("そのまま")) throw Error("推奨側の押下");
      test(true);
      feedback.shift({code},false);
      test(false);
    }
    body.className=classes;
    body.dataset.keyboard=skin;
    drawHint();
  });
  await hit("KeyF","F"); // Caps Lock
  await key("ShiftLeft","Shift",8);
  await key("ShiftRight","Shift",8);
  assert.equal(await read('document.querySelectorAll(".heldShift").length'),2);
  await key("ShiftRight","Shift",8,true);
  assert.ok(await read('$("#message").textContent.includes("右 Shift がおすすめ") && !$(".needShift.heldShift")'));
  await key("KeyF","F",8,false,{autoRepeat:true});
  await check(0,"F","ShiftRight");
  assert.equal(await read('round.mistakes'),1);
  await hit("KeyF","F",8); // 同じ側でも受理
  await check(1,"J","ShiftLeft");
  assert.equal(await read('$(".needShift.heldShift").dataset.side'),"ShiftLeft");
  await hit("KeyJ","J",8);
  await check(2,"F",null);
  assert.ok(await read('$(".heldShift") && $("#message").textContent.includes("離して")'));
  await key("ShiftLeft","Shift",0,true);
  assert.ok(await read('!$(".heldShift,.shifted")'));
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
      feedback.shift({code:"ShiftLeft"},true);
      if($(".needShift,.key.active,.key.base") || !canvas.hidden || overlay.style.display!=="none")
        throw Error("ヒントが早い "+hint);
      if(getComputedStyle($(".heldShift")).transform!=="none") throw Error("低減中の移動");
      feedback.reset();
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
