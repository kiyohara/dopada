// node tests/od-load.cjs [Chrome実行ファイル]
// OD_SOAK=1 で小画面のMAXを仮時計で63秒継続し、実描画の資源数を確認する。
// 比較元の一時コピーにも同じ検査を置き、OD_BASELINE=1 で最適化の検査だけ外す。
// 仲間の時計を固定しつつ、実際の打鍵処理と次の描画機会までの時間を別に測る。
"use strict";
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"od-load-"));
process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(root,true);
const file=path.join(root,"js/sky3d.js");
fs.writeFileSync(file,fs.readFileSync(file,"utf8").replace("window.skyTest={",`window.skyTest={
  get info(){return renderer.info;},
  get models(){return [dragon,crown,manta,whale].map(model=>model.root);},
  get petals(){return sparks.root.children[0];},
  // 描画性能そのものに左右されず、同じ時間窓を自動判定に入力する。
  rates(values,reset=true){
    if (reset) { frames=slow=fast=0; sampledRate=30; }
    return values.map(fps=>{
      const start=windowStart,n=Math.round(fps*1.25);
      for(let i=1;i<=n;i++) sample(start+i*1250/n,0);
      return quality;
    });
  },`));

async function measure(ui,baseline,soak) {
  const check=(v,msg)=>{if (!v) throw Error(msg);};
  const sky=window.skyTest, q=$("#quality"), subjects=new Set(), sizes=[];
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
  const sync=[],next=[],intervals=[],submit=[],jumps=[];
  let hidden=0, renders=0, inKey=false, during=0, idle=0, last, shots=0;
  const requests=[];
  window.skyMeter={start(){},input(){},stop(){},pause(){},resume(){},finish(){},request(kind,rank){requests.push([round.count,kind,rank].join(":"));},
    frame({source,kind,rank}){
      if (source==="none") return;
      check((kind==="lion" ? source==="model" && rank===2 : source==="glb" && rank===3),"原版以外の混入");
      subjects.add(kind);
      if (inKey) during++;
      renders++;
    }};
  await window.skyPreload(91);
  for(const root of sky.models) {
    const update=root.updateMatrixWorld;
    root.updateMatrixWorld=function(force) {
      if (!this.visible) hidden++;
      return update.call(this,force);
    };
  }
  sky.petals.onBeforeRender=()=>{shots++;};
  const sample=ms=>{
    const t=performance.now();
    sky.tick(ms);
    submit.push(performance.now()-t);
    check(sky.pending===1,"描画予約の欠落・重複");
  };
  const memory=()=>[sky.info.memory.geometries,sky.info.memory.textures,sky.info.programs.length];
  q.value="2";
  q.dispatchEvent(new Event("change"));
  if (soak) {
    startStage(false,"always");
    for(let i=0;i<16;i++) {
      answer(round.sequence[i]);
      if (sky.pending) sample(150);
    }
    for(let i=1;i<=420;i++) {
      if (i%30===0) skyShow.pulse();
      sample(150);
      if (i%105===0) sizes.push(memory());
    }
    check(sizes.every(size=>size.join()===sizes[0].join()) && sky.balls.length===6 &&
      sky.target==="lion" && renders>=420 && shots>0,"連続描画 "+sizes);
    showMap(0);
    check(!sky.pending,"長時間後の残留");
    return {renders,hidden,shots,sizes};
  }
  for(let pass=0;pass<2;pass++) {
    startStage(false,"always");
    await frame();
    requests.length=0;
    last=performance.now();
    for(let i=1;i<=20;i++) {
      inKey=true;
      const start=performance.now();
      answer(round.sequence[round.count]);
      const ms=performance.now()-start;
      inKey=false;
      check(round.count===i,"打鍵の欠落");
      if(!baseline) check(requests.join()===["2:dragon:3","7:whale:3","12:manta:3","16:lion:2"]
        .filter(x=>Number(x.split(":")[0])<=i).join(),"交代の要求 "+i+" "+requests);
      sync.push(ms);
      if ([2,7,12,16].includes(i)) jumps.push(ms);
      const t=await frame();
      next.push(t-start);
      intervals.push(t-last);
      last=t;
      if(i>=2) sample(120);
    }
    check(round.od.full && sky.balls.length===6 && shots>0,"MAXの背景");
    for(let j=0;j<15;j++) sample(150);
    const before=shots;
    sample(150);
    idle+=shots-before;
    answer(round.sequence[20]);
    sample(120);
    check(shots>before && round.count===21,"打ち上げの再開");
    sizes.push(memory());
    if (pass===1) {
      q.value="auto";
      q.dispatchEvent(new Event("change"));
      const path=sky.rates([15]);
      // 昇格で描画が更新されても直前の低速判定を捨てない。
      skyShow.start(round.lv);
      path.push(...sky.rates([15,15,15,...Array(12).fill(30)],false));
      check(path.join()==="2,1,1,0,0,0,0,0,0,1,1,1,1,1,1,2","自動画質 "+path);
      q.value="1";
      q.dispatchEvent(new Event("change"));
      check(sky.rates([10,10,10]).every(x=>x===1),"固定画質");
    }
    showMap(0);
    check(!sky.pending,"地図での残留");
  }
  check(subjects.size===4 && sizes[0].join()===sizes[1].join(),"編成または描画資源 "+sizes);
  if(!baseline) {
    check(!hidden && !idle,"非表示の行列更新・消灯後の描画");
    check(!during,"打鍵中の原版描画 "+during);
  }
  function stats(a){
    a.sort((x,y)=>x-y);
    const p=r=>Number(a[Math.ceil(r*a.length)-1].toFixed(2));
    return [p(.5),p(.95)];
  }
  return {sync:stats(sync),change:stats(jumps),next:stats(next),interval:stats(intervals),
    slow:intervals.filter(ms=>ms>33.4).length,submit:stats(submit),renders,during,hidden,idle,sizes};
}

checkInChrome(async({read,send,seeds,load,run})=>{
  const soak=process.env.OD_SOAK==="1";
  await send("Emulation.setDeviceMetricsOverride",{width:soak?200:480,height:soak?140:336,deviceScaleFactor:1,mobile:false});
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",world:0,lastIsland:"0-0",
    records:Object.fromEntries(ids.slice(0,31).map((k,i)=>[k,i===30?1:3]))});
  await load(true);
  console.log(JSON.stringify(await run(measure,process.env.OD_BASELINE==="1",soak)));
},true,path.join(root,"index.html"));
