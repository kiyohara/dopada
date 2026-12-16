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
  let manta,whale,crown,solo=null,swimTime=0,lanes,breath,lead,entryTime=0;
  const duration=8;
  const companions=["crown","whale","dragon","manta"];
  const prizeFor=effect=>prizes.find(p=>p.effect===effect);
  const earned=(effect,total=starCount())=>total>=prizeFor(effect)?.stars;
  let team=[];
  let frame,active=false,elapsed=0,last=0,angle=0,kick=0;
  let quality=1,windowStart=0,frames=0,slow=0,fast=0;
  let scale,mirrorLimit,fireworkLimit,sampledRate,fireTime=0;
  function stop() {
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    hideTeam();
    if (sparks) sparks.root.visible=false;
    if (disco) for (const ball of disco.balls) ball.visible=false;
    document.body.classList.remove("lightFX","whale3d","manta3d","swoop");
    team=[];
    lead=null;
    solo=null;
    active=false;
    last=0;
    perfLab.sky(false);
  }
  function hideTeam() {
    if (dragon) dragon.root.visible=dragon.wake.mesh.visible=false;
    if (crown) crown.root.visible=crown.wake.mesh.visible=false;
    if (whale) whale.root.visible=false;
    if (manta) manta.root.visible=false;
    if (breath) breath.mesh.visible=false;
  }
  function prepareManta(T) {
    if (typeof buildManta!=="function") return;
    try {
      manta=buildManta(T);
      scene.add(manta.root);
      manta.glide("card",0,1,0,true);
      renderer.render(scene,camera);
      manta.root.visible=false;
    } catch(error) {
      if (manta) scene.remove(manta.root);
      manta=null;
      console.warn("マンタの3D表示を休止",error);
    }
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
      // 最高段階の追加分も形状・シェーダーを共有し、打鍵中は表示だけ切り替える。
      disco.balls.push(disco.balls[0].clone(),disco.balls[0].clone());
      sparks=buildFireworks(T);
      breath=buildBreath(T);
      scene.add(breath.mesh);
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
        else if (round && !round.finished && !skyPaused() && !finish.open && round.lv>=3) {
          $("#flight").classList.remove("hit");
          start(round.lv);
          refreshSky();
        }
      });
      // 初回の打鍵時にシェーダーのコンパイルを待たせない。
      renderer.setSize(8,8,false);
      renderer.render(scene,camera);
      prepareWhale(T);
      prepareManta(T);
      hideTeam();
      sparks.root.visible=false;
      for (const ball of disco.balls) ball.visible=false;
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
  function routes() {
    return lanes ??= {left:encounterLane(-1),right:encounterLane(1)};
  }
  // 幕の後半にも援軍を入れ替え、飛龍だけのときも新しい進入を見せる。
  let pass=0;
  const reverse=()=>!reduced.matches && skyAct()%2===1;
  const returning=()=>skyHits()>=Math.min(20,round.sequence.length-1);
  function subject(n=skyHits()) {
    if (round.boss) {
      if (team.includes("whale") && ((n>=17 && n<20) || (n>=27 && n<33))) return "whale";
      return team.includes("dragon") ? "dragon" : team[0];
    }
    // 20打で終わるガイド体験だけは、最終打で結果が出る前に天冠を見せる。
    if (team.includes("crown") && returning()) return "crown";
    return team.includes("whale") ? "whale" : team[0];
  }
  function poseManta(view,time,group=false) {
    manta.root.visible=true;
    manta.root.scale.x=view==="practice" && reverse() ? -1 : 1;
    manta.glide(view,time,camera.aspect,kick,reduced.matches,quality===0,group);
    if (view==="practice" && reduced.matches) fitStill(manta.root,routes().left,camera.aspect);
  }
  function encounter(id,time) {
    if (id==="manta") {
      poseManta("practice",time);
      return;
    }
    const flipped=reverse();
    const lane=(id==="whale")!==flipped ? routes().right : routes().left;
    const model=id==="whale" ? whale : id==="crown" ? crown : dragon;
    model.root.visible=true;
    const power=approach(model,id,time,lane,camera.aspect,kick,reduced.matches,quality===0,id==="crown" && returning(),flipped);
    if (model.wake && !reduced.matches && quality>0) {
      model.wake.mesh.visible=true;
      model.wake.emit(time);
    }
    if (power) breath.place(model,id,time,power,null,scale,quality===0);
  }
  const stage={left:.025,right:.975,top:.2,bottom:.985};
  // 航路の中心だけを画面に固定し、飛龍の寸法は一定にする。
  // カメラからの距離と、旋回時の翼の傾きが投影された大きさを決める。
  function poseDragon(model,view,time,count) {
    const royal=model===crown, side=royal && count===1 ? -1 : 1;
    const aspect=camera.aspect, width=10*aspect;
    const still=reduced.matches, solo=view==="cinema";
    const t=still ? .12 : time;
    let roar=0;
    if (view==="card") {
      model.root.position.set(.04*width*17/12,-1.1*17/12,-5);
      model.root.scale.setScalar(Math.min(width*.092,1.09)*17/12);
      model.root.rotation.set(.15,.60+.19*Math.sin(.92*t),-.16,"YXZ");
    } else {
      // 最接近に合わせて、単独鑑賞でもクジラとの集合でも炎を吐く。
      const phase=still ? .32 : solo ? (t-3.6)*Math.PI/4 :
        (t-(royal ? .72 : .99))*2*Math.PI/(royal ? 3.7 : 3.16);
      if (!still) roar=solo ? Math.max(0,1-(t-3.6)**2)**2 : Math.max(0,Math.cos(phase))**6;
      const turn=Math.sin(phase), far=(1-Math.cos(phase))*.5;
      const x=count===1 ? .5 : .5+side*.245;
      const y=.596;
      const w=count===1 ? .94 : .46;
      const h=.68;
      // w,h は画面に占める割合。翼の振り幅と旋回分を含む空間を確保する。
      const size=Math.min(w*width/10.8,h*10/7.8);
      const z=1-(solo ? 15 : 9)*far;
      const dx=side*((far-.5)*.23-.135*turn)*w*width;
      const lift=.118*far-.055-.05*turn;
      const dy=lift*h*10;
      model.root.position.set((x-.5)*width*(12-z)/12+dx,(.5-y)*10*(12-z)/12+dy,z);
      model.root.scale.setScalar(size);
      const yaw=-side*(.52+.39*turn+.17*Math.sin(phase*2));
      const pitch=.14+.15*turn;
      const bank=side*(.07+.39*Math.cos(phase+.46));
      model.root.rotation.set(pitch,yaw,bank,"YXZ");
    }
    const beat=view==="card" ? .75*t+(royal ? .41 : .08) : t*(royal ? .936 : .985)+(royal ? .52 : .50);
    model.pose(still ? (royal ? .02 : .17) : beat,roar);
    if (roar) breath.place(model,royal ? "crown" : "dragon",time,roar,stage,scale,quality===0);
    model.wake.mesh.visible=view!=="card" && !still && quality>0;
    if (model.wake.mesh.visible) model.wake.emit(time);
  }
  function poseWhale(view,time,count) {
    whale.swim(view,time,camera.aspect,kick,reduced.matches,count);
    if (view==="cinema" && !reduced.matches) {
      const power=Math.max(0,1-Math.abs(time-3.9)/1.2);
      breath.place(whale,"whale",time,power,stage,scale,quality===0);
    }
  }
  function mirrors(t,demo,aspect,n) {
    const still=reduced.matches;
    disco.spin(t,still ? 0 : kick,still ? 0 : angle);
    const left=!demo && (lead==="whale")!==reverse();
    const lane=demo ? null : left ? routes().left : routes().right;
    for (let i=0;i<disco.balls.length;i++) {
      const ball=disco.balls[i];
      ball.visible=i<n;
      if (!ball.visible) continue;
      // 6球では1球が小さい。タイルの反射と光線を残し、独立したきらめきの描画を省く。
      ball.children[2].visible=n<=4;
      if (demo) {
        ball.position.set((i?1:-1)*3.65*aspect,2.75+.09*Math.sin(2*t+i),0);
        ball.scale.setScalar(Math.min(.92,aspect*.78));
        continue;
      }
      // 縦画面は上空の両脇、横長の細い余白では縦一列に配置。
      const above=lane.left>.06 && lane.right<.94;
      const span=lane.right-lane.left;
      const height=lane.bottom-lane.top;
      const stack=height>aspect*span;
      const a=(still ? 0 : angle*.7)+i*2.4;
      const along=(i+.5+.08*Math.sin(a))/n, wave=.5+.18*Math.cos(a);
      // 縦長で1球だけのときも飛龍と反対の側に置く。
      const side=round.boss && n===1 ? (left ? -1 : 1) : (i%2 ? 1 : -1);
      const x=above ? .5+side*(.43+.012*Math.sin(a)) :
        lane.left+span*(stack ? wave : along);
      const rows=Math.ceil(n/2);
      const y=lane.top+height*(above ? (Math.floor(i/2)+.5+.07*Math.cos(a))/rows :
        stack ? along : wave);
      const z=-3+1.7*Math.sin(a);
      const radius=above ? Math.min(.34*height/rows,.052*aspect) :
        Math.min((stack ? .38/n : .27)*height,(stack ? .27 : .38/n)*aspect*span,.065);
      ball.position.set((x-.5)*10*aspect*(12-z)/12,(.5-y)*10*(12-z)/12,z);
      ball.scale.setScalar(radius*10*(1+.075*(still ? 0 : kick)));
    }
  }
  function draw(now,dt) {
    const demo=cinema.open;
    const t=elapsed;
    const aspect=camera.aspect;
    const hits=demo ? Infinity : skyHits();
    const before=perfLab.measuring ? performance.now() : 0;
    swimTime=solo ? Math.min(duration,swimTime+dt) : swimTime+dt;
    hideTeam();
    if (!demo && team.length) {
      const id=subject(hits);
      const nextPass=round.boss ? (hits>=33 ? 2 : hits>=20 ? 1 : 0) : 0;
      if (id!==lead || pass!==nextPass) { lead=id; pass=nextPass; entryTime=0; }
      else entryTime+=dt*(1+.065*skyAct());
      encounter(id,entryTime);
    }
    const view=solo ? "cinema" : "show", count=team.length;
    if (demo) for (let i=0;i<count;i++) {
      const member=team[i];
      if (member==="manta") poseManta(view,swimTime,count>1);
      else if (member==="whale") {
        whale.root.visible=true;
        poseWhale(view,swimTime,count);
      } else {
        const model=member==="dragon" ? dragon : crown;
        model.root.visible=true;
        poseDragon(model,view,swimTime,count);
      }
    }
    if (perfLab.measuring && team.length) perfLab.pose(performance.now()-before);
    const joined=team.includes("whale");
    kick*=Math.exp(-dt*4.4);
    // 上限は開始時の★で固定し、打鍵数ではその範囲内だけを成長させる。
    if (mirrorLimit) {
      const rank=Math.min(mirrorLimit,mirrorStep(hits),demo ? 2 : quality===0 ? (hits>=17 ? 2 : 1) : 5);
      angle+=dt*(1.24+kick*3+(rank-1)*.5);
      mirrors(t,demo,aspect,rank===5 ? 6 : rank);
    } else for (const ball of disco.balls) ball.visible=false;
    const burst=Math.min(fireworkLimit,fireworkStep(hits));
    sparks.root.visible=burst>0;
    const particles=burst ? levels[quality].count * [0,.25,.5,1][burst] : 0;
    if (particles) {
      fireTime+=dt*(.64+.12*burst);
      sparks.update(reduced.matches ? 1.8 : fireTime,aspect,scale,particles,joined ? 0 : kick);
    }
    renderer.render(scene,camera);
    document.body.classList.toggle("swoop",!demo && !!team.length && !reduced.matches);
    document.body.classList.toggle("manta3d",!demo && lead==="manta");
    document.body.classList.toggle("whale3d",!demo && (joined || lead==="crown"));
    if (reduced.matches) perfLab.sky(true);
    else sample(now,particles);
  }
  function sample(now,particles) {
    frames++;
    if (now-windowStart<1250) return;
    const fps=1000*frames/(now-windowStart);
    perfLab.skyFrame(fps,renderer.info.render,levels[quality].name,canvas.width,canvas.height,
      particles,(lead ? [lead] : team).map(effect=>prizeFor(effect).name).join("＋") || "背景");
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
    // 鑑賞を閉じてから close 通知が届くまでの間も resize が発生する。
    if (!active || skyPaused() || (!cinema.open && (!round || round.finished || finish.open))) return;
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
    if (!active || skyPaused()) return;
    last=frames=slow=fast=0;
    windowStart=performance.now();
    perfLab.sky(true);
    updateSize();
    loop(windowStart);
  }
  function start(level,subject=null) {
    const demo=cinema.open;
    if (!demo && level<3) {
      if (active) stop();
      return false;
    }
    const total=demo ? starCount() : round?.stars ?? 0;
    const enabled=effect=>earned(effect,total) && (demo ||
      (level>=prizeFor(effect).level && document.body.classList.contains(effect)));
    // 図鑑の個別鑑賞だけは進化前も選べる。集合では同じ飛龍を二重に出さない。
    const evolved=earned("crown",total);
    const members=companions.filter(effect=>enabled(effect) &&
      (demo || effect!=="manta" || (level===3 && skyHits()>=7 && skyHits()<12)) &&
      (subject ? effect===subject : !(effect==="dragon" && evolved)));
    const balls=!subject && enabled("disco"), fireworks=!subject && enabled("fireworks");
    if (!members.length && !balls && !fireworks) { stop(); return false; }
    if (!prepare()) return false;
    // 個別モデルの初期化失敗時も他の仲間のショーと次の段階を維持する。
    for (const id of ["whale","manta"]) {
      if ((id==="whale" ? whale : manta) || !members.includes(id)) continue;
      if (!demo || subject) { stop(); return false; }
      members.splice(members.indexOf(id),1);
    }
    if (!active) {
      elapsed=reduced.matches?1.8:0;
      angle=kick=fireTime=0;
    }
    team=members;
    solo=subject;
    swimTime=0;
    mirrorLimit=balls ? itemLevel("disco",total) : 0;
    fireworkLimit=fireworks ? itemLevel("fireworks",total) : 0;
    active=true;
    canvas.hidden=false;
    resume();
    return active;
  }
  function preview(ctx,effect,t) {
    if (effect==="manta") {
      const available=earned(effect);
      const use3d=available && !active && prepare() && manta;
      ctx.canvas.classList.toggle("mantaStill",available && !use3d);
      if (!use3d) return false;
    } else if (active || effect==="rainbow" || !earned(effect) || !prepare()) return false;
    if (effect==="whale" && !whale) return false;
    try {
      const {width:w,height:h}=ctx.canvas;
      resize(w,h,1);
      hideTeam();
      sparks.root.visible=effect==="fireworks";
      disco.balls.forEach((ball,i)=>{ball.visible=i===0 && effect==="disco";});
      if (effect==="manta") poseManta("card",t);
      else if (effect==="whale") {
        whale.root.visible=true;
        whale.swim("card",t,camera.aspect,0,reduced.matches);
      } else if (effect==="dragon" || effect==="crown") {
        const model=effect==="dragon" ? dragon : crown;
        model.root.visible=true;
        poseDragon(model,"card",t,1);
      } else if (sparks.root.visible) sparks.update(t,.74,1,720,0);
      else {
        disco.balls[0].children[2].visible=true;
        disco.balls[0].position.set(0,0,0);
        disco.balls[0].scale.setScalar(3.45);
        disco.spin(t,0,t);
      }
      renderer.render(scene,camera);
      ctx.drawImage(canvas,0,0,w,h);
      hideTeam();
      return true;
    } catch(error) {
      if (effect==="manta") ctx.canvas.classList.add("mantaStill");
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
        (subject==="whale" && !whale) || (subject==="manta" && !manta)) return false;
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
    angle=swimTime=kick=fireTime=0;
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
  const layout=new ResizeObserver(()=>{lanes=null;});
  layout.observe($("#prompt"));
  layout.observe($("#message"));
  // 配信時にもネットワークへの追加リクエストは不要。
  setTimeout(()=>{if (!round && !document.hidden) prepare();},350);
  return {
    start,stop,preview,pulse(){
      kick=1;
      if (!reduced.matches || cinema.open || !round || round.lv<4) return;
      const hits=skyHits();
      const step=hits===15 || hits===20 || hits===22;
      if (active && (lead!==subject() || step)) resume();
      else if (!active && step) refreshSky();
    },
    watchManta:()=>watch("manta"),watchDragon:()=>watch("dragon"),watchWhale:()=>watch("whale"),watchCrown:()=>watch("crown")
  };
})();
