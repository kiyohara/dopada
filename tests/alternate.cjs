"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
checkInChrome(async({load,read,run,seeds})=>{
  const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
  seeds.splice(0,seeds.length,{name:"Test",world:3,records});
  const counts=[];
  for(const variant of [false,true]) {
    await load(true);
    counts.push(await run((ui,variant)=>{
      ui.click('[data-stage="voyage-echo"]'); ui.click("#start"); ui.click("#modes button");
      const base=round.sequence.join(""), typed=variant ? base.replaceAll("SI","SHI") : base;
      const before=ui.data().profiles[0].dopa?.balance || 0;
      for(let i=0;i<typed.length;i++) {
        if(variant && i===2) {
          if(ui.text("#target")!=="shi" || ui.text("#target .current")!=="i") throw Error("shi");
          ui.click("#back");ui.click("#start");ui.click("#continue");
          if(ui.text("#target")!=="shi" || round.spell.typed!=="SH") throw Error("綴りの再開");
        }
        ui.press(typed[i].toLowerCase());
      }
      const amount=ui.data().profiles[0].dopa.balance-before;
      if(!round.finished || round.mistakes || round.ratedBest!==base.length ||
        round.bestCombo!==typed.length || amount!==3*base.length) throw Error("完走とドパ");
      return [amount,round.bestCombo];
    },variant));
  }
  assert.equal(counts[0][0],counts[1][0]);
  assert.equal(counts[0][1]+1,counts[1][1]);
  await load(true);
  await run(ui=>{
    ui.click('[data-stage="voyage-echo"]');ui.click("#start");ui.click("#modes button:nth-child(2)");
    ui.press("s");ui.press("x");ui.press("h");ui.press("i");
    if(round.unaided!==1 || round.mistakes!==1) throw Error("余分な打鍵で誤打を取消");
    ui.press("n");ui.press("x");ui.press("n");ui.press("g");
    if(round.unaided!==3 || round.count!==5 || round.mistakes!==2) throw Error("任意のnで誤打を取消");
  });
  console.log("別綴り・中断・実コンボ・評価とドパ・誤打維持 OK");
});
