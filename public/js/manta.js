"use strict";

// 星環のマンタ。鼻先 +Z、背 +Y。胸びれと胴を一続きの断面で作る。
// 固定頂点に翼端へ伝わる波と尾の遅れを加え、打鍵中のバッファ転送を避ける。
function buildManta(T) {
  const root=new T.Group(), {sin,cos,PI}=Math;
  const xyz=[],index=[],ink=[];
  function loft(rows,sides,shade,point) {
    const base=xyz.length/3;
    for (let i=0;i<=rows;i++) for (let j=0;j<sides;j++) {
      const a=2*PI*j/sides, k=base+i*sides+j, n=k+1-(j===sides-1 ? sides : 0);
      xyz.push(...point(i/rows,cos(a),sin(a)));
      ink.push(shade);
      if(i) index.push(k-sides,k,n,n,n-sides,k-sides);
    }
  }
  // 胸びれの前縁と後縁の間を楕円断面でつなぐ。翼幅 6.36 を本編の 2.5 に換算。
  const unit=1.25/3.18;
  loft(56,22,0,(t,c,s)=>{
    const x=6.36*(t-.5), r=Math.abs(x)/3.18, b=Math.exp(-48*r*r);
    const front=-.83+1.55*r**1.6-.25*b, back=1.17-.47*r-.38*sin(PI*r)+.04*b;
    const y=(.14*(1-r**1.4)+.235*b)*s-.04*c+.04*sin(Math.abs(x)*1.6);
    return [x,y,-(front+back)/2-Math.max(.011,(back-front)/2)*c];
  });
  function jewel(kind,x,h,z,w,r,d,n=8) {
    loft(4,n,kind,(t,c,s)=>[x+w*c*sin(PI*t),h+r*s*sin(PI*t),z-d*cos(PI*t)]);
  }
  for(const side of [-1,1]) {
    // 口を挟んで一度下がり、先が内側へ巻き上がる頭鰭。
    loft(16,12,1,(t,c,s)=>{
      const r=.126*(1-t*t)+.018;
      return [side*(.36+.14*sin(3.9*t)+r*c),.02-.16*sin(PI*t)+.2*t*t+r*s*.81,.61+.99*t];
    });
    jewel(2,side*.38,.166,.788,.17,.079,.201);
    jewel(4,side*.39,.185,.82,.143,.091,.179);
    jewel(3,side*.39,.215,.88,.109,.045,.112);
    jewel(4,side*.37,.25,.921,.084,.05,.079);
  }
  jewel(4,0,-.062,1.06,.31,.023,.032);
  for(const [kind,h,w] of [[2,.34,.39],[4,.39,.32],[3,.421,.26],[5,.49,.14]]) {
    loft(4,4,kind,(t,c,s)=>[w*.84*c*sin(PI*t),h-.108*cos(PI*t),.06+1.66*w*s*sin(PI*t)]);
  }
  loft(38,8,6,(t,c,s)=>{
    const r=.016+.19*(1-t)**3;
    return [r*c,r*s-.05,-.68-3.154*t];
  });
  for(let j=0;j<6;j++) {
    const r=.106-.013*j;
    jewel(2,0,-.05,-1.4-.44*j,r,r,.067,6);
  }
  for(let i=0;i<xyz.length;i++) xyz[i]*=unit;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute("ink",new T.Float32BufferAttribute(ink,1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // 左右それぞれ前縁と後縁に8関節。回転後の長さを積み、翼端だけが
  // 伸び縮みしないようにする。副翼も同じ関節表を参照する。
  const joints=Array.from({length:32},()=>new T.Vector4());
  const uniforms={phase:{value:0},pulse:{value:0},bend:{value:0},fold:{value:0},
    azure:{value:false},joints:{value:joints}};
  function stroke() {
    // 退場中も共通の飛行時計を使う。羽ばたきは毎秒 5/8 周。
    const wave=uniforms.phase.value*(2*PI*.625/3.45)+2.92, bank=body.rotation.z;
    for(let row=0;row<4;row++) {
      const sign=row<2?-1:1;
      let x=.38,y=0;
      for(let j=0;j<8;j++) {
        const phase=wave-.37*j-.93*(row%2)+sign*.25*bank;
        const angle=j ? (.18+.57*j/7)*sin(phase)+.095*sign*bank*j : 0;
        const c=cos(angle),s=sin(angle),d=.38+.4*j;
        if(j) { x+=.4*c; y+=.4*s; }
        joints[8*row+j].set(c,s,(x-c*d)*unit,(y-s*d)*unit);
      }
    }
  }
  const skin=`
    uniform vec4 joints[32];
    uniform float fold;
    void strokeWing(inout vec3 v,inout vec3 n) {
      float x=abs(v.x)*2.544;
      float f=clamp((x-.38)*2.5,0.,6.9999);
      float chord=clamp((.88-v.z*2.544-.37*x)/max(.38,1.97-.56*x),0.,1.);
      int i=int(f)+(v.x<0.?0:16);
      vec4 bone=mix(mix(joints[i],joints[i+1],fract(f)),
                    mix(joints[i+8],joints[i+9],fract(f)),chord);
      float side=sign(v.x);
      mat2 rot=mat2(bone.x,side*bone.y,-side*bone.y,bone.x);
      v.xy=rot*v.xy+bone.zw*vec2(side,1.);
      v.x*=1.-fold*x*x*.05;
      n.xy=rot*n.xy;
    }`;
  const body=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute float ink;
      uniform float phase,bend;
      varying vec3 p,N,V;
      varying float layer;
      ${skin}
      void main(){
        p=position*2.544;
        layer=ink;
        vec3 pos=position,n=normal;
        if(ink<.5) strokeWing(pos,n);
        float a=max(0.,-position.z-.3027);
        if(a>0. && abs(bend)>.001) {
          pos.x+=(1.-cos(a*bend))/bend;
          pos.z+=a-sin(a*bend)/bend;
        }
        pos.xy+=a*a*vec2(.14*sin(1.138*phase-3.59*a),.085*cos(1.138*phase-3.59*a));
        vec4 v=modelViewMatrix*vec4(pos,1.);
        V=-v.xyz;
        N=normalMatrix*n;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 p,N,V;
      varying float layer;
      uniform float phase,pulse;
      uniform bool azure;
      float line(float v,float w){
        return 1.-smoothstep(w,w+clamp(fwidth(v)*.65,.001,.085),abs(v));
      }
      void main(){
        vec3 eye=normalize(V), n=normalize(N);
        vec3 ray=reflect(-eye,n);
        float rim=pow(1.-min(1.,abs(dot(eye,n))),3.);
        vec3 cyan=vec3(.08,1.,.93), violet=vec3(.68,.28,1.);
        float env=ray.y+.34*ray.x;
        vec3 cold=azure?vec3(.15,.77,1.):cyan;
        vec3 hot=azure?vec3(.41,.69,1.):violet;
        vec3 gold=azure?vec3(.58,.9,1.):vec3(1.,.72,.25);
        vec3 color=azure?vec3(.015,.08,.23):vec3(.045,.022,.13);
        color+=hot*(.13*smoothstep(-.5,.5,env)+.34*line(env-.36,.042));
        color+=vec3(.51,.79,1.)*pow(max(0.,dot(ray,vec3(-.33,.64,.69))),22.);
        color+=rim*mix(hot,cold,.5+.5*n.y)*.56;
        float x=abs(p.x), r=x/3.18;
        if(layer<.5){
          // 断面上の座標で回路を描き、どの姿勢でも外周とともに変形させる。
          float b=exp(-48.*r*r);
          float front=-.83+1.55*pow(r,1.6)-.25*b;
          float back=1.17-.47*r-.38*sin(3.14159*r)+.04*b;
          float span=max(.022,back-front);
          float u=clamp((-2.*p.z-front-back)/span,-1.,1.);
          float wave=.55+.3*sin(9.*r-1.6*phase)+pulse;
          color+=cold*line((u+.969)*span,.041)+gold*line((u+.87)*span,.024);
          color+=hot*line((u-.92)*span,.042);
          float t=(.65-u)/1.32;
          float rib=(x-.53-.63*t-.11*sin(3.14159*t))/(.33-.0296*t);
          float stripe=abs(fract(rib+.5)-.5);
          // 節の星粒を光路からわずかに外す。固定した点なので再生時もちらつかない。
          float star=fract(x*9.);
          float latitude=.58*sin(35.*floor(x*9.));
          color+=smoothstep(.58,.68,x)*gold*line(length(vec2((star-.5)*.19,(u-latitude)*span)),.026);
          if(rib>-.25 && rib<6.25 && t>=0. && t<=1.) {
            vec3 tint=mix(hot,cold,step(1.,mod(floor(rib+.5),2.)));
            color+=hot*.27*line(stripe,.068);
            color+=tint*wave*line(stripe,.028)*smoothstep(.18,.3,t)*(1.-smoothstep(.73,.87,t));
            color+=gold*1.4*line(length(vec2(stripe,(t-.28)*4.)),.095);
          }
          float trace=u+.51-.06*sin(x*6.);
          color+=smoothstep(.54,.7,x)*(gold*line(trace,.012)+hot*(line(trace-.37,.01)+line(trace-.74,.01)));
          color+=gold*line(x-.17-.34*sin(3.14159*(.84-u)/1.6),.02);
        }else if(layer<1.5) color+=hot*.26+gold*line(x-.36-.14*sin(3.94*(p.z-.61)),.023);
        else if(layer<2.5) color=gold*(.76+.55*abs(n.y));
        else if(layer<3.5) color=cold*(1.+.3*pulse)+.39*abs(n.x);
        else if(layer<4.5) color=vec3(.012,.02,.055)+.5*line(p.y-.27,.004);
        else if(layer<5.5) color=gold*1.5;
        else color+=cold*(.4+rim);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  body.frustumCulled=false;
  body.onBeforeRender=stroke;
  // 光輪は別の深度に置き、正面を通った翼から順に環を隠す。
  const points=[],colors=[],faces=[];
  function polar(a,r,c) {
    points.push(r*cos(a),r*sin(a),0);
    colors.push(...c);
  }
  const gold=[1,.53,.08],ivory=[1,.96,.64],amethyst=[.64,.31,1];
  function arc(start,end,segments,r,w,outer,inner) {
    let j=points.length/3;
    for(let i=0;i<=segments;i++,j+=2) {
      const a=start+(end-start)*i/segments;
      polar(a,r+w,outer);
      polar(a,r,inner);
      if(i) faces.push(j-2,j-1,j,j,j-1,j+1);
    }
  }
  arc(0,2*PI,100,.697,.014,ivory,gold);
  for(let i=0;i<12;i++) arc(i*PI/6,(i+.5)*PI/6,5,.702,.011,ivory,gold);
  for(let i=0;i<16;i++) {
    const a=i*PI/8;
    const j=points.length/3, w=i%4 ? .019 : .039;
    polar(a,.704+1.6*w,ivory);
    polar(a-w,.704,gold);
    polar(a,.704-1.6*w,ivory);
    polar(a+w,.704,gold);
    faces.push(j,j+1,j+2,j+2,j+3,j);
  }
  const rim=new T.BufferGeometry();
  rim.setAttribute("position",new T.Float32BufferAttribute(points,3));
  rim.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  rim.setIndex(faces);
  const ring=new T.Mesh(rim,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  root.add(body,ring);

  function glide(view,time,aspect,kick,still,light,group,route=0,reverse=false) {
    const card=view==="card",play=view==="practice";
    const t=still ? .45 : time;
    uniforms.phase.value=t*3.45;
    uniforms.pulse.value=still ? 0 : kick*.55;
    const moving=play && !still;
    const size=moving ? Math.min(aspect*4.1,5.9)*(light ? .73 : 1) :
      card ? Math.min(aspect*3.15,4.35) : play ? Math.min(aspect*.71,.75) :
      group ? Math.min(aspect*1.31,1.27) : Math.min(aspect*2.78,2.68);
    root.position.set(0,0,0);
    body.scale.setScalar(size);
    ring.scale.setScalar(size);
    if(globe) globe.rotation.z=-t*PI/2;
    uniforms.bend.value=0;
    uniforms.fold.value=0;
    if (card || still) {
      const x=group ? .245 : .5, y=group ? .69 : card ? .49 : play ? .5 : .52;
      body.rotation.set(.66,.0912,-.0618,"YXZ");
      body.position.set((x-.5)*aspect*10,(.5-y)*10,0);
      ring.rotation.set(-.36,.12,t*PI/4,"YXZ");
      ring.position.copy(body.position).multiplyScalar(12.5/12);
      ring.position.y+=size*.24;
      ring.position.z=-size*.62;
      return;
    }
    const p=flyOrbit(body,"manta",view,t,aspect,group,route,reverse);
    // 旋回時は尾を内向きの円弧に曲げ、カメラの手前に突き抜けるのを防ぐ。
    const turn=Math.max(0,Math.cos(p));
    uniforms.bend.value=(reverse ? -1 : 1)*(.22+1.32*turn);
    // 機体を横に倒す最接近時だけ翼端を少したたむ。
    uniforms.fold.value=moving ? .2*turn**16+.09*turn**32 : 0;
    // 環は翼の奥行きに追従させず、通過時に機体の中心と重ねる。
    const parallax=12/(12-body.position.z);
    ring.position.set(body.position.x*parallax,body.position.y*parallax,0);
    ring.rotation.set(-.65,reverse ? -.22 : .22,t*.32,"YXZ");
    if(!play) {
      ring.position.set(0,-.016,-.62).applyQuaternion(body.quaternion).multiplyScalar(size).add(body.position);
      ring.quaternion.copy(body.quaternion);
      ring.rotateX(.82);
      ring.rotateZ(t*PI/4);
    }
  }
  // 旋回・退場時も本体と同じ位相でしなる一対の副翼。尾の両側へ扇を開く。
  function buildFans() {
    const p=[],uv=[],tri=[];
    for(const s of [-1,1]) {
      for(let i=0;i<=24;i++) {
        const t=i/24, x=.4+1.26*t;
        for(let j=0;j<=6;j++) {
          const v=j/6, k=p.length/3;
          p.push(s*x*unit,unit*(.05+.15*t+.07*sin(PI*v)*(1-t*t)),
            -unit*(.44+1.55*t+.39*cos(PI*v)*(1-t*t)));
          uv.push(t,v);
          if(i && j) tri.push(k-8,k-7,k,k-8,k,k-1);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.setIndex(tri);
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
      uniforms,side:T.DoubleSide,
      vertexShader:`
        ${skin}
        varying vec2 wing;
        void main(){
          vec3 v=position,n=vec3(0.,1.,0.);
          strokeWing(v,n);
          wing=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
        }`,
      fragmentShader:`
        uniform float phase,pulse;
        varying vec2 wing;
        void main(){
          float t=wing.x,v=wing.y;
          float stripe=abs(v-.52-.13*sin(t*7.));
          float edge=smoothstep(.36,.49,abs(v-.5));
          float shine=.5+.5*sin(12.*t-2.*phase);
          vec3 color=mix(vec3(.08,.035,.3),vec3(.47,.18,.9),v);
          color+=edge*mix(vec3(1.,.64,.09),vec3(.08,1.,.91),v);
          color+=vec3(.33,1.,.95)*(.65+shine+pulse)*(1.-smoothstep(.025,.07,stripe));
          gl_FragColor=vec4(color,1.);
        }`
    }));
    mesh.name="manta-fans";
    mesh.frustumCulled=false;
    return mesh;
  }
  // 傾きの違う二本の軌道を立体的に交差させ、従来の環と一緒に回す。
  function buildGlobe() {
    const positions=[],rgb=[],tri=[];
    for(const s of [-1,1]) {
      const point=(a,r,color)=>{
        const x=r*cos(a),y=r*sin(a);
        positions.push(.87*x-.25*s*y,.5*s*x+.435*y,.866*y);
        rgb.push(...color);
      };
      for(let i=0;i<=80;i++) {
        const a=i*PI/40,k=positions.length/3;
        point(a,1.53,s<0 ? amethyst : gold);
        point(a,1.55,ivory);
        if(i) tri.push(k-2,k-1,k,k,k-1,k+1);
      }
      for(let i=0;i<8;i++) {
        const a=i*PI/4,k=positions.length/3;
        point(a,1.68,ivory);point(a-.04,1.54,gold);
        point(a,1.4,ivory);point(a+.04,1.54,gold);
        tri.push(k,k+1,k+2,k,k+2,k+3);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    geo.setIndex(tri);
    const mesh=new T.Mesh(geo,ring.material);
    // 外環の内側で、二つの小さな環を逆回転させる。
    mesh.scale.setScalar(.42);
    mesh.name="manta-globe";
    return mesh;
  }
  let fans,globe;
  function setForm(rank) {
    if(rank===3) {
      fans??=buildFans();
      globe??=buildGlobe();
      if(!fans.parent) body.add(fans);
      if(!globe.parent) ring.add(globe);
    } else if(fans?.parent) {
      body.remove(fans);
      ring.remove(globe);
    }
    uniforms.azure.value=rank===1;
    if(ring.visible===(rank!==1)) return;
    ring.visible=rank!==1;
    // 静止画の画角計算も、現在の姿の寸法だけを使う。
    if(ring.visible) root.add(ring);
    else root.remove(ring);
  }
  root.setForm=setForm;
  return {root,body,ring,glide,setForm};
}
