// 通常成績の造形を、実際の島データ・出題・完走処理で確認する。
"use strict";
const {checkInChrome}=require("./results.cjs");

function finishIsland(ui,no,mode,retry) {
  const islands=worlds.flatMap(w=>w.stages);
  for (const s of islands.slice(0,no-1)) records[s.id]=1;
  const s=islands[no-1];
  if (retry==="all") {
    for (const island of islands) records[island.id]=3;
  } else if (retry) records[s.id]=3;
  profiles[current].newRoute=true;
  world=worlds.findIndex(w=>w.stages.includes(s));
  selected=worlds[world].stages.indexOf(s);
  startStage(false,mode);
  const misses=retry && mode==="none" ? 3 : no===1 ? 0 : 1;
  for(let i=0;i<misses;i++) answer("?",{code:"KeyG"},undefined,true);
  round.time=31840;
  for (let i=0;i<300 && !round.finished;i++) answer(round.spell?.view().next ?? round.sequence[round.count]);
  if (!cutin.hidden) revealResult();
  // 終幕自体の操作は ending-flow で検査。ここでは閉じた後の配置を測る。
  document.querySelector("#finale[open]")?.close();
  if (!finish.matches(".islandResult:modal") || !round.finished) throw Error("成績に未到達 "+no);
  if (misses===3) {
    ui.focus("#repeatIsland");
    for (const selector of [".reason","#starRoute","#encoreStart"])
      if (!document.querySelector(selector).checkVisibility()) throw Error("未達時に非表示 "+selector);
  }
}

