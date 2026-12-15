"use strict";

// 練習用の WebGL コンテキスト・手のバッファ・計測値は使わない。
(() => {
  const panel=$("#stress"), canvas=$("#handGrid"), chart=$("#frameChart");
  const start=$("#testAll"), single=$("#testSingle"), stop=$("#stopTest");
  const status=$("#testMessage"), sidesInput=$("#testSides"), open=$("#openStress");
  const batch=$("#testBatch"), plan=$("#testPlan"), repeats=$("#testRuns"), save=$("#exportTest");
  const pairButtons=$$("[data-pairs]");
  const cases=[
    {id:"A",name:"JavaScript",gpu:false,rust:false},
    {id:"B",name:"Wasm",gpu:false,rust:true},
    {id:"C",name:"JS + GPU",gpu:true,rust:false},
    {id:"D",name:"Wasm + GPU",gpu:true,rust:true},
    {id:"E",name:"Wasm 一括転送",gpu:true,rust:true,batch:true},
    {id:"F",name:"Wasm 一括描画",gpu:true,rust:true,batch:true,instanced:true}
  ];
  const frames=30, warm=4;
  const anchors={};
  [..."ASDFGHJKL;"].forEach((k,i)=>anchors[k]=[7.8+(i-4.5)*95/98,2.1]);
  anchors.Y=[7.8+(47.5-21)/98,1.1];
  let renderer, timer, selected=cases[0], pairs=1, sides=24, generation=0, running=false;
  let packed;
  // 条件ごと・方式ごとに最後に完走した試行群を保持。練習記録には保存しない。
  const results=new Map();
  const key=()=>sides+"x"+pairs;
  const runs=item=>results.get(key())?.trials[item.id] || [];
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
  function drawFrame(item,frame,poses) {
    const mesh=item.mesh;
    const grid=Math.sqrt(poses.length), w=canvas.width/grid, h=canvas.height/grid;
    let cpu=0;
    const begin=performance.now();
    renderer.begin();
    for (let i=0;i<poses.length;i++) {
      const args=poses[i];
      const t=performance.now();
      mesh.build(...args);
      // 次の build が Wasm の出力を上書きする前に一行分を退避。コピーも CPU 時間に含む。
      if (item.batch) packed.set(mesh.points,i*mesh.points.length);
      cpu+=performance.now()-t;
      if (!item.batch) renderer.draw(mesh,"J",true,frame/30,5,15.6,9.75,(i%grid)*w,Math.floor(i/grid)*h,w,h);
    }
    if (item.batch) renderer.drawBatch(mesh,"J",frame/30,5,15.6,9.75,packed,item.instanced);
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
    $("#testInterval").textContent=values.length?mean(values).toFixed(1)+" ms 平均":"目安線 16.7 / 25 ms";
  }
  function display(item,values=runs(item).at(-1)?.values || []) {
    selected=item;
    for (const test of cases) test.button.setAttribute("aria-pressed",test===item);
    $("#testMode").textContent=item.id+"　"+item.name;
    $("#testCount").textContent=fmt(268*sides*pairs)+" 頂点";
    plot(values);
  }
  function conditions() {
    const levels=Array.from(sidesInput.options,opt=>Number(opt.value));
    const counts=pairButtons.map(b=>Number(b.dataset.pairs));
    const fixed=[[192,4],[48,16],[12,64]];
    switch (plan.value) {
      case "fixed": return fixed;
      case "four": return [...fixed,[24,64]];
      case "pairs": return counts.map(n=>[sides,n]);
      case "sides": return levels.map(n=>[n,pairs]);
      case "full": return counts.flatMap(n=>levels.map(d=>[d,n]));
      default: return [[sides,pairs]];
    }
  }
  function describe() {
    const list=conditions();
    const heavy=list.some(([d,n])=>d*n>1536);
    const label=list.length<=5?list.map(([d,n])=>d+"分割×"+n+"組").join(" → "):"全20条件";
    status.textContent=label+"　各"+repeats.value+"回 × 30フレーム"+(heavy?"　高負荷の設定を含みます。":"");
  }
  function state(busy,preparing=false) {
    running=busy;
    start.hidden=single.hidden=batch.hidden=busy;
    stop.hidden=!busy;
    $("#showHistory").hidden=busy || results.size<2;
    for (const b of [sidesInput,plan,repeats,...pairButtons,...$$("#testHistory button")]) b.disabled=busy || preparing;
    for (const item of cases) item.button.disabled=busy || preparing || !item.mesh;
    const count=cases.filter(item=>item.mesh).length;
    start.textContent=count+"方式を比較";
    start.disabled=preparing || count<2;
    batch.disabled=preparing || !cases[5].mesh;
    single.disabled=preparing || !selected.mesh;
    save.disabled=busy || !results.size;
  }
  const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
  function summarize(values,metrics) {
    return {values,fps:1000/mean(values),cpu:metrics.cpu/frames,submit:metrics.submit/frames,
      gpu:metrics.gpu.length?mean(metrics.gpu):null,slow:100*values.filter(t=>t>25).length/frames};
  }
  function median(trials) {
    const result={};
    for (const field of ["fps","cpu","submit","gpu","slow"]) {
      const sorted=trials.map(t=>t[field]).filter(v=>v!==null).sort((a,b)=>a-b);
      const mid=Math.floor(sorted.length/2);
      result[field]=!sorted.length?null:sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
    }
    return result;
  }
  function report(item) {
    const trials=runs(item), m=trials.length?median(trials):null;
    const data=[
      item.mesh?trials.length:"—",
      !item.mesh?"非対応":m?m.fps.toFixed(1):"—",m?duration(m.cpu):"—",
      item.mesh?volume(item.mesh.points.byteLength*pairs):"—",
      item.mesh?(item.batch?1:pairs)+" / "+(item.instanced?1:pairs):"—",
      m?duration(m.submit):"—",!timer?"非対応":m?.gpu!=null?duration(m.gpu):"—",
      m?Math.round(m.slow)+"%":"—"
    ];
    item.cells.forEach((el,i)=>el.textContent=data[i]);
  }
  function historyTable() {
    $("#testHistory").hidden=results.size<2;
    const body=$("#testHistory tbody");
    body.replaceChildren();
    for (const result of results.values()) {
      const row=body.insertRow(), button=document.createElement("button");
      button.textContent=result.sides+" × "+result.pairs;
      button.setAttribute("aria-pressed",result.sides===sides && result.pairs===pairs);
      button.onclick=()=>{
        panel.scrollTop=0;
        configure(result.sides,result.pairs);
      };
      row.insertCell().append(button);
      row.insertCell().textContent=fmt(result.sides*result.pairs*268);
      for (const item of cases) {
        const trials=result.trials[item.id];
        row.insertCell().textContent=trials?median(trials).fps.toFixed(1):"—";
      }
    }
  }
  function csv() {
    const rows=[["session_utc","webgl","sides","pairs","vertices","method","name","stat","trial","order","completed",
      "frames","uploads","draws","bytes","fps","cpu_ms","webgl_ms","gpu_ms","over_25ms_pct",
      ...Array.from({length:frames},(_,i)=>"interval_"+(i+1)+"_ms")]];
    for (const {sides,pairs,trials} of results.values()) {
      for (const item of cases) {
        const list=trials[item.id];
        if (!list) continue;
        const bytes=268*pairs*4*(item.gpu?8:7*sides);
        function append(m,trial,order) {
          rows.push([list[0].date,list[0].webgl,sides,pairs,268*sides*pairs,item.id,item.name,
            trial?"run":"median",trial,order,list.length,frames,item.batch?1:pairs,item.instanced?1:pairs,bytes,
            m.fps,m.cpu,m.submit,m.gpu,m.slow,...(m.values || Array(frames))]);
        }
        list.forEach((m,i)=>append(m,i+1,m.order));
        append(median(list),"","");
      }
    }
    // セルは固定の方式名と数値・ISO日時のみ。Excel 用に UTF-8 BOM を付ける。
    const blob=new Blob(["\uFEFF",rows.map(row=>row.join(",")).join("\r\n")+"\r\n"],{type:"text/csv;charset=utf-8"});
    const link=document.createElement("a");
    link.href=URL.createObjectURL(blob);
    link.download="dopada-"+new Date().toISOString().replace(/[:.]/g,"-")+".csv";
    panel.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }
  function preview(item) {
    display(item);
    if (pairs*sides>1536) {
      renderer.begin();
      $("#testMode").textContent=item.id+"　"+item.name+"　実行時に描画";
      return;
    }
    drawFrame(item,11,Array.from({length:pairs},(_,i)=>inputs(11,i)));
  }
  for (const item of cases) {
    const row=$("#testTable tbody").insertRow();
    item.button=document.createElement("button");
    item.button.innerHTML="<b>"+item.id+"</b>"+item.name;
    item.button.onclick=()=>preview(item);
    row.insertCell().append(item.button);
    item.cells=Array.from({length:8},()=>row.insertCell());
    item.mesh=null;
  }
  function fail(error) {
    console.warn("負荷テストを休止",error);
    generation++;
    for (const item of cases) item.mesh=null;
    historyTable();
    state(false);
    status.textContent="描画を休止しました。閉じてからもう一度開いてください。";
  }
  async function prepare(d,n,token) {
    // 準備中に中止された場合、表示中の条件とバッファの組み合わせを崩さない。
    const meshes={};
    // 同じ条件内ではD・E・Fを順に実行。同一の Wasm インスタンスを共有する。
    for (const test of cases) {
      let mesh=test.mesh;
      if (test.batch) {
        mesh=meshes.D && renderer.enableBatch()?meshes.D:null;
      } else if (mesh?.sides!==d && (!test.gpu || renderer.gpu)) {
        mesh=null;
        if (test.rust) {
          try { mesh=await createWasmHands(d,test.gpu); }
          catch(error) { console.warn("Wasm を利用できません",error); }
        } else mesh=createJsHands(d,test.gpu);
        if (token!==generation) return;
      }
      meshes[test.id]=mesh;
    }
    sides=d;
    pairs=n;
    sidesInput.value=String(d);
    for (const b of pairButtons) b.setAttribute("aria-pressed",Number(b.dataset.pairs)===pairs);
    for (const test of cases) {
      test.mesh=meshes[test.id];
      report(test);
    }
    if (meshes.E && packed?.length!==meshes.E.points.length*pairs) packed=new Float32Array(meshes.E.points.length*pairs);
  }
  async function configure(d=Number(sidesInput.value),n=pairs) {
    const token=++generation;
    status.textContent="準備中…";
    $("#testProgress i").style.width="0";
    state(false,true);
    try {
      if (!renderer) renderer=createHandRenderer(canvas);
      if (!renderer || renderer.gl.isContextLost()) {
        status.textContent="WebGL が利用できません。計測ラボでCPUの比較ができます。";
        return;
      }
      timer=renderer.gl2?.getExtension("EXT_disjoint_timer_query_webgl2");
      await prepare(d,n,token);
      if (token!==generation) return;
      preview(selected.mesh?selected:cases[0]);
      describe();
      historyTable();
      state(false);
    } catch(error) { if (token===generation) fail(error); }
  }

  // GPU の未完了フレームは最大2つ。計測の最後まで完了を非同期で待ち、
  // WebGL 呼び出しが戻っただけの時点を描画完了として数えない。
  async function measure(item,token,progress,total,label) {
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
    const values=[];
    display(item,values);
    status.textContent=label+"　ウォームアップ中…";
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
          values.push(now-last);
          if (frame%5===0) {
            status.textContent=label+"　"+frame+" / "+frames+" フレーム";
            $("#testProgress i").style.width=100*(progress+frame/frames)/total+"%";
            plot(values);
          }
        }
        last=now;
        if (frame===frames) break;
        const poses=Array.from({length:pairs},(_,i)=>inputs(frame,i));
        const query=timer && frame>=0 ? gl.createQuery() : null;
        if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
        let sample;
        try { sample=drawFrame(item,frame,poses); }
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
      return summarize(values,metrics);
    } finally {
      for (const fence of queue) gl.deleteSync(fence);
      for (const query of queries) gl.deleteQuery(query);
    }
  }
  async function run(list) {
    const token=++generation, date=new Date().toISOString(), webgl=renderer.gl2?2:1;
    const configs=conditions(), count=Number(repeats.value), total=configs.length*count*list.length;
    let progress=0;
    state(true);
    $("#testProgress i").style.width="0";
    try {
      for (const [i,[d,n]] of configs.entries()) {
        await prepare(d,n,token);
        if (token!==generation) return;
        const result=results.get(key()) || {sides,pairs,trials:{}};
        for (let round=0;round<count;round++) {
          // 先頭になる方式をずらして、計測順による偏りを抑える。
          for (let j=0;j<list.length;j++) {
            const item=list[(round+j)%list.length];
            if (!item.mesh) throw Error("計測方式を初期化できません");
            const label="条件 "+(i+1)+" / "+configs.length+"　"+d+"分割 × "+n+"組　"+(round+1)+" / "+count+"回目　"+item.id+" "+item.name;
            const sample=await measure(item,token,progress,total,label);
            if (token!==generation) return;
            if (!sample) return cancel();
            // 中止時に前回値を失わず、新しい試行が完走した時点で置き換える。
            if (!round) result.trials[item.id]=[];
            result.trials[item.id].push({...sample,date,webgl,order:++progress});
            results.set(key(),result);
            report(item);
          }
        }
      }
      status.textContent="計測完了　"+configs.length+"条件 × "+list.length+"方式 × "+count+"回　"+(count>1?"中央値":"平均値")+"を表示中。時間の単位は ms。";
      historyTable();
      state(false);
    } catch(error) { if (token===generation) fail(error); }
  }
  function cancel() {
    if (!running) return;
    generation++;
    historyTable();
    state(false);
    display(selected);
    status.textContent="計測を中止しました。完了した回の結果は残しています。";
  }
  open.onclick=()=>{
    panel.showModal();
    configure();
  };
  panel.onclose=()=>{
    cancel();
    generation++;
    for (const item of cases) item.mesh=null;
    packed=null;
  };
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) cancel(); });
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();
    cancel();
    renderer=null;
    if (panel.open) fail(Error("context lost"));
  });
  canvas.addEventListener("webglcontextrestored",()=>{ if (panel.open) configure(); });
  sidesInput.onchange=()=>configure();
  for (const b of pairButtons) b.onclick=()=>configure(sides,Number(b.dataset.pairs));
  plan.onchange=repeats.onchange=describe;
  single.onclick=()=>run([selected]);
  batch.onclick=()=>run(cases.slice(3));
  start.onclick=()=>run(cases.filter(item=>item.mesh));
  stop.onclick=cancel;
  save.onclick=csv;
  $("#showHistory").onclick=()=>$("#testHistory").scrollIntoView({block:"start"});
})();
