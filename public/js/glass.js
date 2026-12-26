"use strict";

// 頂点番号から断面とその周上の角度を決め、隣接する断面から軸と傾きを復元する。
// 断面の端では隣の指を参照せず、自分自身の番号が入っている。
function handCircle(sides) {
  return Array.from({length:sides},(_,j) => [Math.cos(j*Math.PI*2/sides),Math.sin(j*Math.PI*2/sides)]);
}
function handVertexSource(batch) {
  return `#version 300 es
  ${batch ? "#define BATCH" : ""}
  precision highp float;
  uniform highp sampler2D rings;
  uniform int sides;
  uniform vec2 circle[192];
  uniform vec2 size;
  out vec3 N, P;
  out float kind;
  #ifdef BATCH
    uniform int firstPair, grid;
    #define RING(k, part) texelFetch(rings,ivec2(2*(k)+part,pairIndex),0)
  #else
    #define RING(k, part) texelFetch(rings,ivec2(part,k),0)
  #endif
  void main() {
    #ifdef BATCH
      int pairIndex = firstPair + gl_InstanceID;
    #endif
    int i = gl_VertexID / sides;
    vec4 center = RING(i,0);
    vec4 info = RING(i,1);
    vec4 prev = RING(int(info.z),0);
    vec4 next = RING(int(info.w),0);
    vec3 axis = next.xyz - prev.xyz;
    float d = length(axis);
    vec3 u = vec3(normalize(vec2(axis.y,-axis.x)),0.);
    vec3 v = cross(u,axis/d);
    vec2 cs = circle[gl_VertexID % sides];
    float c = cs.x, s = cs.y;
    float a = center.w, b = info.x;
    vec3 point = center.xyz + a*c*u + b*s*v;
    N = c*u*b/a + s*v + (prev.w-next.w)*axis/(d*d);
    P = point;
    kind = info.y;
    vec2 p = vec2(point.x,point.y-.145*point.z)/size;
    gl_Position = vec4(p.x*2.-1.,1.-p.y*2.,-point.z*.22,1.);
    #ifdef BATCH
      vec2 cell = vec2(pairIndex % grid, pairIndex / grid);
      gl_Position.xy = (gl_Position.xy + 1. + 2.*cell)/float(grid) - 1.;
    #endif
  }`;
}
const handGpuVertex = handVertexSource(false);

