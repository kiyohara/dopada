// node tests/focus.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

function inspect(ui) {
  const el=s=>document.querySelector(s);
  const box=s=>el(s).getBoundingClientRect();
  const check=(ok,label)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+label);};
  const apart=(a,b)=>a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top;
  let anchor;
  function sample(label) {
    const face=box("#target .current");
    const center=[face.left+face.width/2,face.top+face.height/2,box("#board").top];
    anchor ||= center;
    check(Math.abs(center[0]-innerWidth/2)<.6 && center.every((n,i)=>Math.abs(n-anchor[i])<.6),
      label+" 基準点 "+anchor.join()+" → "+center.join());
    const items=["#target .current","#target .upcoming","#target .done","#finger","#returnGuide",
      "#recallHint","#romajiReading","#message","#keyboard","#combo","#progress","#bossAct","#bossStep"];
    const visible=items.filter(s=>el(s)?.getClientRects().length);
    for (let i=0;i<visible.length;i++) {
      const a=visible[i], r=box(a);
      check(r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1,label+" 画面外 "+a);
      for(const b of visible.slice(i+1)) check(apart(r,box(b)),label+" 重なり "+a+" "+b);
    }
  }
  function type(label) {
    ui.press(ui.nextKey());
    for (const a of el("#target").getAnimations({subtree:true})) {
      if(a.animationName==="keyPress") {
        a.pause();
        a.currentTime=a.effect.getTiming().duration*.28;
      }
    }
    sample(label);
  }
  for(const [stage,n] of [["0-0",4],["1-0",18],["extra-pair",4],["romaji-kana",4],
    ["romaji-word",5],["romaji-zenith",7],["romaji-recall",4]]) {
    const selector='.island[data-stage="'+stage+'"]';
    if(el(selector).ariaPressed!=="true") ui.click(selector);
    ui.click("#start");
    ui.click(stage==="romaji-recall" ? "#modes button:last-child" : "#modes button");
    sample(stage);
    if(stage==="romaji-zenith") {
      ui.click("#recallHint");
      sample("手動ヒント");
    }
    type(stage+" 1");
    ui.press("z");
    sample(stage+" 誤打");
    for(let i=1;i<n;i++) type(stage+" "+(i+1));
    ui.click("#back");
  }
  ui.click("#bossGate");ui.click("#bossModes button");
  sample("ボス");
  ui.click("#bossRest");
  for(let i=0;i<3;i++) type("ボス "+i);
  ui.press("z"); sample("ボス誤打");
  ui.click("#back");ui.click("#bossResume");sample("再開");
}

checkInChrome(async ({send,load,run,seeds,read})=>{
  const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
  seeds.splice(0,seeds.length,{name:"Test0",records,world:0});
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[844,390],[1024,768],[768,1024],[1024,900],[375,667],[667,375],[320,568]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(inspect);
    console.log(width+"×"+height+" 中心・押下中・復帰・案内 OK");
  }
});