function layout(ui,no,branches) {
  const el=s=>document.querySelector(s), box=node=>node.getBoundingClientRect();
  const check=(ok,s)=>{if(!ok) throw Error("第"+no+"島 "+innerWidth+"×"+innerHeight+" "+s);};
  const dialog=el("#finish");
  check(dialog.scrollWidth<=dialog.clientWidth+1 && dialog.scrollHeight<=dialog.clientHeight+1,
    "成績のはみ出し "+(dialog.scrollWidth-dialog.clientWidth)+" / "+(dialog.scrollHeight-dialog.clientHeight));
  const routes=el("#routes");
  check(routes.children.length===branches,"進路数");
  const local=box(el("#resultScore .local")), away=box(el("#resultActions"));
  for(const button of el(".local").querySelectorAll("button:not([hidden])"))
    check(box(el("#localTitle")).bottom+3<=box(button).top,"この島の見出しと挑戦ボタンの選択枠");
  check(local.top>=box(el("#resultMore")).bottom && local.bottom<=box(el("#resultScore")).bottom+1,
    "成績の下にこの島の操作");
  check(local.right<=away.left+1 || local.bottom<=away.top+1,"行き先と同じ島の操作を分離");
  check(el("#routeTitle").checkVisibility()===!!branches,"進路のないときは見出しを省略");
  const hero=box(el("#kiiboWin"));
  check(hero.width>=68,"相棒の大きさ");
  check(parseFloat(getComputedStyle(el("#resultMode")).fontSize)>parseFloat(getComputedStyle(el("#earned")).fontSize),"クリア名の強調");
  check(box(el("#resultMore")).top>=box(el(".earn")).bottom-1,"報酬直下の詳細");
  const title=el("#resultTitle"), picture=el("#resultTitle .isleArt"), name=el("#resultTitle .islandName");
  check(picture.dataset.isle===id() && picture.closest('[aria-hidden="true"]') &&
    title.innerText.replace(/\s/g,"")==="第"+no+"島"+stage().name &&
    box(picture).right<=box(name).left && title.scrollWidth<=title.clientWidth+1 &&
    box(title).right<=box(el("#resultScore")).right+1,"島の見出し");
  const art=[...dialog.querySelectorAll(".isleArt")];
  check(art.length===branches+1,"進路と案内の絵");
  for(const node of art) {
    const r=box(node);
    check(getComputedStyle(node).backgroundImage!=="none" && r.width>28 &&
      Math.abs(r.width-1.5*r.height)<2,"島絵の比率 "+node.dataset.isle);
  }
  const items=[...dialog.querySelectorAll("#resultTitle,#kiiboWin,.score .seal,#resultMode,.earn,#localTitle,.reason,#summary,.skyBird,#bossPreview,#romajiGallery,#routeTitle,#routeNote,#resultPanel button")];
  const visible=items.filter(node=>box(node).width);
  for(const [i,node] of visible.entries()) {
    const r=box(node);
    for(const other of visible.slice(0,i)) {
      const b=box(other);
      check(r.right<=b.left+1 || r.left>=b.right-1 || r.bottom<=b.top+1 || r.top>=b.bottom-1,
        "重複 "+(node.id||node.className)+" / "+(other.id||other.className));
    }
    if(node.matches("button")) {
      check(r.height>=43.9 && node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
        "操作範囲 "+(node.id||node.className));
      check(node.scrollWidth<=node.clientWidth+1,"ボタンの文字幅");
    }
  }
  if (no===17 || no===20) {
    const gallery=el("#romajiGallery");
    check(gallery.children.length===12 && gallery.querySelectorAll("img").length===12 && box(gallery.children[5]).top===box(gallery.children[0]).top,
      "完成絵12点を6列に配置");
  }
  if (no===10) check(box(el("#bossPreview")).width && box(el(".skyBird")).width,"予告と星座");
}
checkInChrome(async({run,load,send,key,tap,delay,seeds})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:0,records:{}});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  for(const [no,n,mode="always",retry=false] of [
    [1,3],[6,3,"delay"],[10,1],[12,1],[15,1],[17,1],[17,1,"none"],[20,1],[22,2],[32,1],[46,0],
    [6,3,"always",true],[1,0,"always","all"],[2,2,"none",true],[6,3,"none",true]
  ]) {
    const reduce=no!==1;
    await send("Emulation.setEmulatedMedia",{features:[
      {name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}
    ]});
    await size(1194,669);
    await load(true);
    await run(finishIsland,no,mode,retry);
    await run((ui,reduce)=>{
      const effects=finish.getAnimations({subtree:true}).filter(a=>/^result/.test(a.animationName));
      if (reduce ? effects.length : !effects.some(a=>a.animationName==="resultFlight")) throw Error("祝福の動き");
      effects.forEach(a=>{a.pause();a.currentTime=490;});
    },reduce);
    await delay(reduce?50:320);
    for(const [w,h] of [[1194,669],[1194,834],[1366,768],[1024,768],[834,1194],[768,1024],[390,844],[320,568],[667,375],[568,320]]) {
      await size(w,h);
      await run(layout,no,n);
    }
    if(no===17) {
      await size(932,430);
      await run(layout,no,n);
    }
    await size(834,1194);
    await run(()=>document.querySelector("#resultMore").click());
    for(const [w,h] of [[1194,669],[834,1194],[320,568]]) {
      await size(w,h);
      await run(()=>{
        const d=document.querySelector("#resultDetails:modal");
        const prize=document.querySelector("#prizeResult");
        if (!prize.checkVisibility() || prize.scrollWidth>prize.clientWidth+1)
          throw Error("コレクションと合計の見切れ "+innerWidth);
        if (!d || d.scrollWidth>d.clientWidth+1 || d.querySelectorAll(".aim #resultBest .levelName").length!==1 ||
            d.querySelectorAll(".scale .levelName").length!==3 || d.querySelector(".close").offsetHeight<44)
          throw Error("詳細のレベル・操作 "+innerWidth);
      });
    }
    await key("Escape");
    if(no===17) {
      await size(375,320);
      await run(()=>{
        const b=$("#repeatIsland");
        b.scrollIntoView({block:"center"});
        if($("#localTitle").getBoundingClientRect().top<finish.getBoundingClientRect().top ||
          b.getBoundingClientRect().bottom>finish.getBoundingClientRect().bottom) throw Error("再挑戦欄のスクロール");
      });
      await tap("#repeatIsland");
      await run(()=>{if(finish.open || round.finished || round.count!==0) throw Error("完成絵から再挑戦");});
    }
  }
  console.log("成績・島絵・進路と詳細の配置を確認");
});
