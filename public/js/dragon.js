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

  const body=part("胸・四肢",root,({hull,spine,plate})=>{
    hull([[-1.2,0,.23,.21],[-.83,0,.39,.39],[-.39,.02,.44,.43],
      [.14,0,.58,.59],[.55,.03,.56,.57],[.84,.14,.4,.44],
      [1.04,.24,.29,.3]],scale,steel);
    for (let i=2;i<7;i++) {
      const z=1.33-i*.35,y=[.79,.7,.62,.58,.51,.46,.39][i];
      spine([[0,y-.14,z,.15,ink],[0,y+.09,z-.13,.091,trim],[0,y+.28,z-.42,0,silver]],5);
    }
    for (const s of sides) {
      // 斜めに重なる肩当てと、喉から胸骨へ広がる装甲。
      for (let i=0;i<6;i++) {
        const z=.82-i*.25,x=s*(.55-i*.027);
        plate([x*.62,.33,z],[x,.1,z+.08],[x*1.13,.22,z-.48],[x*.63,.54,z-.42],
          [x*1.12,.33,z-.16],scale,i===0?trim:steel);
        spine([[x,.11,z,.023,edge],[x*1.08,.24,z-.26,.019,trim],[x*1.14,.22,z-.49,0,gem]],4);
        if(i<2) continue;
        const y=.28-.18*i,w=s*(.22+.08*i),f=1.34-.18*i;
        plate([0,y,f],[w,y+.12,f-.18],[w*.82,y-.09,f-.36],[0,y-.21,f-.12],
          [w*.52,y-.04,f],steel,i===0?trim:edge);
      }
      for(let i=0;i<5;i++) {
        const z=.48-i*.282,y=-.51+.034*i;
        plate([0,y,z+.135],[s*.44,y+.149,z],[s*.31,y+.108,z-.267],[0,y,z-.368],
          [s*.183,y-.092,z-.137],steel,i%2 ? edge : trim);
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

  const neck=part("頸・喉の装甲",body,({hull,plate,spine})=>{
    hull([[-.24,-.12,.43,.46],[.05,.03,.382,.43],[.33,.185,.343,.385],
      [.61,.314,.294,.312],[.845,.332,.238,.273]],scale,ink);
    for(let i=0;i<4;i++) {
      const z=.62-i*.185,y=.28-.091*i;
      spine([[0,y+.22,z,.094,steel],[0,y+.37,z-.086,.067,trim],[0,y+.58,z-.32,0,silver]],5);
      for(const s of sides) {
        plate([s*.22,y+.19,z],[s*.345,y+.063,z+.074],[s*.467,y+.22,z-.306],
          [s*.26,y-.151,z-.19],[s*.385,y+.028,z-.071],scale,edge);
        plate([0,y-.322,z+.13],[s*.304,y-.1,z],[s*.28,y-.205,z-.22],
          [0,y-.432,z-.168],[s*.18,y-.321,z],steel,trim);
      }
    }
  });
  neck.position.set(0,.18,.79);
  const head=part("額・顎・冠角",neck,({hull,spine,plate})=>{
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
      spine([[s*.069,-.012,.836,.009,ink],[s*.165,.042,.75,.035,ink],[s*.2,.05,.645,0,scale]],5);
      spine([[s*.141,-.135,.823,.013,edge],[s*.228,-.127,.66,.021,edge],[s*.292,-.13,.32,0,trim]],5);
      for(let i=0;i<6;i++) {
        const z=.274+i*.094,x=s*(.3-.119*z);
        spine([[x,-.117,z,.041,pearl],[x,-(i===1 || i===5 ? .313 : .233),z-.026,0,silver]],5);
      }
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
  head.position.set(0,.33,.78);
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

  // 肩、肘、手首、翼指。前縁の骨と膜を同じ座標で作り、関節の間を補間する。
  // 左右は同じバッファを鏡映。副翼は重心より後ろに置き、少し遅れて畳む。
  const rigs=[];
  const wing=part("大翼",body,({spine,vertex,glow})=>{
    function fan(size,offset) {
      const point=(x,y,z)=>[x*size,y*size+offset[0],z*size+offset[1]];
      const shoulder=point(.35,.21,.36),elbow=point(1.04,.59,.06);
      const wrist=point(1.84,.81,.53),digits=point(3.16,.64,.16);
      const start=vertex(shoulder,ink);
      const joints=[shoulder,elbow,wrist,digits];
      for(let i=0;i<2;i++) {
        const a=joints[i],b=joints[i+1],r=(.19-i*.05)*size;
        spine([[...a,r,steel],[...mix(a,b,.32),r*1.12,scale],
          [...mix(a,b,.63),r*.94,steel],[...b,.68*r,edge]],8);
        for(const t of [.26,.65]) {
          spine([[...mix(a,b,t),r*1.09,trim],[...mix(a,b,t+.12),r*1.13,edge],
            [...mix(a,b,t+.32),r*.8,ink]],7);
        }
      }
      const tips=[[4.41,.41,-.57],[3.68,.11,-1.26],[2.84,-.05,-1.81],
        [1.93,-.12,-1.9],[1.03,-.043,-1.46],[.23,.01,-.9]].map(p=>point(...p));
      const bands=[0,.24,.54,.77,.94,1];
      const colors=[0x181d53,0x254291,0x167dda,0x4ac0ff,0x9dfaff,0xf2ffff];
      for(let i=0;i<5;i++) {
        const rim=[];
        let ray;
        for(let k=0;k<=5;k++) {
          const v=k/5,bow=sin(v*PI),end=mix(tips[i],tips[i+1],v);
          const base=mix(wrist,elbow,Math.max(0,i+v-3)*.5);
          const row=[];
          for(let b=0;b<bands.length;b++) {
            const u=bands[b],q=mix(base,end,u);
            q[1]+=size*(.15+.11*bow)*sin(PI*u);
            q[2]+=size*(.28*sin(PI*u)*(1-(i+v)/5)+.31*bow*u*u);
            const col=new T.Color(colors[b]).multiplyScalar(.5+.5*bow);
            const j=vertex(q,col);
            if(k && b) {
              const l=j-bands.length;
              glow.push(l-1,j-1,j,l-1,j,l);
            }
            if(b===bands.length-1) rim.push([...q,.015*size,gem]);
            row.push([...q,(i ? .051 : .092)*size*(1-.86*u),i ? steel : trim]);
          }
          // 頂点番号を連続させるため、指骨は膜を張った後に加える。
          if(!k) ray=row;
          if(i===4 && k===5) {
            let previous=vertex(row[0].slice(0,3),steel);
            for(let b=1;b<bands.length;b++) {
              const next=vertex(row[b].slice(0,3),steel);
              glow.push(start,next,previous);
              previous=next;
            }
            spine(row,5);
          }
        }
        spine(ray,5);
        spine(rim,4);
      }
      for(let i=0;i<6;i++) {
        const p=i<2 ? mix(elbow,wrist,.2+.42*i) : mix(wrist,tips[0],(i-2)*.17);
        const [x,y,z]=p;
        spine([[x,y,z,.106*size,steel],[x+.16*size,y+.104*size,z+.13*size,.087*size,trim],
          [x+.47*size,y+.34*size,z+.31*size,0,pearl]],5);
      }
      rigs.push({start,joints,size});
    }
    fan(1,[0,0]);
    if(crown) fan(.56,[-.3,-1.06]);
  });
  const other=wing.clone();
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
  // 各関節を支点にした変換を親から合成し、頂点ごとに隣接する二本だけを参照する。
  const identity=new T.Matrix4(),rotation=new T.Euler();
  const joints=rigs.map(({joints})=>joints.map(p=>({
    base:new T.Matrix4().makeTranslation(...p),
    inverse:new T.Matrix4().makeTranslation(-p[0],-p[1],-p[2]),
    matrix:new T.Matrix4()
  })));
  const weights=new Float32Array(membrane.attr.count);
  const parentTransform=[],childTransform=[];
  for(let i=0;i<weights.length;i++) {
    const index=rigs.length>1 && i>=rigs[1].start ? 1 : 0;
    const {size}=rigs[index],x=membrane.rest[i*3]/size;
    const u=Math.min(4,x<.42 ? x/.42 : x<1.04 ? 1+(x-.42)/.62 :
      x<1.84 ? 2+(x-1.04)/.8 : 3+Math.max(0,x-2.85)/.8);
    const k=Math.max(0,Math.min(3,Math.floor(u)));
    parentTransform.push(k ? joints[index][k-1].matrix.elements : identity.elements);
    childTransform.push(joints[index][k].matrix.elements);
    weights[i]=Math.max(0,u-k);
  }
  function flex(beat,strength,flat) {
    for(let i=0;i<joints.length;i++) {
      const chain=joints[i],q=beat-i*.84,lift=sin(q-.245*cos(q));
      const fold=.5+.5*cos(q),s=strength*(flat ? .38 : 1);
      for(let k=0;k<4;k++) {
        const {matrix,base,inverse}=chain[k];
        if(!k) rotation.set(.08*cos(q),.225*fold+.059,.46*lift*s-.085);
        if(k===1) rotation.set(-.127*cos(q),-.127*fold,.24*sin(q-.402)*s);
        if(k===2) rotation.set(.213*cos(q),.315*fold,.364*sin(q-.986)*s-.14);
        if(k===3) rotation.set(.076*cos(q),.122*fold,.37*sin(q-1.54)*s-.11);
        matrix.makeRotationFromEuler(rotation).multiply(inverse).premultiply(base);
        if(k) matrix.premultiply(chain[k-1].matrix);
      }
    }
    const {attr,rest}=membrane;
    for(let i=0,j=0;i<weights.length;i++,j+=3) {
      const x=rest[j],y=rest[j+1],z=rest[j+2],w=weights[i];
      const m=parentTransform[i],n=childTransform[i];
      for(let k=0;k<3;k++) {
        const p=m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12];
        const q=n[k]*x+n[k+4]*y+n[k+8]*z+n[k+12];
        attr.array[j+k]=p+(q-p)*w;
      }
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
      const ray=(a,r,z,color)=>vertex([sin(a)*r,.394+.98*cos(a)*r,z-.49*cos(a)*r],color);
      // 翼の付け根を結ぶ二重の弧。頭と顎の正面は開けておく。
      for(const [r,w] of [[1.32,.052],[1.52,.027]]) {
        let prev;
        for(let j=0;j<=56;j++) {
          const a=(j/28-1)*1.83;
          const v=ray(a,r,-.38,gold);
          ray(a,r+w,-.38,white);
          if(j) glow.push(prev,prev+1,v,v,v+1,prev+1);
          prev=v;
        }
      }
      for(let i=-9;i<=9;i++) {
        const a=i*.182,r=2.61-.047*Math.abs(i)-(i%2 ? .407 : 0);
        const base=ray(a,1.18,-.35,amber);
        const left=ray(a-.064,1.54,-.4,gold);
        const tip=ray(a+.042,r,-.54,white);
        const right=ray(a+.064,1.54,-.4,amber);
        const ridge=ray(a,1.61,-.19,white);
        glow.push(base,left,ridge,ridge,left,tip,base,ridge,right,right,ridge,tip);
        const jewel=ray(a,1.305,-.28,0xff5716);
        ray(a-.037,1.48,-.28,0xff8234);
        ray(a,1.63,-.28,pearl);
        ray(a+.037,1.48,-.28,0xff5716);
        glow.push(jewel,jewel+1,jewel+2,jewel,jewel+2,jewel+3);
      }
    });
  }
  // 進化時だけ、白金の前縁と角を日輪と同じ金色に。解除すると白金へ戻す。
  const gilded=crown && [head,wing,neck,tail].map(mesh=>{
    const color=mesh.geometry.attributes.color,base=color.array.slice();
    const gold=new T.Color(0xffae30),indices=[];
    for(let i=0;i<base.length;i+=3) {
      if(base[i]>.82 && base[i+1]>.7 && base[i+2]>.4) indices.push(i);
    }
    return active=>{
      if(active) for(const i of indices) gold.toArray(color.array,i);
      else color.array.set(base);
      color.needsUpdate=true;
    };
  });
  root.setForm=rank=>{
    if(!crown || Boolean(solar?.parent)===(rank===3)) return;
    root.userData.solar=rank===3;
    for(const apply of gilded) apply(rank===3);
    if(rank===3) {
      solar??=sun();
      if(!solar.parent) body.add(solar);
    } else if(solar?.parent) body.remove(solar);
  };
  function pose(time,roar=0,flat=false) {
    const phase=time*(crown ? 4.03 : 3.86)+.33*sin(time*1.9);
    const beat=phase-.245*cos(phase);
    body.rotation.x=-.045-.065*sin(beat-.525);
    body.position.y=-.112*sin(beat-.92);
    neck.rotation.x=.076*sin(beat-.73)-.096*roar;
    neck.rotation.y=.098*cos(time*.91)*(1-roar);
    head.rotation.x=.038+.056*sin(beat-1)+.084*roar;
    head.rotation.y=(-.095+.127*sin(time*1.52))*(1-roar);
    const opening=roar*(crown ? .88 : .64);
    jaw.rotation.x=opening;
    mouth.position.set(0,-.203-.332*sin(opening),.45+.34*cos(opening));
    mouth.rotation.x=opening*.26;
    if(solar?.parent) solar.rotation.x=.095*sin(beat-.4)-.124*roar;
    flex(phase,1-.36*roar,flat);
    sway(time,beat-.74);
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
