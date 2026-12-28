// node tests/buddy.cjs
"use strict";
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,run,send,delay,read})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const parts=["head","wing","stars","diadem","diadem"];
  seeds.splice(0,seeds.length,...[0,2,7,24,44].map((n,i)=>({
    name:"Test"+i,world:0,course:2,records:Object.fromEntries(ids.slice(0,n).map(k=>[k,3]))
  })));
  await load(true);
  for(const [i,part] of parts.entries()){
    await run((ui,i,part)=>{
      if(i) ui.player(i);
      if(document.querySelector('[data-stage="0-0"]').ariaPressed!=="true") ui.click('[data-stage="0-0"]');
      ui.click("#start"); ui.click("#modes button");
      const play=document.querySelector("#kiiboPlay"),model=play.firstElementChild;
      const check=(ok,msg)=>{if(!ok) throw Error(i+" "+msg)};
      const hit=()=>ui.press(ui.nextKey());
      const moves=()=>model.getAnimations({subtree:true}).filter(a=>a.constructor.name==="Animation");
      const glow=()=>+getComputedStyle(document.querySelector("#combo"),"::after").opacity;
      const size=play.querySelectorAll("*").length;
      hit();
      check(play.dataset.beat==="tap" && moves().length===1 &&
        moves()[0].effect.target.classList.contains("kbo-"+part),"形態ごとの一打");
      check(play.dataset.regalia===String(i===4),"星冠の外装");
      hit();
      check(moves().length===1,"動きの重複");
      ui.press("z");
      check(!play.dataset.beat && !moves().length && !glow(),"誤打で解除");
      let previous=0;
      for(let n=1;n<=16;n++){
        hit();
        if([3,7,12,16].includes(n)){
          check(glow()>previous,"段階の光");
          previous=glow();
        }
        if(n===10) check(play.dataset.beat==="cheer","声援");
        if(n===14) check(play.dataset.beat==="boost","MAX");
      }
      check(play.querySelectorAll("*").length===size,"装飾の蓄積");
      ui.click("#back");
      check(!play.dataset.beat && !moves().length,"終了後の反応");
    },i,part);
  }
  for(const reduced of [false,true]){
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
    await run((ui,reduced)=>{
      ui.click("#start"); ui.click("#continue");
      document.body.classList.toggle("lightFX",!reduced);
      ui.press(ui.nextKey());
      const play=document.querySelector("#kiiboPlay");
      if(!play.dataset.beat || play.getAnimations({subtree:true}).some(a=>a.constructor.name==="Animation"))
        throw Error("軽量・低減時は光のみ");
    },reduced);
    await delay(400);
    await run(ui=>{
      if(document.querySelector("#kiiboPlay[data-beat]")) throw Error("消灯");
      ui.click("#back");
    });
  }
  console.log("進化別の反応・連打・誤打・コンボ・MAX・中断・軽量・低減 OK");
});
