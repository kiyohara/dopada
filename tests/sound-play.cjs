// node tests/sound-play.cjs [Chrome実行ファイル]
// 本番の画面を操作し、消音した Chrome 内で最終出力を測る。波形は保存しない。
"use strict";
const {checkInChrome}=require("./results.cjs");

function observe(ui) {
  const check=(ok,label)=>{if(!ok) throw Error(label);};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const blocks=[], events=[], costs=[], ticks=[], timers=new Set(), live=new Set();
  let audio, peak=0, starts=0, maxLive=0, outputs=0;
  const rates=[];
  // BufferSource は独自の start を持つ。連打で明示的に切られた音源も除外する。
  for(const proto of [OscillatorNode.prototype,AudioBufferSourceNode.prototype]) {
    const {start,disconnect}=proto;
    proto.start=function(...args) {
      const result=start.apply(this,args);
      starts++;
      if(this.buffer?.sampleRate===32000) rates.push(this.playbackRate.value);
      if(this.buffer?.sampleRate===24000) blocks.push(this.buffer.length);
      live.add(this);
      maxLive=Math.max(maxLive,live.size);
      this.addEventListener("ended",()=>live.delete(this),{once:true});
      return result;
    };
    proto.disconnect=function(...args) {
      disconnect.apply(this,args);
      if(!args.length) live.delete(this);
    };
  }
  // 出力経路はそのままにして左右と低域を並列に読む。
  const connect=AudioNode.prototype.connect, probes=[];
  AudioNode.prototype.connect=function(dest,...args) {
    const result=connect.call(this,dest,...args);
    if(dest!==this.context.destination) return result;
    outputs++;
    audio=this.context;
    const split=audio.createChannelSplitter(2), low=audio.createBiquadFilter();
    low.type="lowpass";
    low.frequency.value=110;
    connect.call(this,split);
    connect.call(this,low);
    for(const [node,channel] of [[split,0],[split,1],[low,0]]) {
      const probe=audio.createAnalyser();
      probe.fftSize=16384;
      connect.call(node,probe,channel);
      probes.push({probe,buffer:new Float32Array(probe.fftSize)});
    }
    return result;
  };
  const sound=window.dopadaSound;
  const {setInterval,clearInterval}=window;
  let inCue=false, maxTimers=0;
  window.setInterval=(fn,ms,...args)=>{
    if(!inCue) return setInterval(fn,ms,...args);
    const id=setInterval(()=>{
      const t=performance.now();
      fn(...args);
      ticks.push(performance.now()-t);
    },ms);
    timers.add(id);
    maxTimers=Math.max(maxTimers,timers.size);
    return id;
  };
  window.clearInterval=id=>{timers.delete(id);clearInterval(id);};
  window.dopadaSound=(type,data)=>{
    events.push({type,...data});
    const before=performance.now();
    inCue=true;
    try { sound(type,data); } finally { inCue=false; }
    costs.push(performance.now()-before);
  };
  const event=type=>{
    const e=events.findLast(e=>e.type!=="kiibo");
    check(e?.type===type,"通知 "+type+" / "+e?.type);
    return e;
  };
  function hit(n) {
    const before=events.length;
    const previous=rates.length;
    ui.press(ui.nextKey());
    const e=events[before];
    check(e?.count===n && e.type===(n===e.total?"finish":"hit"),"打鍵 "+n);
    check(e.tone==="wood","初期の打鍵音 "+n);
    if(document.querySelector("#sound").ariaPressed==="true"){
      const step=[3,7,12,16,40,100].filter(boundary=>e.combo>=boundary).length;
      check(rates.length===previous+1 && Math.abs(rates.at(-1)-2**(step/12))<1e-6,"連続正解の音程 "+n);
    } else check(rates.length===previous,"消音中の打鍵 "+n);
    check(e.od.power===e.level && e.od.level===+document.body.dataset.od,"ODと曲の区間 "+n);
    if(e.arrival) {
      const stars={dragon:8,crown:28,whale:15,manta:26,lion:38}[e.arrival];
      check(e.type==="hit" && e.stars>=stars,"未解放・終了時の登場 "+n);
    }
    return e;
  }
  function miss() {
    const n=ui.text("#count");
    const before=starts;
    ui.press(ui.nextKey()==="v"?"z":"v");
    check(!event("miss").arrival,"誤打で登場");
    check(ui.text("#count")===n,"誤打で進行");
    if(audio) check(starts>before && rates.at(-1)===1,"誤打の基準音なし");
  }
  // 音声時計を基準に短い窓で集計。描画が一時的に遅れても欠落分を無音扱いしない。
  async function sample(seconds) {
    check(outputs===1,"出力経路数 "+outputs);
    const rate=audio.sampleRate, size=Math.round(rate/100);
    const first=Math.round(audio.currentTime*rate), deadline=performance.now()+seconds*1000+5000;
    let cursor=first, max=0, sum=0, samples=0;
    const bass=[];
    while(cursor-first<seconds*rate) {
      await wait(40);
      check(performance.now()<deadline,"音声時計が進まない "+audio.state+" "+events.at(-1)?.type);
      const end=Math.round(audio.currentTime*rate);
      for(const {probe,buffer} of probes) probe.getFloatTimeDomainData(buffer);
      const [{buffer:l},{buffer:r},{buffer:low}]=probes;
      cursor=Math.max(cursor,end-l.length);
      for(;cursor+size<=end;cursor+=size) {
        let energy=0;
        for(let i=l.length+cursor-end,j=i+size;i<j;i++) {
          max=Math.max(max,Math.abs(l[i]),Math.abs(r[i]));
          sum+=l[i]*l[i]+r[i]*r[i];
          energy+=low[i]*low[i];
        }
        samples+=size;
        bass.push([(cursor-first)/rate,Math.sqrt(energy/size)]);
      }
    }
    check(samples>0 && Number.isFinite(sum) && max<1,"不正な波形またはクリップ "+max);
    peak=Math.max(peak,max);
    return {max,rms:Math.sqrt(sum/(2*samples)),bass};
  }
  async function audible(label) {
    for(let i=0;i<6;i++) if((await sample(.2)).max>0) return;
    throw Error(label+" 無音");
  }
  async function quiet(label) {
    await sample(.2);
    const before=starts;
    const tail=await sample(.55);
    check(!tail.max && !live.size && !timers.size && starts===before,
      label+" 残音 "+tail.max+" / 音源 "+live.size+" / タイマー "+timers.size);
  }
  async function rhythm() {
    // 低い登場声と伴奏の抑制が終わってから、キックだけの周期を同じ4秒窓で測る。
    const arrival=events.findLast(e=>e.arrival)?.arrival;
    const duration=arrival && window.dopadaTideSound.clip(audio,arrival)?.duration;
    await sample(Math.max(1,(duration||0)+.25));
    const {rms,bass}=await sample(4);
    // 低域の振幅包絡を拍の周波数で検波。開始位相やマスター音量に依存しない。
    const avg=bass.reduce((s,[,v])=>s+v,0)/bass.length;
    const modulation=hz=>{
      let x=0,y=0;
      for(const [t,v] of bass) {
        x+=(v-avg)*Math.cos(2*Math.PI*t*hz);
        y+=(v-avg)*Math.sin(2*Math.PI*t*hz);
      }
      return Math.hypot(x,y)/(avg*bass.length);
    };
    check(avg>0 && rms>0,"低域の出力なし");
    // 4 Hz 成分には通常拍の倍音も含まれる。半拍ずれた位置にも山があるかを調べる。
    const bins=Array.from({length:50},()=>[]);
    for(const [t,v] of bass) bins[Math.round(t*100)%50].push(v);
    const wave=bins.map((bin,i)=>{
      const local=bin.concat(bins[(i+49)%50],bins[(i+1)%50]);
      return local.reduce((s,v)=>s+v,0)/local.length;
    });
    const top=Math.max(...wave), bottom=Math.min(...wave);
    const off=wave[(wave.indexOf(top)+25)%50];
    return {rms,low:avg,beat:modulation(2),double:modulation(4),offbeat:(off-bottom)/(top-bottom)};
  }
  function visibility(hidden) {
    if(hidden) Object.defineProperty(document,"hidden",{configurable:true,value:true});
    else delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  }
  function report() {
    const p95=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length*.95)];
    const arrivals=events.filter(e=>e.type==="hit" && e.up && e.arrival)
      .map(e=>[e.boss?"arena":"practice",e.od.level,e.arrival]);
    return {starts,maxLive,peak,outputs,maxTimers,cues:events.length,arrivals,cueP95ms:p95(costs),tickP95ms:p95(ticks)};
  }
  window.meter={check,event,events,blocks,hit,miss,quiet,audible,rhythm,visibility,report,sample};
}

