"use strict";

// 練習用の WebGL コンテキスト・手のバッファ・計測値は使わない。
(() => {
  const panel=$("#stress"), canvas=$("#handGrid"), chart=$("#frameChart");
  const start=$("#testAll"), single=$("#testSingle"), stop=$("#stopTest");
  const status=$("#testMessage"), sidesInput=$("#testSides"), open=$("#openStress");
  const cases=[
    {id:"A",name:"JavaScript",gpu:false,rust:false},
    {id:"B",name:"Wasm",gpu:false,rust:true},
    {id:"C",name:"JS + GPU",gpu:true,rust:false},
    {id:"D",name:"Wasm + GPU",gpu:true,rust:true}
  ];
  const frames=30, warm=4;
  const anchors={};
  [..."ASDFGHJKL;"].forEach((k,i)=>anchors[k]=[7.8+(i-4.5)*95/98,2.1]);
  anchors.Y=[7.8+(47.5-21)/98,1.1];
  let renderer, timer, selected=cases[0], pairs=1, sides=24, generation=0, running=false;
  const fmt=n=>n.toLocaleString("en-US");
  const duration=n=>n===0?"精度未満":n<.01?"<0.01":n.toFixed(2);
  const volume=bytes=>bytes<1048576 ? (bytes/1024).toFixed(1)+" KiB" : (bytes/1048576).toFixed(2)+" MiB";
  const nextFrame=()=>new Promise(requestAnimationFrame);

  // 各方式で全く同じ30フレームを再生する。各組を別の姿勢にし、毎回生成し直す。
  function inputs(frame,pair) {
    const phase=2*Math.PI*(frame/frames+pair*.381966);
    const reach=.5-.5*Math.cos(phase);
    return [anchors,"J","Y",reach,Math.sin(reach*Math.PI),Math.max(0,reach*5-4)];
  }
  function drawFrame(mesh,frame,poses) {
    const grid=Math.sqrt(poses.length), w=canvas.width/grid, h=canvas.height/grid;
    let cpu=0;
    const begin=performance.now();
    renderer.begin();
    for (let i=0;i<poses.length;i++) {
      const args=poses[i];
      const t=performance.now();
      mesh.build(...args);
      cpu+=performance.now()-t;
      renderer.draw(mesh,"J",true,frame/30,5,15.6,9.75,(i%grid)*w,Math.floor(i/grid)*h,w,h);
    }
    return {cpu,submit:performance.now()-begin-cpu};
  }
  function plot(values) {
    const ctx=chart.getContext("2d"), w=chart.width,h=chart.height;
    const peak=Math.max(33.34,...values)*1.06;
    const y=t=>h-t/peak*h;
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth=1.8;
    for (const t of [16.67,25]) {
      ctx.strokeStyle=t===25?"#ffc36288":"#688cba88";
      ctx.setLineDash([6,6]);
      ctx.beginPath();ctx.moveTo(0,y(t));ctx.lineTo(w,y(t));ctx.stroke();
    }
    ctx.setLineDash([]);
    values.forEach((t,i)=>{
      ctx.fillStyle=t>25?"#ffbf68":"#5af0d6";
      ctx.fillRect(i*w/frames,y(t),w/frames-4,h-y(t));
    });
    const mean=values.reduce((a,b)=>a+b,0)/values.length;
    $("#testInterval").textContent=values.length?mean.toFixed(1)+" ms 平均":"目安線 16.7 / 25 ms";
  }
  function display(item) {
    selected=item;
    for (const test of cases) test.button.setAttribute("aria-pressed",test===item);
    $("#testMode").textContent=item.id+"　"+item.name;
    $("#testCount").textContent=fmt(268*sides*pairs)+" 頂点";
    plot(item.values);
  }
  function state(busy) {
    running=busy;
    start.hidden=single.hidden=busy;
    stop.hidden=!busy;
    sidesInput.disabled=busy;
    for (const b of $$("[data-pairs]")) b.disabled=busy;
    for (const item of cases) item.button.disabled=busy || !item.mesh;
    const count=cases.filter(item=>item.mesh).length;
    start.textContent=count+"方式を比較";
    start.disabled=count<2;
    single.disabled=!selected.mesh;
  }
  function report(item,metrics) {
    const n=item.values.length;
    const sum=item.values.reduce((a,b)=>a+b,0);
    const data=[
      (1000*n/sum).toFixed(1),duration(metrics.cpu/n),
      volume(item.mesh.points.byteLength*pairs),duration(metrics.submit/n),
      !timer?"非対応":metrics.gpu.length ? duration(metrics.gpu.reduce((a,b)=>a+b,0)/metrics.gpu.length):"—",
      Math.round(100*item.values.filter(t=>t>25).length/n)+"%"
    ];
    item.cells.forEach((el,i)=>el.textContent=data[i]);
    plot(item.values);
  }
  function clearItem(item) {
    item.values=[];
    item.cells.forEach(el=>el.textContent="—");
    if (item.mesh) item.cells[2].textContent=volume(item.mesh.points.byteLength*pairs);
    else item.cells[0].textContent="非対応";
  }
  function preview(item) {
    display(item);
    if (pairs*sides>1536) {
      renderer.begin();
      $("#testMode").textContent=item.id+"　"+item.name+"　実行時に描画";
      return;
    }
    drawFrame(item.mesh,11,Array.from({length:pairs},(_,i)=>inputs(11,i)));
  }
  for (const item of cases) {
    const row=$("#testTable tbody").insertRow();
    item.button=document.createElement("button");
    item.button.innerHTML="<b>"+item.id+"</b>"+item.name;
    item.button.onclick=()=>preview(item);
    row.insertCell().append(item.button);
    item.cells=Array.from({length:6},()=>row.insertCell());
    item.values=[];
    item.mesh=null;
  }
  function fail(error) {
    console.warn("負荷テストを休止",error);
    generation++;
    for (const item of cases) item.mesh=null;
    state(false);
    status.textContent="描画を休止しました。閉じてからもう一度開いてください。";
  }
  async function configure() {
    const token=++generation;
    sides=Number(sidesInput.value);
    status.textContent="準備中…";
    $("#testProgress i").style.width="0";
    for (const item of cases) item.mesh=null;
    state(false);
    try {
      if (!renderer) renderer=createHandRenderer(canvas);
      if (!renderer || renderer.gl.isContextLost()) {
        status.textContent="WebGL が利用できません。計測ラボでCPUの比較ができます。";
        return;
      }
      timer=renderer.gl2?.getExtension("EXT_disjoint_timer_query_webgl2");
      for (const test of cases) {
        let mesh=null;
        if (!test.gpu || renderer.gpu) {
          if (test.rust) {
            try { mesh=await createWasmHands(sides,test.gpu); }
            catch(error) { console.warn("Wasm を利用できません",error); }
          } else mesh=createJsHands(sides,test.gpu);
        }
        if (token!==generation) return;
        test.mesh=mesh;
        clearItem(test);
      }
      // 設定時は最大負荷をかけず、実行ボタンを押したときだけ全組を描く。
      const item=selected.mesh?selected:cases[0];
      preview(item);
      status.textContent=pairs*sides>1536?"高負荷です。反応が遅くなる場合は中止できます。":
        "上限なしで各30フレームを描画。CPU・WebGL・GPU区間の単位は ms。";
      state(false);
    } catch(error) { fail(error); }
  }

  // GPU の未完了フレームは最大2つ。計測の最後まで完了を非同期で待ち、
  // WebGL 呼び出しが戻っただけの時点を描画完了として数えない。
  async function measure(item,token,progress,total) {
    const gl=renderer.gl, sync=renderer.gl2;
    const queue=[], queries=[];
    const metrics={cpu:0,submit:0,gpu:[]};
    const valid=()=>token===generation && panel.open && !document.hidden;
    function poll() {
      if (gl.isContextLost()) throw Error("context lost");
      while (queue.length) {
        const result=gl.clientWaitSync(queue[0],0,0);
        if (result===gl.TIMEOUT_EXPIRED) break;
        if (result===gl.WAIT_FAILED) throw Error("GPU sync failed");
        gl.deleteSync(queue.shift());
      }
      if (!queries.length) return;
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        metrics.gpu.length=0;
        while (queries.length) gl.deleteQuery(queries.shift());
      }
      while (queries.length && gl.getQueryParameter(queries[0],gl.QUERY_RESULT_AVAILABLE)) {
        const query=queries.shift();
        metrics.gpu.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(query);
      }
    }
    clearItem(item);
    display(item);
    status.textContent=item.name+"　ウォームアップ中…";
    let last;
    try {
      for (let frame=-warm;frame<=frames;frame++) {
        do {
          await nextFrame();
          if (!valid()) return;
          poll();
        } while (queue.length >= (frame===0 || frame===frames ? 1 : 2));
        const now=performance.now();
        if (frame>0) {
          item.values.push(now-last);
          if (frame%5===0) {
            status.textContent=item.name+"　"+frame+" / "+frames+" フレーム";
            $("#testProgress i").style.width=100*(progress+frame/frames)/total+"%";
            report(item,metrics);
          }
        }
        last=now;
        if (frame===frames) break;
        const poses=Array.from({length:pairs},(_,i)=>inputs(frame,i));
        const query=timer && frame>=0 ? gl.createQuery() : null;
        if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
        let sample;
        try { sample=drawFrame(item.mesh,frame,poses); }
        finally {
          if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(query); }
        }
        if (frame>=0) {
          metrics.cpu+=sample.cpu;
          metrics.submit+=sample.submit;
        }
        if (sync) queue.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0));
        gl.flush();
      }
      if (gl.getError()!==gl.NO_ERROR) throw Error("WebGL draw error");
      report(item,metrics);
    } finally {
      for (const fence of queue) gl.deleteSync(fence);
      for (const query of queries) gl.deleteQuery(query);
    }
  }
  async function run(all) {
    const token=++generation;
    const list=all?cases.filter(item=>item.mesh):[selected];
    state(true);
    for (const test of list) clearItem(test);
    $("#testProgress i").style.width="0";
    try {
      for (const [i,item] of list.entries()) {
        await measure(item,token,i,list.length);
        if (token!==generation) return;
      }
      status.textContent="計測完了　各30フレーム。時間の単位は ms。行を選ぶとグラフが切り替わります。";
      state(false);
    } catch(error) { if (token===generation) fail(error); }
  }
  function cancel() {
    if (!running) return;
    generation++;
    clearItem(selected);
    state(false);
    plot([]);
    status.textContent="計測を中止しました。完了した行の結果は残しています。";
  }
  open.onclick=()=>{
    panel.showModal();
    configure();
  };
  panel.onclose=()=>{
    cancel();
    generation++;
    for (const item of cases) item.mesh=null;
  };
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) cancel(); });
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();
    cancel();
    renderer=null;
    if (panel.open) fail(Error("context lost"));
  });
  canvas.addEventListener("webglcontextrestored",()=>{ if (panel.open) configure(); });
  sidesInput.onchange=configure;
  for (const b of $$("[data-pairs]")) b.onclick=()=>{
    pairs=Number(b.dataset.pairs);
    for (const option of $$("[data-pairs]")) option.setAttribute("aria-pressed",option===b);
    configure();
  };
  single.onclick=()=>run(false);
  start.onclick=()=>run(true);
  stop.onclick=cancel;
})();