function createHandRenderer(canvas) {
  const options = {alpha:true,premultipliedAlpha:false,antialias:true};
  const gl2 = canvas.getContext("webgl2",options);
  const gl = gl2 || canvas.getContext("webgl",options);
  if (!gl) return null;
  const cpuVertex = `
    attribute vec3 position, normal;
    attribute float material;
    uniform vec2 size;
    varying mediump vec3 N, P;
    varying mediump float kind;
    void main(){
      P = position;
      N = normal;
      kind = material;
      vec2 p = vec2(P.x, P.y - 0.145 * P.z) / size;
      gl_Position = vec4(p.x*2.-1.,1.-p.y*2.,-P.z*.22,1.);
    }`;
  const fragment = `
    precision mediump float;
    uniform float level, clock;
    float shine(vec3 n,vec3 l,float sharpness){
      return pow(max(0.,dot(n,normalize(l))),sharpness);
    }
    void main(){
      vec3 n = normalize(N);
      vec3 eye = normalize(vec3(0.,.145,1.));
      float facing = abs(dot(n,eye));
      float edge = pow(1.-facing,1.7);
      vec3 r = reflect(-eye,n);
      float streak = pow(max(0.,1.-abs(r.x+.23*r.y+.42)),16.);
      float streak2 = pow(max(0.,1.-abs(r.x-.38*r.y-.63)),25.);
      float spec = shine(n,vec3(-.51,-.32,.8),32.) + shine(n,vec3(.58,.28,.76),62.);
      float pulse = pow(.5+.5*cos(P.y*3.3+clock*3.),7.);
      float hot = step(.5,kind)*step(kind,1.5);
      float band = step(1.5,kind);
      float line = step(2.5,kind);
      vec3 blue = mix(vec3(.015,.16,.39),vec3(.15,.25,.62),level);
      vec3 light = mix(vec3(.06,.94,1.),vec3(.45,.64,1.),level);
      vec3 color = mix(blue,vec3(.015,.09,.22),band);
      color += light * (.15 + .34*n.x + .10*n.y + .16*pulse + edge*1.85);
      color += vec3(.2,.44,.8)*streak2 + vec3(.42,.83,.98)*streak;
      float alpha = .51 + .38*edge + .24*streak + .20*band;
      if(hot>.5){
        color = vec3(.93,.21,.01) + vec3(.29,.53,.08)*facing + vec3(.4,.52,.35)*(pulse*.68+edge+streak);
        alpha = .92;
      }
      if(line>.5) {
        color = mix(light,vec3(1.,.74,.19),step(3.5,kind))*(1.+pulse*.5);
        alpha = .98;
      }
      color += (spec + edge*edge*.88)*vec3(.9,1.,1.);
      gl_FragColor = vec4(color,min(1.,alpha+spec));
    }`;
  function pipeline(gpu,batch=false) {
    const program = gl.createProgram();
    function shader(type, source) {
      const s = gl.createShader(type);
      gl.shaderSource(s,source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
      gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,batch ? handVertexSource(true) : gpu ? handGpuVertex : cpuVertex);
    const inputs = gpu ? "#version 300 es\nin highp vec3 N,P; in highp float kind; out mediump vec4 colorOut;" :
      "varying mediump vec3 N,P; varying mediump float kind;";
    shader(gl.FRAGMENT_SHADER,inputs+(gpu ? fragment.replace("gl_FragColor","colorOut") : fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const uniform = name=>gl.getUniformLocation(program,name);
    return {program,size:uniform("size"),clock:uniform("clock"),level:uniform("level"),
      sides:uniform("sides"),circle:uniform("circle[0]"),firstPair:uniform("firstPair"),grid:uniform("grid")};
  }
  const cpu=pipeline(false);
  let gpu;
  if (gl2) {
    try { gpu=pipeline(true); }
    catch(error) { console.warn("GPU 頂点生成を休止",error); }
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const vertices=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  const attributes = [];
  for (const [name,n,offset] of [["position",3,0],["normal",3,12],["material",1,24]]) {
    const location=gl.getAttribLocation(cpu.program,name);
    gl.vertexAttribPointer(location,n,gl.FLOAT,false,28,offset);
    attributes.push(location);
  }
  function texture(width,height) {
    const id=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,id);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,width,height);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    return id;
  }
  if (gpu) gpu.texture=texture(2,268);
  let active, lastFinger, lastSides, batch;
  // 負荷テスト専用。通常の練習では一括転送用の領域を確保しない。
  function enableBatch() {
    if (!gpu) return false;
    if (batch===undefined) {
      try {
        batch=pipeline(true,true);
        batch.texture=texture(268*2,64);
        active=null;
      } catch(error) {
        console.warn("一括転送を休止",error);
        batch=null;
      }
    }
    return !!batch;
  }
  function begin() {
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  }
  function prepare(target,mesh,from,time,lv,width,height) {
    if (active!==target) {
      gl.useProgram(target.program);
      if (mesh.gpu) gl.bindTexture(gl.TEXTURE_2D,target.texture);
      for (const loc of attributes) {
        if (mesh.gpu) gl.disableVertexAttribArray(loc);
        else gl.enableVertexAttribArray(loc);
      }
      active=target;
    }
    // 接続は全方式共通。指または分割数を変えた時だけ更新する。
    if (from!==lastFinger || mesh.sides!==lastSides) {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.faces,gl.STATIC_DRAW);
      lastFinger=from;
      lastSides=mesh.sides;
    }
    if (mesh.gpu && target.circleSides!==mesh.sides) {
      gl.uniform1i(target.sides,mesh.sides);
      gl.uniform2fv(target.circle,new Float32Array(handCircle(mesh.sides).flat()));
      target.circleSides=mesh.sides;
    }
    gl.uniform2f(target.size,width,height);
    gl.uniform1f(target.clock,time);
    gl.uniform1f(target.level,(lv-1)/4);
  }
  function draw(mesh,from,upload,time,lv,width,height,x=0,y=0,w=canvas.width,h=canvas.height,single=false) {
    prepare(mesh.gpu ? gpu : cpu,mesh,from,time,lv,width,height);
    if (upload) {
      if (mesh.gpu) gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,2,268,gl.RGBA,gl.FLOAT,mesh.points);
      else gl.bufferData(gl.ARRAY_BUFFER,mesh.points,gl.DYNAMIC_DRAW);
    }
    gl.viewport(x,y,w,h);
    // 左右の動作が重なる間だけ、それぞれの姿勢から動かす側を描く。
    // 左手から順に格納。動かす手には指輪2本の分だけ断面の接続が2つ多い。
    const count=single ? mesh.faces.length/2+mesh.sides*6 : mesh.faces.length;
    const offset=single && "JKL;".includes(from) ? mesh.faces.length-count : 0;
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,offset*mesh.faces.BYTES_PER_ELEMENT);
  }
  // 全組で同じ指・分割数・三角形を使う。E と F は組番号の渡し方だけが違う。
  function drawBatch(mesh,from,time,lv,width,height,points,instanced) {
    const count=points.length/mesh.points.length;
    prepare(batch,mesh,from,time,lv,width,height);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,536,count,gl.RGBA,gl.FLOAT,points);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform1i(batch.grid,Math.sqrt(count));
    if (instanced) {
      gl.uniform1i(batch.firstPair,0);
      gl.drawElementsInstanced(gl.TRIANGLES,mesh.faces.length,gl.UNSIGNED_SHORT,0,count);
    } else {
      for (let i=0;i<count;i++) {
        gl.uniform1i(batch.firstPair,i);
        gl.drawElements(gl.TRIANGLES,mesh.faces.length,gl.UNSIGNED_SHORT,0);
      }
    }
  }
  return {gl,gl2,gpu:!!gpu,begin,draw,enableBatch,drawBatch};
}

