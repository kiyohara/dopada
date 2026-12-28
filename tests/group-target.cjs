// node tests/group-target.cjs [Chrome実行ファイル]
"use strict";

const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,run,load,send,key,tap,delay,seeds})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,records:Object.fromEntries(ids.map(id=>[id,3]))});
  const resize=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const start=(num,hint="always")=>run((ui,n,m)=>{
    choose(n<35?n-31:n<41?n-35:n-41,n<35?5:n<41?6:7);
    startStage(false,m);
  },num,hint);
  await resize(1194,834);
  await load(true);

  // 同じ文字でも打った面だけが反応し、途中の誤打と中断をまたいで同じ位置に復帰。
  await start(35,"delay");
  const state=()=>read(`(()=>{
    const target=$("#target"), current=target.querySelector(".current");
    return [target.textContent,round.count,round.mistakes,current.offsetLeft,
      getComputedStyle($("#prompt"),"::before").content.includes("Shift"),!!$(".needShift")];
  })()`);
  const first=await state();
  assert.deepEqual(first,["FFJJ",0,0,0,false,false]);
  await delay(2100);
  assert.deepEqual(await state(),["FFJJ",0,0,0,true,true]);
  const press=(code,key,modifiers=0,autoRepeat=false)=>
    send("Input.dispatchKeyEvent",{type:"rawKeyDown",code,key,modifiers,autoRepeat});
  const ink=()=>read('getComputedStyle($("#prompt"),"::before").color');
  const up=await ink();
  for(const code of ["ShiftLeft","ShiftRight"]) {
    await press(code,"Shift",8);
    assert.notEqual(await ink(),up);
    await send("Input.dispatchKeyEvent",{type:"keyUp",code,key:"Shift",modifiers:0});
    assert.equal(await ink(),up);
    assert.deepEqual(await state(),["FFJJ",0,0,0,true,true]);
  }
  await press("KeyF","F",8);
  const left=(await state())[3];
  assert.ok(left>0);
  await press("KeyF","F",8,true);
  assert.deepEqual(await state(),["FFJJ",1,0,left,false,false]);
  await press("KeyD","d");
  assert.deepEqual(await state(),["FFJJ",1,1,left,true,true]);
  assert.ok(await read('!!$("#keyboard .mistyped[data-key=D]")'));
  await key("Escape");
  await read('$("#start").click();$("#continue").click()');
  assert.deepEqual(await state(),["FFJJ",1,1,left,true,true]);
  assert.ok(await read('!$("#target .pressed")'));
  await key("Escape");
  await start(44);
  const jis=await state();
  await key("Tab");
  assert.deepEqual(jis,["@",0,0,0,false,false]);
  await tap("#shiftLayout");
  assert.deepEqual(await state(),["@",0,0,0,true,true]);
  await tap("#shiftLayout");
  assert.deepEqual(await state(),jis);
  await key("Escape");
  await start(40,"none");
  await press("KeyX","x");
  assert.deepEqual(await state(),["-",0,1,0,false,false]);
  await key("Escape");

  const sizes=[[1194,834],[834,1194],[568,320],[390,844],[320,568],
    [768,768],[667,375],[540,640],[1024,768],[1194,834]];
  for(let n=31;n<=46;n++){
    await resize(...sizes[(n-31)%sizes.length]);
    const reduce=n===32 || n===38;
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await start(n);
    await run((ui,n,reduce)=>{
      const panel=$("#target");
      const check=(ok,msg)=>{if(!ok) throw Error(n+"島 "+round.count+"打 "+msg);};
      const bounds=el=>el.getBoundingClientRect();
      const overlap=(a,b)=>a.right>b.left && b.right>a.left && a.bottom>b.top && b.bottom>a.top;
      document.body.dataset.keyboard="bolt";
      for(const group of round.groups){
        const track=bounds(panel);
        const slots=Array.from(panel.querySelectorAll(".glyph"),face=>face.offsetLeft);
        for(let i=0;i<group.length;i++){
          check(panel.textContent===group.replaceAll(" ","␣") && $("#returnGuide").hidden && !$("#returnGuide").textContent,"重複・表記");
          const faces=Array.from(panel.querySelectorAll(".glyph"));
          check(faces.length===group.length,"桁数");
          check(faces.every((f,j)=>f.classList.contains(j<i?"done":j===i?"current":"upcoming") &&
            f.dataset.glyph===(group[j]===" "?"␣":group[j]) && f.offsetLeft===slots[j] && Math.abs(f.offsetWidth-f.offsetHeight)<=1),"固定・正方形");
          const row=bounds(panel), hint=bounds($("#finger")), combo=bounds($("#combo"));
          check(Math.abs(row.x-track.x)<.5 && Math.abs(row.y-track.y)<.5 && row.left>=0 && row.right<=innerWidth,"文字列の移動");
          check(![hint,combo,bounds($("#message")),bounds($("#board")),bounds($("#location"))].some(r=>overlap(r,row)) &&
            !overlap(hint,combo) && !overlap(hint,bounds($("#message"))) && hint.right<=innerWidth,"操作表示の重なり");
          const x=row.x+slots[i];
          answer(round.sequence[round.count]);
          const hit=panel.children[Number(panel.dataset.strike)];
          check(hit?.matches(".pressed.done,.pressed.strikeSlot") && !!hit.querySelector(".keyHalo"),"押下位置");
          check(Math.abs(bounds(panel).x+hit.offsetLeft-x)<1.1,"切替時の光の位置");
          check(getComputedStyle(hit).animationName===(reduce?"keyFlash":"keyPress"),"押下反応");
          check(!Array.from(panel.children).some(el=>el!==hit && getComputedStyle(el).animationName!=="none"),"別の桁の押下");
        }
      }
      check(round.finished && finish.open && !panel.querySelector(".current") &&
        panel.querySelectorAll(".done").length===round.groups.at(-1).length,"最終打");
      returnToMap();
    },n,reduce);
  }

  // 共用のお題に戻ったら、組専用の配置と押下位置は残さない。
  for(const n of [0,15,20]){
    await run((ui,index)=>{
      const s=worlds.flatMap((world,w)=>world.stages.map((stage,i)=>({w,i})))[index];
      choose(s.i,s.w);
      startStage();
      if($("#target.groupKeys,#target[data-group-strike]") || !$("#target .current")) throw Error("通常表示に復帰できない");
    },n);
    await key("Escape");
  }
  console.log("数字・双光の全組、Shift配列・ヒント・再開、固定位置、正解の光と低減、単打・日本語への復帰 OK");
});
