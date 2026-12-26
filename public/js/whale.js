"use strict";

// 天空のクジラ。設計寸法は全長1000、頂点の格納時に全長1に換算。
// 鼻先 +Z、背 +Y。泳ぐ軌道と画面上の大きさは呼び出し側で決める。
function buildWhale(T) {
  const root = new T.Group();
  const skin = new T.MeshPhongMaterial({
    vertexColors:true, specular:0x384663, shininess:32
  });
  const pearl = new T.MeshBasicMaterial({color:0xd9c79f});
  const {sin,cos,PI} = Math;
  const smooth = (a,b,v) => T.MathUtils.smoothstep(v,a,b);
  const mix = (a,b,t) => new T.Color(a).lerp(new T.Color(b),t);
  const ink = 0x101c50, blue = 0x2554a2, silver = 0xd8f3ff;

  // 断面間を補間。端では同じ制御点を重ねる。
  function sample(rows,t) {
    const i = Math.min(rows.length-2,Math.floor(t)), u = t-i;
    const a=rows[Math.max(0,i-1)], b=rows[i], c=rows[i+1], d=rows[Math.min(rows.length-1,i+2)];
    return b.map((v,j) => v+.5*u*(c[j]-a[j]+u*(2*a[j]-5*v+4*c[j]-d[j]+u*(3*(v-c[j])+d[j]-a[j]))));
  }
  // 各断面を閉じた輪でつないで頂点と法線を共有する。
  function part(name,material,draw) {
    const xyz=[], rgb=[], faces=[];
    function loft(steps,sides,section,reverse=false) {
      for (let i=0;i<=steps;i++) {
        const at=section(i/steps), start=xyz.length/3;
        for (let j=0;j<sides;j++) {
          const [x,y,z,col]=at(j/sides);
          xyz.push(x/1000,y/1000,z/1000);
          if (material.vertexColors) rgb.push(col.r,col.g,col.b);
          if (!i) continue;
          const a=start+j, b=start+(j+1)%sides;
          if (reverse) faces.push(a-sides,a,b-sides, b-sides,a,b);
          else faces.push(a-sides,b-sides,a, b-sides,b,a);
        }
      }
    }
    function oval(x,y,z,w,h,l,color,detail=8) {
      const col=new T.Color(color);
      loft(detail/2,detail,t=>{
        const r=sin(PI*t);
        return u=>[x+w*r*sin(2*PI*u),y+h*r*cos(2*PI*u),z+l*cos(PI*t),col];
      });
    }
    draw(loft,oval);
    const geo=new T.BufferGeometry();
    geo.setIndex(faces);
    geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    if (rgb.length) geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material);
    mesh.name=name;
    root.add(mesh);
    return mesh;
  }

  // 鼻から尾柄までの Z、半幅、背、腹、口の高さ。顎先を広く、頭頂を低く保つ。
  const body=[
    [500,0,12,12,12],[498,17,17,3,13],[490,34,23,-10,14],
    [465,55,30,-30,14],[420,73,38,-52,10],[365,86,50,-73,1],
    [307,93,69,-88,-12],[249,98,87,-99,-17],[175,101,98,-105,-11],
    [85,99,104,-101,-3],[0,92,101,-91,3],[-90,78,91,-74,8],
    [-171,60,76,-53,10],[-223,47,66,-39,13],[-282,32,52,-26,14],
    [-350,19,35,-14,11],[-393,16,24,-9,8],[-424,18,15,-3,6],[-444,0,6,6,6]
  ];
  const section=t=>sample(body,t);
  function hull(loft,oval) {
    loft((body.length-1)*3,80,t=>{
      const [z,w,top,bottom,lip]=section(t*(body.length-1));
      const jaw=smooth(240,305,z), folds=smooth(30,265,z)*(1-smooth(459,500,z));
      return u=>{
        const f=Math.round(80*Math.min(u,1-u)), side=u>.5?-1:1;
        const upper=f<16, a=upper?f/16:(f-16)/24;
        const angle=PI*.5*a;
        const x=upper?sin(angle):cos(angle);
        const groove=upper?0:folds*smooth(0,.18,a)*Math.pow(cos(a*6*PI),6);
        const cut=f===16?jaw:0;
        const y=upper?lip+(top-lip)*cos(angle):lip+(bottom-lip)*sin(angle);
        // 下顎だけをわずかに前へ張り出させ、長い口と畝を分ける。
        const ledge=upper?0:.043*jaw*smooth(0,.09,a)*(1-smooth(.1,.44,a));
        const r=1+ledge-.022*groove-.032*cut;
        const shade=upper?mix(ink,blue,a*a):mix(blue,silver,smooth(.01,.48,a+.16*jaw));
        // 空の紫の環境光の下でも、喉の銀色を残す。
        const bounce=upper?0:smooth(.05,.82,a);
        shade.r*=1+1.5*bounce;
        shade.g*=1+2.5*bounce;
        shade.lerp(new T.Color(0x34537a),.63*groove).lerp(new T.Color(0x040b21),cut);
        return [side*w*x*r,lip+(y-lip)*(1-.016*groove),z+66*ledge*smooth(335,460,z)*smooth(0,32,w),shade];
      };
    });
    for (const s of [-1,1]) {
      // 口元は顔を回り込む細い弧。左右とも顎の断面に沿わせる。
      const mouth=new T.Color(0x060e23);
      loft(28,8,t=>{
        const [z,w,,,lip]=section(6.8*t), r=2.1*(1-smooth(.75,1,t));
        return u=>[s*w+r*sin(2*PI*u),lip+r*cos(2*PI*u),z,mouth];
      });
      // 上顎のこぶ、まぶたと小さな琥珀色の虹彩。
      for (let i=0;i<8;i++) {
        const [z,w,top,,lip]=section(2+i*.53);
        oval(s*w*.83,lip+(top-lip)*.54,z,4,3.7,5.3,0x375a7c);
      }
      oval(s*94,-10,265,6,8,15,0x132341,12);
      oval(s*98,-10,266,3.6,4.7,7.3,0xffc45c,12);
      oval(s*100,-10,267,2.6,4,5,0x050e22,12);
      oval(s*102,-8.6,268,1,1.1,1.5,0xfff5d5);
      oval(s*96,-4.5,264,3.4,2.4,13,0x315475);
    }
    // 背びれは尾寄りの小さな鎌形。
    const dorsal=[[-156,64,56,15],[-170,80,37,10],[-197,96,16,5],[-221,104,0,0]];
    loft(12,12,t=>{
      const [z,y,l,w]=sample(dorsal,3*t);
      return u=>[w*sin(2*PI*u),y,z+l*cos(2*PI*u),mix(ink,blue,t)];
    });
  }
  // 胸びれは、肩から外へ一度深く沈んで先端が反り上がる。結晶も同じ断面を使う。
  function pectoral(loft,s,uv) {
    for(let j=0;j<(uv?3:1);j++) {
      loft(16,8,t=>{
        const x=79+((uv?342:245)-45*j)*t;
        const y=-36-67*t-47*sin(PI*t)+25*j*t+20*t**4;
        const z=198-(259+53*j)*t-60*j+39*sin(PI*t);
        const chord=(j?21:55)*(1-t)**.55*(1+.24*sin(2*t*PI));
        return u=>{
          const k=cos(2*PI*u), h=sin(2*PI*u);
          if(uv) uv.push(t,k);
          const tint=uv ? null : mix(blue,k>.98?0xffde8c:0xa5faff,k>.98||h<0 ? .89 : t);
          return [s*x,y+.27*chord*h+11*k*sin(PI*t),z+chord*k,tint];
        };
      },s>0);
    }
  }
  const trunk=part("whale-body",skin,(loft,oval)=>{
    hull(loft,oval);
    // 左右の尾葉は水平に開き、中央の切れ込みから後縁へ弧を描く。
    for(const s of [-1,1]) {
      loft(24,10,t=>{
        const w=(26.5+37.3*sin(PI*t)**.65)*(1-t**3);
        const z=-402.5-97.5*t**1.4-14.4*sin(2*PI*t);
        return u=>{
          const k=cos(2*PI*u), b=sin(2*PI*u);
          const y=17*t*t+(7.3*k-9.5)*sin(PI*t)+.21*w*b;
          const col=mix(b>0?blue:0xa5faff,0x337ae5,t);
          if(Math.abs(k)>.98) col.set(k>0 ? 0xa5faff : 0xffc45c);
          return [s*196*t,y,z+w*k,col];
        };
      },s>0);
    }
  });
  const fins=[-1,1].map(s=>part("whale-fin",skin,loft=>pectoral(loft,s)));

  // Lv.1 の白金の線。体表を基準にして、形態ごとの装飾を本体から分ける。
  const marks=part("whale-markings",pearl,(loft,oval)=>{
    for (const s of [-1,1]) {
      function point(t) {
        const [z,w,top,,lip]=section(7.6+7.5*t);
        const a=1.39-.28*sin(t*2*PI)-.22*t;
        return [s*(w*sin(a)+.6),lip+(top-lip)*cos(a),z];
      }
      loft(48,6,t=>{
        const [x,y,z]=point(t), r=1.35*sin(t*PI)**.55;
        return u=>[x+r*sin(2*PI*u),y+r*cos(2*PI*u),z];
      });
      for (const t of [.06,.12,.18,.56,.82]) {
        const [x,y,z]=point(t);
        oval(x,y,z,2.1,2.6,t===.12?7:4,0xffffff);
      }
    }
  });

  // 頭部を固定し、肩から尾柄まで断面の接線を積分する。尾びれは上下動の
  // 折り返しに先行して迎角を変える。各部の変換は一姿勢につき一度だけ求める。
  const stations=[.16,.085,-.011,-.102,-.186,-.264,-.336,-.397];
  const bones=stations.map(()=>new T.Matrix4());
  const pivot=new T.Vector3(), step=new T.Vector3(), angles=new T.Euler();
  function articulate(phase,turn,bend,tail) {
    pivot.set(0,.01,stations[0]);
    for(let i=0;i<bones.length;i++) {
      const z=stations[i], d=(.5-z)*8.31, t=i/(bones.length-1);
      const wave=phase-.64*d;
      const pitch=phase==null ? t*bend+t**4*tail :
        .44*(d/7.5)**2*sin(wave)*smooth(0,.35,t)+(t===1 ? .37*cos(wave) : 0);
      const bone=bones[i].makeRotationFromEuler(angles.set(pitch,-.34*t*turn,-.15*t*turn,"YXZ"));
      step.set(0,-.01,-z).applyMatrix4(bone).add(pivot);
      bone.setPosition(step);
      if(t<1) pivot.set(0,.01,stations[i+1]).applyMatrix4(bone);
    }
  }
  // 断面間を線形補間。同じ関節を使う頂点をまとめて、フレーム内の配列生成を避ける。
  function spine(mesh,anchors) {
    const {position,normal}=mesh.geometry.attributes;
    const p=position.array.slice(), n=normal.array.slice();
    const groups=new Map();
    for(let i=0;i<p.length;i+=3) {
      const z=anchors ? anchors[i/3] : p[i+2];
      if(z>=stations[0]) continue;
      let j=1;
      while(j<stations.length-1 && z<stations[j]) j++;
      const w=Math.min(1,(stations[j-1]-z)/(stations[j-1]-stations[j]));
      if(!groups.has(z)) groups.set(z,{a:bones[j-1].elements,b:bones[j].elements,w,indices:[]});
      groups.get(z).indices.push(i);
    }
    const rows=Array.from(groups.values()), m=new Float64Array(16);
    mesh.geometry.boundingSphere=new T.Sphere(new T.Vector3(),.9);
    return ()=>{
      for(const {a,b,w,indices} of rows) {
        for(let k=0;k<16;k++) m[k]=a[k]+(b[k]-a[k])*w;
        for(const i of indices) {
          for(let k=0;k<3;k++) {
            position.array[i+k]=m[k]*p[i]+m[k+4]*p[i+1]+m[k+8]*p[i+2]+m[k+12];
            normal.array[i+k]=m[k]*n[i]+m[k+4]*n[i+1]+m[k+8]*n[i+2];
          }
        }
      }
      position.needsUpdate=normal.needsUpdate=true;
    };
  }
  // 星海の胸びれ。翼端へ分かれる三枚の結晶を片側一つのバッファにまとめる。
  // 肩の原点と回転は従来の胸びれと共通。面の法線で反射、断面上の位置で縁の光を描く。
  function crystal(s,material) {
    const uv=[];
    const mesh=part("whale-crystal",material,loft=>pectoral(loft,s,uv));
    mesh.geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    return mesh;
  }

  function upgrade() {
    const glow={value:0}, phase={value:0};
    const glass=new T.ShaderMaterial({
      uniforms:{glow,phase},transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 angle;
        varying float rim;
        void main(){
          angle=uv;
          vec4 v=modelViewMatrix*vec4(position,1.);
          rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`
        varying vec2 angle;
        varying float rim;
        uniform float glow,phase;
        void main(){
          float u=angle.x,v=angle.y;
          float edge=smoothstep(.85,.98,abs(v));
          float ray=abs(v-.62+1.44*u);
          float cut=1.-smoothstep(.01,.039,ray);
          float prism=pow(.5+.5*cos(15.*u-3.*v-phase),6.);
          vec3 c=mix(vec3(.11,.21,.67),vec3(.02,.86,1.),.5+.5*v);
          c+=vec3(.41,.21,.58)*prism+vec3(.46,.68,.78)*rim*rim;
          c+=vec3(.64,1.,1.)*(cut+.22*glow);
          c=mix(c,v>0.?vec3(1.,.81,.31):vec3(.61,1.,1.),edge);
          gl_FragColor=vec4(c,.59+.32*edge+.17*prism+.19*rim);
        }`
    });
    const wings=[crystal(-1,glass),crystal(1,glass)];

    // 三筋の星雲が背を巡る。星粒も同じ曲面と背骨の変形に追従。
    const dust=new T.ShaderMaterial({
      vertexColors:true,uniforms:{phase,glow},transparent:true,depthWrite:false,
      vertexShader:`
        varying vec3 tint;
        void main(){
          tint=color;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        uniform float phase,glow;
        void main(){
          if(tint.b>=0.) {
            gl_FragColor=vec4(sqrt(tint)*(1.+.22*glow),1.);
            return;
          }
          float t=tint.r,v=tint.g;
          float drift=sin(23.*t+5.*v+phase);
          float density=clamp(1.-abs(v+.18*drift),0.,1.)*sin(3.14159*t);
          vec3 haze=mix(vec3(.28,.14,1.),vec3(.06,.82,1.),.5+.5*drift);
          gl_FragColor=vec4(haze+density*density*.28,density*(.22+.18*glow));
        }`
    });
    const sky=part("whale-galaxy",dust,(loft,oval)=>{
      for(const s of [-1,1]) {
        function spot(t,offset,depth=1.8) {
          const [z,w,top,,lip]=section(7.18+9*t);
          const a=1.2-.19*sin(8.8*t)-.18*t+offset;
          return [s*(w+depth)*sin(a),lip+(top-lip+depth)*cos(a),z];
        }
        // 負の青成分を目印に、星粒と同じ描画で薄い星雲の帯を重ねる。
        loft(28,6,t=>u=>{
          const v=cos(2*PI*u);
          const coords=spot(t,.43*v,1.25+.7*sin(2*PI*u));
          return [...coords,{r:t,g:v,b:-1}];
        },s>0);
        for(let j=-1;j<=1;j++) {
          loft(20,4,t=>{
            const [x,y,z]=spot(t,-.2*(j+1)+.09*sin(8.8*t+j));
            const r=(j?1.2:2.1)*sin(PI*t)**.5;
            const color=mix(j===1?0xffbf43:0x19ffd9,0xb8ffff,.3+.3*sin(17*t+j));
            return u=>[x+r*sin(2*PI*u),y+r*cos(2*PI*u),z,color];
          });
        }
        // 金と氷色の二筋を、背から尾の左右へ渡す。
        for(let i=0;i<2;i++) {
          const col=new T.Color(i?0xa5faff:0xffc45c);
          loft(28,4,t=>{
            const x=51+(73-28*i)*t+32*sin(PI*t);
            const y=71*(1-t)+30*sin(PI*t+i*.7);
            return u=>[s*x+2*cos(2*PI*u),y+2*sin(2*PI*u),-11-434*t,col];
          });
        }
        for(let i=0;i<52;i++) {
          const [x,y,z]=spot((i*29%67)/67,.57*sin(12.17*i)*cos(7.31*i));
          const size=i%9 ? 1.6 : 3.9;
          oval(x,y,z,size,size,size,i%3?0xa2ffff:0xffe6a5,4);
          if(i%9===0) {
            oval(x,y,z,1.2,8,1.2,0xfff9e7,4);
            oval(x,y,z,1,1,10,0xfff9e7,4);
          }
        }
      }
    });
    const sweep=spine(sky);

    // 尾端の水流を三本ずつ、一回で描く。位相は尾の関節から復元し、壁時計に依存しない。
    const stream=new T.ShaderMaterial({
      uniforms:{phase,glow},side:T.FrontSide,transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 coord;
        void main(){
          coord=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 coord;
        uniform float phase,glow;
        void main(){
          float t=coord.x,v=abs(coord.y);
          float x=abs(fract(4.*t-phase*.47746483)-.5)*3.;
          float star=1.-smoothstep(.72,1.,min(x+v*6.,v+x*6.));
          float veil=(1.-v)*(1.-v);
          float core=1.-smoothstep(.06,.11,v);
          vec3 c=mix(vec3(.12,.38,1.),vec3(.54,1.,1.),core)+star;
          gl_FragColor=vec4(c,(1.-smoothstep(.42,1.,t))*(star+.55*core+veil*(.35+.3*glow)));
        }`
    });
    const uv=[];
    const wake=part("whale-stardust",stream,loft=>{
      for(const s of [-1,1]) for(let j=0;j<3;j++) {
        loft(18,4,t=>{
          const x=188-43*j+68*t, y=14-j*8+46*t*t+6*sin(5*t+j);
          uv.push(t,1,t,-1,t,1,t,-1);
          return u=>[s*(x+11*cos(2*PI*u)),y+12*sin(2*PI*u),-481+19*j-t*(153-18*j)];
        });
      }
    });
    wake.geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    const trail=spine(wake);
    return {wings,sky,wake,sweep,trail,glow,phase};
  }

  // 背骨の左右から帆を張る。星の列も同じ背骨に沿わせ、尾を振っても浮かせない。
  function aurora() {
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    const anchors=[],panels=[],rows=14,sides=10;
    const colors=[0x4726db,0xc147fa,0xff81cf,0x55fbe3,0xc8ffff].map(c=>new T.Color(c));
    const mesh=part("whale-aurora",material,(loft,oval)=>{
      for(const side of [-1,1]) {
        for(let i=0;i<3;i++) {
          const foot=148-i*131;
          panels.push({start:anchors.length,side,i});
          loft(rows,sides,t=>{
            const flare=sin(t*PI);
            const z=foot-(171-16*i)*t**1.75;
            const y=86-19.5*i+(184-23*i)*t-25*(1-t)**4;
            const x=side*(25+(97+25*i)*t**1.8+20*flare);
            const width=(54+16*flare)*(1-t**3);
            return u=>{
              anchors.push(foot/1000);
              const v=cos(2*PI*u), k=Math.max(0,Math.min(4,4*t+.44*v)), j=Math.min(3,Math.floor(k));
              const col=colors[j].clone().lerp(colors[j+1],k-j);
              if(v>.98 || v<-.98) col.set(v>0 ? 0xffdf86 : 0x97ffff);
              return [x+side*6*sin(2*PI*u)*(1-t),y+v*11*flare,z+v*width,col];
            };
          },side>0);
        }
      }
      // 脊の中央を走る星図。金色の星の間を小さな星で結ぶ。
      for(let i=0;i<=24;i++) {
        const t=i/24,z=282-648*t, y=109+214*sin(PI*t)-57*t;
        const r=i%4===0 ? 12 : 4;
        oval(0,y,z,r,r,r,0xffe597,4);
        if(i%4===0) {
          oval(0,y,z,3,24,3,0xfffced,4);
          oval(0,y,z,3,3,19,0xfffced,4);
        }
      }
    });
    const p=mesh.geometry.attributes.position.array;
    while(anchors.length<p.length/3) anchors.push(p[3*anchors.length+2]);
    const follow=spine(mesh,anchors);
    function flex(phase) {
      follow();
      // 帆の根元は背骨に固定。高い先端ほど水流に遅れて傾く。
      for(const {i,start,side} of panels) {
        const sway=.12*sin(phase-1.3-.46*i)+.06*side;
        const sweep=.12*sin(phase-.7*i);
        for(let j=0;j<(rows+1)*sides;j++) {
          const offset=3*(start+j), lever=.18*(Math.floor(j/sides)/rows)**2;
          p[offset]+=lever*sway;
          p[offset+2]+=lever*sweep;
        }
      }
    }
    return {mesh,flex};
  }
  let sails;
  let stars=null, active=fins;
  // 静止配置では全子メッシュの頂点を計測するため、非表示の姿はツリーから外す。
  function include(mesh,on) {
    if(mesh.visible===on) return;
    mesh.visible=on;
    if(on) root.add(mesh);
    else root.remove(mesh);
  }
  function setForm(rank,light=false) {
    const evolved=rank>=2;
    if(rank===3 && !sails) sails=aurora();
    if(sails) include(sails.mesh,rank===3);
    if(evolved && !stars) stars=upgrade();
    if(!stars) return;
    const next=evolved ? stars.wings : fins;
    if(next!==active) {
      for(let i=0;i<2;i++) {
        next[i].rotation.copy(active[i].rotation);
        next[i].position.copy(active[i].position);
        include(active[i],false);
        include(next[i],true);
      }
      active=next;
    }
    include(stars.sky,evolved);
    include(stars.wake,evolved && !light);
  }
  const back=spine(trunk), pattern=spine(marks);
  const dim=new T.Color(0xd9c79f), bright=new T.Color(0xfffbea);
  function setPose({bend=0,tail=0,fin=0,glow=0,phase=null,turn=0}={}) {
    articulate(phase,turn,bend,tail);
    back();
    pattern();
    const clock=phase??Math.atan2(bend*2.5,bend-tail);
    if(sails?.mesh.visible) sails.flex(clock);
    if(stars?.sky.visible) {
      stars.glow.value=glow;
      stars.phase.value=clock;
      stars.sweep();
      if(stars.wake.visible) stars.trail();
    }
    active.forEach((mesh,i)=>{
      const s=i?1:-1;
      // 両翼の上下動は対称。旋回では胸びれの迎角に左右差をつける。
      mesh.rotation.set(.19*s*turn,0,s*fin);
      mesh.position.set(s*.085,-.04,.16).applyQuaternion(mesh.quaternion).negate();
      mesh.position.x+=s*.085;
      mesh.position.y-=.04;
      mesh.position.z+=.16;
    });
    pearl.color.lerpColors(dim,bright,T.MathUtils.clamp(glow,0,1));
  }
  root.setForm=setForm;
  return {root,setPose,setForm,get framing(){return active===fins ? .91 : .74;}};
}
