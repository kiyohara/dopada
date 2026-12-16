"use strict";

// 画面上の空き領域を、カメラから見た四つの境界面に変換する。
// DOMを読むのは開始・リサイズ時だけ。縦長では上空、横長では鍵盤の外も使う。
function encounterLane(side) {
  const box=s=>document.querySelector(s).getBoundingClientRect();
  const w=innerWidth,h=innerHeight,header=box("header").bottom;
  const status=box(".status"), keyboard=box("#keyboard");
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
function flyInLane(root,lane,aspect,far,turn) {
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
  const d=Math.max((right-left)/(r-l),(high-low)/(t-b),4)*(1+.52*far+.25*Math.max(0,-turn));
  const across=.5+.32*turn, lift=.39+.34*far-.15*turn;
  root.position.set((l*d-left)*(1-across)+(r*d-right)*across,
    (b*d-low)*(1-lift)+(t*d-high)*lift,12-d);
}

// 同じ点群を炎と二股に弧を描く潮に使う。口元と噴気孔は姿勢に追従。
// 背景の文字や操作部にはみ出す前に消す。打鍵ごとの粒子生成はしない。
function buildBreath(T) {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(new Float32Array(192*3),3));
  const uniforms={clock:{value:0},power:{value:0},kind:{value:0},density:{value:1},
    bounds:{value:new T.Vector4(0,0,1,1)}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      uniform float clock,power,kind,density;
      uniform vec4 bounds;
      varying vec4 c;
      void main(){
        float i=float(gl_VertexID),a=i*2.39996, k=fract(i*.75488);
        float u=fract(i*.61803+clock*(kind==1.?1.18:2.2));
        float s=sin(a), q=cos(a);
        vec3 p;
        if(kind==1.){
          float arc=.42+.42*k;
          p=vec3(.14*s*u,arc*u-.93*u*u, (.46*sign(q)+.12*s)*u);
          c.rgb=mix(vec3(.04,.68,1.),vec3(.88,1.,1.),k);
        }else{
          float spread=(.05+u*.33)*k;
          p=vec3(s*spread,q*spread-.35*u*u,3.55*u);
          c.rgb=mix(vec3(1.,.58,.10),vec3(1.,.035,.002),sqrt(u));
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p*(.38+.62*power),1.);
        vec2 uv=gl_Position.xy/gl_Position.w*.5+.5;
        vec2 margin=min(uv-bounds.xy,bounds.zw-uv);
        c.a=power*(1.-u)*(kind==1.?1.:.22)*smoothstep(0.,.012,min(margin.x,margin.y));
        gl_PointSize=clamp(density*(kind==1.?10.:16.)*(.5+k)*power*(1.-.52*u),1.,42.);
      }`,
    fragmentShader:`
      varying vec4 c;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(c.rgb,c.a*pow(max(0.,1.-r),1.45));
      }`
  });
  const mesh=new T.Points(geometry,material);
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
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
    uniforms.kind.value=water ? 1 : 0;
    uniforms.density.value=density;
    uniforms.bounds.value.set(lane.left,1-lane.bottom,lane.right,1-lane.top);
    mesh.visible=power>.02;
  }
  const spout=new T.Matrix4().makeTranslation(0,.096,.16);
  return {mesh,place};
}

// 正解した瞬間から見える標準距離を起点に、最初の半秒でカメラへ迫る。
function approach(model,id,time,lane,aspect,kick,still) {
  const water=id==="whale", royal=id==="crown";
  const t=still ? .48 : time;
  const phase=(t-.48)*Math.PI*2/(water ? 3.6 : 2.8);
  const turn=Math.sin(phase), far=(1-Math.cos(phase))*.5;
  const power=still ? 0 : Math.min(1,(1-far)**3+.6*kick);
  model.root.scale.setScalar(water ? 3.8 : .47);
  const flat=(lane.right-lane.left)*aspect>3*(lane.bottom-lane.top);
  if (water) model.bank(t,turn,still ? 0 : kick,flat);
  else {
    model.root.rotation.set((flat ? .05 : .13)+.09*turn,(royal ? .64 : .85)+.58*turn,
      -.09+(flat ? .12 : .39)*turn,"YXZ");
    model.pose(t*(royal ? .94 : 1)+.32,power,flat);
  }
  // 横長の細い帯では潮の上端を切り、クジラ本体を見せる。
  flyInLane(model.root,water ? {...lane,top:lane.top+(lane.bottom-lane.top)*(flat ? .02 : .23)} : lane,aspect,far,turn);
  return power;
}
