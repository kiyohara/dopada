"use strict";

// タイルごとの法線で、回転に合わせて反射する光源が移る鏡球。
function buildDisco(T) {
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
  const uniforms={time:{value:0},power:{value:0},glints:{value:1}};
  const mirror=new T.InstancedMesh(tiles,new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 tile;
      varying vec3 n,u,v,eye;
      void main(){
        mat4 mv=modelViewMatrix*instanceMatrix;
        vec4 p=mv*vec4(position,1.);
        vec3 tangent=normalize(vec3(-normal.z,0.,normal.x));
        n=normalize(mat3(mv)*normal);
        u=normalize(mat3(mv)*tangent);
        v=normalize(mat3(mv)*cross(normal,tangent));
        tile=uv;
        eye=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 tile;
      varying vec3 n,u,v,eye;
      uniform float time,power,glints;
      void main(){
        vec2 d=min(tile,1.-tile);
        vec2 aa=clamp(fwidth(tile)*.45,.006,.42);
        vec2 slope=(1.-smoothstep(.045-aa,.115+aa,d))*sign(tile-.5);
        slope*=1.-smoothstep(.04,.23,aa);
        vec3 normalEdge=normalize(n+.32*(slope.x*u+slope.y*v));
        vec3 dir=normalize(eye);
        vec3 r=reflect(dir,normalEdge);
        float a=time*.36;
        float x=r.x*cos(a)+r.z*sin(a);
        float stripe=r.y+.32*x;
        float bar=abs(fract(2.3*stripe)-.5);
        float rim=1.-max(0.,dot(-dir,n));
        vec3 tint=mix(vec3(.49,.24,.96),vec3(.06,.95,1.),.5+.5*x);
        vec3 c=vec3(.025,.065,.16)+tint*(.12+.38*(1.+r.y));
        c+=vec3(.6,.89,1.)*(1.-smoothstep(.02,.135,bar))*(.5+.5*r.z);
        c+=vec3(1.,.67,.34)*smoothstep(.83,.98,-r.x)*(1.-abs(r.y));
        c+=vec3(.5,1.,1.)*rim*rim*rim;
        c+=glints*(1.22+.45*power)*pow(max(0.,dot(r,vec3(-.57,.61,.55))),10.);
        vec2 face=smoothstep(.03-aa,.03+aa,d);
        gl_FragColor=vec4(mix(vec3(.03,.07,.18),c*(1.+.16*power),face.x*face.y),1.);
      }`
  }),6);
  const haze=new T.InstancedMesh(new T.PlaneGeometry(5,5),new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 p;
      uniform float power;
      void main(){
        float radius=max(length(p),.01);
        vec2 v=p/radius;
        for(int i=0;i<3;i++) v=vec2(v.x*v.x-v.y*v.y,2.*v.x*v.y);
        float beam=pow(abs(v.x),16.);
        float a=max(0.,1.-abs(radius-1.04)*.68);
        gl_FragColor=vec4(mix(vec3(.16,.37,1.),vec3(.12,.88,1.),.5+.5*v.y),
                           (1.+.25*power)*((.16+.63*beam)*a*a+.52*pow(a,28.)));
      }`
  }),6);
  mirror.name="mirrorTiles";
  haze.name="mirrorRays";
  mirror.frustumCulled=haze.frustumCulled=false;
  // sky3d は先頭から順に球を表示する。各球に面・光線・輝点の制御を残し、
  // 描画は先頭の球にまとめる。軽量時は光線の描画自体を省く。
  function slot() {
    const ball=new T.Group();
    ball.add(new T.Object3D(),new T.Object3D(),new T.Object3D());
    return ball;
  }
  const balls=Array.from({length:4},slot);
  const first=balls[0], model=new T.Object3D();
  first.add(mirror,haze);
  first.clone=slot;
  // spin の後で降下位置と画質が決まる。シーンの行列更新時点で先頭球の
  // ローカル座標へ変換し、カード・集合鑑賞・練習すべてに同じ配置を使う。
  const update=T.Group.prototype.updateMatrixWorld;
  first.updateMatrixWorld=function(force) {
    if (first.visible) {
      const size=first.scale.x;
      mirror.count=haze.count=0;
      uniforms.glints.value=Number(first.children[2].visible);
      for (const ball of balls) {
        if (!ball.visible) continue;
        model.position.subVectors(ball.position,first.position).divideScalar(size);
        const scale=ball.scale.x/size;
        model.scale.setScalar(scale);
        model.rotation.copy(ball.children[0].rotation);
        model.updateMatrix();
        mirror.setMatrixAt(mirror.count++,model.matrix);
        if (ball.children[1].visible) {
          model.position.z-=.55*scale;
          model.rotation.copy(ball.children[1].rotation);
          model.updateMatrix();
          haze.setMatrixAt(haze.count++,model.matrix);
        }
      }
      haze.visible=haze.count>0;
      mirror.instanceMatrix.needsUpdate=true;
      if (haze.visible) haze.instanceMatrix.needsUpdate=true;
    }
    update.call(this,force);
  };
  return {balls,spin(t,power,angle){
    uniforms.time.value=t;
    uniforms.power.value=power;
    for (const ball of balls) {
      ball.children[0].rotation.set(.21*Math.sin(t),angle,.28,"ZXY");
      ball.children[1].rotation.z=angle*.32;
    }
  }};
}

