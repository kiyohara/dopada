// node tests/island-retry.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,send,load,seeds,run,tap,key,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  for(const n of [29,6]) {
    await send("Emulation.setDeviceMetricsOverride",{width:n===29?1194:834,height:n===29?834:1194,deviceScaleFactor:1,mobile:true});
    const records=Object.fromEntries(ids.slice(0,n-1).map(k=>[k,1]));
    if(n===6) records[ids[5]]=3;
    seeds.splice(0,seeds.length,{name:"Test",course:2,records,lastIsland:ids[n-1]});
    await load(true);
    await run((ui,n)=>{
      // 別の島の途中記録を保持したまま、今回の島を完走。
      ui.click('[data-stage="0-0"]');
      ui.click("#start");ui.click("#modes button");
      ui.press(ui.nextKey());ui.click("#back");
      ui.click('[data-stage="'+(n===29?"story-chart":"1-0")+'"]');
      ui.click("#start");
      ui.click(n===29?"#modes button":"#modes button:last-child");
      if(n===6) for(let i=0;i<3;i++) ui.press("x");
      for(let i=0;i<500 && !round.finished;i++) ui.press(round.spell?.view().next || ui.nextKey());
      if(!round.finished) throw Error("完走");
      if(!cutin.hidden) ui.click("#unlockCutin");
      if(n===6 && (ui.text("#resultMode")!=="ハードクリア" || ui.text("#repeatIsland")!=="マスターに再挑戦"))
        throw Error("挑戦と認定");
      const save=JSON.stringify(ui.data());
      if(n===29) {
        ui.click("#again");ui.focus("#modes button:nth-child(2)");
        ui.click("#backToResult");ui.focus("#again");
      }
      const seen=[];
      const observer=new MutationObserver(list=>{
        // hidden を付け直しただけなら、地図は現れていない。
        for(const x of list) if(x.target.id==="difficulty" || x.oldValue===null) seen.push(x.target.id);
      });
      observer.observe($("#world"),{attributes:true,attributeOldValue:true,attributeFilter:["hidden"]});
      observer.observe($("#difficulty"),{attributes:true,attributeFilter:["open"]});
      window.beforeRetry={seen,observer,save,round,key:id(),other:attempts().get("0-0")};
      if(n===6) ui.focus("#repeatIsland");
    },n);
    await delay(450);
    if(n===29) await tap("#repeatIsland");
    else await key("Enter",true);
    await run(ui=>{
      const b=window.beforeRetry;
      b.observer.disconnect();
      if(b.seen.length || $("dialog[open]") || !$("#world").hidden || $("#run").hidden)
        throw Error("再挑戦で別画面を経由 "+b.seen);
      if($("#repeatIsland").hasAttribute("aria-haspopup") || round===b.round || round.hint!==b.round.hint ||
         id()!==b.key || round.count || round.mistakes || round.combo || round.time || round.since==null ||
         round.stars!==starCount() || $("#target").classList.contains("hit")) throw Error("同じ挑戦で新規開始");
      const active=round;
      $("#repeatIsland").click();
      if(round!==active) throw Error("連打で二重に開始");
      if(attempts().get("0-0")!==b.other || b.other.count!==1 || attempts().get(b.key)!==round)
        throw Error("途中記録");
      ui.press(round.spell?.view().next || ui.nextKey());
      if(round.count!==1 || round.mistakes!==0 || JSON.stringify(ui.data())!==b.save) throw Error("初打・記録・報酬");
      ui.click("#back");ui.click("#start");ui.focus("#continue");
      ui.click("#continue");
      if(round.count!==1 || round.hint!==b.round.hint) throw Error("再挑戦の続き");
    });
    console.log("第"+n+"島 "+(n===29?"タップ・上位から結果に戻る":"Enter長押し・マスター挑戦からハード認定")+" OK");
  }
});
