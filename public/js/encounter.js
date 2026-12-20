"use strict";

// 画面上の空き領域を、カメラから見た四つの境界面に変換する。
// DOMを読むのは開始・リサイズ時だけ。縦長では上空、横長では鍵盤の外も使う。
function encounterLane(side) {
  const box=s=>document.querySelector(s).getBoundingClientRect();
  const w=innerWidth,h=innerHeight,header=box("header").bottom;
  const status=box(".status"), keyboard=box("#keyboard");
  // 文章は横幅いっぱいに広がる。綴りの行の両脇だけを使う。
  if (document.body.classList.contains("reading")) {
    return {bottomFirst:true,left:side<0 ? .01 : .88,right:side<0 ? .12 : .99,
      top:box("#romajiReading").bottom/h+.01,bottom:keyboard.top/h-.02};
  }
  const edge=r=>side<0 ? r.left : w-r.right;
  const prompt=box("#prompt"), message=box("#message");
  const margin=Math.min(edge(prompt),edge(message),w*.31);
  const start=Math.max(header,status.bottom);
  const outside=Math.min(edge(keyboard),edge(status),margin);
  const roof=Math.max(header,h*.105);
  let x=0,y=start,width=margin,height=keyboard.top-start;
  if (status.top-roof>Math.max(62,Math.min(height*.5,margin*.36)) && w/h<.95) {
    x=w*.15; y=roof; width=w*.7; height=status.top-roof;
  } else if (outside>Math.min(height*2.55,width*.88)) {
    // コンボで高さが減っても、翼が広げられる間は鍵盤の上を優先する。
    width=outside; y=header; height=Math.min(outside*1.32,h*.82-header);
  }
  if (side>0) x=w-width-x;
  // 極端な横長でも投影範囲の上下が逆転しないようにする。
  width=Math.max(1,width); height=Math.max(1,height);
  const pad=Math.min(6,Math.min(width,height)*.06);
  return {left:(x+pad)/w,right:(x+width-pad)/w,top:(y+pad)/h,bottom:(y+height-pad)/h};
}

// 翼・尾・角の動きも含む最接近距離。全頂点を画面に投影し直す代わりに、
// 各メッシュのローカル座標で4平面の支持点を求め、必要な奥行きを一度に解く。
function fitStill(root,lane,aspect) {
  const l=(lane.left-.5)*aspect/1.2,r=(lane.right-.5)*aspect/1.2;
  const b=(.5-lane.bottom)/1.2,t=(.5-lane.top)/1.2;
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
  root.position.set(0,0,0);
  root.updateMatrixWorld(true);
  root.traverse(node=>{
    if (!node.isMesh) return;
    const m=node.matrixWorld.elements,p=node.geometry.attributes.position.array;
    for(let i=0;i<p.length;i+=3) {
      const u=p[i],v=p[i+1],w=p[i+2];
      const x=m[0]*u+m[4]*v+m[8]*w+m[12];
      const y=m[1]*u+m[5]*v+m[9]*w+m[13];
      const z=m[2]*u+m[6]*v+m[10]*w+m[14];
      left=Math.min(left,x+l*z);
      right=Math.max(right,x+r*z);
      low=Math.min(low,y+b*z);
      high=Math.max(high,y+t*z);
    }
  });
  const d=Math.max((right-left)/(r-l),(high-low)/(t-b),4);
  const across=.5, lift=.39;
  root.position.set((l*d-left)*(1-across)+(r*d-right)*across,
    (b*d-low)*(1-lift)+(t*d-high)*lift,12-d);
}

