"use strict";

// 両手のメッシュ生成と WebGL の描画を分け、同じエンジンを練習と単体計測で使う。
const perfLab = (() => {
  const js = createJsHands();
  const jsGPU = createJsHands(24,true);
  let wasmGPU, gpuReady=false;
  const engines = () => ({js,wasm,jsGPU:gpuReady && jsGPU,wasmGPU:gpuReady && wasmGPU});
  const labels = {js:"JS",wasm:"Wasm",jsGPU:"JS + GPU",wasmGPU:"Wasm + GPU"};
  const panel = $("#perf"), stats = $("#stats"), monitor = $("#monitor");
  const result = $("#benchResult"), compare = $("#compareHands");
  let wasm, loading, engine = js, rate = 30;
  let handActive = false, skyActive = false;
  let handStart, handFrames, builds, buildTime, poses, poseTime;

  function reset() {
    handStart = performance.now();
    handFrames = builds = buildTime = poses = poseTime = 0;
    $("#handStats").textContent = !handActive ? "手は停止中" : reduced.matches ? "手は静止画" : "手を計測中…";
    $("#skyStats").textContent = reduced.matches ? "3D 静止画" : "3D 計測中…";
    $("#skyStats").hidden = !skyActive;
    stats.hidden = !monitor.checked || !(handActive || skyActive) || document.hidden || guide.open;
    $("#swapEngine").hidden = !handActive;
    $("#swapEngine").disabled = !wasm && !gpuReady;
    const key=Object.keys(engines()).find(k=>engines()[k]===engine);
    $("#swapEngine").textContent = labels[key] + (wasm || gpuReady ? " ⇄" : "");
    $("#swapRate").textContent = (rate ? rate+" fps" : "無制限")+" ⇄";
  }
  function select(next,limit) {
    engine = next;
    rate = limit;
    for (const b of $$("[data-engine]")) {
      b.disabled = !engines()[b.dataset.engine];
      b.setAttribute("aria-pressed",engines()[b.dataset.engine]===engine);
    }
    for (const b of $$("[data-rate]")) b.setAttribute("aria-pressed",Number(b.dataset.rate)===rate);
    reset();
    if (handActive && reduced.matches && !guide.open) renderMotion(...lastMotion);
  }
  function unavailable(error) {
    console.warn("Wasm を休止",error);
    wasm = wasmGPU = null;
    select(js,rate);
    $('[data-engine="wasm"]').disabled = compare.disabled = true; $("#openStress").disabled=false;
    result.textContent = "Wasm が使えないため、JavaScript で続けます。";
  }
  function prepare() {
    loading ??= Promise.all([createWasmHands(),createWasmHands(24,true)]).then(meshes=>{
      [wasm,wasmGPU]=meshes;
      compare.disabled = false;
      result.textContent = "両手 6,432 頂点";
      select(engine,rate);
    }).catch(unavailable);
  }
  $("#openLab").onclick = () => { prepareGlass(); prepare(); panel.showModal(); };
  for (const b of $$("[data-engine]")) b.onclick = () => select(engines()[b.dataset.engine],rate);
  for (const b of $$("[data-rate]")) b.onclick = () => select(engine,Number(b.dataset.rate));
  $("#swapEngine").onclick = () => {
    const list = Object.values(engines()).filter(Boolean);
    select(list[(list.indexOf(engine)+1)%list.length],rate);
  };
  $("#swapRate").onclick = () => select(engine,rate===30?60:rate===60?0:30);
  monitor.onchange = $("#labMonitor").onchange = event => {
    monitor.checked = $("#labMonitor").checked = event.target.checked;
    if (monitor.checked) prepare();
    reset();
  };
  guide.addEventListener("close",reset);
  document.addEventListener("visibilitychange",reset);
  reduced.addEventListener("change",reset);

  function build(anchors,from,to,reach,lift,press) {
    const before = monitor.checked ? performance.now() : 0;
    try {
      engine.build(anchors,from,to,reach,lift,press);
    } catch (error) {
      if (engine===js || engine===jsGPU) throw error;
      unavailable(error);
      js.build(anchors,from,to,reach,lift,press);
    }
    if (monitor.checked) {
      buildTime += performance.now()-before;
      builds++;
    }
    return engine;
  }
  const average = (sum,n) => !n ? "—" : sum===0 ? "計測限界未満" : (sum/n).toFixed(3)+" ms";
  const timing = fps => fps.toFixed(1)+" fps / "+(1000/fps).toFixed(1)+" ms";
  function handFrame() {
    if (stats.hidden) return;
    if (reduced.matches) return reset();
    const now = performance.now();
    handFrames++;
    if (now-handStart<1250) return;
    const fps = 1000*handFrames/(now-handStart);
    $("#handStats").textContent = "手 "+timing(fps)+"　計算 "+average(buildTime,builds)+" ("+builds+"回)";
    handStart=now;
    handFrames=builds=buildTime=0;
  }
  function skyFrame(fps,info,quality,width,height,particles,subject) {
    if (!stats.hidden) {
      $("#skyStats").textContent = "背景 "+timing(fps)+"　"+subject+" "+average(poseTime,poses)+"　"+
        quality+" "+width+"×"+height+"　"+info.calls+" calls　"+info.triangles+" △　"+particles+" 粒";
    }
    poses=poseTime=0;
  }

  // 400-SKB073 のキー中心を縦ピッチで正規化。地図からでも同一の入力で実行できる。
  function samples() {
    const anchors = {};
    const upper = "QWERTYUIOP";
    ["ASDFGHJKL;",upper].forEach((row,n)=>{
      [...row].forEach((key,i)=>anchors[key]=[(222.5-21*n+i*95)/98,3.25-n]);
    });
    const inputs = [];
    for (const to of home+upper) {
      for (const [reach,press] of [[0,0],[.5,0],[1,1],[.75,0]]) {
        inputs.push([anchors,origin[to]||to,to,reach,Math.sin(Math.PI*reach),press]);
      }
    }
    return inputs;
  }
  function batch(mesh,inputs) {
    const before = performance.now();
    for (const args of inputs) mesh.build(...args);
    return (performance.now()-before)/inputs.length;
  }
  function median(values) {
    values.sort((a,b)=>a-b);
    const mid=values.length/2;
    return (values[mid-1]+values[mid])/2;
  }
  function plot(a,b) {
    $("#jsTime").textContent = a.toFixed(3)+" ms";
    $("#wasmTime").textContent = b.toFixed(3)+" ms";
    $("#jsBar").style.width = 100*a/Math.max(a,b)+"%";
    $("#wasmBar").style.width = 100*b/Math.max(a,b)+"%";
    const ratio = Math.max(a,b)/Math.min(a,b);
    result.textContent = ratio<1.01 ? "ほぼ同じ計算時間" :
      (a>b?"Wasm":"JavaScript")+" が "+ratio.toFixed(2)+" 倍の速さ";
  }
  // 一回が時計の精度より短い場合に備えて72姿勢を一括計測。先に測る側を毎回入れ替える。
  let run=0;
  function cancel() {
    if (!wasm || !compare.disabled) return;
    run++;
    compare.disabled=false; $("#openStress").disabled=false;
    result.textContent="計測を中断しました";
  }
  panel.addEventListener("close",cancel);
  document.addEventListener("visibilitychange",cancel);
  compare.onclick = async () => {
    const id=++run, inputs=samples(), jsTimes=[], wasmTimes=[];
    compare.disabled=true; $("#openStress").disabled=true;
    $("#jsBar").style.width=$("#wasmBar").style.width="0";
    $("#jsTime").textContent=$("#wasmTime").textContent="—";
    try {
      for (let i=-4;i<20;i++) {
        result.textContent=i<0?"ウォームアップ中…":"計測中　"+(i+1)+" / 20";
        await new Promise(requestAnimationFrame);
        if (id!==run) return;
        const first=batch(i%2?wasm:js,inputs);
        const second=batch(i%2?js:wasm,inputs);
        if (i<0) continue;
        jsTimes.push(i%2?second:first);
        wasmTimes.push(i%2?first:second);
      }
      const a=median(jsTimes), b=median(wasmTimes);
      if (a>0 && b>0) plot(a,b);
      else result.textContent="時計の精度が足りません";
      compare.textContent="もう一度";
      compare.disabled=false; $("#openStress").disabled=false;
    } catch (error) { unavailable(error); }
  };

  return {
    gameGPU(available){
      gpuReady=available;
      select(!available && engine.gpu ? js : engine,rate);
    },
    get engine(){return engine;},
    get rate(){return rate;},
    get interval(){return rate ? 1000/rate-1 : 0;},
    get measuring(){return monitor.checked;},
    hand(active){ if (handActive!==active) {handActive=active;reset();} },
    sky(active){ skyActive=active;reset(); },
    pose(ms){ poses++;poseTime+=ms; },
    build,handFrame,skyFrame
  };
})();