const smoothHand = x => .5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));

const fingerLag = gap => .022+.011*gap;
// 伸び切ってから引き始めるまでは、最も遠い指と最も近い指が共に静止する。
function followPhase(phase) {
  if (phase<=0 || phase>=.94+fingerLag(3)) return 0;
  return phase>=.29+fingerLag(3) && phase<=.66+fingerLag(1) ? .48 : phase;
}

function createGlass(canvas,renderer=createHandRenderer(canvas)) {
  if (!renderer) return null;
  perfLab.gameGPU(renderer.gpu);
  let lastAnchors,lastReach,lastPress,lastEngine,lastFrom,lastTo,lastFollow;
  function pose(anchors,from,to,phase,time,lv,width,height,single) {
    const reach = smoothHand(phase/.29)-smoothHand((phase-.66)/.28);
    const lift = Math.sin(Math.PI*reach);
    const press = smoothHand((phase-.30)/.12)-smoothHand((phase-.56)/.1);
    // 掌が止まった後も、遠い指の遅れが終わるまで描き直す。
    const follow = from===to ? 0 : followPhase(phase);
    const upload=anchors!==lastAnchors || from!==lastFrom || to!==lastTo ||
      reach!==lastReach || press!==lastPress || follow!==lastFollow || lastEngine!==perfLab.engine;
    if (upload) {
      lastEngine=perfLab.build(anchors,from,to,reach,lift,press);
      if (follow) lastEngine.follow(anchors,from,to,reach,follow);
      lastFollow=follow;
      lastAnchors=anchors;
      lastFrom=from;
      lastTo=to;
      lastReach=reach;
      lastPress=press;
    }
    renderer.draw(lastEngine,from,upload,time,lv,width,height,0,0,canvas.width,canvas.height,single);
    return press;
  }
  return function draw(anchors,from,to,phase,time,lv,width,height,other) {
    renderer.begin();
    if (other) pose(anchors,other.from,other.to,other.phase,time,lv,width,height,true);
    return pose(anchors,from,to,phase,time,lv,width,height,!!other);
  };
}

