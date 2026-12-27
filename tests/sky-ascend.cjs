// node tests/sky-ascend.cjs [Chrome実行ファイル]
// GLBを増やさず、同じ姿勢に重ねた第四形態の実描画と技の開始通知を検査。
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");

async function compare(ui,kind) {
  const T=THREE, r=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});
  const gl=r.getContext();
  const check=(v,msg)=>{if(!v) throw Error(kind+" "+msg);};
  r.debug.onShaderError=()=>{throw Error("装飾シェーダー");};
  const cast=createSkyCast(T,r);
  const time={dragon:3.3,whale:5.05,manta:7.35}[kind];
  let crest, bones;
  const original=T.Mesh.prototype.onAfterRender;
  T.Mesh.prototype.onAfterRender=function(...args) {
    if(this.name==="sky-ascend-"+kind) crest=this;
    if(this.isSkinnedMesh) bones=this.skeleton.boneMatrices.slice();
    original.call(this,...args);
  };
  r.setSize(320,180);
  function frame(rank,options={}) {
    crest=bones=null;
    r.clear();
    const {width:w,height:h}=r.domElement;
    cast.get(kind,rank).draw({aspect:w/h,view:"cinema",time,...options});
    check(!!crest===(rank===4) && bones,"形態 "+rank);
    const pixels=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    check(gl.getError()===gl.NO_ERROR,"WebGL");
    return {pixels,bones,calls:r.info.render.calls,faces:r.info.render.triangles};
  }
  await cast.select({[kind]:3});
  const base=frame(3);
  await cast.select({[kind]:4});
  const full=frame(4), lite=frame(4,{quality:0});
  check(full.bones.every((v,i)=>v===base.bones[i]),"姿勢の変更");
  check(full.calls===base.calls+1 && lite.calls===full.calls,"追加描画");
  const budget=full.faces-base.faces;
  check(budget>0 && budget<1100 && lite.faces<full.faces,"三角形上限");
  function difference(a,b) {
    let count=0;
    for(let i=0;i<a.length;i+=4)
      if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>54) count++;
    return count;
  }
  const changed=difference(base.pixels,full.pixels);
  check(changed>180 && difference(base.pixels,lite.pixels)>100,"第四形態の画素差 "+changed);
  const before={...r.info.memory};
  for(let i=0;i<12;i++) frame(4,{time:i*.53,view:"practice",mirror:i%2===0,quality:i%3,technique:true});
  check(!difference(full.pixels,frame(4).pixels),"巻戻し");
  check(Object.keys(before).every(k=>before[k]===r.info.memory[k]),"周回で資源増加");
  r.setSize(192,320);
  const still=frame(4,{view:"practice",still:true,quality:0});
  check(!difference(still.pixels,frame(4,{view:"practice",still:true,quality:0,time:0}).pixels),"低減");
  const old=crest;
  await cast.select({[kind]:3});
  check(!old.parent && !cast.get(kind,4),"旧段階への切替");
  check(difference(still.pixels,frame(3,{view:"practice",still:true,quality:0}).pixels)>50,"縦長低減");
  cast.clear();
  check(!r.info.memory.geometries && !r.info.memory.textures,"解放");
  T.Mesh.prototype.onAfterRender=original;
  r.dispose();
  return {changed,triangles:budget,calls:full.calls-base.calls};
}

