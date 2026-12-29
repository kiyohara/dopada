// node tests/hand-layout.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

async function checkLab(ui) {
  const button=$("#compareHands");
  async function waitFor(condition) {
    const start=performance.now();
    while(!condition()) {
      if(performance.now()-start>10000) throw Error($("#benchResult").textContent);
      await new Promise(requestAnimationFrame);
    }
  }
  ui.click("#help");
  ui.click("#guideNav button:last-child");
  ui.click("#guideDev summary");
  ui.click("#openLab");
  await waitFor(()=>!button.disabled);
  const mesh=perfLab.engine, build=mesh.build, keys=[];
  mesh.build=function(...args) {
    keys.push(args[2]);
    return build.apply(this,args);
  };
  ui.click("#compareHands");
  await waitFor(()=>!button.disabled || $("#benchResult").textContent.includes("使えない"));
  const expected=Array.from("ASDFJKL;QWERTYUIOP",k=>k.repeat(4)).join("").repeat(24);
  if(keys.join("")!==expected || !["#jsTime","#wasmTime"].every(id=>parseFloat($(id).textContent)>0))
    throw Error("72姿勢の比較 "+$("#benchResult").textContent);
}

function start(ui,island) {
  world=island===6 ? 1 : 2;
  showMap(island===17 ? 6 : 0);
  startStage(false,"always");
  if(!round || round.count || (island===17 ? round.romaji!==17 : round.pairUntil!==16))
    throw Error("練習開始 "+island);
}

async function checkGuide(ui,count,afterHit=false) {
  // 回転後、ResizeObserver と最初の描画を待つ。低減時は静止した指先で照合する。
  for(let i=0;i<3;i++) await new Promise(requestAnimationFrame);
  const k=round.sequence[count], cap=keys.get(k), view=$("#motion").viewBox.baseVal;
  if(round.count!==count || $(".key.active")!==cap || $("#target .current").textContent!==k.toLowerCase() ||
     view.width!==keyboard.clientWidth || view.height!==keyboard.clientHeight)
    throw Error("案内と鍵盤 "+count);
  if(reduced.matches) {
    const x=+$("#tip").getAttribute("cx"), y=+$("#tip").getAttribute("cy");
    if(Math.abs(x-cap.offsetLeft-cap.offsetWidth/2)>1 || y<cap.offsetTop || y>cap.offsetTop+cap.offsetHeight)
      throw Error("静止した指先 "+k);
  } else if(afterHit) {
    const surface=$("#resonance");
    if(surface.hidden || Math.abs(surface.width/surface.height-innerWidth/innerHeight)>.01)
      throw Error("回転後の打鍵光");
  }
}

checkInChrome(async({send,run,load,seeds})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:0,records:records(20)});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(1194,834);
  await load(true);
  await run(checkLab);
  console.log("計測ラボ JS・Wasm 72姿勢 OK");
  for(const reduce of [false,true]) {
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    for(const island of [6,11,17]) {
      await size(1194,834);
      await load(true);
      await run(start,island);
      await run(checkGuide,0);
      await run(ui=>{
        for(let i=0;i<3;i++) ui.press(ui.nextKey());
        ui.click("#help");
        ui.press(round.sequence[3].toLowerCase());
        if(round.count!==3 || !$("#resonance").hidden) throw Error("ヘルプ中の停止");
      });
      await size(834,1194);
      await run(()=>guide.close());
      await run(checkGuide,3);
      await run(ui=>{
        // 同じ鍵盤のまま打ち続ける間は、各キーの位置を測り直さない。
        let reads=0;
        const {get}=Object.getOwnPropertyDescriptor(HTMLElement.prototype,"offsetLeft");
        const cap=keys.get("R");
        Object.defineProperty(cap,"offsetLeft",{configurable:true,get(){ reads++; return get.call(this); }});
        for(let i=3;i<15;i++) ui.press(ui.nextKey());
        delete cap.offsetLeft;
        if(reads) throw Error("打鍵中の基準キー再計測 "+reads);
      });
      await run(checkGuide,15,true);
      if(island!==17) {
        await run(ui=>{
          if(round.phase!=="return" || round.od.full) throw Error("往復の終端");
          ui.press(ui.nextKey());
          if(!round.od.full || round.phase!=="single" || $$("#target .glyph").length!==1 ||
             !$("#message").textContent.includes("1文字") || !$("#levelUp").classList.contains("hit"))
            throw Error("16打目の切り替え");
        });
        for(const [width,height] of [[834,1194],[1194,834],[390,844]]) {
          await size(width,height);
          await run(checkGuide,16);
          await run(()=>{
            // 昇格文字の可動範囲はレーンでクリップされる。
            const lane=$("#levelLane").getBoundingClientRect();
            for(const id of ["#target .current","#finger","#message"]) {
              const r=$(id).getBoundingClientRect();
              if(!r.height || r.bottom>lane.top && r.top<lane.bottom) throw Error("昇格と重なる案内 "+id);
            }
          });
        }
      } else {
        await size(390,844);
        await run(checkGuide,15);
      }
      await run(ui=>{ ui.press(ui.nextKey()); });
      await run(checkGuide,island===17?16:17,true);
      await run(ui=>{
        const r=round;
        for(let i=r.count;i<r.sequence.length;i++) ui.press(ui.nextKey());
        if(!r.finished || r.mistakes || r.count!==r.sequence.length) throw Error("完走");
      });
      console.log(island,reduce?"低減":"通常","回転・復帰・狭幅・完走 OK");
    }
  }
});
