// node tests/od-symbol.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,read,run,seeds,load,key})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"OD",course:2,newRoute:true,lastIsland:ids[0],
    records:Object.fromEntries(ids.map(id=>[id,3]))});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(ui=>{
      // 表示文だけを確認。名前や独立した読み上げ用の属性は書き換えない。
      window.checkOD=(selector,count)=>{
        const box=$(selector), marks=box.querySelectorAll(".odMark");
        if(marks.length!==count || box.scrollWidth>box.clientWidth+1)
          throw Error(selector+" 印の数・幅 "+marks.length+" "+innerWidth);
        for(const mark of marks) {
          const label=mark.parentElement, r=mark.getBoundingClientRect();
          if(mark.ariaHidden!=="true" || !getComputedStyle(mark).backgroundImage.includes("od-mark.svg") ||
             r.width<10 || r.left<0 || r.right>innerWidth+1 ||
             (label.matches(".odLabel") && getComputedStyle(label).whiteSpace!=="nowrap"))
            throw Error(selector+" 印の表示 "+innerWidth);
        }
      };
      if($("#nickname").textContent!=="OD" || $("#nickname .odMark") || !$("#player").ariaLabel.endsWith("OD")) throw Error("名前への混入");
      ui.click("#help"); ui.click('[aria-controls="guideRules"]');
      checkOD("#guideRules",10);
      const copy=$("#guideRules").cloneNode(true);
      copy.querySelectorAll(".odLabel").forEach(n=>n.remove());
      if(/OD|オーバードライブ|Lv\./.test(copy.textContent)) throw Error("遊び方に印のない説明");
    });
    await key("Escape");
    await run(ui=>{
      ui.click("#lab"); ui.click("#arenaBoss");
    });
    for (const id of ["keys","words","orrery"]) {
      await run((ui,id)=>{
        ui.click('[data-battle="'+id+'"]');
        checkOD("#bossMenu p",id==="words"?0:1);
      },id);
      await key("Escape");
    }
    await key("Escape");
    await run(ui=>{
      ui.click("#start");ui.click("#modes button");
      checkOD("#drive",1);
      const short=matchMedia("(max-width:700px), (max-height:520px)").matches;
      if((getComputedStyle($(".driveName"),"::before").content==='"OD"')!==short)
        throw Error("省略時のOD");
      if($("#drive > div").ariaHidden!=="true" || $("#gauge").ariaLabel!=="オーバードライブ")
        throw Error("ゲージの読み上げ");
      for(let i=0;i<24;i++) ui.press(ui.nextKey());
      if(!$("#levelUp .odMark[aria-hidden=true]")) throw Error("OD昇格");
      ui.click("#resultMore");
      checkOD("#driveSummary",1);
      if($("#driveSummary .odLabel").ariaLabel!=="オーバードライブ Lv.8 MAX") throw Error("成績の読み上げ");
    });
    await run(ui=>{
      ui.click("#prizeResult"); ui.click("#starBook");
      ui.click('.folioCard[data-item="fireworks"][data-rank="3"]');
      checkOD(".folioFacts",3);
      checkOD(".folioRank",0);
    });
    await key("Escape");
    await key("Escape");
    await run(ui=>{
      ui.click("#theater");
      ui.click("#whaleWatch");
      checkOD("#whaleStill .eyebrow",2);
      checkOD("#whaleStill h2",0);
    });
    console.log(width,height,"遊び方・アリーナ・練習・詳細・再演のOD表示 OK");
  }
});
