// node tests/meteors.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

function checkSky(ui,count,reduced) {
  const el=s=>document.querySelector(s), map=el("#map"), islands=el("#islands");
  const expect=(ok,msg)=>{if(!ok) throw Error(msg);};
  expect(islands.children.length===count,"解放した島の数");
  const names=["mapMeteor","isleFloat","isleStars","cloudSail"];
  const layers=()=>map.getAnimations({subtree:true}).filter(a=>names.includes(a.animationName));
  if(reduced) {
    expect(!layers().length,"低減時に地図が動いている");
    return;
  }
  const motions=layers(), meteors=motions.filter(a=>a.animationName==="mapMeteor");
  expect(motions.length===4 && meteors.length===2 &&
    motions.some(a=>a.animationName==="isleFloat") && motions.some(a=>a.animationName==="isleStars"),
    "流星と選択した島だけを動かす");
  expect(!el(".ascentSky").getAnimations({subtree:true}).length,"遠景の雲と星は静止");
  expect(motions.every(a=>a.playState==="running"),"初期状態の動き");
  expect(["::before","::after"].every(p=>{
    const style=getComputedStyle(islands,p);
    return style.pointerEvents==="none" && style.position==="sticky";
  }),"流星は地図に追従しタップを透過");
  el("#quality").value="0";
  expect(layers().every(a=>a.playState==="paused"),"軽量時の停止");
  el("#quality").value="auto";
  ui.click("#help");
  expect(layers().every(a=>a.playState==="paused"),"ダイアログ裏の停止");
  el("dialog[open]").close();
  const selected=el("#islands [aria-pressed=true]");
  const box=()=>selected.getBoundingClientRect();
  const start=box(), height=map.scrollHeight;
  const sample=t=>{
    for(const a of motions) { a.pause(); a.currentTime=t; }
    const {x,y,width,height}=box();
    expect(x===start.x && y===start.y && selected.contains(document.elementFromPoint(x+width/2,y+height/2)),
      "浮遊中の島のタップ位置");
    const tail=getComputedStyle(islands,"::before");
    expect(+tail.opacity>.5,"最初の空に見える流星");
    return [tail.transform,getComputedStyle(selected.querySelector(".isleArt")).translate];
  };
  const a=sample(0), b=sample(440);
  expect(a.every((v,i)=>v!==b[i]),"流星と選択中の島が動く");
  for(const ratio of [0,.5,1]) {
    map.scrollTop=height*ratio;
    expect(map.scrollHeight===height && map.scrollWidth===map.clientWidth,"流星によるスクロール範囲の拡張");
  }
}

function checkManta(ui) {
  const el=s=>document.querySelector(s);
  const manta=el("#mantaSky");
  const visible=()=>!!manta.getClientRects().length;
  ui.click("#modes button:first-child");
  for(let n=1;n<72;n++) {
    ui.press(ui.nextKey());
    if(visible()!==(n>=36 && n<48)) throw Error("マンタ代替の出番 "+n);
    if(!visible()) continue;
    const r=manta.getBoundingClientRect(), css=getComputedStyle(manta);
    if(!css.backgroundImage.includes("manta.svg") || css.pointerEvents!=="none" ||
       r.x<0 || r.y<0 || r.right>innerWidth || r.bottom>innerHeight) throw Error("マンタ代替の表示範囲");
    for(const s of ["#target","#romajiReading","#location","#keyboard","#progress","#romajiReward"]) {
      const b=el(s).getBoundingClientRect();
      if(b.width && b.height && b.x<r.right && b.right>r.x && b.y<r.bottom && b.bottom>r.y)
        throw Error("マンタ代替の重なり "+s+" "+innerWidth+"×"+innerHeight);
    }
    document.body.classList.add("manta3d");
    if(visible()) throw Error("立体と代替が重複");
    document.body.classList.remove("manta3d");
  }
}

checkInChrome(async({send,run,load,tap,seeds})=>{
  const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
    "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");
  const sizes=[[1194,834],[834,1194],[768,768],[390,844],[568,320]];
  for(const [width,height] of sizes) {
    const reduced=width===390;
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
    Object.assign(seeds[0],{records:{},world:0});
    await load(true);
    await run(checkSky,1,reduced);
    Object.assign(seeds[0],{records:Object.fromEntries(ids.map(id=>[id,3])),world:2,vowelFirst:true});
    await load(true);
    await run(async ui=>{
      const button=document.querySelector('[data-stage="romaji-zenith"]');
      if(button.getAttribute("aria-pressed")!=="true") button.click();
      const sky=getComputedStyle(button.querySelector(".isleArt")).backgroundImage;
      if(!sky.includes("romaji-zenith-island.svg")) throw Error("星環の頂の島絵");
      for(const name of ["romaji-zenith-island","manta","romaji-namako","romaji-senaka"]) {
        const img=new Image();
        img.src="assets/"+name+".svg";
        await img.decode();
      }
    });
    await run(checkSky,21,reduced);
    // 旧順ですでに短文が開いた記録では母音の島と短文の島を両方保持。
    if(width===1194) {
      delete seeds[0].vowelFirst;
      await load(true);
      await run(checkSky,22,reduced);
      await run(ui=>{
        if(!document.querySelector('[data-stage="romaji-phrase"]') ||
           !document.querySelector('[data-stage="voyage-vowels"]')) throw Error("旧順の解放");
        const island=document.querySelector('[data-stage="romaji-zenith"]');
        if(island.getAttribute("aria-pressed")!=="true") island.click();
      });
    }
    await run(()=>{centerAscent("romaji-zenith");});
    await tap('[data-stage="romaji-zenith"]');
    await run(checkManta);
    console.log(width+"×"+height+" 地図と静止代替 OK");
  }
});
