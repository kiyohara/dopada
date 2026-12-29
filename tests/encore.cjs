// node tests/encore.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,send,load,seeds,run,key})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for (const stage of [1,6,16,19,27,28,31,35,39,45,0]) {
    const clean=stage===0,n=stage || 1;
    const [width,height]=[[1194,834],[834,1194],[390,844]][n%3];
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const records=Object.fromEntries(ids.slice(0,n-1).map(k=>[k,3]));
    seeds.splice(0,seeds.length,{name:"Test",records,course:2,lastIsland:ids[n-1]});
    await load(true);
    assert.equal(await read("id()"),ids[n-1]);
    await run((ui,n,clean)=>{
      const check=(ok,s)=>{if(!ok) throw Error(n+" "+s);};
      const type=(key,repeat=false)=>{
        const code=key===" "?"Space":/[0-9]/.test(key)?"Digit"+key:/^[a-z]$/i.test(key)?"Key"+key.toUpperCase():"";
        document.body.dispatchEvent(new KeyboardEvent("keydown",
          {key,code,shiftKey:/^[A-Z!?]$/.test(key),repeat,bubbles:true,cancelable:true}));
      };
      ui.click("#start");
      ui.click("#modes button:nth-child("+(n===19?3:1)+")");
      const r=round;
      const missAt=n===27?r.readings.join("").replaceAll(" ","").match(/.[ゃゅょ]?/gu).indexOf("っ"):-1;
      const pos=missAt<0?0:r.reviewSteps.slice(0,missAt).join("").length;
      while(!r.finished) {
        const i=r.count, k=r.spell?.view().next ?? r.sequence[i];
        if (!clean && (i===pos || n===1 && i===1)) type("z");
        type(r.twin?k:k.toLowerCase());
        check(r.count>i,"出題 "+i);
      }
      if(!cutin.hidden) ui.click("#unlockCutin");
      check($("#encoreStart").hidden===clean,"入口");
      if(clean) return;
      const state=()=>JSON.stringify([localStorage,r.count,r.mistakes,starCount(),$("#resultScore").innerText]);
      const saved=state();
      const first=document.activeElement;
      check(first!==$("#encoreStart"),"初期フォーカス");
      $("#repeatIsland").focus();
      type("ArrowRight");
      ui.focus("#encoreStart");
      ui.click("#encoreStart");
      const count=()=>$(".echoCount").textContent;
      const before=count();
      type("z"); type("Escape",true);
      check($("#encore").open && count()===before,"誤打と長押し");
      type("Escape");
      check(!$("#encore").open && first===document.activeElement && saved===state(),"復帰");
      ui.click("#encoreStart");
      const target=()=>$(".echoText .current")?.textContent;
      check($("#encore").scrollWidth<=$("#encore").clientWidth+1,"横幅");
      if(n===6) check($(".echoText").textContent==="rf","往復");
      if(n===45) check(target()==="␣","空白");
      if(n===35) {
        type("f"); check(count()===before,"大小");
      }
      if(n===19) {
        type(" ");check(!$(".echoHelp").textContent,"マスター");
      }
      const forms=new Map();
      if(r.spell) r.readings.join("").replaceAll(" ","").match(/.[ゃゅょ]?/gu)
        .forEach((k,i)=>forms.set(k,r.reviewSteps[i].toLowerCase()));
      forms.set("し","shi");forms.set("つ","tsu");forms.set("ち","chi");
      for (let i=0;i<30 && target();i++) {
        const k=target();
        const input=r.spell ? forms.get(k) : k==="␣"?" ":k;
        for (const ch of input) type(ch);
      }
      check($(".echoText").textContent==="クリア！" && saved===state(),"完走 "+$(".echoText").textContent);
      type("Enter");
      check(!$("#encore").open && first===document.activeElement && saved===state(),"成績維持");
    },n,clean);
  }
  await run(ui=>{
    // 「っしょ」の別綴り。ミス位置が2打目でも促音から出題する。
    const r={spell:true,readings:["きっしょ"],reviewSteps:["KI","S","SYO"],count:3};
    encore.miss(r);
    if (r.review[0].target.text!=="っしょ") throw Error("拗音と促音");
    const {text,steps}=r.review[0].target;
    for (const k of ["SSHO","SSYO"]) {
      if (!spelling.restore([text],steps,k)) throw Error("別綴り");
    }
    for(const mode of ["boss","trial","playback","endless"]) {
      const outside={[mode]:true};
      encore.miss(outside);
      if(outside.review) throw Error("対象外 "+mode);
    }
  });
  await key("Escape");
  console.log("アンコール　通常・往復・かな・想起・数字・大小・記号・実空白・記録保護 OK");
});
