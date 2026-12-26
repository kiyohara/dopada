"use strict";

// 鼻先 +Z、背 +Y。肩、頭、尾の座標は胴の中心を基準にする。
function buildDragon(T,form="dragon") {
  const crown=form==="crown", root=new T.Group();
  const {sin,cos,PI}=Math;
  const ink=0x060d22, scale=0x132649, steel=0x294976, edge=0x7099c6;
  const shade=0x9b784e, pearl=0xffebb8, silver=0xd9f4ff;
  const light=new T.Color(.48,2.6,4), fire=new T.Color(4,1.25,.12);
  const trim=crown ? pearl : edge, gem=crown ? fire : light;
  const material=new T.MeshPhongMaterial({
    vertexColors:true,flatShading:true,side:T.DoubleSide,shininess:38,specular:0x586b94
  });
  const sides=[-1,1];
  const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);

  // 形を組み立てるときだけ頂点を作り、同じ関節のパーツはまとめて描く。
  function part(name,parent,draw) {
    const xyz=[],rgb=[],faces=[],glow=[],paint=new T.Color();
    function vertex(p,color) {
      const i=xyz.length/3;
      paint.set(color);
      xyz.push(...p);
      rgb.push(paint.r,paint.g,paint.b);
      return i;
    }
    function join(a,b,c,d) { faces.push(a,b,c,b,d,c); }
    function strip(rows,n,point) {
      for(let i=0;i<rows.length;i++) {
        const first=xyz.length/3;
        for(let j=0;j<n;j++) {
          point(rows[i],j*2*PI/n,i);
          if (i) {
            const a=first+j,b=first+(j+1)%n;
            join(a-n,b-n,a,b);
          }
        }
      }
    }
    // z、高さ、半幅、半高。腹側の明るい鱗を胸から喉へつなげる。
    function hull(rows,top,bottom,n=12) {
      strip(rows,n,([z,y,w,h],a)=>{
        vertex([w*sin(a),y+h*cos(a),z],cos(a)<-.62 ? bottom : top);
      });
    }
    // 骨・角の各断面を中心線に対して垂直にする。
    function spine(rows,n=6) {
      const axis=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),p=new T.Vector3();
      strip(rows,n,([x,y,z,r,color],a,i)=>{
        if (!a) {
          axis.fromArray(rows[Math.min(rows.length-1,i+1)]).sub(p.fromArray(rows[Math.max(0,i-1)])).normalize();
          if (!i) u.set(Math.abs(axis.y)>.9?1:0,Math.abs(axis.y)>.9?0:1,0);
          v.crossVectors(axis,u).normalize();
          u.crossVectors(v,axis);
        }
        vertex(p.set(x,y,z).addScaledVector(u,r*cos(a)).addScaledVector(v,r*sin(a)).toArray(),color);
      });
    }
    // 盛り上がった稜と左右で明度の違う切子面。
    function plate(a,b,c,d,r,col,lit) {
      const mid=vertex(r,lit),i=vertex(a,col),j=vertex(b,lit),k=vertex(c,col),l=vertex(d,col);
      faces.push(i,j,mid,j,k,mid,k,l,mid,l,i,mid);
    }
    draw({vertex,glow,hull,spine,plate});
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    geometry.setIndex(faces.concat(glow));
    let surface=material;
    if (!faces.length && glow.length) {
      surface=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    } else if (glow.length) {
      // 逆光になる翼の裏面でも光を残す。副翼も一度に描画する。
      geometry.addGroup(0,faces.length,0);
      geometry.addGroup(faces.length,glow.length,1);
      surface=[material,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})];
    }
    const mesh=new T.Mesh(geometry,surface);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }

  const body=part("胸・首・四肢",root,({hull,spine,plate})=>{
    hull([[-1.2,0,.23,.21],[-.83,0,.39,.39],[-.39,.02,.44,.43],
      [.14,0,.58,.59],[.55,.03,.56,.57],[.84,.14,.4,.44],
      [1.13,.37,.315,.35],[1.42,.52,.26,.3],[1.62,.52,.23,.19]],scale,steel);
    for (let i=0;i<7;i++) {
      const z=1.33-i*.35,y=[.79,.7,.62,.58,.51,.46,.39][i];
      spine([[0,y-.14,z,.15,ink],[0,y+.09,z-.13,.091,trim],[0,y+.28,z-.42,0,silver]],5);
    }
    for (const s of sides) {
      // 斜めに重なる肩当てと、喉から胸骨へ広がる装甲。
      for (let i=0;i<4;i++) {
        const z=.82-i*.25,x=s*(.55-i*.027);
        plate([x*.62,.33,z],[x,.1,z+.08],[x*1.13,.22,z-.48],[x*.63,.54,z-.42],
          [x*1.12,.33,z-.16],scale,i===0?trim:steel);
        const y=.28-.18*i,w=s*(.22+.08*i),f=1.34-.18*i;
        plate([0,y,f],[w,y+.12,f-.18],[w*.82,y-.09,f-.36],[0,y-.21,f-.12],
          [w*.52,y-.04,f],steel,i===0?trim:edge);
      }
      for (const hind of [false,true]) {
        const z=hind?-.6:.53;
        const knee=hind?-.4:.16,heel=hind?-1.02:.46;
        spine([[s*.33,0,z,.24,scale],[s*.47,-.26,z,.25,steel],[s*.57,-.52,knee,.146,scale],
          [s*.51,-.68,(knee+heel)*.5,.14,steel],[s*.5,-.81,heel,.082,ink],
          [s*.49,-.9,heel+.03,.12,steel],[s*.49,-.94,heel+.14,.04,ink]],8);
        spine([[s*.55,-.51,knee,.11,steel],[s*.67,-.48,knee-.3,0,trim]],5);
        for (const j of [-1,0,1]) {
          const x=s*.49+j*.073;
          spine([[x,-.91,heel+.05,.059,shade],[x+j*.025,-.95,heel+.17,.04,pearl],
            [x+j*.03,-1.036,heel+.19,0,silver]],5);
        }
      }
    }
  });

  const head=part("額・顎・冠角",body,({hull,spine,plate})=>{
    hull([[-.42,0,.19,.19],[-.22,.03,.39,.34],[.05,.04,.406,.33],
      [.28,.015,.312,.24],[.52,-.05,.24,.145],[.76,-.05,.21,.14],[.87,-.075,.13,.085],
      [.88,-.08,0,0]],steel,ink);
    for (const s of sides) {
      const P=(x,y,z)=>[s*x,y,z];
      // 眼窩、細長い虹彩、瞳、目の上に張り出す眉骨。
      plate(P(.28,.03,.45),P(.385,.18,.18),P(.42,.13,.016),P(.37,-.04,.24),
        P(.39,.07,.29),ink,ink);
      plate(P(.302,.04,.424),P(.38,.115,.235),P(.432,.147,.115),P(.38,.017,.26),
        P(.402,.073,.27),fire,pearl);
      spine([[s*.4,.119,.263,0,ink],[s*.405,.072,.269,.021,ink],[s*.39,.023,.266,0,ink]],5);
      spine([[s*.18,.069,.513,.04,scale],[s*.33,.149,.308,.083,edge],
        [s*.399,.236,.09,.106,steel],[s*.57,.355,-.32,0,trim]]);
      spine([[s*.1,.018,.794,.041,scale],[s*.161,.045,.733,.03,ink],[s*.18,.05,.704,0,ink]]);
      spine([[s*.216,-.153,.61,.045,pearl],[s*.226,-.32,.65,0,silver]],5);
      for (let i=0;i<3;i++) {
        const y=.07-i*.13;
        plate(P(.32,y+.1,.21),P(.426,y+.08,-.12),P(.662-.054*i,y+.17-i*.065,-.61),
          P(.315,y-.12,-.06),P(.48,y,-.126),scale,i===1?trim:steel);
      }
      spine([[s*.24,.194,-.055,.166,shade],[s*.34,.356,-.245,.134,pearl],
        [s*.45,.47,-.61,.087,silver],[s*.54,.62,-.94,.045,pearl],[s*.59,.82,-1.19,0,silver]],8);
      if (crown) {
        spine([[s*.12,.28,.083,.123,shade],[s*.18,.62,-.113,.094,pearl],
          [s*.24,.91,-.21,.063,silver],[s*.362,1.29,-.46,0,pearl]]);
        spine([[s*.33,.19,-.086,.113,pearl],[s*.66,.44,-.32,.086,pearl],
          [s*.95,.82,-.65,0,silver]]);
        plate(P(0,.36,.105),P(.36,.78,-.24),P(.16,.61,.02),P(0,.81,-.064),P(.12,.52,.106),shade,pearl);
      }
    }
    const height=crown?1.05:.44;
    spine([[0,.24,.21,.13,scale],[0,.374,.125,.1,trim],[0,height,-.18,0,pearl]]);
    plate([0,.16,.442],[-.092,.28,.312],[0,.41,.185],[.092,.28,.312],[0,.32,.35],gem,silver);
  });
  head.position.set(0,.51,1.57);
  // 下顎の付け根を蝶番にする。牙は上下に分かれ、口を開いたときだけ内側が見える。
  const jaw=part("下顎",head,({hull,spine})=>{
    hull([[-.19,.05,.28,.15],[.13,.001,.35,.15],[.5,-.074,.22,.07],
      [.76,-.075,.18,.065],[.82,-.06,0,0]],ink,edge,10);
    hull([[.06,.08,.16,.02],[.37,.034,.185,.045],[.68,.003,.125,.02],[.74,0,0,0]],gem,ink,8);
    for (const s of sides) for (const z of [.37,.52,.7]) {
      const x=s*(.29-.15*z);
      spine([[x,-.04,z,.042,pearl],[x,.095,z-.03,0,silver]],5);
    }
  });
  jaw.position.y=-.17;
  const mouth=new T.Group();
  mouth.position.set(0,-.24,.79);
  head.add(mouth);

  // 手首から伸びる指骨と、その間で弧を描く翼膜。副翼は腰から後方へ開く。
  const wrist=[1.49,.47,.49];
  const wing=part("大翼",body,({spine,vertex,glow,plate})=>{
    function fan(p,rays,small=false) {
      for (let i=1;i<rays.length;i++) {
        const left=rays[i-1],right=rays[i];
        const bands=[0,.26,.62,.87,.975,1];
        const colors=crown ? [0x241856,0x4c459e,0x2598fc,0x95faff,pearl,silver] :
          [0x101d50,0x1a4295,0x1477d6,0x3ed4ff,0xb5fdff,silver];
        const base=vertex(p,colors[0]),stride=bands.length-1;
        const rim=[];
        for (let j=0;j<=4;j++) {
          const t=j/4,bow=4*t*(1-t);
          const end=mix(p,mix(left,right,t),1-.17*bow);
          let last=base;
          for (let k=1;k<bands.length;k++) {
            const r=bands[k],q=mix(p,end,r);
            q[1]+=.13*bow*sin(r*PI);
            const col=new T.Color(colors[k]).multiplyScalar(.48+.52*bow);
            const v=vertex(q,col);
            if (j) {
              if (k===1) glow.push(base,v-stride,v);
              else glow.push(last-stride,v-stride,last,v-stride,v,last);
            }
            last=v;
          }
          rim.push([...end,small ? .028 : .021,trim]);
        }
        // 列の頂点番号が連続するよう、縁取りは膜の後で追加。
        spine(rim,4);
      }
      rays.forEach((end,i)=>{
        const mid=mix(p,end,.56);
        spine([[...p,i ? .068 : .127,scale],[...mid,i ? .047 : .086,i?steel:trim],
          [...end,.018,i?edge:silver],[...mix(p,end,1.057),0,pearl]],5);
      });
    }
    const elbow=[.76,.197,-.19];
    spine([[0,0,0,.205,scale],[...elbow,.158,steel],[1.16,.32,.13,.12,scale],[...wrist,.137,trim]],8);
    spine([[...wrist,.119,shade],[1.58,.52,.75,.067,pearl],[1.72,.61,.91,0,silver]]);
    plate([0,0,0],elbow,wrist,[0,-.17,-1.2],[.62,.05,-.42],scale,steel);
    fan(wrist,[[2.46,.53,.43],[3.98,.34,-.39],[3.54,-.13,-1.41],[2.78,-.48,-1.95],
      [1.91,-.69,-2.24],[.94,-.58,-2.16],[0,-.17,-1.2]]);
    if (crown) {
      const spur=[.54,-.01,-1.39];
      spine([[0,-.12,-.98,.126,steel],[...spur,.094,pearl],[1.48,-.1,-2.07,.064,shade],[2.96,.18,-2.93,0,silver]]);
      fan(spur,[[2.78,.12,-2.86],[1.74,-.24,-3.25],[.72,-.36,-3.38],[0,-.18,-2.11]],true);
    }
  });
  wing.position.set(.37,.19,.38);
  const other=wing.clone();
  other.position.x*=-1;
  other.scale.x=-1;
  body.add(other);

  const tail=part("尾・尾飾り",body,({hull,spine,plate})=>{
    const rows=[];
    for (let i=0;i<=16;i++) {
      const r=.305-.016*i,z=-.205*i;
      rows.push([z,0,r,r]);
      if (i%2===0) spine([[0,r*.8,z,.38*r,steel],[0,1.75*r,z-.26,0,trim]],5);
    }
    hull(rows,scale,edge,9);
    const end=crown?-4.24:-3.96;
    spine([[0,0,-3.09,.09,steel],[0,0,-3.46,.13,trim],[0,0,end,0,gem]]);
    for(const s of sides) {
      plate([0,0,-3.09],[s*.236,0,-3.48],[0,0,end],[0,.062,-3.54],[s*.095,.084,-3.42],steel,gem);
      if (crown) {
        spine([[0,0,-2.61,.09,shade],[s*.32,.1,-3.02,.084,pearl],
          [s*.47,.2,-3.56,.053,silver],[s*.46,.31,-4.07,0,pearl]]);
        plate([0,0,-2.68],[s*.31,.097,-3.05],[s*.47,.2,-3.56],[0,0,-3.28],[s*.19,.134,-3.21],steel,light);
      }
    }
  });
  tail.position.z=-.9;
  const tip=new T.Object3D();
  tail.add(tip);

  // 初期の座標を保持。動かすのは左右で共有する翼と尾の頂点だけ。
  // 法線は flatShading で変形後の面から得る。可動範囲を含む球でカリングする。
  function moving(mesh) {
    const g=mesh.geometry;
    g.boundingSphere=new T.Sphere(new T.Vector3(),5);
    const attr=g.attributes.position;
    attr.setUsage(T.DynamicDrawUsage);
    return {attr,rest:attr.array.slice()};
  }
  const membrane=moving(wing),train=moving(tail);
  function flex(angle,fold) {
    const {attr,rest}=membrane,c=cos(angle),s=sin(angle);
    for(let i=0;i<rest.length;i+=3) {
      const x=rest[i],y=rest[i+1],z=rest[i+2];
      const dx=Math.max(0,x-wrist[0]),dy=y-wrist[1];
      const w=Math.min(1,dx*3);
      attr.array[i]=x+(c-1)*dx-s*dy*w;
      attr.array[i+1]=y+s*dx+(c-1)*dy*w;
      attr.array[i+2]=z-dx*fold;
    }
    attr.needsUpdate=true;
  }
  // 各節の弧長を保ち、先端の飾りと光跡も同じ中心線に沿わせる。
  const xs=new Float32Array(23),ys=new Float32Array(23),zs=new Float32Array(23);
  function sway(time,beat) {
    for (let i=1;i<xs.length;i++) {
      const yaw=.44*sin(time*2.35-i*.26),pitch=.21*sin(beat-i*.31);
      xs[i]=xs[i-1]+.205*sin(yaw)*cos(pitch);
      ys[i]=ys[i-1]+.205*sin(pitch);
      zs[i]=zs[i-1]-.205*cos(yaw)*cos(pitch);
    }
    const {attr,rest}=train;
    for (let j=0;j<rest.length;j+=3) {
      const t=-rest[j+2]/.205,i=Math.max(0,Math.floor(t)),f=t-i;
      attr.array[j]=rest[j]+xs[i]+f*(xs[i+1]-xs[i]);
      attr.array[j+1]=rest[j+1]+ys[i]+f*(ys[i+1]-ys[i]);
      attr.array[j+2]=zs[i]+f*(zs[i+1]-zs[i]);
    }
    attr.needsUpdate=true;
    const k=crown?21:19;
    tip.position.set(xs[k],ys[k],zs[k]);
  }
  // 背から立ち上がる日輪と、左右へ扇状に開く金の翼冠。裏からも稜線を残す。
  let solar;
  function sun() {
    return part("dragon-sun",body,({vertex,glow})=>{
      const gold=0xffb42b,amber=0xd94c0e,white=0xfff5ac;
      const ray=(a,r,z,color)=>vertex([sin(a)*r,.3+cos(a)*r,z-.4*r],color);
      // 翼の付け根を結ぶ二重の弧。頭と顎の正面は開けておく。
      for(const [r,w] of [[1.47,.09],[1.69,.026]]) {
        let prev;
        for(let j=0;j<=56;j++) {
          const a=(j/28-1)*1.66;
          const v=ray(a,r,-.38,gold);
          ray(a,r+w,-.38,white);
          if(j) glow.push(prev,prev+1,v,v,v+1,prev+1);
          prev=v;
        }
      }
      for(let i=-6;i<=6;i++) {
        const a=i*.25, r=i===0 ? 2.87 : i%2 ? 2.26 : 2.65;
        const base=ray(a,i%2 ? 1.07 : .28,-.35,amber);
        const left=ray(a-.104,1.78,-.4,gold);
        const tip=ray(a,r,-.54,white);
        const right=ray(a+.104,1.78,-.4,amber);
        const ridge=ray(a,1.85,-.12,white);
        glow.push(base,left,ridge,ridge,left,tip,base,ridge,right,right,ridge,tip);
        const jewel=ray(a,1.66,-.035,0xff5716);
        ray(a-.037,1.81,-.035,0xff8234);
        ray(a,2.03,-.035,pearl);
        ray(a+.037,1.81,-.035,0xff5716);
        glow.push(jewel,jewel+1,jewel+2,jewel,jewel+2,jewel+3);
      }
    });
  }
  root.setForm=rank=>{
    if(!crown) return;
    if(rank===3) {
      solar??=sun();
      if(!solar.parent) body.add(solar);
    } else if(solar?.parent) body.remove(solar);
  };
  function pose(time,roar=0,flat=false) {
    const phase=time*(crown?3.63:4.03)+(crown ? .66 : .3);
    const beat=phase-.29*cos(phase);
    // 横長の低い航路では翼の上振れを抑え、翼端を後ろに流す。
    const lift=flat ? .08+.29*sin(beat) : .24+.55*sin(beat)+.16*roar;
    body.rotation.x=.064*sin(beat-.86)-.085*roar;
    head.rotation.x=.083-.052*sin(beat-.62)-.12*roar;
    head.rotation.y=(-.14+.14*sin(time*1.52))*(1-roar);
    jaw.rotation.x=roar*(crown ? .94 : .55);
    if(solar?.parent) solar.rotation.x=.12*sin(beat-.4)-.18*roar;
    wing.rotation.z=lift;
    other.rotation.z=-lift;
    flex(-.132+(flat ? .16 : .33)*sin(beat-1.08),(.077+(flat ? .12 : 0))*(1+cos(beat)));
    sway(time,beat);
  }
  pose(0);
  const wake=dragonWake(T,tip,crown);
  return {root,pose,wake,mouth,jaw};
}

