// node tests/map-scroll.cjs。MAP_DIAG=1 で要因を一つずつ外す。MAP_ENTRY に比較元の index.html を指定可。
// MAP_MATRIX=landscape / portrait は部分解放・全解放・長い航路を同じ距離と全長の両方で比較する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

async function sweep(ui,mode,near=false) {
  const el=s=>document.querySelector(s);
  const map=el("#map"), rail=el("#altitudeRail"), sky=el("#horizon");
  const quality=el("#quality");
  const choice=({light:"0",auto:"auto",high:"2"})[mode] || "1";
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
    static:"#horizon .hzFar,#horizon .hzNear{transform:none!important}#horizon .hzBand:not(:first-of-type) .hzFar > *{transform:none!important}",
  }[mode] || "";
  document.head.append(style);
  const block=e=>e.stopImmediatePropagation();
  if(mode==="events") map.addEventListener("scroll",block,true);
  const max=map.scrollHeight-map.clientHeight;
  const span=near ? rail.clientHeight*1.6 : max;
  const path=near ? [0,1,0,1,0] : [1,0,.73,.22,1,0,1];
  const steps=near ? 24 : 16;
  const times=[],updates={sky:0,rail:0,selection:0};
  map.scrollTop=span*path[0];
  if(near) await new Promise(ok=>setTimeout(ok,200));
  for(let i=0;i<6;i++) await frame();
  let changes=0,peak=0;
  const watch=new MutationObserver(list=>{
    for(const e of list) {
      if(sky.contains(e.target)) {
        updates.sky++;
        changes++;
      }
      if(rail.contains(e.target)) updates.rail++;
      if(e.attributeName==="aria-pressed") updates.selection++;
    }
  });
  watch.observe(el("#world"),{attributes:true,subtree:true});
  let last=await frame();
  for(let n=1;n<path.length;n++) {
    for(let i=1;i<=steps;i++) {
      changes=0;
      map.scrollTop=span*(path[n-1]+(path[n]-path[n-1])*i/steps);
      const now=await frame();
      peak=Math.max(peak,changes);
      times.push(now-last);
      last=now;
    }
  }
  await frame();
  watch.disconnect();
  map.removeEventListener("scroll",block,true);
  style.remove();
  return {times,frames,updates,max,peak};
}

// 追加分はこのページのメモリ上だけに置き、既存の島絵を同じ密度で並べる。
function extendRoute(ui,count) {
  const art=worlds.flatMap(w=>w.stages.map(s=>s.id));
  for(let n=art.length;n<count;n+=5) {
    const stages=Array.from({length:Math.min(5,count-n)},(_,i)=>({
      ...worlds[0].stages[0],id:"test-"+(n+i),name:"星の島"+(n+i+1)
    }));
    for(const s of stages) records[s.id]=3;
    worlds.push({name:"星空",linear:true,stages,colors:worlds[0].colors});
  }
  drawAscent([]);
  battle.placeGate();
  document.querySelectorAll('[data-isle^="test-"]').forEach((node,i)=>node.dataset.isle=art[i%art.length]);
  window.syncAltitude(selectCentralIsland);
  choose(0,0,false);
  centerAscent(id());
}

