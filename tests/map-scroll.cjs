// node tests/map-scroll.cjs。MAP_DIAG=1 で要因を一つずつ外す。MAP_ENTRY に比較元の index.html を指定可。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

async function sweep(ui,mode) {
  const el=s=>document.querySelector(s);
  const map=el("#map"), rail=el("#altitudeRail"), sky=el("#horizon");
  const quality=el("#quality");
  const choice=mode==="light"?"0":"1";
  if(quality.value!==choice) {
    quality.value=choice;
    quality.dispatchEvent(new Event("change"));
  }
  let frames=0;
  const frame=()=>new Promise(ok=>requestAnimationFrame(()=>{frames++;ok(performance.now())}));
  const style=document.createElement("style");
  style.textContent={
    art:"#islands .isleArt{visibility:hidden}",
    shadows:"#roads,#islands .isleArt{filter:none}",
    sky:"#horizon{display:none}",
    static:"#horizon .hzFar,#horizon .hzNear{transform:none!important}#horizon .hzBand:not(:first-of-type) svg{transform:none!important}",
  }[mode] || "";
  document.head.append(style);
  const block=e=>e.stopImmediatePropagation();
  if(mode==="events") map.addEventListener("scroll",block,true);
  const max=map.scrollHeight-map.clientHeight;
  const path=[1,0,.73,.22,1,0,1];
  const times=[],updates={sky:0,rail:0,selection:0};
  map.scrollTop=max;
  for(let i=0;i<6;i++) await frame();
  const watch=new MutationObserver(list=>{
    for(const e of list) {
      if(sky.contains(e.target)) updates.sky++;
      if(rail.contains(e.target)) updates.rail++;
      if(e.attributeName==="aria-pressed") updates.selection++;
    }
  });
  watch.observe(el("#world"),{attributes:true,subtree:true});
  let last=await frame();
  for(let n=1;n<path.length;n++) {
    for(let i=1;i<=16;i++) {
      map.scrollTop=max*(path[n-1]+(path[n]-path[n-1])*i/16);
      const now=await frame();
      times.push(now-last);
      last=now;
    }
  }
  await frame();
  watch.disconnect();
  map.removeEventListener("scroll",block,true);
  style.remove();
  return {times,frames,updates,max};
}