// 尾の先が通った空間に火花を残す。旋回後も放たれた粒は機体に追従しない。
function dragonWake(T,tip,crown) {
  const count=108;
  const points=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(count*3),3);
  const birth=new T.BufferAttribute(new Float32Array(count).fill(-2),1);
  points.setAttribute("position",position);
  points.setAttribute("birth",birth);
  const clock={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{time:clock,royal:{value:crown?1:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time;
      attribute float birth;
      varying float life;
      void main(){
        float age=clamp(time-birth,0.,1.);
        float a=float(gl_VertexID)*2.4;
        life=1.-age;
        vec3 p=position+age*vec3(.6*sin(a),cos(a)-age*.8,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((55.+95.*life)/gl_Position.w,1.,24.);
      }`,
    fragmentShader:`varying float life;
      uniform float royal;
      void main(){
        float d=max(0.,1.-length(gl_PointCoord-.5)*2.);
        vec3 tint=mix(vec3(.26+.42*life,.74,1.),vec3(1.,.54+.41*life,.3),royal);
        gl_FragColor=vec4(tint,life*d*d);
      }`
  });
  const mesh=new T.Points(points,material);
  mesh.frustumCulled=false;
  const v=new T.Vector3();
  let cursor=0;
  function emit(time) {
    if (time<=clock.value) birth.array.fill(-2);
    clock.value=time;
    tip.getWorldPosition(v);
    for (let i=0;i<3;i++) {
      position.setXYZ(cursor,v.x,v.y,v.z);
      birth.setX(cursor,time);
      cursor=(cursor+1)%count;
    }
    position.needsUpdate=birth.needsUpdate=true;
  }
  return {mesh,emit};
}