async function practice(ui) {
  const {check,event,events,hit,miss,quiet,audible,rhythm,visibility,sample}=window.meter;
  event("openingLeave");
  check(events.filter(e=>e.type==="enable").length===1 &&
    events.findIndex(e=>e.type==="enable")<events.findIndex(e=>e.type==="openingLeave"),"タイトルの初回復帰");
  await sample(1);
  await audible("設定復元後の地図");
  visibility(true);
  await quiet("地図の非表示");
  visibility(false);
  await audible("地図の復帰");
  ui.click('#islands [data-stage="0-0"]');
  ui.click("#start");
  ui.click("#modes button");
  const {blocks}=window.meter;
  check(event("start").world===0,"天空の試練の選曲");
  await audible("天空の試練の冒頭");
  hit(1);
  await sample(.5);
  // 144 BPM の32分音符を複数回実際に鳴らしたか。イベント番号だけでは判定しない。
  check(blocks.filter(n=>n===1250).length>=3,"天空の伴奏が未接続");
  ui.click("#back");
  event("mapEnter");
  await audible("天空から地図へ");
  ui.click('#islands [data-stage="extra-lower"]');
  ui.click("#start");
  ui.click("#modes button");
  const {total,world}=event("start");
  check(total===24 && world===2,"星の航路の通常24打");
  check(events.findLastIndex(e=>e.type==="mapLeave")===events.findLastIndex(e=>e.type==="start")-1,"地図と練習の切り替え");
  await audible("星の航路の初打前");
  miss();
  // ODの段数や登場順が変わっても、実際に曲が切り替わった所で測る。
  let n=0;
  function reach(power) {
    while(n<total-1) {
      const e=hit(++n);
      if(e.level===power) return;
    }
    throw Error("曲の区間に未到達 "+power);
  }
  reach(3);
  const early=await rhythm();
  reach(4);
  const middle=await rhythm();
  visibility(true);
  event("pause");
  await quiet("非表示");
  visibility(false);
  const resumed=event("resume");
  check(resumed.count===n && !resumed.arrival,"再表示");
  await audible("復帰");
  reach(5);
  const late=await rhythm();
  ui.click("#sound");
  event("disable");
  hit(++n); hit(++n);
  await quiet("消音中の入力");
  ui.click("#sound");
  event("enable");
  await audible("再ON");
  while(n<total) hit(++n);
  event("finish");
  check(events.filter(e=>e.type==="kiibo" && e.voice==="win").length===1 &&
    events.at(-1).voice==="win","祝福の重複または欠落");
  await audible("通常完走");
  const retryAt=events.length;
  ui.click("#repeatIsland");
  const retry=events.slice(retryAt);
  check(!retry.some(e=>["mapEnter","mapLeave"].includes(e.type)) &&
    retry.filter(e=>e.type==="start").length===1,"再挑戦で地図音や重複開始なし");
  event("start");
  hit(1);
  await audible("再挑戦");
  ui.click("#back");
  event("mapEnter");
  await audible("中断後の地図");

  ui.click('#islands [data-stage="romaji-trio"]');
  ui.click("#start");
  ui.click("#modes button");
  check(event("start").romaji===18,"3かな開始");
  for(let n=1;n<=72;n++) {
    const e=hit(n);
    check(e.kana===(n%2===0) && e.word===(n%6===0),"3かな "+n);
    if(e.word) await audible("語完成 "+n);
  }
  check(events.filter(e=>e.type==="finish").length===2,"完走の重複");
  ui.click("#return");
  event("mapEnter");
  await audible("地図");
  return {early,middle,late};
}