checkInChrome(async ({run,read,send,load,seeds,delay,key})=>{
  const matrix=process.env.MAP_MATRIX;
  const ratio=Number(process.env.MAP_DPR || 1);
  await send("Emulation.setDeviceMetricsOverride",{...(matrix==="portrait"?{width:834,height:1194}:{width:1194,height:834}),deviceScaleFactor:ratio,mobile:true});
  await send("Performance.enable");
  const metrics=async()=>Object.fromEntries((await send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
  const ids=await read("worlds.flatMap((w,n)=>w.stages.map((s,i)=>id(i,n)))");
  assert.equal(ids.length,46);
  if(matrix) {
    for(const count of [20,29,30,33,34,35,39,40,41,45,46,60,100]) {
      const done=ids.slice(0,count<ids.length ? count-1 : ids.length);
      seeds.splice(0,seeds.length,{name:"Test",course:2,world:0,records:Object.fromEntries(done.map((s,i)=>[s,i%3+1]))});
      await load(true);
      await run(extendRoute,count);
      await delay(300);
      assert.equal(await read('$$(".island").length'),count);
      assert.equal(await read('$("#journey").classList.contains("frontier")'),count<ids.length);
      for(const mode of ["fast","auto","high","light"]) {
        const {times,updates,peak}=await run(sweep,mode,mode!=="fast");
        times.sort((a,b)=>a-b);
        const ms=q=>times[Math.ceil(times.length*q)-1].toFixed(1);
        console.log(count,mode,"p50/p95/max",ms(.5),ms(.95),ms(1),"25ms超",times.filter(t=>t>25).length,
          "背景更新 合計/最大",updates.sky,peak);
        await delay(300);
        if(process.env.MAP_ENTRY) continue;
        assert.equal(updates.selection,0);
        if(mode==="fast" || mode==="light") assert.equal(updates.sky,0);
        else assert.ok(updates.sky>0 && peak<=6,"隣接2段の視差と前の段の解除");
        assert.equal(await read("id()"),mode==="fast" ? ids[0] : await read('$$(".island").at(-1).dataset.stage'));
        assert.ok(await read('$$(".hzNear,.hzFar > *").filter(el=>el.style.transform).length<=4'));
      }
    }
    return;
  }
  seeds.splice(0,seeds.length,{name:"Test",course:2,world:0,records:Object.fromEntries(ids.map((s,i)=>[s,i%3+1]))});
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
  for(const count of [46,60,100]) {
    await load(true);
    await run(extendRoute,count);
    await delay(300);
    const {times,updates,max}=await run(sweep,"full");
    times.sort((a,b)=>a-b);
    console.log(count+"島",max+"px","p95",times[Math.ceil(times.length*.95)-1].toFixed(1),"更新",updates);
    if(process.env.MAP_ENTRY) continue;
    assert.equal(updates.sky,0);
    assert.equal(updates.selection,0);
    await run(async(ui,count)=>{
      const map=$("#map"), rail=$("#altitudeRail"), h=rail.getBoundingClientRect().height;
      const buttons=$$("#islands > .island"), max=map.scrollHeight-map.clientHeight;
      const check=(ok,msg)=>{if(!ok) throw Error(count+"島 "+msg);};
      // 横並びは3島が2段、2島が1段。島の数から計5段分を引く。
      const bands=count-5;
      check(buttons.length===count && Math.abs(max/h-(bands-1)*.8)<.01,"航路の長さ");
      check($$(".hzBand").length===bands && $$(".altitudeMark").length===bands,"背景と目盛り");
      check(getComputedStyle($("#roads")).filter==="none","全長に影がかかっている");
      check(getComputedStyle(map).backgroundColor!=="rgba(0, 0, 0, 0)","窓の下地");
      const sky=$(".orbitSky");
      check(getComputedStyle(sky,"::before").maskImage==="none" &&
        getComputedStyle(sky,"::after").opacity==="1","宇宙全体の合成");
      check(Number.parseFloat(getComputedStyle(sky).backgroundSize.split(" ")[1])<=h*6.4+1,
        "航路を延ばしても宇宙の画像は8段まで");
      for(const i of [count-1,count===46 ? 22 : Math.floor(count/2),0]) {
        const target=buttons[i], key=target.dataset.stage;
        map.scrollTop=max*(1-Number(target.dataset.band)/(bands-1));
        for(let n=0;n<50 && id()!==key;n++) await new Promise(resolve=>setTimeout(resolve,40));
        check(id()===key && target.matches('[aria-pressed="true"]') && target.querySelector("#kiiboMap"),"停止位置と選択 "+i);
        check(Math.abs(Number(rail.ariaValueNow)-map.scrollTop)<=1,"高度計 "+i);
        const r=target.getBoundingClientRect();
        check(target.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),"タップ位置 "+i);
      }
    },count);
  }
  if(process.env.MAP_ENTRY) return;
  for(const {updates} of samples.get("full")) {
    assert.equal(updates.sky,0,"高速移動中の装飾更新");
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
    const {top:y,height:h}=document.querySelector("#altitudeRail").getBoundingClientRect();
    return {x:r.x+r.width*.24,y,h,max:map.scrollHeight-map.clientHeight};
  });
  const {x,y,h,max}=pos;
  assert.ok(Math.abs(max/h-(ids.length-6)*.8)<.05,"46島を41段で表示");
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
