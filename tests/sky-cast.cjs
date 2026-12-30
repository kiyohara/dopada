// node tests/sky-cast.cjs [Chrome実行ファイル]
// 本編を隔離し、架空の★と時計で打鍵を再現。実物のボーンを描いたフレームだけを数える。
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");
// 実描画が重いソフトウェア環境でも各検査を独立した一時プロファイルで実行する。
const part=process.argv[3];
if (!part) {
  for (const name of ["cinema","practice","recovery","anonymous"]) {
    const child=require("node:child_process").spawnSync(process.execPath,
      [__filename,process.argv[2] || "",name],{stdio:"inherit"});
    if (child.status!==0) process.exit(child.status || 1);
  }
  return;
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-cast-"));
process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(root,true);
const file=path.join(root,"js/sky3d.js");
fs.writeFileSync(file,fs.readFileSync(file,"utf8").replace("window.skyTest={",
  "window.skyTest={ready:(kind,rank)=>!!cast?.get(kind,rank),stage:kind=>cast.get(kind,3),"));

async function exercise(ui,still,part) {
  const detail=!still;
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const sky=window.skyTest, cinema=$("#cinema"), canvas=$("#show3d");
  const logs=[],requests=[],poses=new Map();
  const entry=[];
  const frames=[],orig=THREE.SkinnedMesh.prototype.onAfterRender;
  THREE.SkinnedMesh.prototype.onAfterRender=function(renderer,...args) {
    if (renderer.domElement===canvas && !canvas.hidden && !renderer.getRenderTarget()) {
      poses.set(this.skeleton,Array.from(this.skeleton.boneMatrices).join(","));
      // 実際のカメラで頭と胴を投影。マンタは胴と尾の付け根で進行方向を測る。
      if (part==="practice" && !still && !sky.exit && sky.entry<.4 && entry.at(-1)?.t!==sky.entry) {
        const [scene,camera]=args;
        const names=sky.target==="whale"?["Rostrum","Spine"]:sky.target==="manta"?["Core","T3"]:["Skull","Thorax"];
        const [head,back]=names.map(name=>scene.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()).project(camera).x);
        if (head!=null && back!=null) entry.push({t:sky.entry,head,back});
      }
    }
    orig.call(this,renderer,...args);
  };
  window.skyMeter={start(){},resume(){},pause(){},stop(){},input(){},finish(){},...window.skyMeter,
    request(kind,rank){requests.push(kind+rank);},
    frame(info){frames.push({...info,poses:[...poses.values()]}); poses.clear();}
  };
  const latest=()=>frames.at(-1);
  const wait=async fn=>{
    for(let i=0;i<500;i++) {
      if (fn()) return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error("準備時間超過 "+$("#showLabel").textContent);
  };
  const close=async()=>{
    const done=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
    cinema.close();
    await done;
    check(!sky.pending && canvas.hidden,"鑑賞終了時の残留");
  };
  function verify(kind,rank,n=1) {
    const f=latest();
    check(f?.source==="glb" && f.kind===kind && f.rank===rank && f.poses.length===n,
      "原版 "+kind+rank+" "+[f?.source,f?.kind,f?.rank,f?.poses.length]);
    check(sky.pending===Number(!still),"予約数");
  }
  const subjects=["dragon","whale","manta"];
  const ready=()=>subjects.every(kind=>sky.ready(kind,3));
  function typeTo(n) {
    for(let i=round.count;i<n;i++) {
      answer(round.sequence[i]);
      check(round.count===i+1,"正解 "+i);
    }
  }
  if (part==="anonymous") {
    check(receivingReplay && !starCount() && !$("#viewerPlay").hidden,"匿名の入口");
    $("#viewerPlay").click();
    check(round.playback && round.stars===90,"録画の進捗");
    await wait(ready);
    await wait(()=>round.count===4);
    round.since=sky.clock;
    sky.tick(200);
    verify("dragon",3);
    $("#stopReplay").click();
    check(!round && !sky.pending && canvas.hidden && !starCount(),"匿名終了");
    return "匿名の模擬戦 OK";
  }
  await wait(ready); // 起動時、鑑賞や手動の先読みを経由せずに通す
  check(starCount()===91,"架空の進捗");
  if (part==="cinema") {
    openCollection();
    const watch=(k,r)=>k==="dragon"?(r===1?skyShow.watchDragon():skyShow.watchCrown(r)):
      k==="whale"?skyShow.watchWhale(r):skyShow.watchManta(r);
    for(const kind of subjects) for(const rank of [1,2,3]) {
      frames.length=0;
      check(watch(kind,rank),"個別鑑賞");
      await wait(()=>frames.length);
      verify(kind,rank);
      const first=latest().poses[0];
      check(canvas.width*canvas.height<=4200000 && canvas.width===Math.floor(innerWidth*Math.min(2,devicePixelRatio)),
        "鑑賞画素");
      sky.tick(470);
      check(first!==latest().poses[0],"姿勢固定 "+kind);
      sky.tick(12000);
      check(!sky.pending && Math.abs(sky.time-(kind==="whale"?10:239/30))<.00001,"再生時間 "+sky.time);
      $("#flyAgain").click();
      check(sky.time===0 && first===latest().poses[0],"巻戻し");
      await close();
    }
    $("#quality").value="0";
    $("#quality").dispatchEvent(new Event("change"));
    frames.length=0;
    check(watch("dragon",3),"軽量で個別鑑賞");
    await wait(()=>frames.length);
    verify("dragon",3);
    check(canvas.width===Math.floor(innerWidth*.7),"軽量鑑賞の解像度");
    await close();
    $("#quality").value="auto";
    $("#quality").dispatchEvent(new Event("change"));
    await wait(ready);
    frames.length=0;
    check(skyShow.watchAll(),"集合鑑賞");
    await wait(()=>frames.length);
    verify("dragon",3,3);
    check(sky.balls.length>0 && sky.particles>0,"集合の背景");
    // 2体目で失敗しても、再描画後の背景と前後2体を残す。
    sky.stage("whale").draw=()=>{
      poses.clear();
      throw Error("描画失敗");
    };
    sky.tick(90);
    verify("dragon",3,2);
    check(sky.cast==="whale" && sky.balls.length>0 && sky.particles>0,"集合中の代替");
    await close();
    $("#collection").close();
    showMap(0);
    return "個別9形態・集合 OK";
  }
  if (part==="practice") {
    for(const boss of detail?[false,true]:[false]) {
      requests.length=0;
      frames.length=0;
      if (boss) {
        $("#bossGate").click();
        $("#bossModes button[data-mode=none]").click();
      } else startStage(false,"always");
      for(const [i,n] of (boss?[8,56,104]:[2,7,12]).entries()) {
        entry.length=0;
        typeTo(n);
        if (!still && i) check(sky.exit,"退場の欠落");
        if (!still) for(let j=0;j<4 && (sky.exit || sky.entry<.22);j++) sky.tick(125);
        verify(subjects[i],3);
        if (!still) {
          const [a,b]=entry.slice(-2);
          check(a && b && (b.head-a.head)*(a.head-a.back)>0,"姿勢と進入方向 "+subjects[i]);
          // 画面幅は2。登場直後でも100msで幅の1/4以上を滑らない。
          check(Math.abs(b.head-a.head)<5*(b.t-a.t),"進入速度 "+subjects[i]);
        }
        if (i===0 && !still) {
          for(let j=0;j<5;j++) sky.tick(100);
          check(frames.some(f=>f.fire && f.kind==="dragon" && f.source==="glb"),"炎");
        }
        if (i===2) {
          typeTo(boss?144:16);
          check(sky.balls.length===6 && sky.particles,"練習の背景 "+round.count+" "+sky.balls.length+" "+sky.particles);
        }
      }
      check(!frames.some(f=>f.source==="fallback"),"代替混入");
      check(requests.join()==="dragon3,whale3,manta3,lion2","交代要求 "+requests);
      check(canvas.width*canvas.height<=2100000,"練習画素");
      showMap(0);
      check(!sky.pending && canvas.hidden,"地図復帰");
      logs.push(boss?"ボス":"通常");
    }
    if (detail) {
      $("#quality").value="0";
      $("#quality").dispatchEvent(new Event("change"));
      // 交代を待たずに次の打鍵が来ても、最後の行き先だけに到達する。
      startStage(false,"always");
      typeTo(2); sky.tick(100); typeTo(12); sky.enter();
      verify("manta",3);
      check(latest().quality===0,"軽量の維持");
      guide.showModal();
      const before=frames.length;
      sky.tick(1200);
      check(!sky.pending && frames.length===before,"休止中の進行");
      const resumed=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
      guide.close();
      await resumed;
      sky.tick(80);
      verify("manta",3);
      showMap(0);
      // 現在の進捗と異なる録画の編成を使う。
      const questions=bossQuestions(battle.key);
      await Promise.resolve();

      startStage(false,"always",false,true,{stars:59,questions,events:questions.map((_,k)=>[100*(k+1),0])});
      await window.skyPreload(59);
      await wait(()=>subjects.every(kind=>sky.ready(kind,2)));
      for(const [i,n] of [8,72,136].entries()) {
        for(let k=round.count;k<n;k++) {
          round.playback.index=k+1;
          answer(round.sequence[k],null,round.since+100);
          check(round.count===k+1,"録画 "+k);
        }
        // 仮時計を打鍵と同じ起点にそろえ、途中フレームを飛ばす。
        round.since=sky.clock;
        sky.tick(550);
        verify(subjects[i],2);
      }
      showMap(0);
      logs.push("録画");
    }
    return logs.join("・")+" "+(still?"低減":"通常")+" OK";
  }
  // 登場前にページを離れた場合、履歴から戻った練習の編成で再準備する。
  startStage(false,"always");
  window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));
  check(!ready(),"退避後の原版解放");
  window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
  await wait(ready);
  check(round.count===0,"復帰時の進捗");
  typeTo(2);
  sky.tick(125);
  verify("dragon",3);
  showMap(0);
  const source=window.skySource;
  let release;
  const delay=()=>{
    release=null;
    window.skySource={load:(...args)=>new Promise(resolve=>{
      release=()=>resolve(source.load(...args));
    })};
  };
  delay();
  switchPlayer(1);
  showMap(0);
  check(!skyShow.watchCrown(3) && !skyShow.watchWhale(2) && !skyShow.watchManta(1),"未解放");
  await wait(()=>release);
  startStage(false,"always");
  typeTo(2);
  check(latest().source==="none","助走中の早すぎる固定");
  release();
  await wait(()=>sky.ready("dragon",1));
  sky.tick(50);
  verify("dragon",1);
  showMap(0);
  await Promise.resolve();
  await window.skyPreload(0);
  delay();
  startStage(false,"always");
  typeTo(4);
  sky.tick(120);
  check(latest().source==="fallback" && !latest().poses.length,"通信待ちの代替");
  await wait(()=>release);
  release();
  await wait(()=>sky.ready("dragon",1));
  sky.tick(100);
  check(latest().source==="fallback" && !latest().poses.length,"飛行中に差し替え");
  showMap(0);
  window.skySource=source;
  startStage(false,"always");
  typeTo(2);
  sky.tick(100);
  verify("dragon",1);
  canvas.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
  check(canvas.hidden && !sky.pending && !sky.ready("dragon",1),"喪失後の残留");
  check(latest().source==="none","描画喪失時の計測区切り");
  window.skySource={load:()=>Promise.reject(Error("取得失敗"))};
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  await window.skyPreload(8);
  sky.tick(150);
  check(latest().source==="fallback" && !canvas.hidden,"復旧時の代替");
  showMap(0);
  window.skySource=source;
  await wait(()=>sky.ready("dragon",1));
  startStage(false,"always");
  typeTo(2);
  sky.tick(100);
  verify("dragon",1);
  showMap(0);
  await Promise.resolve();
  await window.skyPreload(0);
  delay();
  check(skyShow.watchDragon(),"準備中の鑑賞");
  await wait(()=>release);
  await close();
  release();
  await wait(()=>sky.ready("dragon",1));
  check(canvas.hidden && !sky.pending && !cinema.open,"閉じた後の遅延再生");
  window.skySource=source;
  return "切替・通信遅延・復旧 OK";
}