async function battle(ui) {
  const {check,event,events,hit,miss,quiet,audible,visibility,report,sample}=window.meter;
  ui.click("#bossGate");
  ui.click("#bossModes button[data-mode=none]");
  check(event("start").total===200,"ボス開始");
  const acts=[];
  for(let act=0;act<5;act++) {
    let intro;
    for(let i=1;i<=40;i++) {
      const n=act*40+i, e=hit(n);
      check(e.boss && e.drive===n && e.beat===n && e.level===[0,24,64,104,144].filter(x=>x<=n).length,"通算強度 "+n);
      if(i===2) {
        await audible("通算音量・前半 "+n);
        await sample(.5);
        intro=(await sample(.8)).rms;
        miss();
        const failed=event("miss");
        check(failed.level===e.level && failed.drive===n && failed.combo===0,"誤打で強度低下");
      }
      if(i===29) {
        await audible("通算音量・後半 "+n);
        // 終盤では頂点を一周させ、倍速のまま次の周に入ることを検査。
        if (act===4) {
          await sample(8);
          const peak=await window.meter.rhythm();
          check(peak.double>.17 && peak.offbeat>.32,"終盤の倍速");
        } else await sample(1);
        acts.push({intro,late:(await sample(1)).rms});
      }
      if(n===40 || n===97 || n===145) {
        if(n===97) { visibility(true); visibility(false); }
        if(n!==97) ui.click("#back");
        event("pause");
        await quiet("中断 "+n);
        if(n===145) {
          ui.click("#bossLeave");
          ui.click("#bossGate");
          ui.click("#bossContinue");
        } else ui.click("#bossResume");
        const resumed=event("resume");
        check(resumed.count===n && resumed.level===e.level && resumed.drive===n && !resumed.up &&
          !resumed.arrival,"中断からの復帰 "+n);
        await audible("ボス再開 "+n);
      }
    }
  }
  check(events.filter(e=>e.boss && e.type==="finish").length===1,"ボス完走");
  await audible("祝奏");
  await sample(4);
  await quiet("自然終止");
  ui.click("#bossAgain");
  ui.click("#bossModes button");
  hit(1);
  await audible("ボス再挑戦");
  ui.click("#back");
  ui.click("#bossLeave");
  event("mapEnter");
  await audible("ボス離脱後の地図");
  return {acts,...report()};
}

