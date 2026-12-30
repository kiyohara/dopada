// node tests/input-cost.cjs [Chrome実行ファイル]。COST_ENTRY で比較元の index.html を指定可能。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

// 使い捨てのページでのみ、同じ問題・打数・コンボでODの強度と打鍵間隔を独立に変える。
async function measure(ui,level,interval) {
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const quality=document.querySelector("#quality");
  quality.value="1";
  quality.dispatchEvent(new Event("change"));
  ui.click("#lab");
  ui.click("#arenaBoss");
  ui.click("[data-battle=keys]");
  let seed=42;
  const random=Math.random;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  try { ui.click("#bossModes button"); } finally { Math.random=random; }
  const r=round, log=r.log;
  if(r.sequence.length!==200 || r.stars!==60 || r.hint!=="always") throw Error("ボス戦の前提");
  if(level) {
    const step=r.plan[level-1];
    r.plan=[{...step,at:0,span:step.full?step.span:40}];
    updateMeter();
  }
  const sync=[],frames=[],gaps=[],light=[],hands=[],events=[];
  const draw=renderMotion, cue=window.dopadaLight;
  let measuring=false, last, frame, prior;
  renderMotion=(...args)=>{
    const t=performance.now();
    draw(...args);
    if(measuring) hands.push(performance.now()-t);
  };
  window.dopadaLight=(type,data)=>{
    const t=performance.now();
    cue(type,data);
    if(measuring) light.push(performance.now()-t);
    if(type==="hit" || type==="finish") events.push([type,data.count]);
  };
  function tick(t) {
    if(measuring && prior!==undefined) frames.push(t-prior);
    if(measuring) prior=t;
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  await wait(250);
  const n=level?32:200;
  let due=performance.now();
  for(let i=0;i<n;i++) {
    if(i) await wait(Math.max(0,due-performance.now()));
    const k=r.sequence[i];
    measuring=i>=8;
    const start=performance.now();
    ui.press(k.toLowerCase());
    const end=performance.now();
    if(measuring) {
      sync.push(end-start);
      gaps.push(start-last);
    }
    last=start;
    due=Math.max(due+interval,end);
    if(r.count!==i+1 || r.mistakes || events.length!==i+1 || events[i][1]!==i+1 ||
       events[i][0] !== (i===199?"finish":"hit") || (level && r.od.level!==level))
      throw Error("正解の欠落・重複・演出ずれ "+(i+1));
  }
  await wait(interval);
  cancelAnimationFrame(frame);
  if(!frames.length || !level && (!r.finished || log.length!==200)) throw Error("フレームまたは完走記録");
  return {sync,frames,gaps,hands,light,keys:r.sequence.join("")};
}

function stats(values) {
  const a=values.slice().sort((x,y)=>x-y);
  const n=a.length;
  return [n, (a[(n-1)>>1]+a[n>>1])/2, a[Math.ceil(n*.95)-1]].map(v=>+v.toFixed(2));
}
checkInChrome(async({seeds,send,load,run})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:0,records:records(20)});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(1194,834);
  let deck;
  const cases=[[1,400],[20,400],[20,80],[1,80]];
  if(process.env.COST_REVERSE) cases.reverse();
  for(const [level,interval] of [...cases,[0,50]]) {
    await load(true);
    const {keys,...values}=await run(measure,level,interval);
    deck??=keys;
    assert.equal(keys,deck);
    console.log(level||"通常200打",interval,"25ms超",values.frames.filter(t=>t>25).length,JSON.stringify(Object.fromEntries(
      Object.entries(values).map(([name,v])=>[name,stats(v)]))));
  }
},false,process.env.COST_ENTRY);
