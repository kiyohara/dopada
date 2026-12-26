"use strict";

// 天空のクジラ Lv.1。設計寸法は全長1000、頂点の格納時に全長1に換算。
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
  const ink = 0x0c193c, blue = 0x224e80, silver = 0xc3d9df;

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
        const r=1-.016*groove-.026*cut;
        const shade=upper?mix(ink,blue,a*a):mix(blue,silver,smooth(.01,.48,a+.16*jaw));
        // 空の紫の環境光の下でも、喉の銀色を残す。
        const bounce=upper?0:smooth(.05,.82,a);
        shade.r*=1+1.5*bounce;
        shade.g*=1+2.5*bounce;
        shade.lerp(new T.Color(0x456582),.49*groove).lerp(new T.Color(0x040b21),cut);
        return [side*w*x*r,lip+(y-lip)*r,z,shade];
      };
    });
    for (const s of [-1,1]) {
      // 口元は顔を回り込む細い弧。左右とも顎の断面に沿わせる。
      const mouth=new T.Color(0x060e23);
      loft(28,8,t=>{
        const [z,w,,,lip]=section(6.8*t), r=2.1*(1-smooth(.75,1,t));
        return u=>[s*w*.992+r*sin(2*PI*u),lip+r*cos(2*PI*u),z,mouth];
      });
      // 上顎のこぶ、まぶたと小さな琥珀色の虹彩。
      for (let i=0;i<8;i++) {
        const [z,w,top,,lip]=section(2+i*.53);
        oval(s*w*.83,lip+(top-lip)*.54,z,4,3.7,5.3,0x375a7c);
      }
      oval(s*94,-10,265,6,8,15,0x132341,12);
      oval(s*98,-10,266,3.6,4.7,7.3,0x96754a,12);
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
  // 尾びれと胸びれ。半身ごとに外へ向かって前縁・後縁・厚みを変える。
  function blade(loft,s,fluke) {
    // 横幅位置、高さ、前縁Z、後縁Z、半厚
    const rows=fluke ? [
      [0,6,-365,-446,12],[14,6,-366,-470,12],[54,4,-373,-462,11],
      [109,7,-396,-460,9],[157,16,-432,-471,6],[194,30,-478,-490,2],[202,36,-500,-500,0]
    ] : [
      [77,-39,202,106,19],[111,-52,174,86,16],[151,-76,148,51,13],
      [195,-104,112,10,11],[236,-126,59,-31,9],[268,-135,2,-71,6],
      [292,-133,-53,-96,4],[304,-126,-111,-111,0]
    ];
    loft((rows.length-1)*6,16,t=>{
      const [x,y,front,back,h]=sample(rows,t*(rows.length-1));
      const ripple=sin(t*PI)*Math.pow(sin(t*PI*(fluke?14:9)),4);
      return u=>{
        const k=cos(2*PI*u), b=sin(2*PI*u);
        const z=(front+back+k*(front-back))/2 + ripple*(fluke? -3*(1-k):5*(1+k));
        const c=fluke?mix(ink,blue,t):mix(blue,silver,smooth(.12,.96,t));
        c.lerp(new T.Color(0xe7f6fa),Math.max(.83*smooth(.74,1,k),.78*Math.max(0,-b)));
        return [s*x,y+h*b+(fluke?-5:6)*k*sin(PI*t),z,c];
      };
    },s>0);
  }
  const trunk=part("whale-body",skin,(loft,oval)=>{
    hull(loft,oval);
    for (const s of [-1,1]) blade(loft,s,true);
  });
  const fins=[-1,1].map(s=>part("whale-fin",skin,loft=>blade(loft,s,false)));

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

  // 尾へ向かって曲げ角を増やす。体表の線にも同じ変換を適用する。
  function spine(mesh) {
    const {position,normal}=mesh.geometry.attributes;
    const p=position.array.slice(), n=normal.array.slice();
    const joints=[];
    for (let i=0;i<p.length;i+=3) {
      const z=p[i+2];
      if (z<.05) joints.push([i,smooth(-.05,.29,-z),smooth(.24,.37,-z)]);
    }
    mesh.geometry.boundingSphere=new T.Sphere(new T.Vector3(),.75);
    return (bend,tail)=>{
      for (const [i,b,t] of joints) {
        const a=b*bend, c=cos(a), d=sin(a), e=cos(t*tail), f=sin(t*tail);
        const y=p[i+1]-.01, z=p[i+2]+.37;
        const v=y*e-z*f, w=y*f+z*e-.28;
        position.array[i+1]=.01+v*c-w*d;
        position.array[i+2]=-.09+v*d+w*c;
        normal.array[i+1]=n[i+1]*(c*e-d*f)-n[i+2]*(c*f+d*e);
        normal.array[i+2]=n[i+1]*(c*f+d*e)+n[i+2]*(c*e-d*f);
      }
      position.needsUpdate=normal.needsUpdate=true;
    };
  }
  // 星海の胸びれ。翼端へ分かれる三枚の結晶を片側一つのバッファにまとめる。
  // 肩の原点と回転は従来の胸びれと共通。面の法線で反射、断面上の位置で縁の光を描く。
  function crystal(s,material) {
    const uv=[];
    const mesh=part("whale-crystal",material,loft=>{
      for(let j=0;j<3;j++) {
        loft(14,8,t=>{
          const x=77+(373-59*j)*t;
          const y=-39-(128+21*j)*sin(1.9*t)+76*t**4-7*j*t;
          const z=165-31*j-(366+68*j)*t**1.68;
          const chord=(j?28:53)*(1-t**3)*(1+1.3*sin(t*PI));
          return u=>{
            const k=cos(2*PI*u), h=sin(2*PI*u);
            uv.push(t,k);
            return [s*x,y+13*h*(1-t)+12*k*sin(PI*t),z+chord*k];
          };
        },s>0);
      }
    });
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
          c+=vec3(.64,1.,1.)*(edge+cut+.22*glow);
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
          gl_FragColor=vec4(haze+density*density*.28,density*(.62+.27*glow));
        }`
    });
    const sky=part("whale-galaxy",dust,(loft,oval)=>{
      for(const s of [-1,1]) {
        function spot(t,offset,depth=1.8) {
          const [z,w,top,,lip]=section(4+11.8*t);
          const a=.84+.35*sin(10*t-.78)+offset;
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
            const [x,y,z]=spot(t,j*(.13+.16*sin(8*t)));
            const r=(j?1.5:3.6)*sin(PI*t)**.5;
            const color=mix(j?0x7846ef:0x129eff,0xb8ffff,.5+.5*sin(17*t+j));
            return u=>[x+r*sin(2*PI*u),y+r*cos(2*PI*u),z,color];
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
          const x=188-43*j+68*t, y=26-j*10+46*t*t+10*sin(5*t+j);
          uv.push(t,1,t,-1,t,1,t,-1);
          return u=>[s*(x+11*cos(2*PI*u)),y+12*sin(2*PI*u),-475+21*j-t*(220-24*j)];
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
    const mint=new T.Color(0x83ffdf),iris=new T.Color(0x8756ed),blue=new T.Color(0x166bbe);
    const ice=new T.Color(0xf5ffff),rose=new T.Color(0xff98ef);
    const mesh=part("whale-aurora",material,(loft,oval)=>{
      for(const side of [-1,1]) {
        // 先端へ向けて反り返る三枚の帆。両面の縦筋に極光の色を通す。
        for(let i=0;i<3;i++) {
          loft(14,10,t=>{
            const flare=sin(t*PI);
            const z=172-112*i-158*t*t-36*t;
            const y=70-13*i+(211-34*i)*t;
            const x=side*(14+11*i+(87+19*i)*t*t+18*flare);
            const width=(44+25*flare)*(1-t**3);
            return u=>{
              const v=cos(2*PI*u),line=.5+.5*sin(11*t+v*2+i);
              const col=blue.clone().lerp(iris,line).lerp(mint,.45+.4*v);
              if(v>.98 || v<-.98 || t===1) col.copy(v>0?ice:rose);
              return [x+side*9*sin(2*PI*u)*(1-t),y+v*16*flare,z+v*width,col];
            };
          },side>0);
        }
      }
      // 脊の中央を走る星図。金色の星の間を小さな星で結ぶ。
      for(let i=0;i<=24;i++) {
        const t=i/24,z=282-648*t, y=109+247*sin(PI*t)-57*t;
        const r=i%4===0 ? 12 : 4;
        oval(0,y,z,r,r,r,0xffe597,4);
        if(i%4===0) {
          oval(0,y,z,3,24,3,0xfffced,4);
          oval(0,y,z,3,3,19,0xfffced,4);
        }
      }
    });
    return {mesh,flex:spine(mesh)};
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
  function setPose({bend=0,tail=0,fin=0,glow=0}={}) {
    back(bend,tail);
    pattern(bend,tail);
    if(sails?.mesh.visible) sails.flex(bend,tail);
    if(stars?.sky.visible) {
      stars.glow.value=glow;
      stars.phase.value=Math.atan2(bend*2.5,bend-tail);
      stars.sweep(bend,tail);
      if(stars.wake.visible) stars.trail(bend,tail);
    }
    active.forEach((mesh,i)=>{
      const s=i?1:-1;
      mesh.rotation.z=s*fin;
      mesh.position.set(s*(.085*(1-cos(fin))-.04*sin(fin)),.04*(cos(fin)-1)-.085*sin(fin),0);
    });
    pearl.color.lerpColors(dim,bright,T.MathUtils.clamp(glow,0,1));
  }
  root.setForm=setForm;
  return {root,setPose,setForm};
}
