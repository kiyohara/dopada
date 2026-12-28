// node tests/lion-flight.cjs [Chrome実行ファイル]
// 本編の一時コピーでのみ時計と描画回数を観測。進捗は検査用プロファイル内だけで作る。
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-lion-"));
process.once("exit",()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(dir,true);

// ページ初期化時の先読みも含める。検査開始後にフックすると準備済みの段階を見落とす。
function observe() {
  const factory=window.createLionStage, draws=window.lionDraws=[];
  let live=0;
  window.peak=0;
  window.createLionStage=opts=>{
    const stage=factory(opts);
    ++live;
    window.peak=Math.max(window.peak,live);
    return {...stage,draw(options){
      const before=opts.renderer.info.render.triangles;
      const result=stage.draw(options);
      draws.push({...options,rank:opts.rank,triangles:opts.renderer.info.render.triangles-before});
      return result;
    },dispose(){live--;stage.dispose();}};
  };
}
fs.appendFileSync(path.join(dir,"js/lion.js"),"\n;("+observe.toString()+")();\n");

async function exercise(ui,still) {
  const sky=skyTest, canvas=$("#show3d"), cinema=$("#cinema");
  const check=(ok,label)=>{if(!ok) throw Error(label);};
  const wait=async condition=>{
    for(let n=0;n<400;n++) {
      if(condition()) return;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    throw Error("準備待ち "+$("#showLabel").textContent);
  };
  const close=async()=>{
    const done=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
    cinema.close();
    await done;
    check(!sky.pending && canvas.hidden,"鑑賞終了");
  };
  const frames=[], draws=window.lionDraws;
  let hidden=0, skins=0;
  const after=THREE.SkinnedMesh.prototype.onAfterRender;
  THREE.SkinnedMesh.prototype.onAfterRender=function(...args){
    skins++;
    return after.apply(this,args);
  };
  window.skyMeter={start(){},stop(){},pause(){},resume(){},input(){},finish(){},
    frame(info){frames.push({...info,skins});skins=0;}};
  for(const [n,rank] of [[37,0],[38,1],[64,1],[65,2],[94,2],[95,3],[114,3],[117,4],[120,4],[138,4]]) {
    check(itemLevel("lion",n)===rank && drivePartners(n).includes("lion")===!!rank,"解放 "+n);
  }
  check(!skyShow.watchLion(5) && !skyShow.watchLion(0),"範囲外の形態");
  const card=document.createElement("canvas").getContext("2d");
  const saved=records;
  records=Object.fromEntries(Object.keys(saved).slice(0,13).map((key,i)=>[key,i===12?1:3]));
  check(starCount()===37 && !skyShow.watchLion(1) && !skyShow.preview(card,"lion",0) &&
    !card.canvas.classList.contains("lionStill"),"未解放の獅子");
  records=saved;
  check(skyShow.preview(card,"lion",.5) && card.getImageData(0,0,300,150).data.some((v,i)=>i%4===3 && v),
    "コレクションの獅子");
  if(!still) {
    for(const rank of [1,2,3,4]) {
      check(skyShow.watchLion(rank),"個別 "+rank);
      sky.tick(2400);
      const d=draws.at(-1);
      check(d.view==="cinema" && d.rank===rank && d.triangles>0 && d.time===2.4,"咆哮 "+rank);
      sky.tick(5000);
      check(!sky.pending && sky.time===6,"鑑賞停止");
      $("#flyAgain").click();
      check(sky.time===0 && sky.pending===1,"再生");
      await close();
    }
    check(skyShow.watchAll(),"集合");
    await wait(()=>draws.at(-1)?.view==="show");
    sky.tick(100);
    check(draws.at(-1).rank===4 && frames.at(-1).skins>=3 && sky.balls.length===2,"原版3体と獅子の集合");
    await close();
  }
  await skyPreload(120);
  // 非表示の代替モデルへ毎フレーム行列更新を送らない。
  const old=THREE.Object3D.prototype.updateMatrixWorld;
  const roots=new Set();
  THREE.Object3D.prototype.updateMatrixWorld=function(...args){
    if(roots.has(this)) hidden++;
    return old.apply(this,args);
  };
  const typeTo=n=>{
    while(round.count<n) {
      const i=round.count;
      answer(round.sequence[i]);
      check(round.count===i+1,"打鍵 "+i);
    }
  };
  $("#quality").value=still?"1":"0";
  $("#quality").dispatchEvent(new Event("change"));
  for(const boss of still?[false]:[false,true]) {
    if(boss) {
      battle.showMenu("keys");
      $("#bossModes button[data-mode=none]").click();
    } else startStage(false,"none");
    const beats=boss?[8,56,104,136]:[2,7,12,16];
    for(const [i,n] of beats.entries()) {
      typeTo(n);
      sky.enter(.32);
      const f=frames.at(-1);
      check(f?.kind===["dragon","whale","manta","lion"][i] &&
        f.source===(i===3?"model":"glb") && f.rank===4,"交代 "+n+" "+JSON.stringify(f));
      if(i<3) {
        check(f.skins>0,"原版の骨格描画 "+n);
        roots.add(sky.hero.root);
      }
      check(!sky.cast && f.still===still && sky.pending===Number(!still),"代替の混入・予約");
    }
    check(document.body.classList.contains("lion3d") && draws.at(-1).triangles>0,"獅子の実描画");
    const start=round.count, before=draws.length;
    for(let n=0;n<30;n++) {
      window.dispatchEvent(new KeyboardEvent("keydown",{key:"f",code:"KeyF",repeat:true}));
      sky.tick(70);
    }
    check(round.count===start && draws.length-before===(still?0:30),"長押し・描画重複");
    check(!hidden,"非表示の代替を更新 "+hidden);
    if(boss) check(bossDrive(144).filter(step=>driveLineup(120,true).some(slot=>slot.entryLevel===step.level))
      .map(s=>s.at).join()==="6,40,75,98","144打の交代点");
    if(!still && !boss) {
      check(draws.at(-1).quality===0 && sky.balls.length===6,"軽量");
      guide.showModal();
      sky.tick(500);
      check(!sky.pending,"休止");
      guide.close();
      await wait(()=>sky.pending);
      sky.tick(90);
      check(frames.at(-1).source==="model","再開");
      const ext=canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
      ext.loseContext();
      await wait(()=>canvas.hidden);
      check(!sky.pending && $("#lionSky").getClientRects().length,"喪失時の代替");
      guide.showModal();
      ext.restoreContext();
      await wait(()=>!canvas.hidden);
      check(!sky.pending,"ヘルプ中の復旧で描画が再開した");
      guide.close();
      await wait(()=>sky.pending);
      sky.enter();
      check(frames.at(-1).source==="model","WebGL復帰");
      await skyPreload(120);
    }
    showMap(0);
    check(!sky.pending && canvas.hidden && !document.body.classList.contains("lion3d"),"終了時の残留");
  }
  if(!still) {
    // プレイヤーの現在の★138から切り離し、早送りでも録画時の第1段階に留める。
    const questions=bossQuestions(battle.key);
    await skyPreload(105);
    startStage(false,"none",false,true,{stars:105,questions,events:questions.map((_,i)=>[(i+1)*100,0])});
    for(let i=0;i<136;i++) {
      round.playback.index=i+1;
      answer(round.sequence[i],null,round.since+100);
    }
    round.since=sky.clock;
    sky.tick(550);
    check(frames.at(-1).kind==="lion" && draws.at(-1).rank===1,"録画の段階");
    showMap(0);
  }
  check(window.peak===1,"同時保持する段階数 "+window.peak);
  return (still?"低減":"鑑賞・集合・通常・ボス・軽量・復旧")+" OK　非表示モデル更新 "+hidden;
}

checkInChrome(async({read,run,load,seeds,send})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,growth:{v:1,floor:{}},world:0,lastIsland:"0-0",records:Object.fromEntries(ids.map(k=>[k,3]))});
  for(const [width,height,still] of [[460,321,false],[360,530,true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:still?"reduce":"no-preference"}]});
    await load(true);
    console.log(await run(exercise,still));
  }
},true,path.join(dir,"index.html"));
