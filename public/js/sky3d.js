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
  let whale,crown,solo=null,swimTime=0,lanes;
  const duration=8;
  const companions=["crown","whale","dragon"];
  const prizeFor=effect=>prizes.find(p=>p.effect===effect);
  const earned=(effect,total=starCount())=>total>=prizeFor(effect)?.stars;
  let team=[];
  let frame,active=false,elapsed=0,last=0,angle=0,kick=0,flight=0;
  let quality=1,windowStart=0,frames=0,slow=0,fast=0;
  let scale,hasBalls,hasFireworks,sampledRate;
  function stop() {
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    hideTeam();
    document.body.classList.remove("lightFX","whale3d");
    team=[];
    solo=null;
    active=false;
    last=0;
    perfLab.sky(false);
  }
  function hideTeam() {
    if (dragon) dragon.root.visible=dragon.wake.mesh.visible=false;
    if (crown) crown.root.visible=crown.wake.mesh.visible=false;
    if (whale) whale.root.visible=false;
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
    const playing = active && !cinema.open;
    stop();
    $("#theater").disabled=true;
    $("#theater").textContent="3D 非対応";
    if (cinema.open) cinema.close();
    else if (lost && $("#collection").open) previewPrizes(starCount());
    if (playing && round && !finish.open) {
      refreshSky();
      if (document.body.classList.contains("dragon")) jump($("#flight"));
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
      crown=buildDragon(T,"crown");
      disco=buildDisco(T);
      sparks=buildFireworks(T);
      scene.add(dragon.root,dragon.wake.mesh,crown.root,crown.wake.mesh,...disco.balls,sparks.root);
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
        if ($("#collection").open) previewPrizes(starCount());
        else if (round && !finish.open && round.lv>=4) {
          $("#flight").classList.remove("hit");
          start(round.lv);
          refreshSky();
        }
      });
      // 初回の打鍵時にシェーダーのコンパイルを待たせない。
      renderer.setSize(8,8,false);
      renderer.render(scene,camera);
      prepareWhale(T);
      hideTeam();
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
    lanes=null;
    document.body.classList.toggle("lightFX",quality===0 && !cinema.open);
    resize(window.innerWidth,window.innerHeight,Math.min(devicePixelRatio,levels[quality].ratio));
  }
  // 平面の手でも鍵盤の位置は共通。移動中のレイアウト計測を避ける。
  function corridors() {
    if (lanes) return lanes;
    const box=s=>$(s).getBoundingClientRect(), h=innerHeight;
    const label=box(".status");
    lanes={holo:true,top:label.bottom/h+.006,bottom:box("#keyboard").top/h-.009,
      sky:box("header").bottom/h+.009,horizon:label.top/h-.006,
      side:.307,fit:1};
    // かなと英字を並べると中央が広がる。左右の余白は航路の再計算時だけ測る。
    if (round?.romaji && camera.aspect>.9) {
      const prompt=box("#prompt");
      const room=Math.min(prompt.left,innerWidth-prompt.right)/innerWidth;
      lanes.fit=Math.min(1,Math.max(0,room-.01)/lanes.side);
    }
    return lanes;
  }

  // 画面端を基準に軌道と体を同じ比率で縮め、奥行きによる接近と旋回を残す。
  function fitLane(root,fit) {
    if (fit===1) return;
    const p=root.position;
    const edge=Math.sign(p.x)*5*camera.aspect*(12-p.z)/12;
    p.x=edge+(p.x-edge)*fit;
    root.scale.multiplyScalar(fit);
  }

  // 航路の中心だけを画面に固定し、飛龍の寸法は一定にする。
  // カメラからの距離と、旋回時の翼の傾きが投影された大きさを決める。
  function poseDragon(model,view,time,count) {
    const royal=model===crown, side=royal ? -1 : 1;
    const aspect=camera.aspect, width=10*aspect;
    const still=reduced.matches, solo=view==="cinema";
    const t=still ? .12 : time;
    if (view==="card") {
      model.root.position.set(.04*width*17/12,-1.1*17/12,-5);
      model.root.scale.setScalar(Math.min(width*.092,1.09)*17/12);
      model.root.rotation.set(.15,.60+.19*Math.sin(.92*t),-.16,"YXZ");
    } else {
      // 位相0が最接近。天冠と飛龍の周期をずらして、追い越しながら旋回。
      const phase=still ? .32 : solo ? (t-3.6)*Math.PI/4 :
        (t-(royal ? .72 : .99))*2*Math.PI/(royal ? 3.7 : 3.16);
      const turn=Math.sin(phase), far=(1-Math.cos(phase))*.5;
      let x,y,w,h,narrow=false;
      if (solo || view==="show") {
        x=count===1 ? .5 : .5+side*.245;
        y=count===3 ? .725 : .596;
        w=count===1 ? .94 : .46;
        h=count===3 ? .43 : .68;
      } else if (aspect<=.9) {
        const {sky,horizon}=corridors();
        x=.5+side*.332; y=(sky+horizon)*.5;
        w=.315; h=(horizon-sky)*.86;
      } else {
        const {top,bottom,sky,side:margin}=corridors();
        const split=royal && count===3;
        w=split ? .143 : margin-.014;
        h=bottom-top;
        y=bottom-h*.5;
        x=.5+side*(.496-w*.5);
        // 横長のホログラムでは、鍵盤の外側で大きく上下する。
        narrow=aspect>=1.5;
        if (narrow) {
          const edge=.102;
          w=Math.min(.14,edge+Math.max(0,aspect-1.6)*.135);
          x=.5+side*(.498-w*.5-(w-edge)*.32);
          // 高さの少ない体験画面でも、旋回時の翼を操作ボタンの下に収める。
          y=round?.romaji ? Math.max(.245,sky+.14) : .245;
          h=.218;
        }
      }
      // w,h は画面に占める割合。翼の振り幅と旋回分を含む空間を確保する。
      const size=Math.min(w*width/10.8,h*10/7.8);
      // 横長の細い通路では遠ざかりすぎず、上下の旋回で奥行きを見せる。
      const z=1-(solo ? 15 : narrow ? (royal && quality===0 ? 2 : 3) : 9)*far;
      const offset=side*((far-.5)*.23-.135*turn)*(narrow ? .08 : 1);
      const dx=offset*w*width;
      let lift=.118*far-.055-.05*turn;
      if (narrow) lift=.28*far-.14-.085*turn;
      const dy=lift*h*10;
      model.root.position.set((x-.5)*width*(12-z)/12+dx,(.5-y)*10*(12-z)/12+dy,z);
      model.root.scale.setScalar(size);
      if (view==="practice") fitLane(model.root,corridors().fit);
      const yaw=-side*(.52+.39*turn+.17*Math.sin(phase*2));
      const pitch=.14+.15*turn;
      const bank=side*(.07+.39*Math.cos(phase+.46));
      model.root.rotation.set(pitch,yaw,bank,"YXZ");
    }
    // 横長の練習では翼を畳むタイミングをずらして鍵盤の外を通す。
    const wing=royal ? .52 : view==="practice" && aspect>=1.5 ? .40 : .50;
    const beat=view==="card" ? .75*t+(royal ? .41 : .08) : t*(royal ? .936 : .985)+wing;
    model.pose(still ? (royal ? .02 : .17) : beat);
    model.wake.mesh.visible=view!=="card" && !still && quality>0;
    if (model.wake.mesh.visible) model.wake.emit(time);
  }
  function poseWhale(view,time,count) {
    // 横長では2体や軽量時も3体用の横向きの航路を使い、狭い上下幅に収める。
    const lanes=view==="practice" ? corridors() : null;
    const slots=lanes && camera.aspect>=1.5 ? 3 : count;
    whale.swim(view,time,camera.aspect,kick,reduced.matches,slots,lanes);
    if (lanes && slots===3 && camera.aspect>.9) {
      // 奥で少し外に膨らみ、手前では中央の文字の手前で折り返す。
      const p=whale.root.position;
      p.x-=.01*(1-p.z)/8*(12-p.z)/12*10*camera.aspect;
    }
    if (lanes) fitLane(whale.root,lanes.fit);
  }
  function draw(now,dt) {
    const demo=cinema.open;
    const t=elapsed;
    const aspect=camera.aspect;
    const before=perfLab.measuring ? performance.now() : 0;
    flight+=dt;
    swimTime=solo ? Math.min(duration,swimTime+dt) : swimTime+dt;
    // 軽量時は合流したばかりの個体を先頭に交代。視差低減では1枚の静止画。
    const rotate=quality===0 && !reduced.matches && team.length>1;
    const index=rotate ? Math.floor(swimTime/3)%team.length : -1;
    const count=rotate ? 1 : team.length;
    const view=solo ? "cinema" : demo ? "show" : "practice";
    // Lv.4の飛龍は合流時にも飛び続ける。交代制では各自の登場から計時。
    const entry=rotate ? swimTime%3 : swimTime;
    hideTeam();
    for (let i=0;i<team.length;i++) {
      if (rotate && i!==index) continue;
      const member=team[i];
      if (member==="whale") {
        whale.root.visible=true;
        poseWhale(view,entry,count);
      } else {
        const model=member==="dragon" ? dragon : crown;
        model.root.visible=true;
        poseDragon(model,view,member==="dragon" && !rotate && !solo ? flight : entry,count);
      }
    }
    if (perfLab.measuring && team.length) perfLab.pose(performance.now()-before);
    const joined=team.includes("whale");
    kick*=Math.exp(-dt*4.4);
    angle+=dt*(1.24+kick*3);
    if (hasBalls) disco.spin(t,kick,angle);
    const narrow=aspect<=1.2 && !team.length;
    for (const [i,ball] of disco.balls.entries()) {
      ball.visible=hasBalls;
      if (!hasBalls) continue;
      const side=i?1:-1;
      const arrival=reduced.matches || team.length ? 1 : Math.min(1,t/1.3);
      const z=-12*(1-arrival)**2+.19*Math.sin(t*1.73+i);
      const x=(demo ? .365 : narrow ? .29 : .447)*10*aspect*side;
      const y=demo ? 2.75 : narrow ? (aspect<.9 ? 3.32 : 2.46) : team.length ? .51 : .65;
      ball.position.set(x*(12-z)/12,y+11*(1-arrival)**2+.09*Math.sin(2*t+i),z);
      const radius=demo ? Math.min(.92,aspect*.78) : Math.min(aspect*.41,team.length ? .54 : .68);
      ball.scale.setScalar(radius*(1+.075*kick));
    }
    sparks.root.visible=hasFireworks;
    const particles=hasFireworks ? levels[quality].count/(joined ? 4 : 1) : 0;
    if (particles) sparks.update(t,aspect,scale,particles,joined ? 0 : kick);
    renderer.render(scene,camera);
    document.body.classList.toggle("whale3d",joined && !demo);
    if (reduced.matches) perfLab.sky(true);
    else sample(now,particles);
  }
  function sample(now,particles) {
    frames++;
    if (now-windowStart<1250) return;
    const fps=1000*frames/(now-windowStart);
    perfLab.skyFrame(fps,renderer.info.render,levels[quality].name,canvas.width,canvas.height,
      particles,team.map(effect=>prizeFor(effect).name).join("＋") || "背景");
    frames=0; windowStart=now;
    // 一時的な処理落ちでは切り替えず、回復にはさらに長い安定期間を設ける。
    if ($("#quality").value!=="auto" || reduced.matches || (solo && swimTime>=duration)) return;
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
      const dt=solo ? delta : Math.min(.15,delta);
      last=now;
      elapsed+=dt;
      try { draw(now,dt); } catch(error) {
        failed=true;
        fallback(error);
        return;
      }
    }
    // 鑑賞の最後は静止し、再生・閉じるボタンを残す。
    if (solo && swimTime>=duration) return;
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
  function start(level,subject=null) {
    const demo=cinema.open;
    if (!demo && level<4) return false;
    const total=demo ? starCount() : round?.stars ?? 0;
    const enabled=effect=>earned(effect,total) && (demo ||
      (level>=prizeFor(effect).level && document.body.classList.contains(effect)));
    const members=companions.filter(effect=>(!subject || subject===effect) && enabled(effect));
    const balls=!subject && enabled("disco"), fireworks=!subject && enabled("fireworks");
    if (!members.length && !balls && !fireworks) { stop(); return false; }
    if (!prepare()) return false;
    // クジラだけが使えない場合、ショーでは他の仲間を残し、練習はSVGへ戻す。
    if (!whale && members.includes("whale")) {
      if (!demo || subject) { stop(); return false; }
      members.splice(members.indexOf("whale"),1);
    }
    if (!active) {
      elapsed=reduced.matches?1.8:0;
      flight=kick=0;
    }
    team=members;
    solo=subject;
    swimTime=0;
    hasBalls=balls;
    hasFireworks=fireworks;
    active=true;
    canvas.hidden=false;
    resume();
    return active;
  }
  function preview(ctx,effect,t) {
    if (active || effect==="rainbow" || !earned(effect) || !prepare()) return false;
    if (effect==="whale" && !whale) return false;
    try {
      const {width:w,height:h}=ctx.canvas;
      resize(w,h,1);
      hideTeam();
      sparks.root.visible=effect==="fireworks";
      disco.balls[0].visible=effect==="disco";
      disco.balls[1].visible=false;
      if (effect==="whale") {
        whale.root.visible=true;
        whale.swim("card",t,camera.aspect,0,reduced.matches);
      } else if (effect==="dragon" || effect==="crown") {
        const model=effect==="dragon" ? dragon : crown;
        model.root.visible=true;
        poseDragon(model,"card",t,1);
      } else if (sparks.root.visible) sparks.update(t,.74,1,720,0);
      else {
        disco.balls[0].position.set(0,0,0);
        disco.balls[0].scale.setScalar(3.45);
        disco.spin(t,0,t);
      }
      renderer.render(scene,camera);
      ctx.drawImage(canvas,0,0,w,h);
      hideTeam();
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
  function watch(subject=null) {
    if (cinema.open || active || !earned(subject || "dragon") || !prepare() ||
        (subject==="whale" && !whale)) return false;
    stop();
    cinema.append(canvas,stats);
    $("#flyAgain").textContent=subject==="whale" ? "もう一度泳ぐ" : "もう一度飛ぶ";
    $("#showLabel").textContent=subject ? prizeFor(subject).name : "天空のショー";
    cinema.showModal();
    if (start(5,subject)) return true;
    cinema.close();
    return false;
  }
  $("#theater").onclick=()=>watch();
  $("#flyAgain").onclick=()=>{
    flight=swimTime=kick=0;
    elapsed=reduced.matches ? 1.8 : 0;
    resume();
  };
  cinema.onclose=()=>{
    if (cinema.open) return;
    stop();
    $("#flight").before(canvas,stats);
    if ($("#collection").open) previewPrizes(starCount());
  };
  window.addEventListener("resize",resume);
  // 静止画でも練習欄の寸法が変わったら配置を合わせる。
  new ResizeObserver(()=>{
    if (active && reduced.matches && !cinema.open) resume();
  }).observe($(".lesson"));
  document.addEventListener("visibilitychange",resume);
  guide.addEventListener("close",resume);
  reduced.addEventListener("change",resume);
  // 配信時にもネットワークへの追加リクエストは不要。
  setTimeout(()=>{if (!round && !document.hidden) prepare();},350);
  return {
    start,stop,preview,pulse(){kick=1;},
    watchDragon:()=>watch("dragon"),watchWhale:()=>watch("whale"),watchCrown:()=>watch("crown")
  };
})();
