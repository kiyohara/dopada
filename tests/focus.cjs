// node tests/focus.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

function inspect(ui) {
  const el=s=>document.querySelector(s);
  const box=s=>el(s).getBoundingClientRect();
  const check=(ok,label)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+label);};
  const apart=(a,b)=>a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top;
  const anchors=new Map();
  let reading;
  function sample(label) {
    const glyphs=[...el("#target").querySelectorAll(".glyph")];
    const centers=glyphs.map(node=>{
      const r=node.getBoundingClientRect();
      return [r.left+r.width/2,r.top+r.height/2];
    });
    const x=centers.reduce((sum,c)=>sum+c[0],0)/centers.length;
    const center=[x,centers[0][1],box("#board").top];
    const layout=document.body.classList.contains("reading");
    if(!anchors.has(layout)) anchors.set(layout,center);
    const anchor=anchors.get(layout);
    check(Math.abs(x-innerWidth/2)<.6 && center.every((n,i)=>Math.abs(n-anchor[i])<.6),
      label+" 中央 "+anchor.join()+" → "+center.join());
    if(glyphs.length===2) {
      const distance=(glyphs[0].offsetWidth+parseFloat(getComputedStyle(el("#target")).columnGap))/2;
      for(const [i,[cx,cy]] of centers.entries()) {
        check(Math.abs(cx-(innerWidth/2+(i?distance:-distance)))<.6 && Math.abs(cy-anchor[1])<.6,label+" 固定枠 "+i);
      }
      check(glyphs[0].matches(".done") ? glyphs[1].matches(".current") :
        glyphs[0].matches(".current") && glyphs[1].matches(".upcoming"),label+" 強調順");
    }
    const kana=[...document.querySelectorAll("#romajiReading span")].filter(n=>n.getClientRects().length);
    if(kana.length) {
      const coords=kana.flatMap(n=>{const r=n.getBoundingClientRect();return [r.left,r.top];});
      reading ||= coords;
      check(coords.length===reading.length && coords.every((v,i)=>Math.abs(v-reading[i])<.6),label+" かなの移動");
    }
    const items=["#target .current","#target .upcoming","#target .done","#finger","#returnGuide",
      "#recallHint","#romajiReading","#message","#keyboard","#combo","#progress","#bossHud b","#bossHP"];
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
  for(const [stage,n] of [["0-0",4],["0-4",10],["extra-lower",18],["1-0",18],["extra-pair",4],["romaji-kana",4],
    ["romaji-word",5],["romaji-trio",7],["romaji-zenith",7],["romaji-recall",4]]) {
    const selector='.island[data-stage="'+stage+'"]';
    if(el(selector).ariaPressed!=="true") ui.click(selector);
    ui.click("#start");
    ui.click(stage==="romaji-recall" ? "#modes button:last-child" : "#modes button");
    reading=null;
    sample(stage);
    if(stage==="romaji-zenith") {
      ui.click("#recallHint");
      sample("手動ヒント");
    }
    type(stage+" 1");
    if(stage==="romaji-zenith" && !el("#recallHint").hidden) {
      ui.click("#recallHint"); sample("右のヒント");
    }
    ui.press("z");
    sample(stage+" 誤打");
    for(let i=1;i<n;i++) type(stage+" "+(i+1));
    ui.click("#back");
  }
  ui.click("#bossGate");ui.click("#bossModes button");
  sample("ボス");
  for(let i=0;i<3;i++) type("ボス "+i);
  ui.press(ui.nextKey()==="z"?"v":"z"); sample("ボス誤打");
  ui.click("#back");ui.click("#bossResume");sample("再開");
}

checkInChrome(async ({send,load,run,seeds,read})=>{
  const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
  seeds.splice(0,seeds.length,{name:"Test0",records,world:0});
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[844,390],[1024,768],[768,1024],[1024,900],[375,667],[667,375],[320,568]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const reduced=width===768 || width===375;
    await send("Emulation.setEmulatedMedia",{features:[
      {name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}
    ]});
    await load(true);
    await run(inspect);
    console.log(width+"×"+height+" 単打中央・左右固定・押下中・かな・復帰・案内 OK");
  }
});