// 一枚の曲面と火の粉が同じ噴出口・流路を使う。噴出口の向きと奥行きは
// 姿勢に追従し、先端ほどカメラ側へ曲げる。打鍵ごとの粒子生成はしない。
function buildBreath(T) {
  const uniforms={clock:{value:0},power:{value:0},kind:{value:0},density:{value:1},
    reach:{value:1},ceiling:{value:0}};
  const flow=`
    uniform float clock,power,kind,density,reach,ceiling;
    vec4 jet(float u,float v,float depth){
      vec3 origin=modelViewMatrix[3].xyz;
      vec3 axis=normalize(modelViewMatrix[2].xyz);
      float size=-origin.z*reach*(.42+.58*power);
      vec3 p;
      if(kind==1.){
        p=vec3(v*(.009+.4*u*u),u*(.255-.215*u)-.062*u*u*abs(v),.08*u);
      }else{
        vec2 dir=normalize(vec2(axis.x+.28,axis.y*.14-.062));
        vec2 normal=vec2(-dir.y,dir.x);
        float swell=.012+u*(.39-.22*u);
        float wave=.015*u*sin(15.*u-9.*clock);
        p=vec3(dir*.68*u+normal*(v*swell+wave+.038*u*u),.14*u);
      }
      p.z+=depth*.07*u;
      vec4 clip=projectionMatrix*vec4(origin+p*size,1.);
      if(ceiling<1. && clip.y>ceiling*clip.w) clip.y=ceiling*clip.w;
      return clip;
    }`;
  const options={uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false};
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(new Float32Array(192*3),3));
  const mesh=new T.Points(geometry,new T.ShaderMaterial({...options,
    vertexShader:flow+`
      varying vec4 c;
      void main(){
        float i=float(gl_VertexID),a=i*2.39996,k=fract(i*.75488);
        float u=fract(i*.61803+clock*(kind==1. ? .75 : 1.32));
        gl_Position=jet(u,sin(a)*(.4+k),cos(a));
        c.rgb=kind==1.?vec3(.4,.93,1.):kind==2.?vec3(.3,.65,1.):vec3(1.,.42,.04);
        c.a=power*(1.-u*u);
        gl_PointSize=clamp(density*(5.+9.*k)*power*(1.-.52*u),1.,32.);
      }`,
    fragmentShader:`
      varying vec4 c;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(c.rgb,c.a*max(0.,1.-r));
      }`
  }));
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  const strip=new T.BufferGeometry(),vertices=[],indices=[];
  for(let i=0;i<=24;i++) {
    vertices.push(i/24,-1,0,i/24,0,0,i/24,1,0);
    if(i===24) break;
    for(let k=0;k<2;k++) {
      const a=i*3+k;
      indices.push(a,a+3,a+1,a+1,a+3,a+4);
    }
  }
  strip.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  strip.setIndex(indices);
  const plume=new T.Mesh(strip,new T.ShaderMaterial({...options,side:T.DoubleSide,
    vertexShader:flow+`
      varying vec2 stream;
      void main(){
        stream=position.xy;
        gl_Position=jet(stream.x,stream.y,0.);
      }`,
    fragmentShader:`
      uniform float clock,kind,power;
      varying vec2 stream;
      void main(){
        float u=stream.x, v=stream.y, t=clock;
        float a=sin(9.*u-8.*t+sin(6.*v+3.*t));
        float b=sin(23.*u-16.*t+12.*v+2.*a);
        float flicker=sin(38.*v+8.*b+19.*u-18.*t);
        float d=abs(v+.14*a+.08*b+.054*flicker);
        float tongue=.63+.17*a+.13*b+.07*sin(26.*v+8.*u-9.*t);
        vec3 edge=kind==2.?vec3(.12,.17,1.):vec3(1.,.13,.008);
        vec3 hot=kind==2.?vec3(.04,.64,1.):vec3(1.,.48,.03);
        if(kind==1.){
          d=abs(abs(v)-.48*u+.1*b);
          tongue=.88+.08*a+.04*b;
          edge=vec3(.05,.47,1.);
          hot=vec3(.13,1.,.94);
        }
        float heat=1.-smoothstep(tongue-.28,tongue+.07,d+.53*u);
        float core=1.-smoothstep(.04,.43,d+.56*u+.07*b);
        float fade=(1.-smoothstep(.66,1.,u))*(1.-smoothstep(.6,1.,abs(v)));
        gl_FragColor=vec4(.18*edge+heat*mix(edge,hot,heat)+vec3(core),power*fade);
      }`
  }));
  plume.material.forceSinglePass=true;
  plume.frustumCulled=false;
  mesh.add(plume);
  const spout=new T.Matrix4().makeTranslation(0,.096,.16);
  function place(model,id,time,power,lane,density,light) {
    const water=id==="whale";
    const source=water ? model.root : model.mouth;
    source.updateWorldMatrix(true,false);
    mesh.matrix.copy(source.matrixWorld);
    if (water) mesh.matrix.multiply(spout);
    mesh.matrixWorldNeedsUpdate=true;
    geometry.setDrawRange(0,light ? 72 : 192);
    uniforms.clock.value=time;
    uniforms.power.value=power;
    uniforms.kind.value=water ? 1 : id==="crown" ? 2 : 0;
    uniforms.density.value=density;
    uniforms.ceiling.value=lane ? 1-2*lane.top : 1;
    uniforms.reach.value=lane ? .42 : light ? .67 : 1;
    mesh.visible=power>.02;
  }
  return {mesh,place};
}

