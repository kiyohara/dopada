// node tests/horizon.cjs [Chrome実行ファイル]。HORIZON_SHOTS に保存先を指定すると画面を保存。
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path");
const {checkInChrome}=require("./results.cjs");
const out=process.env.HORIZON_SHOTS && fs.mkdtempSync(path.join(process.env.HORIZON_SHOTS,"dopada-horizon-"));
if(out) console.log(out);

checkInChrome(async ({read,run,send,load,seeds,key,delay,tap})=>{
  const ids=await read("worlds.slice(0,3).flatMap((w,n)=>w.stages.map((s,i)=>id(i,n)))");
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const wait=()=>read("new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))");
  async function shot(name) {
    if(!out) return;
    await wait();
    const {data}=await send("Page.captureScreenshot",{format:"png"});
    fs.writeFileSync(path.join(out,name+".png"),Buffer.from(data,"base64"));
  }
  async function open(records) {
    seeds.splice(0,seeds.length,{name:"Test",world:0,records});
    await load(true);
    await run(async ()=>{
      const map=document.querySelector("#map");
      const before=[map.scrollHeight,map.scrollWidth,map.scrollTop];
      if(!document.querySelector("#horizon")) {
        for(const [tag,file] of [["link","css/horizon.css"],["script","js/horizon.js"]]) {
          await new Promise((resolve,reject)=>{
            const node=document.createElement(tag);
            if(tag==="link") {node.href=file;node.rel="stylesheet"}
            else node.src=file;
            node.onload=resolve;
            node.onerror=()=>reject(Error(file));
            document.head.append(node);
          });
        }
      }
      if(String(before)!==String([map.scrollHeight,map.scrollWidth,map.scrollTop])) throw Error("地図寸法");
    });
    await wait();
  }
  async function check(regions,bands) {
    await wait();
    const result=await run(()=>{
      const el=s=>document.querySelector(s),layer=el("#horizon"),map=el("#map");
      if(document.querySelectorAll("#horizon").length!==1 || getComputedStyle(layer).pointerEvents!=="none" ||
        layer.querySelector("a,button,[tabindex]") || layer.getAttribute("aria-hidden")!=="true") throw Error("装飾の操作");
      const journey=el("#journey");
      if(map.scrollWidth>map.clientWidth || Math.abs(map.scrollHeight-journey.offsetHeight-journey.offsetTop)>1) throw Error("範囲外");
      const entries=document.querySelectorAll(".island .label,#bossGate:not([hidden]),#wordGate:not([hidden])");
      for(const sign of layer.querySelectorAll(".hzGate b")) {
        const box=sign.getBoundingClientRect();
        for(const label of entries) {
          const r=label.getBoundingClientRect();
          if(r.top<box.bottom && r.bottom>box.top && r.left<box.right && r.right>box.left)
            throw Error(innerWidth+" 境界と島の重複 "+sign.textContent+" "+label.textContent);
        }
      }
      const bottom=layer.getBoundingClientRect().bottom;
      const connected=[...new Set(Array.from(document.querySelectorAll("#islands .island:not(.replayOnly)"),b=>b.style.top))];
      const rows=[...layer.querySelectorAll(".hzBand")];
      rows.forEach((row,i)=>{
        const box=row.getBoundingClientRect();
        const expected=bottom-(1-parseFloat(connected[i])/100)*journey.offsetHeight;
        if(Math.abs(box.top+box.height/2-expected)>2) throw Error("高度 "+i);
      });
      return [[...layer.querySelectorAll(".hzGate")].map(g=>+g.parentNode.dataset.hz),rows.length];
    });
    assert.deepEqual(result,[Array.from({length:regions},(_,i)=>i),bands]);
  }
  await size(1194,834);
  await open({});
  await check(1,1);
  const numbers=()=>read('[...document.querySelectorAll("#world .islandNo")].map(n=>n.textContent)');
  assert.deepEqual(await numbers(),["1"],"未解放の島番号を出さない");
  await shot("start");
  for(const [w,h] of [[390,320],[425,330],[430,320],[320,480],[568,320]]) {
    await size(w,h);
    await check(1,1);
    assert.ok(await run(()=>{
      const island=$(".island:only-child"), box=island.getBoundingClientRect();
      const flag=getComputedStyle(island,"::after");
      const top=box.top+parseFloat(flag.top);
      const bottom=top+parseFloat(flag.height)+parseFloat(flag.paddingBlockStart)+parseFloat(flag.paddingBlockEnd);
      return flag.content.includes("現在地") && box.left+parseFloat(flag.left)>=0 &&
        top>$(".hzGate b").getBoundingClientRect().bottom && bottom<$(".island .label").getBoundingClientRect().top;
    }),w+"×"+h+" 初島の現在地と世界名・島札の間隔");
  }
  await shot("start-small");
  await size(1194,834);
  await open({"extra-pair":1});
  await check(1,1);
  assert.deepEqual(await numbers(),["1","13"],"飛び地も本線と同じ番号");
  assert.ok(await read('document.querySelector("#horizon").getBoundingClientRect().top >= document.querySelector(".replayOnly").getBoundingClientRect().bottom'));
  await open(Object.fromEntries(ids.slice(0,19).map(id=>[id,3])));
  await check(3,16);
  const go=async (w,i=0)=>{
    await run((ui,w,i)=>choose(i,w),w,i);
    await wait();
  };
  for(const [w,i] of [[0,0],[0,2],[0,4],[1,0],[2,0],[2,5]]) {
    await go(w,i);
    await shot("route-"+w+"-"+i);
  }

  await go(1,0);
  await delay(200);
  await run(()=>{
    const map=document.querySelector("#map");
    window.moves=[];
    new MutationObserver(entries=>window.moves.push(...entries.map(e=>e.target.className)))
      .observe(document.querySelector("#horizon"),{attributes:true,attributeFilter:["style"],subtree:true});
    map.scrollTop-=map.clientHeight*.16;
  });
  await wait();
  const motion=await run(()=>{
    const band=document.querySelector('.hzBand[data-hz="1"]');
    const dy=s=>new DOMMatrix(getComputedStyle(band.querySelector(s)).transform).m42;
    return [dy(".hzFar svg"),dy(".hzNear"),moves.length];
  });
  assert.ok(motion[0]<-15 && motion[1]>10 && motion[2]>0 && motion[2]<=4,
    "遠景と水晶の視差 "+motion);
  await shot("depth");
  await run(()=>{
    const map=$("#map");
    map.scrollTop+=map.clientHeight*.32;
  });
  await delay(180);
  assert.ok(await read(`new DOMMatrix(getComputedStyle($('.hzBand[data-hz="1"] .hzFar svg')).transform).m42>15`),"反転時に遠景も逆へ");
  // 2回続けてイベント間隔が延びたときは移動を優先し、停止位置でだけ復帰する。
  const delayed=await run(()=>{
    const map=$("#map"), target=$('.hzBand[data-hz="1"] .hzFar svg');
    let now=performance.now()+150;
    Object.defineProperty(performance,"now",{configurable:true,value:()=>now});
    try {
      return [1,2,3,4].map(()=>{
        now+=45;
        map.scrollTop+=9;
        map.dispatchEvent(new Event("scroll"));
        return target.style.transform;
      });
    } finally { delete performance.now; }
  });
  assert.notEqual(delayed[0],delayed[1]);
  assert.equal(delayed[1],delayed[3]);
  await delay(180);
  assert.notEqual(await read(`$('.hzBand[data-hz="1"] .hzFar svg').style.transform`),delayed[3]);
  await run(()=>{document.querySelector("#map").scrollTop=0});
  for(let i=0;i<30 && await read("id()")!==ids.at(-1);i++) await delay(40);
  assert.equal(await read("id()"),ids.at(-1));
  assert.ok(await read('document.querySelector(".island[aria-pressed=true] #kiiboMap")!==null'));
  await key("Enter");
  assert.ok(await read('document.querySelector("#difficulty").open'));
  await key("Escape");
  await go(0,2);
  await tap('.island[data-stage="0-1"]');
  assert.equal(await read("id()"),"0-1");

  // 各5島を足し、実際の解放判定と再構築を通す。保存データは検査用プロファイル内だけ。
  await run(()=>{
    worlds.splice(3);
    records[id(9,2)]=3;
    for(const name of ["光の回廊","深宇宙の扉"]) {
      const w=worlds.length;
      const stages=Array.from({length:5},(_,i)=>({...worlds[2].stages[0],id:"test-"+w+"-"+i,name:"星の島"+(i+1)}));
      worlds.push({name,linear:true,stages,colors:worlds[0].colors});
    }
    drawAscent([]);
    battle.placeGate();
  });
  await check(4,17);
  await run(()=>{
    for(const w of [3,4]) for(const s of worlds[w].stages) records[s.id]=1;
    drawAscent([]);
    battle.placeGate();
    // 仮の島の絵は既存の宇宙の島から借りる。入口と出題は変更しない。
    document.querySelectorAll('.island[data-stage^="test-"] .isleArt').forEach((node,i)=>{
      node.dataset.isle=id(i,2);
    });
    window.syncAltitude(selectCentralIsland);
  });
  await check(5,26);
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[844,390],[425,330],[390,320],[412,320],[429,320],[430,320],[568,320]]) {
    await size(width,height);
    await check(5,26);
    for(const [w,i] of [[3,0],[4,0],[4,4]]) {
      await go(w,i);
      await shot(width+"-"+w+"-"+i);
    }
  }
  // 各世界の配色は島と共通。地上・飛び地に衛星を足さない。
  assert.ok(await read(`$$(".hzMoon").length>0 && !$('.hzBand[data-hz="0"] .hzMoon') &&
    $$(".hzBand").every(band=>getComputedStyle(band).getPropertyValue("--dawn")===
      getComputedStyle($('.island[data-zone="'+band.dataset.hz+'"]')).getPropertyValue("--dawn"))`));
  // 30島を高速往復。慣性移動中は装飾を書き換えない。
  await size(1194,834);
  await wait();
  const peak=await run(async ()=>{
    const map=document.querySelector("#map"), max=map.scrollHeight-map.clientHeight;
    const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    let peak=0;
    for(const ratio of [0,.1,.6,.9,1,.88,.32,.77,.25,0]) {
      moves.length=0;
      map.scrollTop=Math.round(ratio*max);
      await tick();
      peak=Math.max(peak,moves.length);
    }
    return peak;
  });
  assert.equal(peak,0,"描画更新数");
  await delay(320);
  await read("moves.length=0");
  await wait();
  assert.equal(await read("moves.length"),0,"停止後の更新");
  console.log("30島往復時の最大更新面数",peak);
  const quality=value=>run((ui,value)=>{
    const q=document.querySelector("#quality");
    q.value=value;
    q.dispatchEvent(new Event("change"));
  },value);
  const reduce=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
  for(const mode of ["light","reduce"]) {
    if(mode==="light") await quality("0");
    else { await quality("1"); await reduce("reduce"); }
    await go(4,0);
    assert.ok(await read('document.querySelector("#horizon").classList.contains("hzStill")'));
    await run(()=>{moves.length=0;document.querySelector("#map").scrollTop+=45});
    await wait();
    assert.equal(await read("moves.length"),0);
    await delay(150);
    assert.equal(await read('moves.length'),0);
    assert.ok(await read('$$(".hzFar > *, .hzNear").every(n=>!n.style.transform)'));
    await shot(mode);
  }
  await reduce("no-preference");
  await wait();
  await run(()=>{
    moves.length=0;
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    document.querySelector("#map").scrollTop+=30;
  });
  await wait();
  assert.equal(await read("moves.length"),0);
  await run(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await wait();
  assert.ok(await read("moves.length>0 && moves.length<=4"),"復帰時は表示範囲だけ合わせる");
  await read("moves.length=0");
  await delay(200);
  assert.equal(await read("moves.length"),0,"復帰後の静止");
  await run(()=>{
    for(const id of Object.keys(records)) delete records[id];
    drawAscent([]);
    battle.placeGate();
    choose(0,0,false);
  });
  await check(1,1);
  console.log("地図・世界境界・飛び地・操作・視差・停止を確認",motion);
},false);
