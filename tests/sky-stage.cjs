// node tests/sky-stage.cjs  原版9形態の実描画、投影、重ね合わせと解放を検査する。
"use strict";
const {checkInChrome} = require("./results.cjs");

async function inspect(ui,kind,rank) {
  const T=THREE, dragon=kind==="dragon", whale=kind==="whale";
  const check=(ok,n)=>{ if (!ok) throw Error(kind+rank+" "+n); };
  const rig=readCinemaRig(T,await skySource.load(kind,rank));
  const original=new Map();
  let faces=0;
  rig.root.traverse(o=>{
    if (!o.isSkinnedMesh) return;
    original.set(o,o.material);
    faces+=o.geometry.index.count/3;
  });
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const gl=renderer.getContext();
  renderer.debug.onShaderError=(ctx,program,vs,fs)=>{
    throw Error([ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),
      ctx.getShaderInfoLog(fs)].join(" ").replaceAll("\n"," "));
  };
  let stage=createSkyStage({T,kind,rank,rig,renderer});
  check(stage.duration===rig.duration && stage.duration>7.9,"duration");
  renderer.autoClear=false;
  renderer.autoClearDepth=false;
  const peak=dragon?4.6:whale?4.7:7.35;
  const target=new T.WebGLRenderTarget(16,16,{colorSpace:T.SRGBColorSpace});
  renderer.setRenderTarget(target);
  stage.draw({time:peak,aspect:1.5,view:"cinema"});
  check(renderer.getRenderTarget()===target,"target");
  renderer.setRenderTarget(null);
  target.dispose();
  const flags=()=>["autoClear","autoClearColor","autoClearDepth","autoClearStencil",
    "toneMapping","outputColorSpace","sortObjects"].map(k=>renderer[k]).join();
  const state=flags();
  function draw(time,options={},w=320,h=180) {
    renderer.setSize(w,h);
    renderer.clear();
    const {fire}=stage.draw({time,aspect:w/h,view:"cinema",...options});
    check(gl.getError()===gl.NO_ERROR && state===flags(),"renderer");
    const data=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    let area=0, sum=0, left=w,right=0,bottom=h,top=0,hot=0;
    for(let i=0;i<data.length;i+=4) {
      if(data[i+3]<90) continue;
      const x=i/4%w, y=Math.floor(i/4/w);
      left=Math.min(left,x); right=Math.max(right,x);
      bottom=Math.min(bottom,y); top=Math.max(top,y);
      area++;
      sum+=x;
      if(data[i]>220 && data[i+1]<215 && data[i+2]<65) hot++;
    }
    return {data,area,hot,center:sum/area,left,right,bottom,top,fire,tri:renderer.info.render.triangles};
  }
  const first=draw(peak);
  check(first.area>600 && first.fire===dragon,"cinema");
  check(first.tri===faces+(dragon?842:0),"faces");
  if (dragon) {
    const lite=draw(peak,{quality:0});
    check(lite.fire && lite.tri===faces+354,"軽量鑑賞の原版と火の粉");
  }
  const reverse=draw(peak,{mirror:true});
  let diff=0;
  for(let j=0;j<180;j++) for(let i=0;i<320;i++) for(let k=0;k<4;k++) {
    diff+=Math.abs(first.data[4*(320*j+i)+k]-reverse.data[4*(320*j+319-i)+k]);
  }
  // サブピクセルの標本位置は左右対称ではない。細い星環は境界画素の比率が高い。
  check(Math.abs(first.center+reverse.center-319)<1 &&
    Math.abs(first.area-reverse.area)<first.area*.025 && diff/(4*first.area)<16,
    "reflection "+diff/first.area);
  const reference=dragon ? draw(3) : first;
  const shifted=draw(dragon ? 3 : peak,{x:.3,y:.16,scale:.44});
  check(Math.abs(shifted.center-(208+(reference.center-160)*.44))<5,"offset");
  const still={view:"practice",still:true,scale:.24,x:-.6,y:.58};
  const frozen=draw(1,still), later=draw(61,{...still,kick:1});
  check(frozen.area>120 && !frozen.fire && frozen.right<106 && frozen.bottom>118,"still lane");
  check(frozen.data.every((v,i)=>v===later.data[i]),"still");
  const play={view:"practice"};
  for (const [w,h] of [[358,250],[250,358],[156,338],[338,156]]) {
    const start=draw(0,play,w,h);
    const close=draw(1.32,{...play,mirror:true,quality:0,kick:1},w,h);
    check(start.area>w*h*.008 && close.area>w*h*.009,"practice "+w);
    check(close.fire===dragon && close.tri===faces+(dragon?354:0),"quality");
    if (dragon) check(close.hot>35,"flame");
  }
  const a=draw(1.32,play);
  const b=draw(1.32+(whale?10:8)*10,play);
  check(Math.abs(a.area-b.area)<a.area*.02,"repeat");
  // 飛龍のクリップが切り替わるのは完全に画面外の間。
  // 遊泳は同じ位置を通過中に次の周回へ進む。
  const seam=dragon?4.72:whale?5.45:.76;
  const before=draw(seam-.001,play), next=draw(seam+.001,play);
  if (dragon) check(!before.area && !next.area,"exit");
  else check(Math.abs(before.center-next.center)<8 && Math.abs(before.area-next.area)<before.area*.12,"swim");
  const group=draw(2,{view:"show",scale:.48,x:.4,y:-.4});
  check(group.area>150 && group.center>160,"show");
  // 再描画で先に重ねた色を消さない。例外後もクリア設定を戻す。
  stage.draw({view:"practice",time:0,aspect:16/9,x:5});
  const after=new Uint8Array(group.data.length);
  gl.readPixels(0,0,320,180,gl.RGBA,gl.UNSIGNED_BYTE,after);
  check(group.data.every((v,i)=>v===after[i]),"composite");
  const render=renderer.render;
  const failure=new Error("interrupted");
  renderer.render=()=>{throw failure;};
  let caught;
  try { stage.draw({view:"cinema",time:0,aspect:1}); } catch(e) { caught=e; }
  renderer.render=render;
  check(caught===failure && state===flags(),"exception");
  const again=draw(peak);
  check(first.data.every((v,i)=>v===again.data[i]),"seek");
  // 集合では1.2秒先から飛ぶ。翼・頭と進行方向を、同じ境界の両側で照合。
  function orbit() {
    const joints=["Skull","GreatShoulder.R"].map(name=>rig.root.getObjectByName(name));
    for (const [w,h,quality,end] of [[320,180,2,6.8],[144,260,0,14.8]]) {
      const shot=t=>draw(t,{view:"show",quality},w,h);
      check(shot(3.4).fire && shot(end-.25).area>100,"show fire and return");
      const pos=rig.root.position;
      const start=pos.clone();
      const a=shot(end-.001), p=pos.clone();
      const rotations=joints.map(j=>j.getWorldQuaternion(new T.Quaternion()));
      const b=shot(end+.001);
      check(a.area>100 && Math.abs(a.area-b.area)<a.area*.06 &&
        Math.abs(a.center-b.center)<2,"show silhouette");
      check(pos.distanceTo(p)<.05 && joints.every((j,i)=>
        j.getWorldQuaternion(new T.Quaternion()).angleTo(rotations[i])<.04),"show pose");
      shot(end+.25);
      check(p.clone().sub(start).normalize().dot(pos.clone().sub(p).normalize())>.85,"show direction");
    }
  }
  if (dragon) orbit();
  stage.dispose();
  if (dragon && rank===3) {
    stage=createSkyStage({T,kind,rank:4,rig,renderer});
    orbit();
    stage.dispose();
  }
  check(!rig.root.parent && rig.root.children.length,"rig ownership");
  original.forEach((material,o)=>check(o.material===material,"material"));
  rig.dispose();
  check(!renderer.info.memory.geometries && !renderer.info.memory.textures,"release");
  renderer.dispose();
  renderer.forceContextLoss();
  return [kind,rank,faces,first.area,Math.round(diff/first.area)];
}

checkInChrome(async({run})=>{
  for(const kind of ["dragon","whale","manta"]) for(const rank of [3,2,1]) {
    console.log(...await run(inspect,kind,rank));
  }
},true);
