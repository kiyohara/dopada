// 架空のプロフィールで地図、成長図鑑、再演、中断した練習を往復する。
"use strict";
const {checkInChrome}=require("./results.cjs");
const assert=require("node:assert/strict");
const plan={
  kiibo:[0,6,20,70],dragon:[8,28,60,100],whale:[15,42,75,105],
  manta:[26,50,85,110],lion:[38,65,95,117],rainbow:[2],
  disco:[5,18,33,57,91],confetti:[0,10,24,46,68,88],
  sticks:[0,13,31,54,82],fireworks:[12,36,79],pulse:[3,22,34,48,63,73,98,108]
};

checkInChrome(async({read,run,load,seeds,key,tap,delay,send})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const setup=async(stars,legacy=false)=>{
    const records=Object.fromEntries(ids.slice(0,Math.ceil(stars/3)).map((id,i)=>[id,Math.min(3,stars-3*i)]));
    seeds.splice(0,seeds.length,{name:"Test0",records,lastIsland:ids[0],world:0,
      ...(legacy?{}:{course:2})});
    await load(true);
  };
  await setup(0);
  await run((ui,plan)=>{
    for(let n=0;n<=138;n++) {
      for(const [id,steps] of Object.entries(plan)) {
        if(itemLevel(id,n)!==steps.filter(v=>v<=n).length) throw Error(id+" ★"+n);
      }
    }
  },plan);
  for(const [stars,legacy] of [[24,true],[24,false],[32,true],[37,false],[38,false],[40,true],[120,false],[124,false],[128,false],[132,false],[135,false],[138,false]]) {
    const [width,height]=stars===38?[390,844]:stars>=120?[834,1194]:[1194,834];
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1});
    await setup(stars,legacy);
    await run(ui=>{
      ui.click("#start");ui.click("#modes button");
      for(let i=0;i<5;i++) ui.press(ui.nextKey());
      ui.click("#back");
      window.saved=JSON.stringify(ui.data());
      window.writes=0;
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(...args){window.writes++;return set.apply(this,args);};
    });
    await tap("#prizes");await tap("#starBook");
    const expected=Object.entries(plan).flatMap(([id,steps])=>steps.flatMap((n,i)=>
      n<=stars ?
        [id+"-"+(i+1)] : []));
    for(const [at,key] of [[120,"ensemble-1"],[124,"nova-1"],[128,"ensemble-2"],[132,"diadem-1"],[135,"aurora-1"]])
      if(stars>=at) expected.push(key);
    const cards=await read('[...document.querySelectorAll("#starAlbum[open] button.folioCard")].map(c=>c.dataset.item+"-"+c.dataset.rank)');
    for(const id of expected) assert.ok(cards.includes(id),stars+" / "+id);
    assert.equal(cards.length,expected.length+(stars>=114?1:0)+(stars===138?1:0),"取得数 ★"+stars);
    assert.equal(await read('!!document.querySelector("#lionWatch")'),stars>=38);
    const target=stars===38?"lion-1":stars>=120?"kiibo-4":legacy?(stars===24?"dragon-1":stars===32?"manta-1":"whale-1"):"pulse-2";
    const [id,rank]=target.split("-");
    const selector='button.folioCard[data-item="'+id+'"][data-rank="'+rank+'"]';
    await run((ui,s,legacy)=>{
      const button=document.querySelector(s);
      if(button.textContent.includes("引き継ぎ")) throw Error("廃止した下限の残留");
      button.scrollIntoView({block:"center"});
    },selector,legacy);
    await tap(selector);
    assert.equal(await read('document.querySelector("#albumReplay:modal button").dataset.effect'),id);
    await key("Escape");await delay(60);
    await run((ui,s)=>ui.focus(s),selector);
    await tap("#starAlbum .folioClose");await tap("#collection .close");
    await run(ui=>{
      if(window.writes || JSON.stringify(ui.data())!==window.saved) throw Error("図鑑での保存");
      ui.click("#start");ui.click("#continue");
      if(round.count!==5) throw Error("中断位置");
      ui.press(ui.nextKey());
      if(round.count!==6) throw Error("再開後の入力");
      ui.click("#back");
    });
  }
  console.log("全段階・旧下限の撤廃・新旧の区別・図鑑からの再演と中断復帰 OK");
});
