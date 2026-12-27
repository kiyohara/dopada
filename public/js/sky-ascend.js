// 第四形態。原版の関節を座標系にして、装飾と星列を一枚のバッファで描く。
(() => {
  "use strict";
  const tau=2*Math.PI, {sin,cos}=Math;
  const vertexShader=`
    uniform mat4 mount;
    uniform vec3 tips[2];
    uniform float phase;
    uniform vec2 orbit;
    attribute vec4 tint, detail;
    varying vec4 ink;
    varying vec2 uvStar;
    void main(){
      vec3 p=position;
      // 銀河は傾けた円盤上で回転し、磁極は両端で逆向きに歳差運動する。
      if(detail.x==0.){
        float h=.54*p.x-.13*p.z/.97;
        p.xz=mat2(orbit.x,orbit.y,-orbit.y,orbit.x)*p.xz;
        p.y+=h-(.54*p.x-.13*p.z/.97);
      }else{
        float s=detail.x*orbit.y;
        p.xy=mat2(orbit.x,s,-s,orbit.x)*p.xy;
      }
      vec3 center=vec3(0.);
      if(detail.x!=0.) center=detail.x<0.?tips[0]:tips[1];
      // 関節ローカルの +Z が背、-Y が頭側。翼端は変形後の表面から測る。
      vec4 v=viewMatrix*(mount*vec4(p.x,-p.z,p.y,detail.x==0.?1.:0.)+vec4(center,abs(detail.x)));
      v.xy+=detail.zw;
      gl_Position=projectionMatrix*v;
      ink=tint;
      ink.a*=.86+.14*cos(phase*3.-detail.y);
      uvStar=sign(detail.zw);
    }`;
  const fragmentShader=`
    varying vec4 ink;
    varying vec2 uvStar;
    void main(){
      float r=dot(uvStar,uvStar);
      float glow=max(0.,1.-r);
      float rays=max(0.,1.-abs(uvStar.x*uvStar.y)*30.);
      gl_FragColor=vec4(ink.rgb,ink.a*glow*(.36*glow+.64*rays));
    }`;
  window.createSkyAscend=({T,scene,rig,kind})=>{
    const dragon=kind==="dragon", whale=kind==="whale", manta=kind==="manta";
    const bone=rig.root.getObjectByName(dragon?"Thorax":whale?"Ribs":"Core");
    const tips=[new T.Vector3(),new T.Vector3()];
    let skin;
    if(manta) rig.root.traverse(m=>{
      if(m.isSkinnedMesh && m.material.name==="Abyss") skin=m;
    });
    const sockets=[];
    if(manta) {
      const rest=skin.geometry.attributes.position;
      for(const side of [-1,1]) {
        let best=0;
        for(let i=1;i<rest.count;i++) if(side*rest.getX(i)>side*rest.getX(best)) best=i;
        sockets.push(best);
      }
    }
    const pos=[], tint=[], detail=[], indices=[];
    const gold=[1,.66,.12], hot=[1,.09,.025], white=[1,.98,.77],
      violet=[.59,.32,1], blue=[.12,.74,1], mint=[.08,1,.94], pink=[1,.18,.76];
    let side=0;
    function vertex(p,color,opacity,phase,u=0,v=0) {
      pos.push(...p);
      tint.push(...color,opacity);
      detail.push(side,phase,u,v);
      return pos.length/3-1;
    }
    function star(p,r,color,phase) {
      const n=vertex(p,color,1,phase,-r,-r);
      vertex(p,color,1,phase,r,-r);
      vertex(p,color,1,phase,r,r);
      vertex(p,color,1,phase,-r,r);
      indices.push(n,n+1,n+2,n,n+2,n+3);
    }
    // 尖端と六角の稜を持つ二重錐。輪郭の色と内側の白熱した面を分ける。
    function gem([x,y,z],r,h,a,color) {
      const axis=[sin(a)*h,cos(a)*h,0];
      const top=vertex([x+axis[0],y+axis[1],z],white,1,a);
      const base=vertex([x-axis[0],y-axis[1],z],color,.54,a);
      for(let j=0;j<6;j++) {
        const b=j*tau/6, u=r*cos(b);
        const n=vertex([x+u*cos(a),y-u*sin(a),z+r*sin(b)],j%2?color:white,j%2 ? .95:.53,j);
        const next=j===5?base+1:n+1;
        indices.push(top,n,next,base,next,n);
      }
    }
    function band(steps,color,path) {
      for(let j=0;j<=steps;j++) {
        const t=j/steps;
        for(const edge of [-1,1]) {
          const n=vertex(path(t,edge),color,edge<0?.92:.13,t*tau*2);
          if(j && edge>0) indices.push(n-3,n-2,n,n-3,n,n-1);
        }
      }
    }
    function sun(extra) {
      const y=2.92;
      if(!extra) {
        gem([0,y,.04],.53,.7,0,hot);
        star([0,y,.46],.98,hot,0);
        star([0,y,.51],.31,white,1);
      }
      const r=extra?1.22:.94;
      band(48,extra?hot:gold,(t,e)=>{
        const a=t*tau, b=r+e*.055;
        return [b*sin(a),y+b*cos(a)*(extra ? .57:1),.09+b*cos(a)*(extra ? .82:-.12)];
      });
      for(let j=0;j<10;j++) {
        const a=(j+(extra ? .5:0))*tau/10;
        const d=extra?1.32:1.2;
        gem([sin(a)*d,y+cos(a)*d,.08],extra ? .07:.14,extra ? .2:.46,a,extra?gold:hot);
        star([sin(a)*d,y+cos(a)*d,.22],extra ? .1:.21,gold,j);
      }
    }
    function spiral(extra) {
      if(!extra) {
        gem([0,1.35,0],.31,.46,0,white);
        star([0,1.35,0],.94,violet,0);
        star([0,1.35,.2],.49,white,1);
      }
      for(let arm=0;arm<2;arm++) {
        const path=(t,e)=>{
          const a=arm*Math.PI+4.82*t+(extra ? .45:0);
          const r=.2+3.07*t+e*.24*(1.08-t*.74);
          return [r*cos(a),1.35+r*(.13*sin(a)-.54*cos(a)),r*.97*sin(a)];
        };
        band(56,extra?blue:violet,path);
        for(let i=0;i<36;i++) {
          const t=(i+.5)/36, p=path(t,1.3*sin(i*38.1));
          star(p,i%6 ? .061:.17,i%6?blue:white,i);
          if(!extra && i%9===6) gem(p,.075,.16,t*4,gold);
        }
      }
    }
    function poles(extra) {
      for(side of [-1,1]) {
        const color=side<0?mint:pink;
        if(!extra) {
          gem([side*.16,.1,0],.32,.53,side*.49,color);
          star([side*.16,.1,.16],.86,color,0);
          star([side*.16,.1,.25],.35,white,0);
        }
        for(const s of [-1,1]) {
          const path=(t,e)=>{
            const a=t*tau, r=(extra ? .98:.7)+e*.055;
            return [side*(.16+r*cos(a)),.1+.85*r*sin(a),s*r*(.89*cos(a)+.43*sin(a))];
          };
          band(32,extra?violet:color,path);
          for(let j=0;j<8;j++) star(path(j/8,0),.105,j%2?color:white,j);
        }
        band(24,color,(t,e)=>[side*(.17+t*.57+e*.076*(1-t)),.1+t*t*.36,-3.4*t]);
      }
    }
    const build=dragon?sun:whale?spiral:poles;
    build(false);
    const light=indices.length;
    build(true);
    const geometry=new T.BufferGeometry();
    for(const [name,values,n] of [["position",pos,3],["tint",tint,4],["detail",detail,4]])
      geometry.setAttribute(name,new T.Float32BufferAttribute(values,n));
    geometry.setIndex(indices);
    const orbit=new T.Vector2(1,0);
    const uniforms={orbit:{value:orbit},mount:{value:bone.matrixWorld},tips:{value:tips},phase:{value:0}};
    const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
      transparent:true,side:T.DoubleSide,depthWrite:false,
      blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,
      blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor});
    material.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    mesh.name="sky-ascend-"+kind;
    scene.add(mesh);
    return {
      frame(time,quality) {
        for(let i=0;i<sockets.length;i++)
          skin.getVertexPosition(sockets[i],tips[i]).applyMatrix4(skin.matrixWorld);
        const phase=time*tau/rig.duration;
        uniforms.phase.value=phase;
        if(!dragon) {
          const a=whale ? phase*2 : .47*sin(phase*2);
          orbit.set(cos(a),sin(a));
        }
        geometry.setDrawRange(0,quality===0?light:indices.length);
      },
      dispose() {
        scene.remove(mesh);
        geometry.dispose();
        material.dispose();
      }
    };
  };
})();
