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
  if(!ui.text("#resultBest").includes("自己最高★3") ||
     el("#earned").ariaLabel!=="今回のスター "+score+"個") throw Error("今回と最高");
  if(mode>1 && ui.text("#resultMode")!==((mode===3?"MASTER":"HARD")+(score===mode?"CLEAR":"挑戦・"+(score===2?"ハード":"ノーマル")+"クリア")))
    throw Error("今回の難易度と達成判定");
  const badge=el("#resultMode");
  if(badge.scrollWidth>badge.clientWidth+1 || badge.getBoundingClientRect().height>2*parseFloat(getComputedStyle(badge).lineHeight)+1)
    throw Error("挑戦とクリアの表示幅 "+innerWidth+" "+badge.innerText);
  if(el("#summary strong").innerText!=="はじまりの島を"+(score===mode?"クリア":"完走"))
    throw Error("今回の達成と左見出しの不一致");
  if(mode===1 && (ui.text("#earned")!=="★" || !ui.text(".celebrateAccuracy").includes("100%") ||
      ui.text("#resultMode")!=="NORMALCLEAR")) throw Error("ノーマル満点と獲得★の区別");
  if(!el("#again").hidden) throw Error("取得済みの★を次の目標にしない");
  ui.click("#resultMore");
  const goal=el("#goal");
  const message=score===3 ? "マスターの条件を達成！" : "自己最高のマスターはそのままです。"+(expected?"　今回の課題　"+expected:"");
  if(goal.innerText!==message || !goal.checkVisibility() || !el(".ladder").innerText.includes("NORMAL など、どの難易度でも完走で獲得"))
    throw Error("未達条件 "+miss+" "+elapsed+" "+goal.innerText);
  goal.scrollIntoView({block:"nearest"});
  const r=goal.getBoundingClientRect();
  if(r.top<0 || r.bottom>innerHeight+1 || r.left<0 || r.right>innerWidth+1 || goal.scrollWidth>goal.clientWidth+1)
    throw Error("見切れ "+goal.outerHTML);
  ui.click("#resultDetails .close");
  ui.click("#repeatIsland");
  ui.focus("#modes button:nth-child("+mode+")");
  ui.click("#difficulty .close");
}

checkInChrome(async({send,load,run,seeds})=>{
  seeds.splice(0,seeds.length,{name:"Test0",world:0,records:{"0-0":3}});
  for(const [width,height] of [[1194,834],[834,1194],[360,640],[740,390],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(attempt,3,48000,"ミスをあと1回減らす（2回以内）");
    await run(attempt,2,48001,"合計であと0.01秒短く");
    await run(attempt,3,48001,"まずミスをあと1回減らす（2回以内）");
    await run(attempt,2,48000,"");
    await run(attempt,0,24000,"",1,1);
    await run(attempt,10,24000,"ヒント前の一発正解をあと1打（目標15打）",2,1);
    await run(attempt,9,24000,"",2,2);
    await run(attempt,0,24000,"",2,2);
    await run(attempt,10,24000,"一発正解をあと1打（目標15打）",3,1);
  }
  seeds[0].records={};
  await load(true);
  await run(ui=>{
    ui.play("#start","0-0",1);
    if(!ui.text("#routeNote").includes("順番は自由") || document.querySelectorAll("#routes button").length!==3)
      throw Error("最初の分岐");
  });
  seeds[0].records=Object.fromEntries([0,1,2,3,4].map(i=>["0-"+i,1]));
  await load(true);
  await run(ui=>{
    ui.play("#start","1-0",1);
    if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
    ui.focus("#routes button");
    const labels=Array.from(document.querySelectorAll("#routes .routeKeys"),node=>node.innerText.replace(/\s/g,""));
    if(labels.join()!=="中指ei,薬指wo,小指qp" || !ui.text("#routeNote").includes("星の観測所"))
      throw Error("上段の分岐では新しいキーだけを案内");
  });
  console.log("マスターの今回の条件・過去最高・境界・分岐・縦横と狭幅 OK");
});