checkInChrome(async({read,run,seeds,send,load,delay})=>{
  if(part==="anonymous") {
    const hash=await read(`replayLink.encode("training",{v:1,mode:"always",stars:90,questions:trainingKeys(),
      events:Array.from({length:100},(_,i)=>[i<4 ? 1500 : 60000,0])})`);
    if(!hash) throw Error("匿名用の架空録画");
    const url=await read("location.href");
    await send("Page.navigate",{url:"about:blank"});
    await send("Page.navigate",{url:url+hash});
    for(let n=0;n<100;n++) {
      await delay(30);
      if(await read('document.querySelector("#replayViewer")?.open && !!window.skyTest')) break;
    }
    console.log(await run(exercise,false,part));
    return;
  }
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,...[91,8].map((total,i)=>({name:"Test"+i,growth:{v:1,floor:{}},world:0,lastIsland:"0-0",
    records:Object.fromEntries(ids.slice(0,Math.ceil(total/3)).map((key,j)=>[key,Math.min(3,total-3*j)]))})));
  const sizes=[[396,278,false]];
  if(part==="practice") sizes.push([366,551,true]);
  for(const [width,height,still] of sizes) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:2,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:still?"reduce":"no-preference"}]});
    await load(true);
    console.log(await run(exercise,still,part));
  }
},true,path.join(root,"index.html"));