async function exercise(ui,still) {
  const sky=window.skyTest, canvas=$("#show3d"), cinema=$("#cinema");
  const check=(v,msg)=>{if(!v) throw Error(msg);};
  const calls=[], draws=new Set(), sound=window.tideSound, original=THREE.Mesh.prototype.onAfterRender;
  window.tideSound=(kind,view)=>{
    calls.push(kind==="stop"?kind:view+"-"+kind);
    sound?.(kind,view);
  };
  THREE.Mesh.prototype.onAfterRender=function(r,...args) {
    if(r.domElement===canvas && !r.getRenderTarget() && !canvas.hidden) draws.add(this.name);
    original.call(this,r,...args);
  };
  const ready=async fn=>{
    for(let i=0;i<400;i++) {
      if(fn()) return;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    throw Error("原版の準備時間超過 "+$("#showLabel").textContent);
  };
  const close=async()=>{
    const done=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
    cinema.close();
    await done;
    check(canvas.hidden && !sky.pending,"閉じた後の描画");
  };
  const events=()=>calls.filter(v=>v!=="stop").join();
  const kinds=["dragon","whale","manta"];
  await skyPreload(starCount());
  check(calls.length===0,"予熱音");
  $("#quality").value="0";
  $("#quality").dispatchEvent(new Event("change"));
  async function runToPartners(boss) {
    if(boss) {
      $("#bossGate").click();
      $("#bossModes button[data-mode=none]").click();
    } else startStage(false,"always");
    for(const [i,kind] of kinds.entries()) {
      draws.clear();
      const level=round.lineup[i].entryLevel;
      const count=round.plan[level-1].at;
      while(round.count<count) {
        const n=round.count;
        answer(round.sequence[n]);
        check(round.count===n+1,"打鍵 "+n);
      }
      if(!still) for(let j=0;j<7;j++) sky.tick(100);
      check(draws.has("sky-ascend-"+kind),"第四形態 "+kind+" "+round.count);
      check(sky.pending===Number(!still),"描画予約");
      if(!still && i===1) {
        guide.showModal();
        sky.tick(300);
        check(!sky.pending && calls.at(-1)==="stop","休止");
        const done=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
        guide.close();
        await done;
        sky.tick(100);
        check(events()==="practice-whale","復帰による二重発火");
      }
    }
  }
  for(const boss of still?[false]:[false,true]) {
    calls.length=0;
    await runToPartners(boss);
    if(boss) {
      check(round.sequence.length===200,"200打のボス戦");
      for(let n=round.count;n<199;n++) {
        answer(round.sequence[n]);
        check(round.count===n+1,"終盤の入力 "+n);
      }
      sky.tick(80);
      sky.enter();
      check(sky.target==="lion" && sky.balls.length===6 && sky.particles===480,"獅子・鏡球・花火の同時描画");
    }
    check(events()===(still?"":"practice-whale,practice-manta"),"技の回数 "+calls);
    showMap(0);
    check(!sky.pending && (still || calls.at(-1)==="stop"),"停止");
  }
  if(still) return "低減 OK";
  openCollection();
  for(const kind of ["whale","manta"]) {
    calls.length=0;
    draws.clear();
    check(kind==="whale"?skyShow.watchWhale(4):skyShow.watchManta(4),"個別");
    await ready(()=>draws.has("sky-ascend-"+kind));
    for(let n=1;n<=2;n++) {
      sky.tick(kind==="whale"?4000:6600);
      check(events().split(",").filter(Boolean).length===n-1,"位相前");
      sky.tick(140);
      sky.tick(110);
      check(events()===Array(n).fill("cinema-"+kind).join(),"個別の位相 "+calls);
      if(n===1) $("#flyAgain").click();
    }
    await close();
    check(calls.at(-1)==="stop","鑑賞の停止");
  }
  calls.length=0;
  draws.clear();
  check(skyShow.watchAll(),"集合");
  await ready(()=>kinds.every(k=>draws.has("sky-ascend-"+k)));
  for(let j=0;j<47;j++) sky.tick(150);
  check(events()==="show-whale,show-manta","集合 "+calls);
  await close();
  $("#collection").close();
  showMap(0);
  canvas.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
  check(canvas.hidden && !sky.pending,"喪失後の残留");
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  await skyPreload(starCount());
  draws.clear();
  startStage(false,"always");
  answer(round.sequence[0]);answer(round.sequence[1]);
  sky.tick(150);
  check(draws.has("sky-ascend-dragon"),"復旧後の星核");
  showMap(0);
  // 新規取得失敗時、第三形態を第四形態として案内しない。
  await Promise.resolve(); // 地図の再構築による準備通知を先に処理する。
  await skyPreload(0);
  const source=window.skySource;
  window.skySource={load:()=>Promise.reject(Error("原版取得失敗"))};
  check(skyShow.watchWhale(4),"個別代替");
  await ready(()=>$("#showLabel").textContent.includes("代替表示"));
  check($("#showLabel").textContent.includes("Lv.3"),"代替段階");
  window.skySource=source;
  await close();
  return "通常・ボス・個別・集合・技音通知・停止復帰・WebGL復旧・代替表示 OK";
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-ascend-"));
process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(root,true);
checkInChrome(async({run,read,send,seeds,load})=>{
  for(const kind of ["dragon","whale","manta"]) console.log(kind,await run(compare,kind));
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",world:0,lastIsland:"0-0",growth:{v:1,floor:{}},
    records:Object.fromEntries(ids.map(id=>[id,3]))});
  for(const still of [false,true]) {
    await send("Emulation.setDeviceMetricsOverride",{width:still?320:432,height:still?480:300,deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:still?"reduce":"no-preference"}]});
    await load(true);
    console.log(await run(exercise,still));
  }
},true,path.join(root,"index.html"));