// 画面の外から本来の軌道へ滑り込む。位置だけをずらすと横滑りするため、
// 追加した変位の微分も速度に足す。合流時には変位・速度・加速度がすべてゼロ。
function steerFlight(node,dx,dy,dz,bank,time,aspect,side) {
  if (time<.4) {
    const u=1-time/.4;
    const offset=side*(8+aspect*5.5);
    node.position.x-=offset*u*u*u;
    dx+=offset*7.5*u*u;
  }
  node.rotation.set(-Math.atan2(dy,Math.hypot(dx,dz)),Math.atan2(dx,dz),bank,"YXZ");
}

// 前の個体の最後の姿勢から接線方向に飛び出し、カメラを通過する前に横へバンク。
// 次の個体は退場側と逆の端から入る。一度に一体だけ描き、連打で待ち行列を作らない。
function departFlight(model,id,age,aspect,power) {
  const node=model.body || model.root;
  const start=node.position.clone(), roll=node.rotation.z;
  const nose=start.clone().set(0,0,1).applyQuaternion(node.quaternion);
  const sign=nose.x<0 ? -1 : 1;
  const reach=12+aspect*(12-start.z)+Math.abs(start.x);
  const tangent=Math.min(3,(12-start.z)*.36);
  const duration=.24;
  function draw(seconds) {
    const u=seconds/duration, t=age+seconds, strength=power*(1-u)**2;
    model.root.visible=true;
    if (id==="whale") model.coast(t,1-u);
    else if (id==="manta") {
      node.material.uniforms.phase.value=t*3.45;
    } else model.pose(t*(id==="crown" ? .94 : 1)+.32,strength);
    node.position.copy(start).addScaledVector(nose,tangent*u);
    node.position.x+=sign*reach*u**3;
    node.position.y+=2*u*u;
    steerFlight(node,nose.x*tangent+sign*3*reach*u*u,nose.y*tangent+4*u,nose.z*tangent,
      roll-sign*.48*u,1,aspect,sign);
    if (id==="manta") {
      model.ring.position.copy(node.position).multiplyScalar(12/(12-node.position.z));
      model.ring.position.z=0;
      model.ring.rotation.z=t*.32;
    }
    return strength;
  }
  return {id,age,sign,duration,draw};
}

