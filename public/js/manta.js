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
  // 断面の前後を独立に絞り、後縁にくぼみを持つ菱形の翼にする。
  loft(64,24,0,(t,c,s)=>{
    const x=2*t-1, r=Math.abs(x), muscle=Math.exp(-34*r*r);
    const front=.46-.83*r+.075*muscle;
    const back=-.61+.24*r+.092*sin(PI*r);
    const h=(.047*(1-r)+.117*muscle)*s;
    return [1.25*x,h+.033*(1-r)*c,(front+back+(front-back)*c)/2];
  });
  // 頭鰭の曲がった先端、金の眼窩、光る瞳、背の星形の宝石。
  for(const side of [-1,1]) {
    loft(16,12,1,(t,c,s)=>{
      const radius=.075*(1-t**3);
      return [side*(.17+.064*sin(t*PI)-.03*t)+radius*c,
        .02+.13*t*t-.066*sin(t*PI)+radius*s*.73,.24+.49*t];
    });
    for(const [kind,r,h,z] of [[2,.058,.082,.34],[3,.046,.099,.359],[4,.025,.117,.378]]) {
      loft(6,10,kind,(t,c,s)=>[side*.177+r*c*sin(PI*t),h+r*.73*s*sin(PI*t),z-r*cos(PI*t)]);
    }
  }
  for(const [kind,r,h] of [[2,.139,.152],[3,.093,.187]]) {
    loft(4,4,kind,(t,c,s)=>[r*c*sin(PI*t),h+.055*s*sin(PI*t),.045-r*1.68*cos(PI*t)]);
  }
  loft(40,8,1,(t,c,s)=>{
    const r=.008+.069*(1-t)**4;
    return [r*c,r*s-.036,-.4-t*1.52];
  });
  loft(4,4,2,(t,c,s)=>[.044*c*sin(PI*t),.028*s*sin(PI*t)-.036,-1.76-.24*t]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute("ink",new T.Float32BufferAttribute(ink,1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const uniforms={phase:{value:0},pulse:{value:0},bend:{value:0},fold:{value:0},azure:{value:false}};
  const body=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute float ink;
      uniform float phase,bend,fold;
      uniform bool azure;
      varying vec3 p,N,V;
      varying float layer;
      void main(){
        p=position;
        layer=ink;
        vec3 pos=p,n=normal;
        // 蒼穹は背の宝石と尾の槍を薄く畳み、一枚の翼のように見せる。
        if(azure && ink>1.5 && p.z<.29) {
          if(p.z<0.) pos.xy=vec2(p.x*.34,(p.y+.036)*.38-.036);
          else pos.y*=.64;
        }
        float r=abs(p.x)*.8;
        float beat=phase-3.4*r+1.4*p.z;
        pos.x*=1.-fold*r*r;
        pos.y+=.43*r*r*sin(beat);
        n.x-=sign(p.x)*.344*r*(2.*sin(beat)-3.4*r*cos(beat))*n.y;
        n.z-=.602*r*r*cos(beat)*n.y;
        float a=max(0.,-p.z-.52);
        if(a>0. && abs(bend)>.001) {
          pos.x+=(1.-cos(a*bend))/bend;
          pos.z+=a-sin(a*bend)/bend;
        }
        pos.xy+=a*a*vec2(.14*sin(.74*phase-2.6*a),.085*cos(phase-2.*a));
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
        return 1.-smoothstep(w,w+max(.001,fwidth(v)),abs(v));
      }
      void main(){
        vec3 eye=normalize(V), n=normalize(N);
        vec3 ray=reflect(-eye,n);
        float rim=pow(1.-min(1.,abs(dot(eye,n))),3.);
        vec3 cyan=vec3(.08,1.,.93), violet=vec3(.68,.28,1.);
        float env=ray.y+.34*ray.x;
        if(azure) {
          float r=abs(p.x)*.8;
          float leading=.46-.83*r+.075*exp(-34.*r*r)-p.z;
          float trailing=p.z+.61-.24*r-.092*sin(3.14159*r);
          vec3 ice=vec3(.22,.77,1.),blue=vec3(.025,.31,1.);
          vec3 hull=mix(vec3(.012,.037,.124),vec3(.035,.19,.38),smoothstep(-.7,.65,env));
          hull+=ice*(.4*line(env-.44,.035)+.11*line(env-.34,.14)+.55*rim);
          float swell=.5+.5*cos(8.*r-phase*1.8);
          if(layer<.5) {
            float edge=min(leading,trailing);
            hull+=blue*(.42+swell*.4+pulse)*(1.-smoothstep(.0,.099,edge));
            hull+=ice*(line(edge,.014)+.55*line(leading-.042,.005));
            float bow=p.z+.71*r-.165+.06*sin(4.3*r);
            hull+=smoothstep(.08,.25,r)*(.18+.53*swell)*(ice*line(bow,.007)+blue*line(bow+.036,.016));
          } else if(layer<1.5) hull+=blue*(.15+rim)+ice*line(p.y+.03,.009);
          else if(layer<2.5) hull=blue*(.5+rim);
          else if(layer<3.5) hull=ice*(1.3+pulse);
          else hull=vec3(.01,.03,.09)+line(p.y-.126,.002);
          gl_FragColor=vec4(hull,1.);
          return;
        }
        vec3 color=vec3(.045,.022,.13)+vec3(.095,.045,.21)*smoothstep(-.5,.5,env);
        color+=vec3(.26,.13,.46)*line(env-.36,.064)+vec3(.14,.52,.63)*line(env+.46,.018);
        color+=vec3(.51,.79,1.)*pow(max(0.,dot(ray,vec3(-.33,.64,.69))),22.);
        color+=rim*mix(violet,cyan,.5+.5*n.y);
        float x=abs(p.x),r=.8*x;
        if(layer<.5){
          float edge=.46-.83*r+.075*exp(-34.*r*r)-p.z;
          float seam=p.z+.47*r+.21*abs(r-.42);
          float trace=abs(seam-.106)-.055;
          float nodes=length(vec2(fract(5.*r+.45)-.5,5.*trace));
          float pin=abs(abs(seam+.02)-.124);
          color+=vec3(.52,.35,1.)*line(pin,.0025)*smoothstep(.2,.37,r);
          float wave=pow(.5+.5*cos(11.*r-2.*phase),4.);
          color+=cyan*(.2+.75*wave+pulse)*line(edge-.036,.014);
          color+=violet*(.35+wave+pulse)*line(edge-.088,.006);
          color+=smoothstep(.08,.22,r)*(cyan*line(nodes,.083)+
            violet*line(trace,.007)+cyan*line(seam+.08,.006))*(.55+wave+pulse);
          color+=vec3(1.,.66,.17)*line(abs(p.z-.045)+1.55*x-.302,.008);
          color+=cyan*line(x,.006)*step(p.z,-.29);
        }else if(layer<1.5) color+=cyan*(.24+.66*rim+.33*sin(phase+12.*p.z));
        else if(layer<2.5) color=vec3(1.,.57,.08)+vec3(.5,.46,.72)*abs(n.y);
        else if(layer<3.5) color=cyan*(.86+.3*pulse)+vec3(.52,.54,.68)*abs(n.x);
        else color=vec3(.025,.01,.06)+.85*line(p.y-.126,.002);
        gl_FragColor=vec4(color,1.);
      }`
  }));
  body.frustumCulled=false;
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
  arc(0,2*PI,96,1.38,.024,ivory,gold);
  arc(0,2*PI,96,1.47,.008,gold,amethyst);
  for(let i=0;i<48;i++) {
    const a=i*PI/24;
    arc(a+.018,a+.111,3,1.31,.012,i%3 ? gold : ivory,gold);
    const j=points.length/3, w=i%6 ? .012 : .044;
    polar(a,1.39+4*w,ivory);
    polar(a-w,1.39,gold);
    polar(a,1.39-3*w,ivory);
    polar(a+w,1.39,gold);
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
    const size=moving ? Math.min(aspect*3.65,5.35)*(light ? .73 : 1) :
      card ? Math.min(aspect*2.48,3.05) : play ? Math.min(aspect*.71,.75) :
      group ? Math.min(aspect*1.31,1.27) : Math.min(aspect*2.78,2.68);
    root.position.set(0,0,0);
    body.scale.setScalar(size);
    ring.scale.setScalar(size);
    uniforms.bend.value=0;
    uniforms.fold.value=0;
    if (card || still) {
      const x=group ? .245 : .5, y=group ? .69 : card ? .46 : play ? .5 : .52;
      body.rotation.set(.8574,.0912,-.0618,"YXZ");
      body.position.set((x-.5)*aspect*10,(.5-y)*10,0);
      ring.rotation.set(-.78,.12,t*.32,"YXZ");
      ring.position.copy(body.position).multiplyScalar(12.5/12);
      ring.position.z=-.5;
      return;
    }
    const p=flyOrbit(body,"manta",view,t,aspect,group,route,reverse);
    // 旋回時は尾を内向きの円弧に曲げ、カメラの手前に突き抜けるのを防ぐ。
    const turn=Math.max(0,Math.cos(p));
    uniforms.bend.value=(reverse ? -1 : 1)*(.22+1.32*turn);
    // 機体を横に倒す最接近時だけ翼端を少したたむ。
    uniforms.fold.value=moving ? .2*turn**16 : 0;
    // 環は翼の奥行きに追従させず、通過時に機体の中心と重ねる。
    const parallax=12/(12-body.position.z);
    ring.position.set(body.position.x*parallax,body.position.y*parallax,0);
    ring.rotation.set(-.65,reverse ? -.22 : .22,t*.32,"YXZ");
  }
  // 旋回・退場時も本体と同じ位相でしなる一対の副翼。尾の両側へ扇を開く。
  function buildFans() {
    const p=[],uv=[],tri=[];
    for(const s of [-1,1]) {
      for(let i=0;i<=24;i++) {
        const t=i/24, x=.12+1.03*t;
        const z=-.32-.93*t+.2*sin(PI*t), w=(.115+.15*sin(PI*t))*(1-t**3);
        const y=.02+.25*t*t-.18*sin(PI*t);
        for(let j=0;j<=6;j++) {
          const v=j/6, k=p.length/3;
          p.push(s*x,y+.055*sin(PI*v)*(1-t),z+w*(2*v-1));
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
        uniform float phase,fold;
        varying vec2 wing;
        void main(){
          vec3 v=position;
          float r=abs(v.x)*.8;
          v.x*=1.-fold*r*r;
          v.y+=.36*r*r*sin(phase-3.4*r+1.4*v.z);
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
    // 天球の緯線は正面を横切るので、遠近を含めてもカードの縁に収める。
    mesh.scale.setScalar(.78);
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
