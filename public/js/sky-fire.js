// 飛龍の鑑賞用。原点の固定カメラ、吹き出す熱流と火の粉を同じ座標系で扱う。
(() => {
  "use strict";
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => .5 - .5 * Math.cos(Math.PI * clamp(x));
  const randomSeries = () => {
    let seed = 294;
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  };

  // 乱流の各周波数を空間に固定。周期境界をまたいでもつながるように合成する。
  function turbulence(T) {
    const size = 64, count = size ** 3, rand = randomSeries();
    const field = Uint8Array.from({length: count}, () => 256 * rand());
    const data = new Uint8Array(count * 2);
    const sample = (x,y,z) => field[(x & 63) | ((y & 63) << 6) | ((z & 63) << 12)];
    for (let i = 0; i < count; i++) {
      const x = i & 63, y = (i >> 6) & 63, z = i >> 12;
      data[2*i] = field[i];
      data[2*i+1] = .57*field[i] + .29*sample(2*x+z,2*y,2*z-x) + .14*sample(3*x+3*z,4*y,3*z-3*x);
    }
    const tex = new T.Data3DTexture(data, size, size, size);
    tex.format = T.RGFormat;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function flame(T, uniforms) {
    const noise = turbulence(T);
    const material = new T.ShaderMaterial({
      transparent:true, depthWrite:false, premultipliedAlpha:true,
      uniforms:{...uniforms, gas:{value:noise}},
      vertexShader:`
        uniform vec3 socket;
        uniform vec2 limits;
        varying vec2 ray;
        void main() {
          // 噴射の前端と後端の投影を囲む区間だけを処理する。
          vec2 lens = vec2(projectionMatrix[0].x,projectionMatrix[1].y);
          vec2 width = .29+.72*limits;
          vec2 a = (-width.x+socket.xy)/(-socket.z-limits.x);
          vec2 b = (-width.y+socket.xy)/(-socket.z-limits.y);
          vec2 c = (width.x+socket.xy)/(-socket.z-limits.x);
          vec2 d = (width.y+socket.xy)/(-socket.z-limits.y);
          // 射影後の表示範囲をカメラの光線へ戻し、鏡像でも表側に張る。
          vec2 center = projectionMatrix[2].xy/lens, halfView = 1./abs(lens);
          vec2 corner = lens.x<0. ? vec2(1.-uv.x,uv.y) : uv;
          ray = mix(max(center-halfView,min(a,b)),min(center+halfView,max(c,d)),corner);
          gl_Position = projectionMatrix*vec4(vec3(ray,-1.)*(-socket.z-.08),1.);
        }`,
      fragmentShader:`
        uniform highp sampler3D gas;
        uniform vec3 socket;
        uniform vec2 limits;
        uniform float clock, gain, samples;
        varying vec2 ray;
        float sat(float x) {return clamp(x,0.,1.);}
        vec2 field(vec3 p) {return texture(gas,(p+.5)/64.).rg;}
        void main() {
          vec3 light=vec3(0.);
          float trans=1., stepSize=(limits.y-limits.x)/samples;
          // 光線と、熱流を包む四角錐台との交差区間。空の部分は積算しない。
          vec2 start=ray*(-socket.z)-socket.xy;
          vec2 slope=vec2(-.186+.132*(clock-4.38),-.091);
          vec2 axis=ray+slope;
          vec4 denom=vec4(axis,-axis)+.42;
          vec4 bound=vec4(start,-start)-.27;
          vec4 t=bound/mix(min(denom,vec4(-.00001)),max(denom,vec4(.00001)),step(0.,denom));
          vec4 low=mix(vec4(limits.x),t,step(0.,denom));
          vec4 high=mix(t,vec4(limits.y),step(0.,denom));
          float nearD=min(limits.y,min(min(high.x,high.y),min(high.z,high.w)));
          float farD=max(limits.x,max(max(low.x,low.y),max(low.z,low.w)));
          if(nearD<=farD) discard;
          for(int i=0;i<52;i++) {
            if(float(i)>=samples) break;
            float d=nearD-(float(i)+.5)*stepSize;
            if(d<farD) break;
            vec2 offset=start-d*axis;
            float radius=.171+.222*d;
            if(dot(offset,offset)>4.*radius*radius) continue;
            offset-=d*vec2(.062*sin(2.*d-9.*clock),.035*cos(2.3*d-7.*clock));
            float front=sat((limits.y-d)/min(3.,limits.y));
            float back=sat((d-limits.x+.13)/(.12+limits.x*.51));
            float feed=front*back*gain;
            radius*=.54+.46*sqrt(front*back);
            float radial=length(offset)/radius;
            if(radial>1.55) continue;
            vec2 p=offset*(3.96/(radius+.365));
            float flow=(d-clock*5.63)*1.24;
            float eddy=field(vec3(p.x+flow*.16,flow*.62,p.y+8.)).r-.5;
            vec3 q=vec3(p.x+eddy*2.3,flow,p.y+eddy*2.2);
            vec3 high=vec3(1.78*q.x+q.z,q.y*2.,1.78*q.z-q.x);
            float n=.56*field(q).r+.31*field(high).r+.13*field(high*2.).g;
            float swirl=field(vec3(offset.x*3.4+eddy*4.,flow*.69,offset.y*4.+eddy*3.66)).r;
            float density=.695-radial+(n-.5)*2.26+eddy*.72+(swirl-.5)*.63;
            density=max(density,(1.6-radial*2.68)*sat(1.-d*.22))*feed;
            if(density<.012) continue;
            float temp=sat(density*1.46+.23-d*.028+.23*swirl);
            float hot=temp*temp*temp;
            float absorb=1.-exp(-density*10.8*stepSize/(.32+radius));
            light+=trans*absorb*vec3(.33+temp*1.65,.018+1.38*hot,.005+.7*hot*hot);
            trans*=1.-absorb;
            if(trans<.012) break;
          }
          gl_FragColor=vec4(light,1.-trans);
        }`
    });
    const plume = new T.Mesh(new T.PlaneGeometry(2,2),material);
    plume.name = "Solar breath";
    plume.frustumCulled = false;
    plume.renderOrder = 2;
    material.addEventListener("dispose", () => noise.dispose());
    return plume;
  }

  // 透過キャンバスでは色を加算し、不透明度だけ通常の合成にする。
  const additive = T => ({
    transparent:true, depthWrite:false, blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor, blendDst:T.OneFactor,
    blendSrcAlpha:T.OneFactor, blendDstAlpha:T.OneMinusSrcAlphaFactor
  });

  // 発生時刻と速度を頂点に持たせ、逆シークでも同じ位置に火の粉を戻す。
  function sparks(T, uniforms) {
    const geometry = new T.InstancedBufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute([0,-1,0, 0,1,0, 1,-1,0, 1,1,0],3));
    geometry.setIndex([0,2,1,1,2,3]);
    const rand = randomSeries(), particles = [];
    for (let i=0; i<420; i++) {
      const t = 3.62+rand()*1.5, angle = rand()*Math.PI*2, spread = .14+rand()*.28;
      particles.push(t,7+7*rand(),Math.sin(angle)*spread+.153*(t-4.2),Math.cos(angle)*spread-.095);
    }
    geometry.setAttribute("spark",new T.InstancedBufferAttribute(new Float32Array(particles),4));
    const mat = new T.ShaderMaterial({
      uniforms, ...additive(T),
      vertexShader:`
        attribute vec4 spark;
        uniform vec3 socket;
        uniform float clock;
        varying vec3 trail;
        vec4 pointAt(float d) {
          return projectionMatrix*vec4(socket+vec3(d*spark.zw+vec2(0.,.012*d*d),d),1.);
        }
        void main() {
          float d=(clock-spark.x)*spark.y;
          if(d<.45 || d>-socket.z-.4) { gl_Position=vec4(2.,2.,2.,1.);return; }
          vec4 tip=pointAt(d), tail=pointAt(d-.26);
          vec2 delta=tip.xy*tail.w-tail.xy*tip.w;
          vec2 side=normalize(vec2(-delta.y,delta.x)+vec2(.000001));
          gl_Position=mix(tail,tip,position.x);
          gl_Position.xy+=side*position.y*min(.016,.003*gl_Position.w);
          trail=vec3(position.xy,min(d/3.,1.)*min(1.,(6.32-clock)*2.5));
        }`,
      fragmentShader:`
        varying vec3 trail;
        void main() {
          float hot=1.-abs(trail.y);
          gl_FragColor=vec4(1.,.3+.53*hot,.03+.48*hot*hot,hot*trail.z*(.28+trail.x*.76));
        }`
    });
    const embers = new T.Mesh(geometry,mat);
    embers.name = "Embers";
    embers.frustumCulled = false;
    embers.renderOrder = 3;
    return embers;
  }

  // 光輪の発光線と眼のにじみ。手前の装甲で隠れる位置には描かない。
  function radiance(T,root,rank) {
    const thorax = root.getObjectByName("Thorax"), head = root.getObjectByName("Skull");
    const sources = [], colors = [], sizes = [];
    function light(bone,x,y,z,size,r,g,b) {
      sources.push({bone,point:new T.Vector3(x,y,z)});
      colors.push(r,g,b);
      sizes.push(size);
    }
    if (rank===3) {
      for(let k=-9;k<=9;k++) {
        const angle=k*.182;
        light(thorax,2.24*Math.sin(angle),1.15*Math.cos(angle)-.23,.258+2.088*Math.cos(angle),
          1.16,.32,.22,.12);
      }
    }
    for (const side of [-1,1]) {
      light(head,side*.544,-.65,.203,.56,.84,.28,.09);
      light(head,side*.64,-.21,.025,.78,.1,.3,.58);
    }
    const geometry = new T.BufferGeometry();
    const position = new T.Float32BufferAttribute(new Float32Array(3*sources.length),3);
    geometry.setAttribute("position",position);
    geometry.setAttribute("glow",new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute("size",new T.Float32BufferAttribute(sizes,1));
    const mat = new T.ShaderMaterial({
      uniforms:{height:{value:1}},
      ...additive(T),
      vertexShader:`
        uniform float height;
        attribute vec3 glow;
        attribute float size;
        varying vec3 tint;
        void main() {
          tint=glow;
          gl_Position=projectionMatrix*vec4(position,1.);
          gl_PointSize=clamp(size*.5*height*projectionMatrix[1].y/gl_Position.w,1.,140.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        void main() {
          vec2 uv=gl_PointCoord-.5;
          float a=dot(uv,uv);
          gl_FragColor=vec4(tint,.38*exp(-22.*a)+.7*exp(-160.*a));
        }`
    });
    const points = new T.Points(geometry,mat);
    points.frustumCulled=false;
    const p = new T.Vector3();
    points.updateGlow=renderer => {
      mat.uniforms.height.value=renderer.domElement.height;
      sources.forEach(({bone,point},i)=>{
        p.copy(point).applyMatrix4(bone.matrixWorld);
        position.setXYZ(i,p.x,p.y,p.z+.07);
      });
      position.needsUpdate=true;
    };
    return points;
  }

  // 面光源の幅を反射の帯に置き換える。露出の圧縮は飛龍に限定する。
  function studio(root, reflected) {
    const originals = new Map(), copies = new Map();
    function finish(source) {
      if (copies.has(source)) return copies.get(source);
      const mat = source.clone();
      copies.set(source,mat);
      mat.onBeforeCompile = shader => {
        // 両面材質の法線は鏡像にしても、同じ側が照らされるように保つ。
        shader.uniforms.reflected = reflected;
        shader.fragmentShader = "uniform bool reflected;\n" + shader.fragmentShader.replace("#include <normal_fragment_begin>", `
          #include <normal_fragment_begin>
          if(reflected) normal = -normal;
        `).replace("#include <opaque_fragment>", `
          vec3 shine=reflect(-normalize(vViewPosition),normal);
          float band=smoothstep(.16,.55,shine.y)*(1.-smoothstep(.56,.95,shine.y));
          float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          vec3 sky=vec3(.52,.77,1.)*(band+rim*.78);
          vec3 sun=vec3(1.,.87,.64)*smoothstep(.45,.97,dot(shine,normalize(vec3(-.8,.6,.77))));
          outgoingLight+=(sky+sun)*(.005+diffuse*.54);
          outgoingLight+=.062*diffuse;
          float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
          outgoingLight=mix(outgoingLight,vec3(peak),.2*smoothstep(1.45,7.,peak));
          outgoingLight=min(outgoingLight,vec3(12.));
          outgoingLight=outgoingLight*(1.32+.018*outgoingLight)/(1.34+outgoingLight);
          outgoingLight=pow(outgoingLight,vec3(1.11));
          #include <opaque_fragment>
        `);
      };
      return mat;
    }
    root.traverse(obj => {
      if (!obj.isMesh) return;
      const m = obj.material;
      originals.set(obj,m);
      obj.material = Array.isArray(m) ? m.map(finish) : finish(m);
    });
    return () => {
      originals.forEach((m,obj) => { obj.material = m; });
      copies.forEach(m => m.dispose());
    };
  }

  window.stageDragon = function stageDragon({T,rank,rig,scene,camera,renderer}) {
    const root = rig.root;
    const skull = root.getObjectByName("Skull"), jaw = root.getObjectByName("Mandible");
    if (!skull || !jaw) throw Error("飛龍の顎が見つかりません");
    const reflected = {value:false};
    const restore = studio(root,reflected);
    const group = new T.Group(), lights = new T.Group();
    group.name = "Dawn";
    // 照明は胴の位置だけに追従し、旋回すると装甲の反射が横切る。
    for (const [x,y,z,power,r,g,b] of [
      [-5,6,6,1170,1,.84,.653], [3,4,-3,1920,.23,.616,1],
      [5,-3,3,520,.416,.637,1], [-3,-2,-2,575,.55,.269,1], [-2,-.5,5,175,.8,.9,1]
    ]) {
      const point = new T.PointLight(new T.Color(r,g,b),power*.255);
      point.position.set(x,y,z);
      lights.add(point);
    }
    const flash = new T.PointLight(new T.Color(1,.196,.02),0,5);
    const socket = new T.Vector3(), lower = new T.Vector3();
    const uniforms = {
      samples:{value:52}, socket:{value:socket}, clock:{value:0}, limits:{value:new T.Vector2()}, gain:{value:0}
    };
    const breath = flame(T,uniforms), embers = sparks(T,uniforms);
    const halo = radiance(T,root,rank);
    group.add(halo,lights,new T.HemisphereLight(0xbddaff,0x837ecb,.91),flash,breath,embers);
    scene.add(group);
    camera.near = .1;
    camera.far = 64;
    camera.position.set(0,0,0);
    camera.rotation.set(0,0,0);
    camera.zoom = 1;

    function flight(out,t) {
      return out.set(7.9-5.15*t+.608*t*t,-.16-.83*Math.sin(.72*t),-22.85+.78*t+.226*t*t);
    }
    const ahead=new T.Vector3();
    function frame(t, mirror=false, lite=false, orbit=0) {
      reflected.value = mirror;
      uniforms.samples.value = lite ? 28 : 52;
      embers.geometry.instanceCount = lite ? 176 : 420;
      // 試写はポーズ収録後も水平36mmゲートに27mmのレンズ。縦画面ではわずかに寄る。
      const aspect = camera.aspect;
      const lens = 27*(1+.28*ease((1.6-aspect)/1.15));
      camera.fov = Math.atan(18/lens/Math.min(aspect,16/9))*360/Math.PI;
      camera.updateProjectionMatrix();
      const roar = ease((t-3.296)/.62)*ease((5.833-t)/.66);
      // 集合の帰路だけ、吐炎後の航路と次の進入路を接線・加速度までつなぐ。
      const a=orbit && t<2 ? t+orbit : t;
      flight(root.position,a);
      let vx=-5.15+1.216*a, vz=.78+.452*a, bank=0;
      if (orbit && a>5.8) {
        const span=orbit+2-5.8, u=(a-5.8)/span;
        const mix=u**3*(10-15*u+6*u*u), rate=30*u*u*(1-u)**2/span;
        flight(ahead,a-orbit).sub(root.position);
        // 混合率の変化も含めた速度に頭を向け、旋回中だけ翼を傾ける。
        vx+=rate*ahead.x-mix*1.216*orbit;
        vz+=rate*ahead.z-mix*.452*orbit;
        root.position.addScaledVector(ahead,mix);
        bank=.32*Math.sin(Math.PI*u)**2;
      }
      root.rotation.set(.242+.088*roar,Math.atan2(vx,vz),bank,"YXZ");
      root.updateMatrixWorld(true);
      halo.updateGlow(renderer);
      lights.position.copy(root.position);

      // glTF の関節ローカル座標。頭と下顎それぞれの先端を世界座標で補間。
      socket.set(0,-1.466,-.138).applyMatrix4(skull.matrixWorld);
      lower.set(0,-1.186,-.069).applyMatrix4(jaw.matrixWorld);
      socket.lerp(lower,.45);
      flash.position.copy(socket);
      flash.position.z += .526;
      flash.intensity = 6.8*roar;
      uniforms.clock.value = t;
      const begin = Math.max(0,(t-5.06)*15);
      const end = Math.min(9.5,(t-3.58)*14,-socket.z-1.25);
      uniforms.limits.value.set(begin,end);
      uniforms.gain.value = T.MathUtils.smoothstep(t,3.58,3.58+1/6)*
        (1-T.MathUtils.smoothstep(t,5.78-1/2.25,5.78));
      breath.visible = end > begin;
      embers.visible = t>3.62 && t<6.32;
      return breath.visible;
    }
    function dispose() {
      scene.remove(group);
      restore();
      for (const effect of [breath,embers,halo]) {
        effect.geometry.dispose();
        effect.material.dispose();
      }
    }
    return {frame,dispose};
  };
})();
