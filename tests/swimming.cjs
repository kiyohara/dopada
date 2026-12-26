// node tests/swimming.cjs [Chrome実行ファイル]
// SWIM_IMAGE に出力先を指定すると、同時刻の全形態を一枚に並べる。
"use strict";
const fs=require("node:fs");
const {checkInChrome}=require("./results.cjs");

function inspect(ui,exportImage) {
  const T=THREE, whale=buildWhale(T), swim=createWhaleMotion(whale), manta=buildManta(T);
  const check=(ok,label)=>{ if(!ok) throw Error(label); };
  const scene=new T.Scene(), w=480,h=300,aspect=w/h;
  const camera=new T.PerspectiveCamera(2*Math.atan(5/12)*180/Math.PI,aspect,.1,100);
  camera.position.z=12;
  const key=new T.DirectionalLight(0xffedce,2.55),rim=new T.DirectionalLight(0x79edff,3.3);
  key.position.set(-4,7,6);
  rim.position.set(3,3,-4);
  scene.add(whale.root,manta.root,key,rim,new T.HemisphereLight(0xd7faff,0x9e6dff,1.7));
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(w,h);
  renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f));};
  const gl=renderer.getContext(), pixels=new Uint8Array(w*h*4);
  const sheet=document.createElement("canvas"), ctx=sheet.getContext("2d");
  sheet.width=w*2; sheet.height=h*3;
  ctx.fillStyle="#071631";
  ctx.fillRect(0,0,sheet.width,sheet.height);
  const stats=[];
  for(const ray of [false,true]) {
    whale.root.visible=!ray;
    manta.root.visible=ray;
    const model=ray?manta:whale;
    const pose=(t,still=false)=>ray ? manta.glide("card",t,aspect,0,still,false,false) :
      swim.swim("card",t,aspect,0,still);
    const draw=(t,still=false)=>{
      pose(t,still);
      renderer.render(scene,camera);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let hash=0,area=0;
      for(let i=0;i<pixels.length;i+=4) {
        hash=Math.imul(hash^pixels[i]^pixels[i+3],16777619);
        if(pixels[i+3]>127) area++;
      }
      check(area>3000 && gl.getError()===gl.NO_ERROR,"描画面積・WebGL");
      return hash;
    };
    const shapes=new Set();
    for(let rank=1;rank<=3;rank++) {
      model.setForm(rank);
      const t=ray ? .55 : 1.1;
      const first=draw(t);
      shapes.add(first);
      ctx.drawImage(renderer.domElement,Number(ray)*w,(rank-1)*h);
      const {calls,triangles}=renderer.info.render;
      check(calls<=(ray?4:7) && triangles<=(ray?7500:24500),"描画上限");
      check(first!==draw(t+.47) && first===draw(t),"遊泳・同時刻の再現性");
      check(draw(0,true)===draw(5,true),"静止");
      if(ray) {
        const {joints}=manta.body.material.uniforms;
        const tip=(i)=>joints.value[i].y*1.25+joints.value[i].w;
        let lag=0,up=-Infinity,down=Infinity;
        for(let n=0;n<48;n++) {
          pose(n/30);
          manta.body.onBeforeRender();
          lag=Math.max(lag,Math.abs(tip(7)-tip(15)));
          up=Math.max(up,tip(7)); down=Math.min(down,tip(7));
          check(tip(0)===0 && tip(16)===0,"翼の根元");
        }
        check(lag>.2 && up-down>.6,"翼端と後縁の遅れ");
      } else {
        const body=whale.root.getObjectByName("whale-body").geometry.attributes.position;
        let nose=0,tail=0;
        for(let i=1;i<body.count;i++) {
          if(body.getZ(i)>body.getZ(nose)) nose=i;
          if(body.getZ(i)<body.getZ(tail)) tail=i;
        }
        const snout=body.getY(nose), heights=[];
        for(let n=0;n<50;n++) {
          pose(n/20);
          check(body.getY(nose)===snout,"顎の固定");
          heights.push(body.getY(tail));
        }
        check(Math.max(...heights)-Math.min(...heights)>.1,"尾びれの上下動");
      }
      // 描画の同期や画素読出しを含めず、定常時の姿勢更新だけをまとめて測定。
      const costs=[];
      for(let trial=0;trial<6;trial++) {
        const start=performance.now();
        for(let i=0;i<120;i++) {
          pose(i/60);
          if(ray) manta.body.onBeforeRender();
        }
        if(trial) costs.push((performance.now()-start)/120);
      }
      stats.push({model:ray?"manta":"whale",rank,calls,triangles,poseMs:+costs.sort((a,b)=>a-b)[2].toFixed(3)});
    }
    check(shapes.size===3,"3形態の区別");
  }
  // 個別鑑賞は画面内で完結。視点に近い時刻を含め、薄い航跡も検査対象。
  const point=new T.Vector3();
  for(const ratio of [1.6,1194/834,834/1194,390/844]) {
    camera.aspect=ratio;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for(let i=0;i<=32;i++) {
      swim.swim("cinema",i/4,ratio,0,false);
      whale.root.updateMatrixWorld();
      whale.root.traverse(node=>{
        if(!node.isMesh) return;
        const p=node.geometry.attributes.position;
        for(let j=0;j<p.count;j++) {
          point.fromBufferAttribute(p,j).applyMatrix4(node.matrixWorld).project(camera);
          if(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>=1)
            throw Error("鑑賞の見切れ "+node.name+" "+ratio+" "+i/4);
        }
      });
    }
  }

  // 突入方向を変えると旋回内側も入れ替わる。頭の正中は保ち、尾だけを追従させる。
  const back=whale.root.getObjectByName("whale-body").geometry.attributes.position;
  function center(reverse) {
    swim.cruise(.45,aspect,0,0,reverse);
    let x=0,n=0;
    for(let i=0;i<back.count;i++) if(back.getZ(i)<-.32) { x+=back.getX(i); n++; }
    return x/n;
  }
  const left=center(false),right=center(true);
  check(left>.01 && right<-.01 && Math.abs(left+right)<1e-5,"旋回方向と尾の遅れ");

  // 進入と退場をつないだ瞬間、翼の関節や光輪・尾に時刻の飛びがないか。
  for(const id of ["manta","whale"]) {
    const ray=id==="manta";
    whale.root.visible=!ray;
    manta.root.visible=ray;
    for(const age of [.44,.98,1.37]) {
      if(ray) manta.glide("practice",age,aspect,.5,false,false,false);
      else approach(swim,id,age,null,aspect,.5,false,false);
      const exit=departFlight(ray?manta:swim,id,age,aspect,.5);
      const positions=()=>{
        if(!ray) return Array.from(back.array);
        manta.body.onBeforeRender();
        return [...manta.ring.position,...manta.body.material.uniforms.joints.value.flatMap(v=>v.toArray())];
      };
      const before=positions();
      exit.draw(0);
      check(positions().every((x,i)=>Math.abs(x-before[i])<1e-5),id+" 退場時の接続");
    }
  }
  renderer.dispose();
  return {stats,image:exportImage?sheet.toDataURL():null};
}
checkInChrome(async({run})=>{
  const {stats,image}=await run(inspect,!!process.env.SWIM_IMAGE);
  console.table(stats);
  if(image) fs.writeFileSync(process.env.SWIM_IMAGE,Buffer.from(image.split(",")[1],"base64"));
},true);
