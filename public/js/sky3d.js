"use strict";

// 練習・ショーとごほうびカードでレンダラーとモデルを共有する。
const skyShow = (() => {
  const canvas = $("#show3d"), cinema = $("#cinema"), stats = $("#stats");
  const levels = [
    {name:"軽量",ratio:.7,count:480},
    {name:"標準",ratio:1,count:960},
    {name:"高",ratio:1.35,count:1600}
  ];
  let renderer,scene,camera,dragon,disco,sparks,failed=false,lost=false;
  let whale,whaleMode=null,swimTime=0;
  let frame,active=false,elapsed=0,last=0,angle=0,kick=0,flight=0;
  let previousLevel=0,quality=1,windowStart=0,frames=0,slow=0,fast=0;
  let scale,hasBalls,hasFireworks,sampledRate;
  function stop() {
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    canvas.classList.remove("near");
    document.body.classList.remove("lightFX","whale3d");
    if (whale) whale.root.visible=false;
    whaleMode=null;
    active=false;
    previousLevel=0;
    last=0;
    perfLab.sky(false);
  }
  function prepareWhale(T) {
    if (typeof buildWhale!=="function" || typeof createWhaleMotion!=="function") return;
    try {
      whale=createWhaleMotion(buildWhale(T));
      whale.swim("card",0,1,0,true);
      scene.add(whale.root);
      renderer.render(scene,camera);
      whale.root.visible=false;
    } catch(error) {
      // 追加モデルの準備に失敗しても既存のショーを使えるようにする。
      if (whale?.root) scene.remove(whale.root);
      whale=null;
      console.warn("クジラの3D表示を休止",error);
    }
  }
  function fallback(error) {
    if (error) console.warn("3D 演出を休止",error);
    const playing = active;
    stop();
    $("#theater").disabled=true;
    $("#theater").textContent="3D 非対応";
    if (cinema.open) cinema.close();
    if (playing && round && !finish.open) {
      refreshSky();
      if (round.lv===4) jump($("#flight"));
    }
  }
  function prepare() {
    if (failed || lost) return false;
    if (renderer) return true;
    try {
      const gl=canvas.getContext("webgl2",{alpha:true,antialias:false,powerPreference:"default"});
      if (!gl || typeof THREE === "undefined") throw Error("WebGL 2 / Three.js");
      const T=THREE;
      renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:false});
      renderer.setClearColor(0,0);
      renderer.debug.onShaderError = (gl,program,vs,fs)=>{
        throw Error(gl.getShaderInfoLog(vs)+gl.getShaderInfoLog(fs)+gl.getProgramInfoLog(program));
      };
      scene=new T.Scene();
      // z=0 の画面の高さを常に10にする。
      camera=new T.PerspectiveCamera(2*Math.atan(5/12)*180/Math.PI,1,.1,100);
      camera.position.z=12;
      dragon=buildDragon(T);
      disco=buildDisco(T);
      sparks=buildFireworks(T);
      scene.add(dragon.root,dragon.wake.mesh,...disco.balls,sparks.root);
      const key=new T.DirectionalLight(0xffedce,2.55);
      key.position.set(-4,7,6);
      const rim=new T.DirectionalLight(0x79edff,3.3);
      rim.position.set(3,3,-4);
      scene.add(key,rim,new T.HemisphereLight(0xd7faff,0x9e6dff,1.7));
      canvas.addEventListener("webglcontextlost",event=>{
        event.preventDefault();
        lost=true;
        fallback();
      });
      canvas.addEventListener("webglcontextrestored",()=>{
        lost=false;
        $("#theater").disabled=false;
        $("#theater").textContent="3Dショーを見る";
      });
      // 初回の打鍵時にシェーダーのコンパイルを待たせない。
      renderer.setSize(8,8,false);
      renderer.render(scene,camera);
      prepareWhale(T);
      return true;
    } catch(error) {
      failed=true;
      fallback(error);
      return false;
    }
  }
  function resize(w,h,density) {
    // 高解像度の画面でも背景用バッファを約210万画素に抑える。
    scale=Math.min(density,Math.sqrt(2100000/(w*h)));
    const x=Math.round(w*scale),y=Math.round(h*scale);
    if (canvas.width!==x || canvas.height!==y) renderer.setSize(x,y,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  function updateSize() {
    document.body.classList.toggle("lightFX",quality===0 && !cinema.open);
    resize(window.innerWidth,window.innerHeight,Math.min(devicePixelRatio,levels[quality].ratio));
  }
  function poseDragon(time,preview) {
    const p=Math.min(1,time/6.4);
    const aspect=camera.aspect;
    // 奥から近づき、翼を傾けて観客の右上をかすめる。
    const z=-25+33*p;
    // 練習中は左の余白で手前まで旋回し、最後に上空を横切る。
    const lane=preview ? -.28+.47*p+Math.max(0,p-.62)**2*5.8 :
      -.42+.28*p+Math.max(0,p-.49)**2*3.55;
    const x=lane*aspect*10;
    const y=preview ? .04+Math.sin(p*5)*.55 : 1.72+.49*Math.sin(5.4*p)+Math.max(0,p-.46)*14;
    const unit=(12-z)/12;
    const size=Math.min(1,Math.sqrt(aspect));
    dragon.root.position.set(x*unit,y*unit,z);
    dragon.root.scale.setScalar(size*(preview ? 1.48 : 1.08));
    dragon.root.rotation.set(.01+.11*Math.cos(p*5),.38+.83*p,-.18+.37*Math.sin(p*7),"YXZ");
    dragon.pose(time);
    dragon.wake.emit(time);
  }
  function draw(now,dt) {
    const demo=cinema.open;
    const solo=whaleMode==="cinema";
    const t=elapsed;
    const aspect=camera.aspect;
    if (!reduced.matches && !whaleMode) flight+=dt;
    if (demo && flight>8) flight=0;
    // SVG に縮退した場合も飛龍との重なりを避ける。
    const flying=!whaleMode && flight<6.4;
    dragon.root.visible=dragon.wake.mesh.visible=flying;
    canvas.classList.toggle("near",flying && flight>2.25 && flight<4.45 && !demo && !reduced.matches);
    const swimming=!!(whale && whaleMode);
    if (whale) whale.root.visible=swimming;
    if (flying || swimming) {
      const before = perfLab.measuring ? performance.now() : 0;
      if (swimming) {
        swimTime+=dt;
        if (solo) swimTime=Math.min(swimTime,whale.duration);
        whale.swim(whaleMode,swimTime,aspect,kick,reduced.matches);
      } else poseDragon(flight,demo);
      if (perfLab.measuring) perfLab.pose(performance.now()-before);
    }
    kick*=Math.exp(-dt*4.4);
    angle+=dt*(1.24+kick*3);
    if (hasBalls) disco.spin(t,kick,angle);
    const narrow=aspect<=1.2;
    for (const [i,ball] of disco.balls.entries()) {
      ball.visible=hasBalls;
      if (!hasBalls) continue;
      const side=i?1:-1;
      const arrival=reduced.matches?1:Math.min(1,t/1.3);
      const z=-12*(1-arrival)**2+.19*Math.sin(t*1.73+i);
      const x=(demo ? .365 : narrow && !whaleMode ? .29 : .447)*10*aspect*side;
      const y=demo ? 2.66 : narrow && !whaleMode ? (aspect<.9 ? 3.32 : 2.46) : .65;
      ball.position.set(x*(12-z)/12,y+11*(1-arrival)**2+.09*Math.sin(2*t+i),z);
      const radius=demo ? Math.min(.92,aspect*.78) : Math.min(aspect*.41,.68);
      ball.scale.setScalar(radius*(1+.075*kick));
    }
    sparks.root.visible=hasFireworks;
    const particles=hasFireworks ? levels[quality].count/(whaleMode ? 4 : 1) : 0;
    if (particles) sparks.update(t,aspect,scale,particles,whaleMode ? 0 : kick);
    renderer.render(scene,camera);
    document.body.classList.toggle("whale3d",swimming && !demo);
    if (reduced.matches) perfLab.sky(true);
    else sample(now,particles);
    if (!demo && !flying && !swimming && !hasBalls && !hasFireworks) {
      canvas.hidden = true;
      document.body.classList.remove("lightFX");
      active=false;
      perfLab.sky(false);
    }
  }
  function sample(now,particles) {
    frames++;
    if (now-windowStart<1250) return;
    const fps=1000*frames/(now-windowStart);
    perfLab.skyFrame(fps,renderer.info.render,levels[quality].name,canvas.width,canvas.height,
      particles,whaleMode ? "クジラ" : "飛龍");
    frames=0; windowStart=now;
    // 一時的な処理落ちでは切り替えず、回復にはさらに長い安定期間を設ける。
    if ($("#quality").value!=="auto" || reduced.matches || (whaleMode==="cinema" && swimTime>=whale.duration)) return;
    const target=sampledRate || 60;
    slow=fps<target*.76 ? slow+1 : 0;
    fast=fps>target*.93 ? fast+1 : 0;
    if ((slow>=2 && quality>0) || (fast>=6 && quality<2)) {
      quality+=slow>=2 ? -1 : 1;
      slow=fast=0;
      updateSize();
    }
  }
  function loop(now) {
    if (!active || document.hidden || guide.open || (finish.open && !cinema.open)) return;
    if (sampledRate!==perfLab.rate) {
      sampledRate=perfLab.rate;
      frames=slow=fast=0;
      windowStart=now;
    }
    if (reduced.matches || !last || now-last>=perfLab.interval) {
      // 鑑賞は表示中の実時間で進める。再開時は last をリセットして休止時間を除く。
      const delta=last ? (now-last)/1000 : 0;
      const dt=whaleMode==="cinema" ? delta : Math.min(.15,delta);
      last=now;
      elapsed+=dt;
      try { draw(now,dt); } catch(error) {
        failed=true;
        fallback(error);
        return;
      }
    }
    // 鑑賞の最後は静止し、再生・閉じるボタンを残す。
    if (whaleMode==="cinema" && swimTime>=whale.duration) return;
    if (active && !reduced.matches) frame=requestAnimationFrame(loop);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (!active || document.hidden || guide.open) return;
    last=frames=slow=fast=0;
    windowStart=performance.now();
    perfLab.sky(true);
    updateSize();
    loop(windowStart);
  }
  function start(level,solo=false) {
    const demo=cinema.open;
    const practice=!demo && level===5 && document.body.classList.contains("whale");
    if (!demo && level<4) return false;
    if (reduced.matches && !demo && !practice && level===5 && !document.body.classList.contains("disco")) {
      stop();
      return true;
    }
    if (!prepare()) return false;
    if (!active) {
      elapsed=reduced.matches?1.8:0;
      flight=reduced.matches?2.6:0;
      kick=0;
    }
    whaleMode=solo ? "cinema" : practice ? "practice" : null;
    swimTime=0;
    hasBalls=!solo && (demo?starCount()>=prizes[1].stars:document.body.classList.contains("disco"));
    hasFireworks=!solo && (demo?starCount()>=prizes[2].stars:document.body.classList.contains("fireworks"));
    if (!demo && !practice && level===5 && previousLevel===4 && !active && !hasBalls) return true;
    previousLevel=level;
    active=true;
    canvas.hidden=false;
    resume();
    return !failed;
  }
  function preview(ctx,effect,t) {
    if (active || !prepare()) return false;
    const card=effect==="whale";
    if (card && !whale) return false;
    try {
      const {width:w,height:h}=ctx.canvas;
      resize(w,h,1);
      dragon.root.visible=dragon.wake.mesh.visible=false;
      sparks.root.visible=effect==="fireworks";
      if (whale) whale.root.visible=card;
      disco.balls[0].visible=!card && !sparks.root.visible;
      disco.balls[1].visible=false;
      if (card) whale.swim("card",t,camera.aspect,0,reduced.matches);
      else if (sparks.root.visible) sparks.update(t,.74,1,720,0);
      else {
        disco.balls[0].position.set(0,0,0);
        disco.balls[0].scale.setScalar(3.45);
        disco.spin(t,0,t);
      }
      renderer.render(scene,camera);
      ctx.drawImage(canvas,0,0,w,h);
      return true;
    } catch(error) {
      failed=true;
      fallback(error);
      return false;
    }
  }
  $("#quality").onchange=event=>{
    quality=event.target.value==="auto"?1:Number(event.target.value);
    resume();
  };
  function watch(solo) {
    if (!prepare() || (solo && !whale)) return false;
    stop();
    cinema.append(canvas,stats);
    $("#flyAgain").textContent=solo ? "もう一度泳ぐ" : "もう一度飛ぶ";
    $("#showLabel").textContent=solo ? "天空のクジラ" : "天空の飛龍"+(starCount()>=prizes[1].stars?"　＋　ミラーボール":"")+
      (starCount()>=prizes[2].stars?"　＋　星空の大花火":"");
    cinema.showModal();
    return start(5,solo);
  }
  $("#theater").onclick=()=>watch(false);
  $("#flyAgain").onclick=()=>{
    if (whaleMode==="cinema") swimTime=0;
    else { flight=reduced.matches?2.6:0; kick=1; }
    resume();
  };
  cinema.onclose=()=>{
    if (cinema.open) return;
    stop();
    $("#flight").before(canvas,stats);
    if ($("#collection").open) previewPrizes(starCount());
  };
  window.addEventListener("resize",resume);
  document.addEventListener("visibilitychange",resume);
  guide.addEventListener("close",resume);
  reduced.addEventListener("change",()=>{
    if (active && reduced.matches) flight=2.6;
    resume();
  });
  // 配信時にもネットワークへの追加リクエストは不要。
  setTimeout(()=>{if (!round && !document.hidden) prepare();},350);
  return {start,stop,preview,watchWhale:()=>watch(true),pulse(){kick=1;}};
})();
