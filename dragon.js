"use strict";

// 飛龍のローカル座標は鼻先が +Z、翼が ±X、背中が +Y。
// 関節ごとに色付きの頂点をまとめ、角やうろこごとの描画呼び出しを避ける。
function buildDragon(T) {
  const root = new T.Group();
  const jade = 0x138eac, teal = 0x29d8cf, blue = 0x18588b, dark = 0x102551;
  const gold = 0xffad33, ivory = 0xffeb99, plum = 0x502263, rose = 0xf34e79;
  const material = new T.MeshPhongMaterial({
    vertexColors:true, flatShading:true, side:T.DoubleSide, shininess:24, specular:0x493e56
  });
  const sphere = new T.IcosahedronGeometry(1,1);
  const vec = p => new T.Vector3(...p);
  // 頂点色はリニア空間。薄い翼膜にも両面から光を当てる。
  function part(parent,at,build) {
    const positions = [], colors = [];
    function tri(a,b,c,color) {
      positions.push(...a,...b,...c);
      const {r,g,b:blue} = new T.Color(color);
      colors.push(r,g,blue,r,g,blue,r,g,blue);
    }
    function oval(c,size,color) {
      const {array} = sphere.attributes.position;
      for (let i=0;i<array.length;i+=9) {
        const point = j => c.map((v,k)=>v+size[k]*array[i+j+k]);
        tri(point(0),point(3),point(6),color);
      }
    }
    function rod(a,b,r0,r1,color,sides=7) {
      const axis = vec(b).sub(vec(a)).normalize();
      const u = new T.Vector3(0,1,0);
      if (Math.abs(axis.y)>.95) u.set(1,0,0);
      u.cross(axis).normalize();
      const v = axis.clone().cross(u);
      const ring = (center,r,i) => {
        const angle = i*2*Math.PI/sides;
        return vec(center).addScaledVector(u,r*Math.cos(angle)).addScaledVector(v,r*Math.sin(angle)).toArray();
      };
      for(let i=0;i<sides;i++) {
        const p = ring(a,r0,i), q = ring(a,r0,i+1);
        const s = ring(b,r1,i), t = ring(b,r1,i+1);
        tri(p,q,s,color);
        if (r1) tri(q,t,s,color);
      }
    }
    build(oval,rod,tri);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry,material);
    mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  }
  const sides = [-1,1];
  const body = part(root,[0,0,0],(oval,rod)=>{
    oval([0,0,0],[.54,.54,1.22],jade);
    oval([0,-.22,.12],[.443,.375,1.01],gold);
    for (let i=0;i<5;i++) {
      const z = .69-i*.36;
      rod([0,.39,z],[0,.91-.072*i,z-.38],.173,0,i%2 ? gold : ivory);
    }
    for (const s of sides) {
      oval([s*.39,.04,.56],[.273,.304,.37],teal);
      oval([s*.35,-.16,-.61],[.28,.32,.43],blue);
      for(const hind of [0,1]) {
        const a = [s*.37,-.17,hind?-.55:.58], elbow = [s*.63,-.55,a[2]-.32];
        const foot = [s*.48,-.84,elbow[2]+(hind?-.41:.29)];
        rod(a,elbow,.197,.13,jade);
        rod(elbow,foot,.14,.078,blue);
        oval(foot,[.128,.102,.154],dark);
        for(const k of [-1,0,1]) {
          rod([foot[0]+k*.061,foot[1],foot[2]],[foot[0]+k*.1,-.98,foot[2]+.23],.052,0,ivory,5);
        }
      }
    }
  });
  const neck = part(body,[0,.06,.74],(oval,rod)=>{
    rod([0,0,0],[0,.31,.73],.4,.29,jade,10);
    rod([0,-.16,0],[0,.145,.8],.282,.198,ivory);
    rod([0,.29,.32],[0,.85,-.03],.154,0,gold);
  });
  const head = part(neck,[0,.34,.82],(oval,rod,tri)=>{
    oval([0,.05,0],[.435,.393,.488],jade);
    oval([0,-.111,.392],[.351,.206,.46],teal);
    oval([0,-.249,.42],[.321,.127,.397],dark);
    oval([0,-.32,.397],[.293,.106,.378],gold);
    for(const s of sides) {
      const horn = [s*.28,.27,-.17], tip = [s*.5,.6,-.6];
      rod(horn,tip,.169,.095,gold);
      rod(tip,[s*.54,.9,-.98],.1,0,ivory);
      for (let i=0;i<3;i++) {
        const y = .15-i*.16;
        tri([s*.32,y+.14,-.01],[s*(.8-i*.046),y+.27,-.56],[s*.32,y-.16,-.04],i===1 ? gold : teal);
        rod([s*.32,y,-.08],[s*(.8-i*.046),y+.27,-.56],.091,0,blue,5);
      }
      oval([s*.29,.093,.292],[.162,.14,.14],dark);
      oval([s*.312,.096,.329],[.131,.105,.121],0xffc62e);
      oval([s*.35,.098,.419],[.032,.087,.038],0x161133);
      oval([s*.367,.139,.438],[.021,.021,.021],0xffffff);
      rod([s*.12,.18,.393],[s*.449,.275,.123],.074,.105,jade);
      oval([s*.156,-.026,.766],[.055,.041,.049],dark);
      rod([s*.255,-.186,.612],[s*.241,-.364,.663],.061,0,ivory);
    }
    rod([0,.31,.08],[0,.63,-.23],.132,0,ivory);
  });

  // ひじと手首で折れる翼。骨の間に張った膜は辺を内側に湾曲させる。
  const wings = sides.map(sign=>{
    const shoulder = part(body,[sign*.36,.18,.35],(oval,rod,tri)=>{
      rod([0,0,0],[.83,.24,-.22],.195,.13,blue);
      rod([.83,.24,-.22],[1.46,.39,.51],.145,.111,teal);
      tri([0,0,0],[.83,.24,-.22],[0,-.17,-1.16],plum);
      tri([.83,.24,-.22],[1.46,.39,.51],[0,-.17,-1.16],rose);
    });
    shoulder.scale.x=sign;
    const fan = part(shoulder,[1.46,.39,.51],(oval,rod,tri)=>{
      const wrist = [0,0,0];
      const rays = [[2.58,.26,-.93],[2.14,-.03,-1.71],[1.3,-.22,-2.13],[.39,-.45,-2.44],[-.63,-.55,-2.27],[-1.46,-.56,-1.67]];
      for(let i=0;i<rays.length-1;i++) {
        const a = rays[i], b = rays[i+1];
        const edge = a.map((v,k)=>(v+b[k])*.422);
        const ridge = a.map((v,k)=>(v+b[k])*.202+(k===1?.12:0));
        tri(wrist,a,ridge,0xff8652);
        tri(wrist,ridge,b,0xffb444);
        tri(ridge,a,edge,rose);
        tri(ridge,edge,b,0xb73482);
        rod(a,edge,.021,.015,gold,4);
        rod(edge,b,.015,.021,gold,4);
      }
      rays.forEach((p,i)=>rod(wrist,p,i?.055:.106,.015,i?blue:teal,6));
      rod(wrist,[.14,.17,.52],.107,0,ivory);
      oval(wrist,[.149,.144,.146],gold);
    });
    return {sign,shoulder,fan};
  });
  const tail = [];
  let joint = body;
  for (let i=0;i<14;i++) {
    const radius = .343-i*.0215;
    joint = part(joint,[0,0,i?-.255:-.86],(oval,rod,tri)=>{
      rod([0,0,0],[0,0,-.294],radius,radius-.021,i%2?blue:jade,9);
      rod([0,radius*.8,0],[0,radius*1.84,-.21],radius*.41,0,gold,5);
      if (i===13) {
        tri([0,0,.14],[.26,0,-.25],[0,0,-.75],gold);
        tri([0,0,.14],[-.26,0,-.25],[0,0,-.75],rose);
        rod([0,0,.1],[0,0,-.72],.11,0,ivory);
      }
    });
    tail.push(joint);
  }
  sphere.dispose();
  function pose(time) {
    const beat = time*6.2;
    body.rotation.x = .075*Math.sin(beat);
    for (const {sign,shoulder,fan} of wings) {
      shoulder.rotation.z = sign*(.18+.61*Math.sin(beat));
      fan.rotation.z = -.17+.34*Math.sin(beat-1.14);
      fan.rotation.y = .08*Math.sin(beat-.8);
    }
    neck.rotation.x = .04+.1*Math.sin(beat-.75);
    head.rotation.x = .13-.08*Math.sin(beat-.55);
    head.rotation.y = -.18+.18*Math.sin(time*2.1);
    tail.forEach((joint,i)=>{
      joint.rotation.y = .134*Math.sin(time*3.3-i*.35);
      joint.rotation.x = .089*Math.sin(beat-i*.38);
    });
  }
  const wake = dragonWake(T,tail.at(-1));
  return {root,pose,wake};
}

// 尾の先が通った空間に火花を残す。旋回後も放たれた粒は機体に追従しない。
function dragonWake(T,tip) {
  const count=108;
  const points=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(count*3),3);
  const birth=new T.BufferAttribute(new Float32Array(count).fill(-2),1);
  points.setAttribute("position",position);
  points.setAttribute("birth",birth);
  const clock={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{time:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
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
      void main(){
        float d=max(0.,1.-length(gl_PointCoord-.5)*2.);
        gl_FragColor=vec4(1.,.28+.65*life,.38,life*d*d);
      }`
  });
  const mesh=new T.Points(points,material);
  mesh.frustumCulled=false;
  const v=new T.Vector3();
  let cursor=0;
  function emit(time) {
    if (time<=clock.value) birth.array.fill(-2);
    clock.value=time;
    tip.localToWorld(v.set(0,0,-.71));
    for (let i=0;i<3;i++) {
      position.setXYZ(cursor,v.x,v.y,v.z);
      birth.setX(cursor,time);
      cursor=(cursor+1)%count;
    }
    position.needsUpdate=birth.needsUpdate=true;
  }
  return {mesh,emit};
}