// 楕円を水平に一周する間に高度の波をずらす。三周で同じ航路に戻る。
// 周回の境界で乱数や前フレームの姿勢を使わず、再生時も同じ時刻から復元できる。
// x,y は画面中心からの比率。奥行きを掛けた後の速度で鼻先（+Z）を向ける。
function flyOrbit(node,id,view,t,aspect,group,route,reverse) {
  const ray=id==="manta", royal=id==="crown", play=view==="practice", solo=view==="cinema";
  const period=solo ? 8 : ray ? 4.5 : royal ? 3.1 : 2.9;
  const peak=solo ? 4.45 : play ? (ray ? .98 : royal ? .713 : .696) : ray ? 1.34 : royal ? .72 : .99;
  // 飛龍は手前を速く横切る。位相の進みは最も遅い位置でも正。
  const q=(t-peak)*2*Math.PI/period;
  const p=q+(play && !ray ? .35*Math.sin(2*q)+.31*Math.sin(q) : 0);
  const s=Math.sin(p),c=Math.cos(p);
  const sign=reverse ? -1 : 1;
  const near=play ? (ray ? 6.95 : 6.6) : 11;
  const depth=play ? (ray ? 11 : 5.2) : solo ? 7 : group ? 2.6*Math.min(1,aspect/.85) : 4;
  // 縦長では左右の距離が短い。手前を平らにして低 fps での急旋回を抑える。
  const flatten=play ? Math.max(0,.9-aspect) : 0;
  const d=near+depth*(1-c)*(1-flatten*c*(1+c)*.5);
  const dd=depth*s*(1+flatten*(1-3*c*c)*.5);
  const radius=play ? (ray ? .195 : .32) : group ? .054 : .155;
  const bow=play ? (ray ? .12 : .23) : 0;
  const rate=ray ? 2/3 : 4/3;
  const wave=p*rate+route*2*Math.PI/3+(royal ? .4 : 0);
  // 奥の旋回では左右にも振る。接近側との境界で変位と傾きをともにゼロにする。
  const back=play ? Math.min(0,c) : 0;
  const drift=.065*back*back*Math.sin(wave);
  const slope=.065*back*(back*rate*Math.cos(wave)-2*s*Math.sin(wave));
  const x=(group ? (ray ? -.255 : .245) : 0)+sign*(radius*s*(1+bow*c)+drift);
  const rise=play ? (ray ? .11 : .075) : group ? .027 : .062;
  const base=play ? (aspect<.95 ? .205 : .127) : group && ray ? -.19 : -.121;
  const y=base+rise*Math.cos(wave);
  const dx=aspect*(sign*(radius*(c+bow*(c*c-s*s))+slope)*d+x*dd);
  const dy=y*dd-rise*rate*Math.sin(wave)*d;
  const dz=-1.2*dd;
  node.position.set(x*aspect*d/1.2,y*d/1.2,12-d);
  const bank=-sign*((ray ? .31 : .42)+.23*Math.cos(wave+.5));
  const speed=(play && !ray ? 1+.7*Math.cos(2*q)+.31*Math.cos(q) : 1)*2*Math.PI/period/1.2;
  steerFlight(node,dx*speed,dy*speed,dz*speed,bank,play ? t : 1,aspect,sign);
  return p;
}

// 顔を左右の余白に導き、翼や尾は鍵盤の背後まで通す。
function approach(model,id,time,lane,aspect,kick,still,light,route=0,reverse=false) {
  const water=id==="whale", royal=id==="crown", root=model.root;
  const t=still ? .48 : time;
  const phase=(t-.48)*Math.PI*2/(water ? 3.6 : royal ? 3.1 : 2.9);
  const turn=Math.sin(phase), far=(1-Math.cos(phase))*.5;
  const power=still ? 0 : Math.min(1,(1-far)**3+.6*kick);
  if (still) {
    const flat=(lane.right-lane.left)*aspect>3*(lane.bottom-lane.top);
    root.scale.setScalar(water ? 3.8 : .47);
    if (water) model.bank(t,0,0,flat);
    else {
      root.rotation.set(flat ? .05 : .13,royal ? .64 : .85,-.09,"YXZ");
      model.pose(t*(royal ? .94 : 1)+.32,0,flat);
    }
    fitStill(root,water ? {...lane,top:lane.top+(lane.bottom-lane.top)*(flat ? .02 : .23)} : lane,aspect);
    return 0;
  }
  const size=Math.min(1.12,aspect/1.43)*(light ? .72 : 1);
  if (!water) {
    root.scale.setScalar(Math.min(1.38,size*(aspect<.95 ? 1.52 : 1.32)));
    flyOrbit(root,id,"practice",t,aspect,false,route,reverse);
    model.pose(t*(royal ? .94 : 1)+.32,power);
    return power;
  }
  root.scale.setScalar(size*11.5);
  model.cruise(t,aspect,kick,route,reverse);
  return power;
}