// 小指から人さし指まで、ホーム位置での指先のずれ。Rust の hand と共通。
const fingerRestY = [.48,.44,.405,.44];
function fingerTravelY(dy,from,to) {
  if (dy<0 || from===to) return dy;
  // 横移動と下段では指ごとのずれと伸び率を相殺。押下時の投影位置を光輪の中心に合わせる。
  const index="ASDFJKL;".indexOf(from);
  const rest=fingerRestY[Math.min(index,7-index)];
  return (dy+.32+.145*.13-rest)/1.16;
}

// 同じ入力で両手を一度に作り、位置・法線・材質と三角形の頂点番号を返す。
function createJsHands(sides=24,gpu=false) {
  const points = new Float32Array(268*(gpu ? 8 : sides*7)), faces = new Uint16Array(240*6*sides);
  return handWriter(sides,gpu,points,faces);
}

// JS と Wasm の同じ断面配置を使い、描画直前に動かす指だけを書き換える。
function handWriter(sides,gpu,points,faces) {
  let vertex, index, lastFinger, rebuild;
  const circle = gpu ? null : handCircle(sides);
  function tube(rings, material) {
    const start = vertex;
    for (let i=0;i<rings.length;i++) {
      const [x,y,z,a,b=a] = rings[i];
      if (gpu) {
        const n = start/sides+i, k = n*8;
        points[k]=x; points[k+1]=y; points[k+2]=z; points[k+3]=a;
        points[k+4]=b; points[k+5]=material;
        points[k+6]=i ? n-1 : n;
        points[k+7]=i+1<rings.length ? n+1 : n;
        vertex+=sides;
        continue;
      }
      const prev = rings[i-1] || rings[i], next = rings[i+1] || rings[i];
      const dx = next[0]-prev[0], dy = next[1]-prev[1], dz = next[2]-prev[2];
      const d = Math.hypot(dx,dy,dz), h = Math.hypot(dx,dy);
      const ux = dy/h, uy = -dx/h, vx = uy*dz/d, vy = -ux*dz/d, vz = h/d;
      const slope = (prev[3]-next[3])/d;
      for (let j=0;j<sides;j++) {
        const [c,s] = circle[j], k = vertex*7;
        points[k] = x + a*c*ux + b*s*vx;
        points[k+1] = y + a*c*uy + b*s*vy;
        points[k+2] = z + b*s*vz;
        points[k+3] = c*ux*b/a + s*vx + slope*dx/d;
        points[k+4] = c*uy*b/a + s*vy + slope*dy/d;
        points[k+5] = s*vz + slope*dz/d;
        points[k+6] = material;
        vertex++;
      }
    }
    if (!rebuild) return;
    for (let i=start;i<vertex-sides;i++) {
      const j = (i-start+1)%sides ? i+1 : i+1-sides;
      faces[index++] = i; faces[index++] = j; faces[index++] = i+sides;
      faces[index++] = j; faces[index++] = j+sides; faces[index++] = i+sides;
    }
  }

  // 指先と付け根から、末節・中節・基節の長さを保てる曲げ角を求める。
  // 第1関節は第2関節の約2/3だけ曲げ、指先ほど丸く細くする。
  function digit(tip,root,r,length,active) {
    const [x,y,z] = tip, dx = root[0]-x, dy = root[1]-y, dz = root[2]-z;
    const h = Math.hypot(dx,dy), d = Math.hypot(h,dz);
    const span = Math.max(length,d);
    const distal = .24*span, middle = .31*span, base = .45*span;
    let lo = 0, hi = 1.65;
    for (let i=0;i<10;i++) {
      const bend = (lo+hi)*.5;
      const u = distal*Math.cos(.66*bend)+middle+base*Math.cos(bend);
      const v = distal*Math.sin(.66*bend)-base*Math.sin(bend);
      if (Math.hypot(u,v) > d) lo = bend;
      else hi = bend;
    }
    const pitch = Math.atan2(dz,h)-Math.atan2(distal*Math.sin(.66*lo)-base*Math.sin(lo),
      distal*Math.cos(.66*lo)+middle+base*Math.cos(lo));
    function advance(p,angle,dist) {
      // 指先の断面が反転しないよう、垂直に近いときもわずかに傾ける。
      const theta = Math.min(1.45,angle), forward = Math.cos(theta)*dist;
      return [p[0]+dx/h*forward,p[1]+dy/h*forward,p[2]+Math.sin(theta)*dist];
    }
    const joint1 = advance(tip,pitch+.66*lo,distal);
    const joint2 = advance(root,pitch-lo,-base);
    const ring = (p,q,t,w,b=w) => [
      p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t,r*w,r*b
    ];
    const end = (t,w) => ring(tip,joint1,t,w,.92*w);
    const mid = (t,w) => ring(joint1,joint2,t,w);
    const knuckle = (t,w) => ring(joint2,root,t,w);
    tube([end(0,.04),end(.032,.35),end(.09,.59),end(.18,.76),end(.31,.85),end(.52,.88),
      end(.78,.84),end(.91,.9),mid(.03,.935),mid(.15,.92),mid(.45,.916),mid(.79,.95),
      mid(.91,1.02),knuckle(.015,1.065),knuckle(.095,1.04),knuckle(.24,1),
      knuckle(.55,1.04),knuckle(.76,1.105),knuckle(.93,1.22),knuckle(1.06,1.16),
      knuckle(1.16,.84),knuckle(1.24,.2)],active ? 1 : 0);
    if (active) {
      tube([mid(.14,.95),mid(.2,.95)],4);
      tube([knuckle(.13,1.05),knuckle(.17,1.05)],4);
    }
  }
  function fingers(anchors,names,active,delta,reach,lift,press,section,phase=0) {
    const distance=phase ? Math.min(1,Math.hypot(...delta)/2) : 0;
    for (let i=0;i<4;i++) {
      const [x,y] = anchors[names[i]];
      const lit = active === i;
      if (phase && lit) {
        // 強調指の22断面と指輪2本は元の形状・押し込みのまま。
        vertex+=26*sides;
        continue;
      }
      const tip = [x+(lit ? delta[0]*reach : 0),
        y+fingerRestY[i]+(lit ? 1.16*delta[1]*reach : 0),
        lit ? .39+.42*lift-.26*press : .32];
      if (phase) {
        const gap=Math.abs(i-active);
        const t=phase-fingerLag(gap);
        const travel=smoothHand(t/.29)-smoothHand((t-.66)/.28);
        const rise=smoothHand((t+.015)/.21)-smoothHand((t-.71)/.23);
        const coupling=(1-.18*(gap-1))*distance;
        tip[0]+=delta[0]*.135*travel*coupling;
        tip[1]+=delta[1]*(active===0 ? .205 : .15)*travel*coupling;
        tip[2]+=.39*rise*coupling;
      }
      const root = section([.315,1.1,1.89,2.72][i],[2.02,1.84,1.73,1.88][i],[1.01,1.08,1.13,1.09][i]);
      digit(tip,root,[.271,.313,.336,.327][i],[2.20,2.38,2.42,2.39][i],lit);
    }
  }
  function hand(anchors,mirror,from,delta,reach,lift,press,phase=0) {
    const sign = mirror ? -1 : 1;
    const names = mirror ? ";LKJ" : "ASDF";
    const active = names.indexOf(from);
    const shift = active < 0 ? 0 : delta[0]*reach*.32;
    const x0 = anchors[names[0]][0]+shift;
    const y0 = anchors[names[0]][1] + (active < 0 ? 0 : delta[1]*reach*(active === 0 ? .48 : .29));
    const section = (x,y,z,w,h) => [x0+sign*x,y0+y,z,w,h];
    if (phase) {
      // 反対の手は132断面。対象の掌12断面と親指9断面も保持する。
      vertex=((mirror ? 132 : 0)+21)*sides;
      rebuild=false;
      fingers(anchors,names,active,delta,reach,lift,press,section,phase);
      return;
    }
    tube([
      section(1.68,1.39,1.02,.09,.12), section(1.66,1.59,1.03,1.18,.33),
      section(1.59,1.9,1.04,1.49,.46),section(1.58,2.24,1.01,1.61,.54),
      section(1.57,2.66,.94,1.54,.58),section(1.53,3.02,.88,1.46,.63),
      section(1.45,3.47,.78,1.26,.61),section(1.32,3.85,.76,1.06,.54),
      section(1.2,4.19,.74,.99,.55),section(.99,4.84,.7,1.02,.61),
      section(.74,5.6,.68,1.12,.68),section(.25,7.1,.65,1.34,.78)
    ],0);
    // 親指はスペースの両側で待機する。
    tube([section(3.99,1.84,.28,.025,.03),section(3.94,1.88,.32,.2,.18),
      section(3.82,2.01,.35,.3,.265),section(3.58,2.18,.44,.31,.29),
      section(3.36,2.39,.48,.34,.32),section(3.1,2.55,.57,.43,.4),
      section(2.72,2.84,.63,.57,.5),section(2.21,3.09,.73,.59,.49),section(1.7,3.33,.76,.28,.25)],0);
    fingers(anchors,names,active,delta,reach,lift,press,section);
    // 手の甲の光脈と、現在の手を示す腕輪。
    for (const side of [-1,1]) {
      tube([section(1.39,3.88,1.32,.016,.018),section(1.47+side*.48,3.39,1.39,.026,.02),
        section(1.52+side*.65,2.94,1.47,.02,.026),section(1.57+side*.86,2.36,1.45,.004,.004)],3);
    }
    const band = (t,w) => section(1.26-.32*t,4+t,.77,w,w*.61);
    tube([band(0,1.05),band(.08,1.14),band(.21,1.17),band(.55,1.15),band(.66,1.07)],2);
    const accent = active < 0 ? 3 : 4;
    for (const t of [.11,.48]) tube([band(t,1.18),band(t+.066,1.18)],accent);
    function crystal(radius,z,material) {
      tube([section(1.16,4.31-radius,z,.004,.02),section(1.16,4.31,z,radius*.89,radius*.6),
        section(1.16,4.31+radius,z,.004,.02)],material);
    }
    crystal(.46,1.5,2);
    crystal(.32,1.69,accent);
  }
  function build(anchors,from,to,reach,lift,press) {
    const delta = [anchors[to][0]-anchors[from][0],fingerTravelY(anchors[to][1]-anchors[from][1],from,to)];
    vertex = index = 0;
    rebuild = from!==lastFinger;
    hand(anchors,false,from,delta,reach,lift,press);
    hand(anchors,true,from,delta,reach,lift,press);
    if (vertex!==268*sides || (rebuild && index!==faces.length)) throw Error("Unexpected hand mesh size");
    lastFinger=from;
  }
  function follow(anchors,from,to,reach,phase) {
    if (from===to || !phase) return;
    const delta = [anchors[to][0]-anchors[from][0],fingerTravelY(anchors[to][1]-anchors[from][1],from,to)];
    hand(anchors,"JKL;".includes(from),from,delta,reach,0,0,phase);
  }
  return {points,faces,build,follow,sides,gpu};
}

