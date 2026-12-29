// node tests/encore.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,send,load,seeds,run,key})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  for (const stage of [1,6,16,19,27,28,31,35,39,45,0]) {
    const clean=stage===0,n=stage || 1;
    await send("Emulation.setEmulatedMedia",{features:[
      {name:"prefers-reduced-motion",value:n===6?"no-preference":"reduce"}
    ]});
    const [width,height]=n===6?[1194,669]:[[1194,834],[834,1194],[390,844],[320,568],[568,320]][n%5];
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const records=Object.fromEntries(ids.slice(0,n-1).map(k=>[k,3]));
    seeds.splice(0,seeds.length,{name:"Test",records,course:2,lastIsland:ids[n-1]});
    await load(true);
    assert.equal(await read("id()"),ids[n-1]);
    await run((ui,n,clean)=>{
      const check=(ok,s)=>{if(!ok) throw Error(n+" "+s);};
      const press=(key,repeat=false)=>{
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
        if (!clean && (i===pos || n===1 && i===1)) press("z");
        press(r.twin?k:k.toLowerCase());
        check(r.count>i,"出題 "+i);
      }
      if(!cutin.hidden) ui.click("#unlockCutin");
      check($("#encoreStart").hidden===clean,"入口");
      const shown=(node,label)=>{
        const b=node.getBoundingClientRect();
        check(node.checkVisibility() && node.innerText===label,label);
        check(b.left>=-1 && b.top>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1 &&
          node.scrollWidth<=node.clientWidth+1 && node.scrollHeight<=node.clientHeight+1,
          label+" の表示範囲 "+innerWidth+"×"+innerHeight);
      };
      shown($("#repeatIsland"),"この島をもう一度");
      if(clean) return;
      shown($("#encoreStart"),"ミスを復習");
      for (const button of $$("#resultPanel .options button")) {
        const b=button.getBoundingClientRect();
        check(b.width>=44 && b.height>=44 && button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
          button.id+" の操作範囲 "+innerWidth+"×"+innerHeight);
      }
      check($("#encoreStart").getAttribute("aria-haspopup")==="dialog","復習の入口");
      const review=$("#encore");
      const state=()=>JSON.stringify([localStorage,r.count,r.mistakes,starCount(),$("#resultScore").innerText]);
      const saved=state();
      const first=document.activeElement;
      check(first!==$("#encoreStart"),"初期フォーカス");
      $("#repeatIsland").focus();
      press("ArrowRight");
      ui.focus("#encoreStart");
      ui.click("#encoreStart");
      shown($("#encoreTitle"),"キーボと復習");
      shown($("#encore button"),"成績に戻る");
      const note=$("#encoreNote");
      check(note.checkVisibility() && /約15打.*成績はそのまま/.test(note.innerText) &&
        review.getAttribute("aria-labelledby")==="encoreTitle" &&
        [review,$("#encoreStart")].every(node=>node.getAttribute("aria-describedby")===note.id),"復習の説明");
      check(review.scrollHeight<=review.clientHeight+1,"復習の縦幅 "+innerHeight);
      const count=()=>$(".echoCount").textContent;
      // 表情や翼が動くSVGの外側で、ダイアログの高さの変化も含めて測る。
      const crew=$(".echoCrew > span"), line=$(".echoCrew strong");
      const start=crew.getBoundingClientRect(), motions=new Set();
      const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
      const singleLine=node=>node.scrollWidth<=node.clientWidth+1 &&
        node.getBoundingClientRect().height<parseFloat(getComputedStyle(node).fontSize)*1.8;
      let applied=false;
      function inspect() {
        const box=crew.getBoundingClientRect(), text=line.getBoundingClientRect();
        const dx=box.x-start.x, dy=box.y-start.y;
        check(Math.abs(dx)<.1 && Math.abs(dy)<.1,"キーボのずれ "+dx+" / "+dy);
        check(box.width>0 && box.right<=text.left && line.innerText && singleLine(line) &&
          singleLine(note) && singleLine($(".echoHelp")) && review.scrollWidth<=review.clientWidth+1 &&
          review.scrollHeight<=review.clientHeight+1,"キーボとセリフの表示範囲");
        const motion=crew.firstElementChild.dataset.motion;
        motions.add(motion);
        if(count().startsWith("応用")) applied=true;
        if(motion==="cheer") {
          const hop=crew.getAnimations({subtree:true}).some(a=>a.animationName==="kbo-hop");
          check(hop!==reduced,"応援と動き低減");
        }
      }
      const type=(key,repeat)=>{press(key,repeat);if(review.open) inspect();};
      inspect();
      const before=count();
      type("z"); type("Escape",true);
      check($("#encore").open && count()===before,"誤打と長押し");
      type("Escape");
      check(!$("#encore").open && first===document.activeElement && saved===state(),"復帰");
      ui.click("#encoreStart");
      inspect();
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
      if(n===6) check(applied && ["hello","miss","idle","cheer","win"].every(m=>motions.has(m)),"復習の全段階");
      type("Enter");
      check(!$("#encore").open && first===document.activeElement && saved===state(),"成績維持");
      ui.click("#encoreStart");
      ui.click("#encore button");
      check(!review.open && saved===state(),"成績に戻る");
      ui.click("#repeatIsland");
      ui.focus("#modes button:nth-child("+(n===19?3:1)+")");
      check(!finish.open && $("#difficulty").open,"島全体の再挑戦");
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
  console.log("キーボと復習　通常・往復・かな・想起・数字・大小・記号・実空白・記録保護 OK");
});
