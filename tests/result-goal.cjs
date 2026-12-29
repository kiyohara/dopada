// node tests/result-goal.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

function attempt(ui,miss,elapsed,expected,mode=3,score=expected?2:3) {
  const el=s=>document.querySelector(s);
  const start=performance.now();
  let now=start;
  performance.now=()=>now;
  try {
    const first=el('#islands [data-stage="0-0"]');
    if(first.getAttribute("aria-pressed")!=="true") first.click();
    ui.click("#start");
    ui.click("#modes button:nth-child("+mode+")");
    for(let i=0;i<24;i++) {
      if(i<miss) ui.press("x");
      now=start+Math.round(elapsed*(i+1)/24);
      ui.press(ui.nextKey());
    }
  } finally { delete performance.now; }
  const goal=el("#record .starTip");
  if((goal?.textContent ?? "")!==expected || (goal && !goal.checkVisibility()))
    throw Error("未達条件 "+miss+" "+elapsed+" "+goal?.textContent);
  if(!ui.text("#resultBest").includes("自己ベスト★3") ||
     el("#earned").ariaLabel!=="今回の星 "+score+"個") throw Error("今回と最高");
  if(mode===1 && (!ui.text("#record").includes("ノーマルは完走で★1") ||
      ui.text("#earned")!=="★" || !ui.text(".celebrateAccuracy").includes("100%") ||
      !ui.text("#rank").includes("ノーミス完走"))) throw Error("ノーマル満点と獲得★の区別");
  if(ui.text("#again")!==(score===3 ? "もう1回" : "★"+(score+1)+"に再挑戦")) throw Error("再挑戦");
  for(const node of [goal,el("#again"),el("#return")].filter(Boolean)) {
    const r=node.getBoundingClientRect();
    if(r.top<0 || r.bottom>innerHeight+1 || r.left<0 || r.right>innerWidth+1 || node.scrollWidth>node.clientWidth+1)
      throw Error("見切れ "+node.outerHTML);
  }
  ui.click("#again");
  ui.focus("#modes button:nth-child("+(score===1 ? 2 : 3)+")");
  ui.click("#difficulty .close");
}

checkInChrome(async({send,load,run,seeds})=>{
  seeds.splice(0,seeds.length,{name:"Test0",world:0,records:{"0-0":3}});
  for(const [width,height] of [[1194,834],[834,1194],[360,640],[740,390]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(attempt,3,48000,"★3へ　ミスをあと1回減らす（2回以内）");
    await run(attempt,2,48001,"★3へ　合計であと0.01秒短く");
    await run(attempt,3,48001,"★3へ　まずミスをあと1回減らす（2回以内）");
    await run(attempt,2,48000,"");
    await run(attempt,0,24000,"★2へ　ハードでヒント前に15打を一発正解",1,1);
    await run(attempt,10,24000,"★2へ　ヒント前の一発正解をあと1打（目標15打）",2,1);
    await run(attempt,9,24000,"★3へ　マスターで正確さ90%以上・平均2秒以内",2,2);
    await run(attempt,10,24000,"★2へ　一発正解をあと1打（目標15打）",3,1);
  }
  seeds[0].records={};
  await load(true);
  await run(ui=>{
    ui.play("#start","0-0",1);
    if(!ui.text("#summary").includes("順番は自由") || document.querySelectorAll("#routes button").length!==3)
      throw Error("最初の分岐");
  });
  seeds[0].records=Object.fromEntries([0,1,2,3,4].map(i=>["0-"+i,1]));
  await load(true);
  await run(ui=>{
    ui.play("#start","1-0",1);
    if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
    ui.focus("#routes button");
    const labels=Array.from(document.querySelectorAll("#routes .routeKeys"),node=>node.innerText.replace(/\s/g,""));
    if(labels.join()!=="ei,wo,qp" || !ui.text("#summary").includes("星の観測所"))
      throw Error("上段の分岐では新しいキーだけを案内");
  });
  console.log("マスターの今回の条件・過去最高・境界・分岐・縦横と狭幅 OK");
});
