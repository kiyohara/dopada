// node tests/celebrate.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

// 単体検査では接続位置だけを補う。組み込み済みならゲーム側の呼び出しも検査する。
async function prepare() {
  if(window.celebrateResult) return;
  for(const [tag,attr,src] of [["script","src","js/celebrate.js"],["link","href","css/celebrate.css"]]) {
    await new Promise((resolve,reject)=>{
      const node=document.createElement(tag);
      if(tag==="link") node.rel="stylesheet";
      node[attr]=src;
      node.onload=resolve; node.onerror=reject;
      document.head.append(node);
    });
  }
  const dialog=document.getElementById("finish"), show=dialog.showModal.bind(dialog);
  dialog.showModal=()=>{ show(); window.celebrateResult(round); };
}

function inspect(ui,level,reduced) {
  const el=s=>document.querySelector(s), box=s=>el(s).getBoundingClientRect();
  const check=(ok,label)=>{ if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+label); };
  const finish=el("#finish");
  check(finish.matches(".celebrating:modal:not(.cutin)"),"通常の結果");
  check(el("#rank #kiiboWin").dataset.level===String(level),"現在の姿");
  const animations=()=>finish.getAnimations({subtree:true}).filter(a=>/^result/.test(a.animationName));
  const runs=animations();
  check(reduced ? !runs.length : runs.filter(a=>a.animationName==="resultFlight").length===1 &&
    runs.some(a=>a.animationName==="resultScatter"),"飛行と紙吹雪");
  if(!reduced) {
    const chips=finish.querySelectorAll(".celebrateOrbit i");
    check(new Set(Array.from(chips,node=>getComputedStyle(node).color)).size>=3,"紙吹雪の配色");
  }
  const focus=document.activeElement, before=JSON.stringify(ui.data());
  window.celebrateResult(round);
  check(document.activeElement===focus && before===JSON.stringify(ui.data()),"通知で選択・記録が変化");
  check(document.querySelectorAll(".celebrateOrbit").length===1 &&
    document.querySelectorAll(".celebrateAccuracy").length===1 &&
    runs.length===animations().length && runs.every(a=>animations().includes(a)),"二重再生");
  check(!el("#prizeResult").innerText.includes("あと★") && el("#prizeResult").innerText.includes("合計"),"目標の分離");
  for(const a of runs) {
    a.pause();
    a.currentTime=a.effect.getTiming().delay+a.effect.getTiming().duration*.31;
  }
  const model=box("#kiiboWin");
  check(model.width>=70 && model.top>=0 && model.left>=0 && model.right<=innerWidth,"相棒の大きさ");
  for(const s of ["#resultTitle","#earned","#resultBest","#driveSummary",".celebrateAccuracy","#record","#prizeResult","#again","#return"]) {
    const r=box(s);
    check(r.width && r.height && r.left>=0 && r.right<=innerWidth+1 &&
      r.top>=-1 && r.bottom<=innerHeight+1,"表示範囲 "+s);
    check(r.left>=model.right-1 || r.top>=model.bottom-1,"相棒と重複 "+s+" Lv."+level);
  }
  for(const button of finish.querySelectorAll("#resultPanel button")) {
    const r=button.getBoundingClientRect();
    if(!r.width) continue;
    check(r.height>=43.9 && button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      "操作できない "+button.textContent);
  }
  check(finish.scrollWidth<=finish.clientWidth+1,"横はみ出し");
}

checkInChrome(async({run,load,send,delay,key,tap,seeds})=>{
  seeds.splice(0,seeds.length,...[{},{"0-0":3,"0-1":2},records(16),records(1)].map(
    (records,i)=>({name:"Test"+i,growth:{v:1,floor:{}},world:i===2?2:0,records})));
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const reduce=on=>send("Emulation.setEmulatedMedia",{features:[
    {name:"prefers-reduced-motion",value:on?"reduce":"no-preference"}
  ]});
  await size(1194,834);
  await reduce(false);
  await load(true);
  await run(prepare);
  await run(ui=>{
    ui.play("#start","0-0",1);
    ui.focus("#routes button");
    if(ui.text(".celebrateAccuracy")!=="正確さ96%" || !ui.text("#driveSummary").includes("23COMBO"))
      throw Error("誤打と最高コンボ");
  });
  await run(inspect,1,false);
  await delay(300);
  await tap("#prizeResult");
  await run(ui=>ui.click("#collection .close"));
  await run(inspect,1,false);
  await tap("#again");
  await delay(70);
  assert.ok(await run(()=>document.querySelector("#difficulty:modal")!==null &&
    !document.querySelector(".celebrateOrbit,#finish.celebrating")),"再挑戦後の残留");
  await run(ui=>{
    ui.click("#difficulty .close");
    ui.player(1);
    ui.play("#start","0-2",1);
    ui.focus("#unlockCutin");
    if(document.querySelector("#finish").getAnimations({subtree:true}).some(a=>/^result/.test(a.animationName)))
      throw Error("カットイン中に先行再生");
  });
  await delay(450);
  await key("Enter");
  await run(inspect,2,false);
  await delay(450);
  await key("Escape");
  await size(834,1194);
  await run(ui=>{
    ui.player(2);
    ui.click("#start");
    ui.click("#modes button:nth-child(3)");
    const total=Number(document.querySelector("#progress").ariaValueMax);
    for(let i=0;i<total;i++) ui.press(ui.nextKey());
    if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
    if(!document.querySelector("#romajiGallery:not([hidden]) figure") ||
      !ui.text(".celebrateAccuracy").includes("100%") ||
      !document.querySelector("#prizeResult").innerText.includes("星環のマンタ")) throw Error("ことばと新規解放");
  });
  for(const dims of [[834,1194],[1194,834],[390,844],[320,640],[667,375],[812,475],[1024,550],[560,720],[768,1024]]) {
    await size(...dims);
    await run(inspect,3,false);
  }
  await delay(450);
  await key("Escape");
  await reduce(true);
  await size(390,844);
  await run(ui=>{
    ui.player(3);
    ui.play("#start","0-0",1);
    ui.focus("#again");
    if(!ui.text("#earned").includes("★☆☆") || !ui.text("#resultBest").includes("★3") ||
      ui.text("#rank").includes("更新")) throw Error("過去の記録と混同");
  });
  await run(inspect,1,true);
  await delay(450);
  await key("Escape");
  await delay(70);
  assert.ok(await run(()=>!document.querySelector("#finish[open],.celebrateOrbit,.celebrateAccuracy")),"閉じた後の残留");
  console.log("今回の成績・3形態・解放・連続通知・再挑戦・完成絵・縦横狭幅・低減 OK");
});