checkInChrome(async ({run,read,send,load,seeds,delay,key})=>{
  const ratio=Number(process.env.MAP_DPR || 1);
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:ratio,mobile:true});
  await send("Performance.enable");
  const metrics=async()=>Object.fromEntries((await send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
  const ids=await read("worlds.flatMap((w,n)=>w.stages.map((s,i)=>id(i,n)))");
  assert.equal(ids.length,30);
  seeds.splice(0,seeds.length,{name:"Test",world:0,records:Object.fromEntries(ids.map((s,i)=>[s,i%3+1]))});
  await load(true);
  await read("choose(0,0)");
  await delay(300);
  const modes=process.env.MAP_DIAG ? ["full","art","shadows","sky","static","events","light"] : ["full","light"];
  const samples=new Map(modes.map(k=>[k,[]]));
  await run(sweep,"full");
  for(let n=0;n<3;n++) {
    for(const mode of (n%2 ? [...modes].reverse() : modes)) {
      const start=await metrics();
      const sample=await run(sweep,mode);
      const finish=await metrics();
      // CDP の累計時間には開始位置の安定待ちと末尾の描画も含む。
      sample.task=(finish.TaskDuration-start.TaskDuration)*1000/sample.frames;
      sample.style=(finish.RecalcStyleDuration-start.RecalcStyleDuration)*1000/sample.frames;
      samples.get(mode).push(sample);
    }
  }
  for(const [mode,runs] of samples) {
    const all=runs.flatMap(s=>s.times).sort((a,b)=>a-b);
    const percentile=p=>all[Math.ceil(p*all.length)-1].toFixed(1);
    const median=k=>runs.map(v=>v[k]).sort((a,b)=>a-b)[1].toFixed(3);
    console.log(mode,"task/style",median("task"),median("style"),"ms p50/p95/max",percentile(.5),percentile(.95),percentile(1),
      "25ms超",all.filter(t=>t>25).length+"/"+all.length,"更新/96フレーム",runs[1].updates,"距離",runs[1].max);
  }
  if(process.env.MAP_ENTRY) return;
  for(const {updates} of samples.get("full")) {
    assert.ok(updates.sky>0 && updates.sky<=96*4,"航路と視差更新範囲");
    assert.equal(updates.selection,0,"高速移動の途中で選択を切り替えない");
  }
  for(const {updates} of samples.get("light")) assert.equal(updates.sky,0);

  await load(true);
  await read("choose(0,0)");
  const wait=async expr=>{
    for(let n=0;n<60;n++) {
      if(await read(expr)) return;
      await delay(40);
    }
    throw Error("待機超過 "+expr);
  };
  const selected='document.querySelector(".island[aria-pressed=true] #kiiboMap")?.parentNode.dataset.stage';
  const top='document.querySelector("#map").scrollTop';
  const pos=await run(()=>{
    const map=document.querySelector("#map"), r=map.getBoundingClientRect();
    return {x:r.x+r.width*.24,y:r.y,h:r.height,max:map.scrollHeight-map.clientHeight};
  });
  const {x,y,h,max}=pos;
  assert.ok(Math.abs(max/h-20)<.05,"26段を保つ");
  await wait(top+">="+(max-1));
  const ground=()=>run(()=>{
    const base=document.querySelector("#journey").getBoundingClientRect().top;
    return [".hzFar svg",".hzNear"].map(s=>document.querySelector(s).getBoundingClientRect().bottom-base);
  });
  const start=await ground();
  const wheel=deltaY=>send("Input.dispatchMouseEvent",{type:"mouseWheel",x,y:y+h/2,deltaX:0,deltaY});
  await wheel(-h*.22);
  await wait(top+"<"+(max-h*.1));
  await delay(240);
  (await ground()).forEach((v,i)=>assert.ok(Math.abs(v-start[i])<1,"灯台と地面を固定"));
  assert.equal(await read(selected),ids[0]);
  const touch=(type,f)=>send("Input.dispatchTouchEvent",{type,touchPoints:f?[{x,y:y+f*h}]:[]});
  await touch("touchStart",.12);
  for(const f of [.3,.5,.7,.85]) await touch("touchMove",f);
  await wait(top+"<"+(max-h*.6));
  await delay(270);
  assert.equal(await read(selected),ids[0],"指を置いたままでは確定しない");
  await touch("touchMove",.68);
  await delay(240);
  await touch("touchEnd");
  await wait(selected+"!==undefined && "+selected+"!=="+JSON.stringify(ids[0]));
  const rest=await read(top);
  await delay(260);
  assert.equal(await read(top),rest,"停止位置を吸い寄せない");
  await wheel(-max);
  await wait(selected+"==="+JSON.stringify(ids.at(-1)));
  assert.equal(await read('document.querySelector("#altitudeRail").ariaValueNow'),"0");
  await key("Enter");
  assert.ok(await read('document.querySelector("#difficulty").open'));
  await key("Escape");
  await wheel(max);
  await wait(selected+"==="+JSON.stringify(ids[0]));
  assert.equal(await read(top),max);
  // 異なる要素で始まった2接点のうち片方だけ離しても、残る指を追う。
  await run(()=>{
    const map=document.querySelector("#map");
    const a=new Touch({identifier:1,target:map}), b=new Touch({identifier:2,target:map.querySelector(".island")});
    const fire=(type,t,touches)=>t.target.dispatchEvent(new TouchEvent(type,{
      bubbles:true,touches,changedTouches:[t],targetTouches:touches.filter(v=>v.target===t.target)
    }));
    fire("touchstart",a,[a]);
    fire("touchstart",b,[a,b]);
    map.scrollTop=0;
    fire("touchend",b,[a]);
    window.cancelContact=()=>fire("touchcancel",a,[]);
  });
  await delay(300);
  assert.equal(await read(selected),ids[0],"2本目を離しても確定しない");
  await read("cancelContact(); delete window.cancelContact");
  await wait(selected+"==="+JSON.stringify(ids.at(-1)));

  // 反転後の静止とは別に、勢いをつけて離す。慣性の長さは環境に依存する。
  await run(()=>{
    const map=document.querySelector("#map");
    window.coast={steps:[],released:false};
    map.addEventListener("touchend",()=>{coast.released=true},{once:true,passive:true});
    map.addEventListener("scroll",()=>coast.steps.push([coast.released,map.scrollTop,id()]),{passive:true});
  });
  await touch("touchStart",.9);
  for(const f of [.78,.65,.47,.31,.12]) {
    await delay(16);
    await touch("touchMove",f);
  }
  await touch("touchEnd");
  await wait(selected+"!==undefined && "+selected+"!=="+JSON.stringify(ids.at(-1)));
  await delay(300);
  const steps=await read("coast.steps");
  assert.ok(steps.length && steps.at(-1)[1]>h*.4,"フリックで移動");
  assert.ok(steps.every(s=>s[2]===ids.at(-1)),"慣性中に選択を変更しない");
  console.log("灯台・ホイール・タッチ反転と静止・高度計・キーボ・Enterを確認。離した後のscroll",steps.filter(s=>s[0]).length);
},false,process.env.MAP_ENTRY);