checkInChrome(async ({send,seeds,load,run,tap,key})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  const ids=Array.from({length:10},(_,n)=>Math.floor(n/5)+"-"+n%5)
    .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
      "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");
  seeds[0].records=Object.fromEntries(ids.map(id=>[id,3]));
  await load(true,{mute:false});
  await run(observe);
  await run(ui=>{
    const {check,hit,miss,report}=window.meter;
    check(document.querySelector("#sound").ariaPressed==="false","初回消音");
    ui.click("#lab"); ui.click("[data-battle=training]"); ui.click("#bossModes button");
    hit(1);
    miss();
    check(!report().starts,"初回OFF中に発音");
  });
  await tap("#sound");
  await run(async()=>{
    const {check,audible,report}=window.meter;
    await audible("初回ON");
    check(report().starts>0,"発音の計測不可");
  });
  await load(false,{mute:false,opening:true});
  await run(observe);
  await run(()=>{
    const {check,report}=window.meter;
    check(document.querySelector("#sound").ariaPressed==="true" && !report().starts,"ON復元と操作前の消音");
  });
  await key("Enter");
  const music=await run(practice);
  console.log("通常と3かな",music);
  // 120 BPM の拍と半拍の強さを低域の平均振幅・振幅差に対する比で判定する。
  const {early,middle,late}=music;
  if(early.beat<.18 || middle.beat<.15) throw Error("キックの拍が不明瞭");
  if(!(late.double>.17 && late.offbeat>.32 && late.double>late.beat*.8))
    throw Error("後半の倍速キックが不明瞭");
  const stats=await run(battle);
  console.log("ボスと全体負荷",stats);
  if(!stats.acts.every(({intro,late})=>intro>0 && late>0) || stats.acts[4].intro<stats.acts[0].intro*1.5)
    throw Error("通算の強弱または伴奏が欠落");
  if(stats.maxTimers!==1 || !stats.maxLive || stats.maxLive>24) throw Error("伴奏の重複または音源上限超過");
});
