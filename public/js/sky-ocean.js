// 遊泳と旋回は全て原版の骨に入っている。カメラは固定し、光だけを水面に沿って流す。
(() => {
  "use strict";
  const vertexShader = `
    #include <skinning_pars_vertex>
    varying vec3 p, n;
    #ifdef USE_COLOR_ALPHA
      varying vec3 tint, rest;
    #endif
    void main() {
      #include <skinbase_vertex>
      vec3 objectNormal = normal;
      #include <skinnormal_vertex>
      vec3 transformed = position;
      #include <skinning_vertex>
      p = (modelViewMatrix * vec4(transformed, 1.)).xyz;
      n = normalMatrix * objectNormal;
      #ifdef USE_COLOR_ALPHA
        rest = position;
        tint = color.rgb;
      #endif
      gl_Position = projectionMatrix * vec4(p, 1.);
    }
  `;

  // 元試写の琺瑯と極光の二層。畝と顎の陰影には変形後の法線、
  // 背びれの光には変形前の座標を使い、泳いでも模様を体に留める。
  const whaleShader = `
    uniform float t;
    uniform bool filament;
    varying vec3 n, p, tint, rest;
    void main() {
      vec3 v = normalize(-p), nn = normalize(n);
      if (dot(nn,v) < 0.) nn = -nn;
      float rim = pow(max(0.,1.-dot(nn,v)), 2.4);
      vec3 col;
      if (filament) {
        float flow = sin(9.*rest.y-6.*rest.z+t*3.14159);
        col = tint*(1.18+.36*flow)+.15*tint.bgr*rim;
      } else {
        vec3 r = reflect(-v,nn), key = normalize(vec3(.26,.84,.48));
        float gloss = pow(max(0.,dot(key,r)),26.);
        float band = pow(max(0.,1.-abs(r.y-.53)*3.1),3.);
        float pool = sin(rest.x*7.+t*1.8849556+rest.z*2.)+
                     cos(rest.z*6.-t*1.256637+sin(rest.x*10.+t*1.8849556));
        float up = max(0.,nn.y);
        col = tint*(.32+max(0.,dot(nn,key))*.86+up*.28);
        col += vec3(.27,.65,1.)*(.21*band+.78*gloss+.24*pow(max(0.,pool*.5),6.)*up);
        col += rim*(.24+up)*vec3(.32,.85,1.);
      }
      col = mix(col,vec3(.009,.048,.14),smoothstep(12.,29.,-p.z)*.46);
      gl_FragColor = vec4(pow(max(col,vec3(0.)),vec3(.4545)),1.);
    }
  `;

  // 撮影時の矩形光源を、反射方向から見た細い帯として近似する。
  // 角度で変わる光沢と、星環・翼に沿った自発光を分離。
  const mantaShader = `
    varying vec3 n, p;
    uniform vec3 base, emission;
    uniform float metal, rough;
    vec3 softbox(vec3 center, vec3 light, float width, vec3 nn, vec3 r) {
      vec3 delta = (viewMatrix * vec4(center,1.)).xyz - p;
      vec3 axis = mat3(viewMatrix) * normalize(vec3(center.z,0.,-center.x));
      float d = length(delta);
      vec3 l = delta/d;
      float cosine = max(0.,dot(nn,l));
      vec3 offset = r*d-delta;
      offset -= axis*clamp(dot(offset,axis),-width*.5,width*.5);
      float radius = .34+d*rough*rough*1.32;
      float shine = exp(-dot(offset,offset)/(radius*radius));
      vec3 coat = mix(vec3(1.),base,metal*.67);
      return light*cosine*(base*(.63-.53*metal)+coat*shine*3.4)*40./(10.+d*d);
    }
    void main() {
      vec3 v = normalize(-p), nn = normalize(n);
      if (dot(nn,v)<0.) nn = -nn;
      vec3 r = reflect(-v,nn);
      float rim = pow(max(0.,1.-dot(nn,v)),3.);
      vec3 col = base*.12;
      col += softbox(vec3(-3.,6.,4.),vec3(.64,.89,1.),5.,nn,r);
      col += softbox(vec3(2.,3.,-4.),vec3(.26,.38,1.)*1.47,4.,nn,r);
      col += softbox(vec3(5.,2.,2.),vec3(1.,.48,.21)*.63,3.,nn,r);
      col += softbox(vec3(-4.,1.,0.),vec3(.06,1.,1.)*.67,2.,nn,r);
      col += rim*vec3(.08,.16,.43)+emission;
      // 高輝度の反射でも星環の金色を残す。
      float peak = max(max(col.r,col.g),col.b);
      col = mix(col,vec3(peak),.33*smoothstep(.34,2.5,peak));
      col = col/(1.+col*.64);
      gl_FragColor = vec4(pow(col,vec3(.54)),1.);
    }
  `;

  window.stageOcean = function stageOcean({T, kind, rig, camera}) {
    const whale = kind === "whale";
    const time = {value:0}, parts = [];
    rig.root.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const original = mesh.material;
      const uniforms = whale ? {
        t:time, filament:{value:original.name === "Aurora filament"}
      } : {
        base:{value:original.color}, metal:{value:original.metalness},
        rough:{value:original.roughness},
        emission:{value:original.emissive.clone().multiplyScalar(original.emissiveIntensity)}
      };
      const surface = new T.ShaderMaterial({
        name:original.name, side:T.DoubleSide, vertexColors:whale, uniforms,
        vertexShader, fragmentShader:whale ? whaleShader : mantaShader
      });
      mesh.material = surface;
      parts.push({mesh, original, surface});
    });

    // 元試写は16:9。クジラは縦の投影倍率3.662、マンタは36mm幅・44mmレンズ。
    // 縦長で横の画角を、超横長で縦の画角を保つ。軌道自体には触れない。
    const width = whale ? (16/9)/3.662 : 18/44;
    camera.near = .1;
    camera.far = 80;
    if (whale) {
      camera.position.set(0,.36,11.85);
      camera.lookAt(0,.36,0);
    } else {
      camera.position.set(0,6.7,10);
      camera.lookAt(0,0,0);
    }
    let aspect;
    function frame(t) {
      time.value = t;
      if (aspect === camera.aspect) return;
      aspect = camera.aspect;
      camera.fov = Math.atan(width/Math.min(aspect,16/9))*360/Math.PI;
      camera.updateProjectionMatrix();
    }
    function dispose() {
      for (const {mesh, original, surface} of parts) {
        mesh.material = original;
        surface.dispose();
      }
      parts.length = 0;
    }
    frame(0);
    return {frame, dispose};
  };
})();