// 各粒子を過去の時刻でも描き、外輪と少し遅れる金色の内輪に同じ風を当てる。
// 粒子の初速は一度だけ転送。残像の数はインスタンス数で絞る。
function buildFireworks(T) {
  const points=[],colors=[];
  const max = 1600;
  for (let i=0;i<max;i++) {
    const a = Math.random()*2*Math.PI, y = Math.random()*2-1;
    const length = Math.sqrt(1-y*y), speed = 1.2+Math.random()*1.4;
    const v = [speed*length*Math.cos(a),speed*y,speed*length*Math.sin(a)];
    points.push(...v);
    colors.push(Math.random(),i%12,Math.random());
  }
  const uniforms={shots:{value:new Float32Array(12)},slots:{value:0},time:{value:0},aspect:{value:1},density:{value:1},kick:{value:0},history:{value:1}};
  const root = new T.Group();
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geo.setAttribute("seed",new T.Float32BufferAttribute(colors,3));
  geo.instanceCount=1;
  const petals=new T.Points(geo,new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec3 seed;
      uniform float time,aspect,density,kick,history,slots;
      uniform vec2 shots[6];
      varying vec4 tint;
      void main(){
        float trail=float(gl_InstanceID)/history;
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
        float side=mod(serial,2.)*2.-1., z=1.45*sin(serial*7.47);
        float height=2.6-1.17*mod(floor(serial*.5),3.);
        vec3 origin=vec3(vec2(side*aspect*(3.1+.52*sin(serial*4.)),height)*(12.-z)/12.,z);
        float layer=step(.63,seed.z);
        float birth=.117+.097*layer+.018*seed.x;
        float age=f-birth, lag=trail*(.067+.097*seed.x)*smoothstep(0.,.23,age);
        float t=max(0.,age-lag);
        float a=seed.x*6.283185;
        vec3 v=normalize(position);
        if(mod(serial,3.)>1.5 && layer<.5) v=vec3(cos(a),sin(a)*.78,sin(a)*.6);
        else if(mod(serial,3.)>.5 && layer<.5) v=vec3(cos(a),sin(a),seed.z-.3)*(.66+.34*abs(cos(a*2.5)));
        float speed=mix(2.7,1.53,layer)*(.91+.09*sin(22.*a));
        vec3 p=origin+v*speed*(1.-exp(-5.6*t));
        p.y-=t*t*(5.+1.7*seed.z);
        p.x+=.55*t*t;
        float fade=(1.-smoothstep(.4,.8,age+.13*seed.x))*(1.-.94*trail);
        float flicker=.71+.29*sin(512.*seed.x+f*45.);
        vec3 hue=mix(vec3(.02,.67,1.),vec3(.61,.2,1.),mod(serial,2.));
        vec3 gold=vec3(1.,.52,.075);
        vec3 c=mix(gold,hue,smoothstep(.025,.21,t)*(1.-layer));
        c=mix(c,gold,smoothstep(.22,.6,t));
        float size=mix(5.2+seed.z*4.,2.8,trail);
        float light=(trail==0.?1.22:.56)*fade*flicker;
        if(age<0.){
          float climb=max(0.,1.-(f-.05*trail)/.117);
          p=origin+vec3(side*climb*.68,-6.6*climb*climb,0.);
          p.x+=.18*(seed.x-.5)*trail;
          light=seed.x<.13 && f<.117 ? .32*fade : 0.;
          size=9.-trail*5.;
        }
        if(t<.1 && trail>0. && age>=0.) light*=smoothstep(0.,.1,t);
        vec4 screen=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*screen;
        gl_PointSize=clamp((size+kick*1.5)*density*12./(-screen.z),1.,20.);
        tint=vec4(c,light);
      }`,
      fragmentShader:`
      varying vec4 tint;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float a=max(0.,1.-r);
        gl_FragColor=vec4(tint.rgb+vec3(.82)*pow(a,5.),tint.a*(a*a+.12*a));
      }`
    }));
  petals.frustumCulled=false;
  root.add(petals);
  return {root,update(t,aspect,density,count,power,volley,rank){
    uniforms.slots.value=volley ? rank*2 : 0;
    if (volley) uniforms.shots.value=volley.launches;
    uniforms.time.value=t;
    uniforms.aspect.value=aspect;
    uniforms.density.value=density;
    uniforms.kick.value=power;
    geo.setDrawRange(0,count);
    geo.instanceCount=density<.85 ? 3 : 13;
    uniforms.history.value=geo.instanceCount-1;
  }};
}
