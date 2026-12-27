// node tests/sky-tide.cjs [Chrome実行ファイル]
// 原版ステージの同じ姿勢・投影で光だけを消した対照と比較する。
"use strict";
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");

async function inspect(ui,kind) {
  const T=THREE, whale=kind==="whale", period=whale?10:8;
  const r=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const gl=r.getContext();
  r.debug.onShaderError=()=>{throw Error("技のシェーダー "+kind);};
  const stats=[];
  const check=(ok,msg)=>{if(!ok) throw Error(kind+" "+msg);};
  const create=window.createSkyTide;
  let mesh;
  window.createSkyTide=options=>{
    const effect=create(options);
    mesh=options.scene.getObjectByName("sky-tide-"+kind);
    return effect;
  };
  for(const rank of [1,2,3]) {
    const rig=readCinemaRig(T,await skySource.load(kind,rank));
    const stage=createSkyStage({T,kind,rank,rig,renderer:r});
    check(mesh?.parent,"接続 "+rank);
    const draw=(time,opts={},hidden=false)=>{
      mesh.material.visible=!hidden;
      r.clear();
      stage.draw({view:"practice",time,aspect:r.domElement.width/r.domElement.height,technique:true,...opts});
    };
    const sample=(time,opts,hidden)=>{
      draw(time,opts,hidden);
      const {width:w,height:h}=r.domElement;
      const pixels=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      check(gl.getError()===gl.NO_ERROR,"WebGL");
      return {pixels,calls:r.info.render.calls,faces:r.info.render.triangles};
    };
    function compare(t,opts) {
      const off=sample(t,opts,true), on=sample(t,opts,false);
      let changed=0;
      for(let i=0;i<on.pixels.length;i+=4) {
        if([0,1,2].some(j=>Math.abs(on.pixels[i+j]-off.pixels[i+j])>18)) changed++;
      }
      check(changed>on.pixels.length/800,"画素差 "+[rank,t,changed]);
      check(on.calls===off.calls+1,"追加描画 "+rank);
      return {tri:on.faces-off.faces,changed};
    }
    r.setSize(320,192);
    const full=compare(.53,{});
    const light=compare(.53,{quality:0,mirror:true});
    check(full.tri>light.tri && light.tri>0 && full.tri<=1700,"描画上限");
    if(rank>1) check(full.tri>stats.at(-1).tri && light.tri>stats.at(-1).light,"段階差");
    const first=sample(.53);
    compare(whale?4.62:7.26,{view:"cinema"});
    compare(whale?4.62:7.26,{view:"show",scale:.44,x:-.49,y:.33});
    draw(2);
    check(!mesh.visible,"消灯");
    draw(.53,{still:true});
    check(!mesh.visible,"動きの低減");
    const {geometries,textures}=r.info.memory;
    // 複数周の交代、反転、画質変更。経過時刻を飛ばしても発生元を持ち越さない。
    for(let n=0;n<24;n++) {
      draw(period*n+.51,{quality:n%3,mirror:n%2===0});
      check(mesh.visible,"再登場");
      draw(period*n+2);
      check(!mesh.visible,"周回後の消灯");
    }
    const again=sample(.53+period*24);
    // 周期の剰余は浮動小数点の丸めで輪郭がサブピクセルだけずれることがある。
    const delta=first.pixels.reduce((sum,v,i)=>sum+Math.abs(v-again.pixels[i]),0);
    check(delta<first.pixels.length*.01,"周回時刻 "+delta);
    const back=sample(.53);
    check(first.pixels.every((v,i)=>v===back.pixels[i]),"巻き戻し");
    check(geometries===r.info.memory.geometries && textures===r.info.memory.textures,"資源増加");
    r.setSize(160,320);
    compare(.38,{});
    stage.dispose();
    rig.dispose();
    check(!mesh.parent && !r.info.memory.geometries && !r.info.memory.textures,"解放");
    stats.push({rank,...full,light:light.tri});
  }
  window.createSkyTide=create;
  r.dispose();
  r.forceContextLoss();
  return stats;
}

// 本編の交代処理から技を描いたことを確認する。シェーダー準備中の描画は除外。
async function relay(ui) {
  const sky=window.skyTest, canvas=$("#show3d");
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const last=new Set(), original=THREE.Mesh.prototype.onAfterRender;
  THREE.Mesh.prototype.onAfterRender=function(r,...args) {
    if(r.domElement===canvas && !canvas.hidden && !r.getRenderTarget() && this.name.startsWith("sky-tide-"))
      last.add(this.name);
    original.call(this,r,...args);
  };
  await skyPreload(90);
  $("#quality").value="1";
  $("#quality").dispatchEvent(new Event("change"));
  startStage(false,"always");
  function verify(id) {
    for(let n=0;n<10 && (sky.target!==id || sky.exit || sky.entry<.32);n++) sky.tick(100);
    last.clear();
    sky.tick(100);
    check(last.size===1 && last.has("sky-tide-"+id) && sky.pending===1,"交代 "+id+" "+round.count+" "+sky.target+" "+[...last]);
  }
  for(let n=1;n<=14;n++) {
    answer(round.sequence[round.count]);
    if(n===7) verify("whale");
    if(n===12) verify("manta");
  }
  // MAXを維持したまま交代を繰り返す。出題と記録を変えず描画への通知だけ再現。
  for(let n=0;n<4;n++) for(const id of ["whale","manta"]) {
    document.body.classList.remove(round.partner);
    round.partner=id;
    document.body.classList.add(id);
    skyShow.start(round.lv);
    verify(id);
  }
  guide.showModal();
  last.clear();
  sky.tick(1500);
  check(!last.size && !sky.pending,"休止");
  const closed=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
  guide.close();
  await closed;
  verify("manta");
  showMap(0);
  check(canvas.hidden && !sky.pending,"終了");
  // 演習では打鍵から実際の交代を通す。★90では4体、MAX後は24規定打ずつ。
  ui.click("#lab");
  ui.click("#endlessEntry");
  check(round?.endless,"演習開始");
  for(const goal of [28,52,120,144,216,240]) {
    let guard=100;
    while(round.count<goal && --guard) ui.press(round.spell.view().next);
    check(guard && (goal<72 || round.od.full),"OD継続 "+goal);
    verify([28,120,216].includes(goal)?"whale":"manta");
  }
  check(round.earned===200,"交代と支給");
  ui.click("#back");
  check(!sky.pending,"演習休止");
  THREE.Mesh.prototype.onAfterRender=original;
  return "打鍵・MAX継続時の再登場・休止と復帰・終了 OK";
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-tide-"));
process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(root,true);
checkInChrome(async({run,read,seeds,send,load})=>{
  for(const kind of ["whale","manta"]) console.log(kind,await run(inspect,kind));
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds[0].records=Object.fromEntries(ids.slice(0,30).map(id=>[id,3]));
  await send("Emulation.setDeviceMetricsOverride",{width:440,height:320,deviceScaleFactor:1,mobile:false});
  await load(true);
  console.log(await run(relay));
},true,path.join(root,"index.html"));
