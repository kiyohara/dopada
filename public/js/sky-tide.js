// 遊泳する原版の表面から発生する、星海の大瀑布と極光の翼。
(() => {
  "use strict";

  // 帯と光点を一つの索引付きメッシュにまとめる。position は長さ、幅、部位。
  // 軽量時も先頭の主面と星を残し、奥の層と細かな粒だけを省く。
  function fabric(T,whale,rank) {
    const positions=[], lanes=[], indices=[];
    function band(type,lane,steps) {
      for(let i=0;i<=steps;i++) {
        const n=lanes.length;
        positions.push(i/steps,-1,type,i/steps,1,type);
        lanes.push(lane,lane);
        if(i) indices.push(n-2,n-1,n,n,n-1,n+1);
      }
    }
    function layer(i) {
      if(whale) {
        band(0,i,20);
        for(let j=0;j<2;j++) band(1,i*2+j,56);
      } else {
        for(const side of [-1,1]) band(2,side*(1+i),48);
      }
    }
    function stars(first,last) {
      for(let i=first;i<last;i++) band(3,i,1);
    }
    layer(0);
    stars(0,24*rank);
    const light=indices.length;
    for(let i=1;i<=rank;i++) layer(i);
    stars(24*rank,70+68*rank);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("lane",new T.Float32BufferAttribute(lanes,1));
    geometry.setIndex(indices);
    return {geometry,light};
  }

  const vertexShader=`
    attribute float lane;
    uniform vec3 anchor[4];
    uniform vec2 unit;
    uniform float age, strength, lift, tier, play;
    varying vec3 uvw;
    varying vec4 pigment;
    float hash(float i) {return fract(52.982*fract(i*.06711056));}
    void main() {
      float u=position.x, v=position.y, part=position.z;
      uvw=position;
      float a=age;
      vec3 origin=anchor[0];
      vec2 d=vec2(0.);
      float opacity=1.;
      vec3 ice=vec3(.23,.91,1.), violet=vec3(.52,.27,1.);
      vec3 gold=vec3(1.,.8,.35), tint=ice;
      float bloom=smoothstep(.02,.48,a);
      float reach=(.64+.12*tier)*(.18+.82*bloom);
      // 噴気孔から上がる二重らせん。噴流の先から銀河の腕へ連続させる。
      #ifdef CASCADE
        reach*=1.48+.15*play;
        vec2 center=vec2(-(.55+.34*play)*bloom,lift*smoothstep(0.,.23,a));
        if(part<.5) {
          float f=3.14159*u;
          d=center*vec2(u*u,1.-(1.-u)*(1.-u));
          d.x+=sin(f)*(.065*sin(f*1.5-6.*a+2.1*lane)+.06*(lane-1.));
          d.x+=v*(.055+.108*u);
          tint=mix(ice,vec3(.86,.94,1.),1.-u*.64);
          opacity=(1.-.33*u)*(.94-.12*lane);
        } else if(part<1.5) {
          origin.z-=.012;
          float r=reach*u;
          float theta=lane*3.14159+floor(lane*.5)*.83+5.4*pow(u,.76)-2.55*a;
          d=center+vec2(r*cos(theta),.146*r*sin(theta)+.039*cos(2.*theta)*u);
          d.y+=v*(.046+.074*u);
          tint=mix(ice,violet,smoothstep(.12,.88,u));
          if(lane>5.5) tint=gold;
          opacity=bloom*(1.-smoothstep(.57,1.,u))*(.78-.054*lane);
        } else {
          float k=lane+1., h=hash(k*3.1), r=hash(k*1.47);
          float fall=fract(.94*a+r);
          float angle=6.283*hash(k*2.1)-1.7*a;
          d=center+reach*vec2(cos(angle),.146*sin(angle))*(.1+.96*h);
          float falling=step(.21,h);
          if(r>.41) origin.z-=.014;
          d+=falling*vec2(-.28*fall,-1.65*fall*fall);
          d+=vec2(.006*v,(u-.5)*(.031+falling*.37*fall*r));
          tint=(tier>2.5 && r>.8)?gold:mix(ice,vec3(.94,.87,1.),h);
          opacity=1.4*bloom*sin(3.14159*fall);
        }
      #else
        // 両翼の内外2点を結び、折り返す光幕を翼端の向こうへ流す。
        float seed=lane+1.;
        bool particle=part>2.5;
        bool left=particle ? mod(lane,2.)<.5 : lane<0.;
        vec3 inner=left?anchor[0]:anchor[2], outer=left?anchor[1]:anchor[3];
        float layer=particle?0.:abs(lane)-1.;
        float s=particle?hash(seed*2.56):u;
        float q=particle?fract(a*.65+hash(seed*1.83)):.5+.5*v;
        origin=mix(inner,outer,smoothstep(.0,.83,s));
        float phase=11.*s-3.7*a+layer*1.24;
        float fold=sin(phase)+.39*sin(2.24*phase+2.*a);
        float height=(.6+.19*tier)*(.43+.57*bloom)*(.84+.16*fold);
        float side=left?-1.:1.;
        d.x=side*(reach*.38*s*s+q*(.19+.115*fold+.095*layer));
        d.y=.10*s*fold-.04*layer+height*q*(.95-.3*s);
        d.y-=play*height*q*(1.9-.6*s);
        tint=mix(vec3(.025,1.,.28),vec3(.11,.98,.66),s);
        tint=mix(tint,mix(violet,vec3(1.,.12,.71),s),smoothstep(.04,.65,q+.16*fold));
        if(layer>2.5) tint=mix(gold,violet,smoothstep(.05,.23,q));
        opacity=smoothstep(.0,.14,s)*(1.-smoothstep(.72,1.,s))*(1.-.17*layer);
        if(particle) {
          d+=vec2(.004*v,.047*(u-.5));
          tint=(tier>2.5 && s>.5)?gold:vec3(.66,1.,1.);
          opacity*=sin(3.14159*q);
        }
      #endif
      pigment=vec4(tint,strength*opacity);
      gl_Position=vec4(origin.xy+d*unit,origin.z,1.);
    }
  `;
  const fragmentShader=`
    varying vec3 uvw;
    varying vec4 pigment;
    uniform float age;
    void main() {
      float u=uvw.x, w=abs(uvw.y), power;
      if(uvw.z>2.5) {
        power=(1.-w)*(1.-abs(2.*u-1.))*1.55;
      } else if(uvw.z>1.5) {
        float y=.5+.5*uvw.y;
        float phase=127.*u+6.*sin(14.*u-age*5.)+4.*age;
        float ray=.5+.5*cos(phase);
        float silk=.5+.5*sin(phase*2.3);
        power=(.27+.36*ray+.21*silk+.38*pow(ray,9.))*pow(max(0.,1.-y),1.03)
          +.74*exp(-1350.*(y-.045)*(y-.045));
      } else {
        power=(.57*exp(-5.*w*w)+.84*exp(-98.*w*w))*(.85+.15*cos(u*32.-age*8.));
      }
      gl_FragColor=vec4(pigment.rgb,clamp(power*pigment.a,0.,1.));
    }
  `;

  window.createSkyTide=({T,kind,rank,rig,scene})=>{
    const whale=kind==="whale";
    // 原版の各段階で共通の素体。頂点番号は固定せず、静止姿勢の最寄りを一度だけ探す。
    let skin;
    rig.root.traverse(m=>{
      if(m.isSkinnedMesh && m.material.name===(whale?"Sapphire enamel":"Abyss")) skin=m;
    });
    if(!skin) return null;
    const rest=skin.geometry.attributes.position, point=new T.Vector3();
    const sockets=whale?[[0,.58,-2.3]]:[[-.75,0,-.38],[-2.64,0,-.74],[.75,0,-.38],[2.64,0,-.74]];
    const ids=sockets.map(coords=>{
      const target=new T.Vector3(...coords);
      let best=Infinity, id=0;
      for(let i=0;i<rest.count;i++) {
        const d=point.fromBufferAttribute(rest,i).distanceToSquared(target);
        if(d<best) {best=d;id=i;}
      }
      return id;
    });
    const anchors=Array.from({length:4},()=>new T.Vector3());
    const uniforms={anchor:{value:anchors},unit:{value:new T.Vector2()},age:{value:0},
      strength:{value:0},tier:{value:rank},lift:{value:0},play:{value:0}};
    const {geometry,light}=fabric(T,whale,rank);
    const material=new T.ShaderMaterial({
      uniforms,defines:whale?{CASCADE:1}:{},vertexShader,fragmentShader,
      side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.CustomBlending,
      blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,
      blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor
    });
    material.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,material);
    mesh.name="sky-tide-"+kind;
    mesh.frustumCulled=false;
    mesh.visible=false;
    scene.add(mesh);
    function frame(camera,time,view,scale,quality,enabled) {
      const play=view==="practice";
      const period=whale?10:8;
      const start=play?0:whale?4.02:6.63;
      const age=view==="cinema"?time-start:(time+period-start)%period;
      const end=view==="cinema" && !whale?1.33:1.68;
      mesh.visible=enabled && age>0 && age<end;
      if(!mesh.visible) return;
      // 投影は原版の左右反転・進退場・集合時の配置を含む。深度は発生元に合わせる。
      for(let i=0;i<ids.length;i++) {
        skin.getVertexPosition(ids[i],anchors[i]).applyMatrix4(skin.matrixWorld).project(camera);
      }
      const size=Math.abs(scale)*Math.min(1,camera.aspect/1.15);
      uniforms.unit.value.set(Math.sign(scale)*size/camera.aspect,size);
      uniforms.lift.value=play ? .255 : .43;
      uniforms.play.value=play?1:0;
      uniforms.age.value=age;
      const fade=Math.min(1,age/.14,(end-age)/.55);
      uniforms.strength.value=fade*fade*(3-2*fade)*(play ? .85 : 1)*(quality===0 ? .85 : 1);
      geometry.setDrawRange(0,quality===0?light:geometry.index.count);
      // 画面外の助走・鑑賞終端・マンタの前周から残る光では鳴らさない。
      if(age>=(play ? .13 : .02) && age<.8 && time>=start)
        return Math.floor((time-start)/period);
    }
    return {frame,dispose(){
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    }};
  };
})();
