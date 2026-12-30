// 診断を選んだページだけで動作する。キー、問題、プレイヤー、録画には触れない。
(() => {
  "use strict";
  if (new URLSearchParams(location.search).get("perf") !== "1") return;

  const names = {dragon:"飛龍", whale:"クジラ", manta:"マンタ", lion:"獅子"};
  const sources = {glb:"原版", fallback:"代替", model:"立体"};
  let run = null, raf = null, lastTick, lastDraw, lastFire, waiting;
  const inputs = [];

  // 順序を残さず 0.1 ms ごとに集約。閾値の判定だけは丸める前に行う。
  const metric = () => ({bins:new Map(), count:0, slow:0});
  function sample(m, ms) {
    if (!Number.isFinite(ms) || ms < 0) return;
    const bin = Math.min(100001,Math.round(ms*10));
    m.bins.set(bin,(m.bins.get(bin) || 0)+1);
    m.count++;
    // 133.4 − 100 のような差分の丸め誤差で境界を超えないようにする。
    if (Math.round(ms*1e6) > 33400000) m.slow++;
  }
  function percentile(m) {
    if (!m.count) return "未計測";
    let left = Math.ceil(.95*m.count);
    for (const [bin,n] of [...m.bins].sort((a,b)=>a[0]-b[0])) {
      left -= n;
      if (left<=0) return bin>100000 ? "10 秒超" : (bin/10).toFixed(1)+" ms";
    }
  }
  const rate = m => m.count ? (m.slow*100/m.count).toFixed(1)+"%" : "—";
  const active = () => raf !== null && !document.hidden;

  // 空の背景や軽量表示でも、手とお題を含むページ全体の更新機会を独立に測る。
  function tick(now) {
    if (!active()) return pause();
    if (lastTick != null && now>lastTick) sample(run.page,now-lastTick);
    lastTick = now;
    if (inputs.length) {
      const end = performance.now();
      for (const start of inputs) sample(run.keys,end-start);
      inputs.length = 0;
    }
    raf = requestAnimationFrame(tick);
  }
  function input() {
    if (active()) inputs.push(performance.now());
  }
  function request(kind,rank) {
    if (!active() || !Object.hasOwn(names,kind) || !Number.isInteger(rank) || rank<1 || rank>(kind==="lion"?4:3)) return;
    const row = {kind,rank};
    run.entries.push(row);
    waiting = {row,at:performance.now()};
  }
  function frame({now,kind,rank,source,fire,quality,still}) {
    if (!active()) return;
    if (!Object.hasOwn(sources,source)) {
      lastDraw = lastFire = null;
      return;
    }
    run[source]++;
    if (Number.isFinite(quality)) run.quality.add(quality);
    if (fire) run.flames++;
    // now は描画開始時の時刻で、同じフレーム内の交代要求より前の場合がある。
    if (waiting && waiting.row.kind===kind && waiting.row.rank===rank) {
      waiting.row.delay = performance.now()-waiting.at;
      waiting.row.source = source;
      waiting = null;
    }
    // 静止画は枚数と初描画だけを数え、打鍵や回転を待つ時間を含めない。
    if (still || !Number.isFinite(now)) {
      lastDraw = lastFire = null;
      return;
    }
    if (lastDraw != null && now>lastDraw) {
      sample(run.draw,now-lastDraw);
      if (lastFire && fire) sample(run.fire,now-lastDraw);
    }
    lastDraw = now;
    lastFire = fire;
  }
  function pause() {
    if (raf!==null) cancelAnimationFrame(raf);
    raf = lastTick = lastDraw = lastFire = waiting = null;
    inputs.length = 0;
  }
  function resume() {
    if (run && !run.done && raf===null && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function start(replay,continued) {
    pause();
    document.querySelectorAll(".skyReport").forEach(el=>{
      if (!replay || el.classList.contains("skyReplay")) el.remove();
    });
    run = {replay,continued,page:metric(),draw:metric(),keys:metric(),fire:metric(),
      entries:[],glb:0,model:0,fallback:0,flames:0,quality:new Set()};
    resume();
  }
  function finish() {
    if (!run || run.done) return;
    pause();
    run.done = true;
    if (!run.replay) {
      const result = run;
      run = null;
      queueMicrotask(()=>report(result));
    }
  }
  function stop() {
    pause();
    const result = run;
    run = null;
    // 再生終了後、元の結果・挑戦メニュー・共有再生画面の復帰を待つ。
    if (result?.replay) queueMicrotask(()=>report(result));
  }

  function report(r) {
    const host = document.querySelector(r.replay ?
      "#bossResult[open], #bossMenu[open], #replayViewer[open]" :
      "#finish[open] #resultPanel, body:has(#islandFinish[open]) #resultPanel, #bossResult[open]");
    if (!host) return;
    const box = document.createElement("details");
    box.className = "skyReport"+(r.replay ? " skyReplay" : "");
    function add(tag,parent,text) {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    }
    const label = r.replay ? (r.done ? "再生の負荷" : "停止までの負荷") :
      (r.continued ? "再開後の負荷" : "描画の負荷");
    const summary = add("summary",box,label);
    add("b",summary,"p95　"+percentile(r.page)+(r.page.count && r.page.count<20 ? " ※" : ""));
    const table = add("table",box,"");
    const header = table.insertRow();
    for (const cell of ["区間","件数","p95","33.4 ms 超"]) add("th",header,cell);
    function values(name,m) {
      const tr = table.insertRow();
      add("th",tr,name);
      for (const value of [m.count+(m.count && m.count<20 ? " ※" : ""),percentile(m),rate(m)]) {
        add("td",tr,value);
      }
    }
    values("画面全体",r.page);
    if (!r.replay) values("打鍵反応",r.keys);
    values("仲間描画",r.draw);
    values("炎の間",r.fire);
    add("div",box,"原版 "+r.glb+" 枚　代替 "+r.fallback+" 枚　炎 "+r.flames+" 枚"+
      (r.model ? "　獅子 "+r.model+" 枚" : "")+
      (r.quality.size ? "　画質 "+[...r.quality].sort().join(" / ") : ""));
    add("strong",box,"交代の要求から初描画まで");
    if (!r.entries.length) add("div",box,"交代の通知なし");
    for (const entry of r.entries) {
      const line = add("div",box,names[entry.kind]+" Lv."+entry.rank);
      add("b",line,entry.source ? sources[entry.source]+"　"+entry.delay.toFixed(1)+" ms" : "初描画未確認");
    }
    add("small",box,"p95 は短い順に並べた95%の位置。※ は20件未満で参考値。"+
      "画面全体は手や演出を含む描画機会の間隔。"+
      (r.replay ? "再生では打鍵反応を測りません。" : "打鍵反応は入力受付から次の描画機会まで。最終打など結果・休止にまたがる分は除外。")+
      "仲間と炎は連続描画の間隔。実際の表示完了時間は測れません。");
    host.append(box);
  }
  // リプレイ中は元の結果が一時的に閉じるので、実プレイの集計を残す。
  document.addEventListener("close",({target})=>{
    if (!target.matches?.("dialog:not([open])")) return;
    const selector = document.body.classList.contains("replaying") ? ".skyReplay" : ".skyReport";
    target.querySelectorAll(selector).forEach(el=>el.remove());
  },true);
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) pause(); });
  window.skyMeter = {start, input, request, frame, pause, resume, finish, stop};
})();
