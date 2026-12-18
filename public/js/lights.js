"use strict";

// タイルごとの法線で、回転に合わせて反射する光源が移る鏡球。
function buildDisco(T) {
  const root = new T.Group();
  const tiles = new T.BufferGeometry();
  const positions = [], uv = [], normals = [];
  const rows = 16, columns = 32;
  function project(u,v) {
    return [Math.cos(u)*Math.sin(v),Math.cos(v),Math.sin(u)*Math.sin(v)];
  }
  for (let y=0;y<rows;y++) for(let x=0;x<columns;x++) {
    const angle = Math.PI/rows;
    const n = project((x+.5)*angle,(y+.5)*angle);
    for(const [u,v] of [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]]) {
      positions.push(...project((x+u)*angle,(y+v)*angle));
      normals.push(...n);
      uv.push(u,v);
    }
  }
  const attribute = (values,size) => new T.Float32BufferAttribute(values,size);
  tiles.setAttribute("position",attribute(positions,3));
  tiles.setAttribute("normal",attribute(normals,3));
  tiles.setAttribute("uv",attribute(uv,2));
  const uniforms = {time:{value:0},power:{value:0}};
  const mirror = new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 tile;
      varying vec3 reflection, n;
      void main() {
        vec4 v = modelViewMatrix * vec4(position,1.);
        tile = uv;
        n = normalize(normalMatrix * normal);
        reflection = reflect(normalize(v.xyz),n);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader:`
      varying vec2 tile;
      varying vec3 reflection, n;
      uniform float time,power;
      void main() {
        vec3 r=normalize(reflection);
        float hue = r.x*1.7+r.y*2.3+r.z*.8+time*.7;
        vec3 prism = .53+.47*cos(hue+vec3(0.,2.1,4.2));
        float stripe = pow(abs(sin(5.*r.y+2.*r.x+time*.35)),6.);
        float gleam = pow(max(0.,dot(n,normalize(vec3(-.33,.43,.84)))),32.);
        float rim = pow(1.-abs(n.z),2.);
        vec2 d=min(tile,1.-tile);
        vec2 aa = clamp(fwidth(tile)*.5,.012,.4);
        vec2 mask = smoothstep(.045-aa,.045+aa,d);
        float border = mask.x*mask.y;
        vec3 c = (.43+.53*stripe+power*.22)*prism + vec3(.09,.14,.22);
        c += stripe*.19 + gleam*1.7+vec3(.34,.76,1.)*rim;
        gl_FragColor=vec4(mix(vec3(.08,.09,.2),c,border),1.);
      }`
  });
  const sphere = new T.Mesh(tiles,mirror);
  root.add(sphere);
  const rays = new T.BufferGeometry();
  const vertices = [], colors = [], fade = [];
  for(let i=0;i<15;i++) {
    const a = i*Math.PI*2/15, radius = 4+1.8*Math.sin(i*13);
    const color = new T.Color().setHSL(i/15,1,.61);
    // 光線は球の背面から出し、手前の鏡に隠れるようにする。
    vertices.push(0,0,-.3,radius*Math.cos(a-.057),radius*Math.sin(a-.057),-2,
      radius*Math.cos(a+.057),radius*Math.sin(a+.057),-2);
    for (let j=0;j<3;j++) colors.push(color.r,color.g,color.b);
    fade.push(.84,0,0);
  }
  rays.setAttribute("position",attribute(vertices,3));
  rays.setAttribute("tint",attribute(colors,3));
  rays.setAttribute("fade",attribute(fade,1));
  const beams = new T.Mesh(rays,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 tint; attribute float fade; varying vec4 c; uniform float power;
      void main(){c=vec4(tint,fade*(.75+power*.32));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec4 c; void main(){gl_FragColor=c;}`
  }));
  root.add(beams);
  const glints = new T.BufferGeometry();
  glints.setAttribute("position",attribute([-.38,.48,.84,.69,.56,.48,-.72,-.6,.49],3));
  const glint = new T.Points(glints,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms,
    vertexShader:`uniform float time,power;void main(){
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=22.+11.*sin(3.*time+8.*position.x)+power*14.;
    }`,
    fragmentShader:`void main(){vec2 p=abs(gl_PointCoord-.5)*2.;
      float a=max(0.,1.-length(p));
      gl_FragColor=vec4(vec3(.9,1.,1.),a*a+pow(a, .7)*exp(-p.x*p.y*110.));}`
  }));
  root.add(glint);
  const balls = [root,root.clone(),root.clone(),root.clone()];
  return {balls,spin(t,power,angle){
    uniforms.time.value=t;
    uniforms.power.value=power;
    for (const ball of balls) {
      ball.children[0].rotation.set(.21*Math.sin(t),angle,.28,"ZXY");
      ball.children[1].rotation.z = angle*.43;
    }
  }};
}

// 速度を球面上に分布させ、GPU側で放物線と空気抵抗を計算する。
// 同じ初速を持つ光点と残像をまとめて描く。粒子数の調整でバッファを作り直さない。
function buildFireworks(T) {
  const points = [], lines = [], colors = [], seeds = [];
  const max = 1600;
  for (let i=0;i<max;i++) {
    const a = Math.random()*2*Math.PI, y = Math.random()*2-1;
    const length = Math.sqrt(1-y*y), speed = 1.2+Math.random()*1.4;
    const v = [speed*length*Math.cos(a),speed*y,speed*length*Math.sin(a)];
    points.push(...v);
    lines.push(...v,...v);
    colors.push(Math.random(),i%12,Math.random());
    seeds.push(...colors.slice(-3),...colors.slice(-3));
  }
  const uniforms={shots:{value:new Float32Array(12)},slots:{value:0},time:{value:0},aspect:{value:1},density:{value:1},kick:{value:0}};
  const root = new T.Group();
  function make(trail) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(trail?lines:points,3));
    geo.setAttribute("seed",new T.Float32BufferAttribute(trail?seeds:colors,3));
    const material = new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,
      defines:trail ? {TRAIL:1} : {},
      vertexShader:`
        attribute vec3 seed;
        uniform float time,aspect,density,kick;
        uniform vec2 shots[6];
        uniform float slots;
        varying vec4 tint;
        void main(){
          // 鑑賞だけは自動で打ち上げる。練習では最新の正解に対応する枠を使う。
          float slot=mod(seed.y,4.);
          float cycle=time*.52+slot*.25;
          float serial=slot+floor(cycle)*4.;
          float f=fract(cycle);
          if(slots>0.){
            vec2 shot=shots[int(mod(seed.y,slots))];
            f=(time-shot.x)/1.65;
            serial=shot.y;
            if(f<0. || f>1.) {
              gl_Position=vec4(2.,2.,2.,1.);
              gl_PointSize=1.;
              tint=vec4(0.);
              return;
            }
          }
          float side=mod(serial,2.)*2.-1.;
          float z=1.45*sin(serial*7.47);
          float height=2.6-1.17*mod(floor(serial*.5),3.);
          vec3 origin=vec3(vec2(side*aspect*(3.1+.52*sin(serial*4.)),height)*(12.-z)/12.,z);
          float alpha=1.-smoothstep(.61,1.,f+seed.z*.12);
          float t=f;
          #ifdef TRAIL
            if(gl_VertexID%2==1) {t=max(0.,t-.068-seed.x*.05);alpha*=.08;}
          #endif
          float climb=max(0.,1.-t/.117);
          origin.y-=6.6*climb*climb;
          origin.x+=side*climb*.68;
          float age=max(0.,t-.117);
          // 球、傾いた環、花弁の輪郭。空気抵抗で広がりが緩み、重力で尾が垂れる。
          vec3 v=position;
          float shape=mod(serial,3.);
          float a=seed.x*6.283185;
          if(shape>1.5) v=vec3(cos(a),sin(a)*.78,sin(a)*.6)*(2.3+.3*seed.z);
          else if(shape>.5) v=vec3(cos(a),sin(a),seed.z-.5)*(1.6+.94*abs(cos(a*2.5)));
          vec3 offset=v*(1.-exp(-age*6.))*(.96+.045*slots);
          offset.z*=1.6;
          vec3 p=origin+offset;
          p.y-=age*age*(3.8+seed.z*2.);
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp((3.+seed.z*6.+kick*2.)*density*12./(-view.z),1.,20.);
          vec3 hue=.59+.41*cos(vec3(0.,2.1,4.2)+serial*1.93+seed.x*1.25);
          float sparkle=.76+.24*sin(seed.x*354.+f*61.);
          tint=vec4(mix(vec3(1.,.84,.42),hue,smoothstep(.11,.25,f)),alpha*sparkle);
        }`,
      fragmentShader:`varying vec4 tint;
        void main(){
          #ifdef TRAIL
            gl_FragColor=tint;
          #else
            float k=1.-2.*length(gl_PointCoord-.5);
            gl_FragColor=vec4(tint.rgb+pow(max(0.,k),4.),tint.a*smoothstep(0.,.85,k));
          #endif
        }`
    });
    const shape = trail ? new T.LineSegments(geo,material) : new T.Points(geo,material);
    shape.frustumCulled=false;
    root.add(shape);
    return geo;
  }
  const heads = make(false), tails = make(true);
  return {root,update(t,aspect,density,count,power,volley,rank){
    uniforms.slots.value=volley ? rank*2 : 0;
    if (volley) uniforms.shots.value=volley.launches;
    uniforms.time.value=t;
    uniforms.aspect.value=aspect;
    uniforms.density.value=density;
    uniforms.kick.value=power;
    heads.setDrawRange(0,count);
    tails.setDrawRange(0,count*2);
  }};
}