let glassModule;
async function createWasmHands(sides=24,gpu=false) {
  glassModule ??= WebAssembly.compile(Uint8Array.from(atob(glassBinary),c=>c.charCodeAt(0)));
  const instance = await WebAssembly.instantiate(await glassModule);
  const wasm = instance.exports;
  const buffer = wasm.memory.buffer;
  const xy = new Float64Array(buffer,wasm.anchors(sides,gpu),16);
  // WebGL に渡す配列は Wasm のメモリを直接参照し、毎回のコピーを省く。
  const points = new Float32Array(buffer,gpu?wasm.rings():wasm.points(),268*(gpu?8:sides*7));
  const faces = new Uint16Array(buffer,wasm.faces(),240*6*sides);
  function build(anchors,from,to,reach,lift,press) {
    const names = "ASDFJKL;";
    for (let i=0;i<names.length;i++) {
      const p = anchors[names[i]];
      xy[2*i] = p[0];
      xy[2*i+1] = p[1];
    }
    wasm.build(names.indexOf(from),anchors[to][0]-anchors[from][0],
      fingerTravelY(anchors[to][1]-anchors[from][1],from,to),reach,lift,press);
  }
  return {points,faces,build,follow:handWriter(sides,gpu,points,faces).follow,sides,gpu};
}
