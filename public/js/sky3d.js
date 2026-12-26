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
  // 個別鑑賞では選んだ形態、練習と集合では開始時点の形態を保つ。
  const ranks={};
  let frame,active=false,elapsed=0,last=0,angle=0,kick=0;
  let quality=1,windowStart=0,frames=0,slow=0,fast=0;
  let scale,mirrorLimit,fireworkLimit,sampledRate,fireTime=0;
  function stop() {
    skyBursts.reset();
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    hideTeam();
    if (sparks) sparks.root.visible=false;
    if (disco) for (const ball of disco.balls) ball.visible=false;
    document.body.classList.remove("lightFX","whale3d","manta3d","swoop");
    team=[];
    lead=departure=null;
    arrivalDelay=entryTime=0;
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
      if (formLevel("manta",starCount())===3) manta.root.setForm(3);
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
      if (formLevel("whale",starCount())===3) whale.root.setForm(3,quality===0);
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
      if (formLevel("crown",starCount())===3) crown.root.setForm(3);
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
        if ($("#collection").open) previewPrizes(starCount());
        else if (round && !round.finished && !skyPaused() && !finish.open && (round.lv>=3 || round.partner)) {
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
    if (team.includes("whale")) whale.root.setForm(ranks.whale,quality===0);
    document.body.classList.toggle("lightFX",quality===0 && !cinema.open);
    resize(window.innerWidth,window.innerHeight,Math.min(devicePixelRatio,levels[quality].ratio));
  }
  function routes() {
    return lanes ??= {left:encounterLane(-1),right:encounterLane(1)};
  }
  // 静止時の横長レイアウトでは両端のレーンの前半を鏡球3個ずつに予約。
  // 担当する半分は球数に依存せず、増加や交代のたびに移動させない。
  function stillLane() {
    const lane=routes().left;
    if (!mirrorLimit || lane.left>.06) return lane;
    const {left,right,top,bottom}=lane;
    return bottom-top>(right-left)*camera.aspect ?
      {...lane,top:(top+bottom)/2} : {...lane,left:(left+right)/2};
  }
  let route=0,flightRate=1,departure=null,arrivalDelay=0,fromRight=false;
  let replayStart=0,powerAtExit=0;
  const reverse=()=>!reduced.matches && fromRight;
  const companion=id=>id==="manta" ? manta : id==="whale" ? whale : id==="crown" ? crown : dragon;
  function subject() { return team[0]; }
  function poseManta(view,time,group=false) {
    manta.root.visible=true;
    const play=view==="practice";
    manta.glide(view,time,camera.aspect,kick,reduced.matches,quality===0,group,
      play ? route : 0,play && reverse());
    if (view==="practice" && reduced.matches) fitStill(manta.root,stillLane(),camera.aspect);
  }
  function encounter(id,time) {
    if (id==="manta") {
      poseManta("practice",time);
      return 0;
    }
    const flipped=reverse();
    const lane=reduced.matches ? stillLane() : (id==="whale")!==flipped ? routes().right : routes().left;
    const model=companion(id);
    model.root.visible=true;
    const power=approach(model,id,time,lane,camera.aspect,kick,reduced.matches,quality===0,route,flipped);
    if (model.wake && !reduced.matches && quality>0) {
      model.wake.mesh.visible=true;
      model.wake.emit(time);
    }
    if (power) breath.place(model,id,time,power,null,scale,quality===0);
    return power;
  }
  const stage={left:.025,right:.975,top:.2,bottom:.985};
  // 航路の中心だけを画面に固定し、飛龍の寸法は一定にする。
  // カメラからの距離と、旋回時の翼の傾きが投影された大きさを決める。
  function poseDragon(model,view,time,count) {
    const royal=model===crown;
    const aspect=camera.aspect, width=10*aspect;
    const still=reduced.matches, solo=view==="cinema";
    const t=still ? .12 : time;
    let roar=0;
    if (view==="card") {
      model.root.position.set(.04*width*17/12,-1.1*17/12,-5);
      model.root.scale.setScalar(Math.min(width*.092,1.09)*17/12);
      model.root.rotation.set(.15,.60+.19*Math.sin(.92*t),-.16,"YXZ");
    } else {
      const size=Math.min((count===1 ? .86 : .38)*width/10.8,6.1/7.8);
      model.root.scale.setScalar(size);
      if (still) {
        model.root.position.set((count===1 ? 0 : .245)*width,-1.1,0);
        model.root.rotation.set(.15,-.65,.35,"YXZ");
      } else {
        const phase=flyOrbit(model.root,royal ? "crown" : "dragon",view,t,aspect,count>1,0,count===1);
        roar=solo ? Math.max(0,1-(t-3.6)**2)**2 : Math.max(0,Math.cos(phase+.65))**6;
      }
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
  function mirrors(t,demo,aspect,n,dt) {
    const still=reduced.matches;
    disco.spin(t,still ? 0 : kick,still ? 0 : angle);
    const stage=demo ? null : mirrorStage(round,n,aspect,dt);
    const light=!demo && quality===0;
    for (const [i,ball] of disco.balls.entries()) {
      ball.visible=i<n;
      if (!ball.visible) continue;
      // 軽量時は球面だけ残し、光線ときらめきの描画を省く。
      ball.children[1].visible=!light;
      ball.children[2].visible=!light && n<=4;
      if (demo) {
        ball.position.set((i?1:-1)*3.65*aspect,2.75+.09*Math.sin(2*t+i),0);
        ball.scale.setScalar(Math.min(.92,aspect*.78));
        continue;
      }
      const {x,y,r}=stage.slots[i];
      const fall=mirrorFall(stage.ages[i]);
      const z=-2, depth=(12-z)/12;
      ball.position.set((x-.5)*10*aspect*depth,(.5-y+fall*(y+2*r))*10*depth,z);
      ball.scale.setScalar(r*10*depth);
    }
  }
  function switchFlight(id,now,dt) {
    if (id!==lead) {
      // 再生では直前のフレームがいつ描かれたかによらず、交代打の接線から出る。
      if (round.playback && !reduced.matches && lead) {
        entryTime=((round.entryAt-replayStart)/1000-arrivalDelay)*flightRate;
        if (entryTime>=0) {
          departure=null;
          powerAtExit=encounter(lead,entryTime);
          hideTeam();
        }
      }
      // 打鍵の判定は即座に進める。退場中に次の節目を越えたら、行き先だけを更新する。
      if (lead && !reduced.matches && !departure && entryTime>.04) {
        departure=departFlight(companion(lead),lead,entryTime,camera.aspect,powerAtExit);
        arrivalDelay=departure.duration;
      } else arrivalDelay=departure ? Math.max(0,-entryTime/flightRate) : 0;
      lead=id;
      const level=round.entryLevel;
      const act=round.boss ? round.plan[level-1].power-1 : 0;
      fromRight=departure ? departure.sign<0 : act%2===1;
      route=round.boss ? (act+round.lineup.findIndex(slot=>slot.partner===id))%3 : 0;
      flightRate=1+.065*act;
      replayStart=round.entryAt;
      entryTime=-arrivalDelay*flightRate;
    } else entryTime+=dt*flightRate;
    if (round.playback && !reduced.matches) {
      const activeMs=round.time-replayStart+(round.since==null ? 0 : now-round.since);
      entryTime=(Math.max(0,activeMs)/1000-arrivalDelay)*flightRate;
    }
    if (departure && entryTime<0 && !reduced.matches) {
      const seconds=departure.duration+entryTime/flightRate;
      const strength=departure.draw(seconds);
      if (strength) breath.place(companion(departure.id),departure.id,departure.age+seconds,
        strength,null,scale,quality===0);
    } else {
      departure=null;
      entryTime=Math.max(0,entryTime);
      powerAtExit=encounter(id,entryTime);
    }
  }
  function draw(now,dt) {
    const demo=cinema.open;
    const t=elapsed;
    const aspect=camera.aspect;
    const od=demo ? null : round.od;
    const before=perfLab.measuring ? performance.now() : 0;
    swimTime=solo ? Math.min(duration,swimTime+dt) : swimTime+dt;
    hideTeam();
    if (!demo && team.length) switchFlight(subject(),now,dt);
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
    // 上限は開始時の★で固定し、OD昇格でその範囲内だけを成長させる。
    if (mirrorLimit) {
      // 集合鑑賞は左右の2球で額縁を作る。練習の数は画質に依存しない。
      const n=demo ? Math.min(mirrorLimit,2) : mirrorCount(mirrorLimit,od);
      angle+=dt*(1.24+kick*3+(Math.min(n,5)-1)*.5);
      mirrors(t,demo,aspect,n,dt);
    } else for (const ball of disco.balls) ball.visible=false;
    const burst=Math.min(fireworkLimit,od?.fireworks ?? 3);
    sparks.root.visible=burst>0;
    const particles=burst ? levels[quality].count * [0,.25,.5,1][burst] : 0;
    if (particles) {
      fireTime+=dt;
      sparks.update(reduced.matches ? 1.8 : fireTime,aspect,scale,particles,joined ? 0 : kick,
        demo || reduced.matches ? null : skyBursts,burst);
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
      particles,(lead ? [lead] : team).map(effect=>companionForm(prizeFor(effect),ranks[effect]).name).join("＋") || "背景");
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
  // 天冠と日輪は同じ飛行経路を使う。成長段階は飛龍の星の表から取得する。
  const formLevel=(id,total)=>itemLevel(id==="crown" ? "dragon" : id,total);
  function start(level,subject=null,rank=null) {
    const demo=cinema.open;
    if (!demo && level<3 && !round?.partner) {
      if (active) stop();
      return false;
    }
    const total=demo ? starCount() : round?.stars ?? 0;
    const enabled=effect=>earned(effect,total) && (demo || document.body.classList.contains(effect));
    // 図鑑の個別鑑賞だけは進化前も選べる。集合では同じ飛龍を二重に出さない。
    const evolved=earned("crown",total);
    const members=companions.filter(effect=>enabled(effect) &&
      (demo || effect===round.partner) &&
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
    for (const id of ["crown","whale","manta"]) if (members.includes(id)) {
      ranks[id]=subject===id && rank ? rank : formLevel(id,total);
      companion(id).root.setForm(ranks[id],quality===0);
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
      if (effect==="manta" || effect==="whale" || effect==="crown") {
        companion(effect).root.setForm(formLevel(effect,starCount()),quality===0);
      }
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
        disco.balls[0].children[1].visible=true;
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
  function watch(subject=null,rank=null) {
    if (rank && rank>formLevel(subject,starCount())) return false;
    if (cinema.open || active || !earned(subject || "dragon") || !prepare() ||
        (subject==="whale" && !whale) || (subject==="manta" && !manta)) return false;
    stop();
    cinema.append(canvas,stats);
    $("#flyAgain").textContent=subject==="whale" ? "もう一度泳ぐ" : "もう一度飛ぶ";
    $("#showLabel").textContent=subject ? companionForm(prizeFor(subject),rank).name : "天空のショー";
    cinema.showModal();
    if (start(5,subject,rank)) return true;
    cinema.close();
    return false;
  }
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
      if (round && !cinema.open && !reduced.matches && !round.finished) {
        const rank=Math.min(itemLevel("fireworks",round.stars),round.od.fireworks);
        if (rank) skyBursts.launch(active ? fireTime : performance.now()/1000,round.count,rank);
      }
      if (!reduced.matches || cinema.open || !round) return;
      if (active && lead!==subject()) resume();
    },
    watchAll:()=>watch(),
    watchManta:rank=>watch("manta",rank??itemLevel("manta",starCount())),
    watchDragon:()=>watch("dragon"),
    watchWhale:rank=>watch("whale",rank??itemLevel("whale",starCount())),
    watchCrown:rank=>watch("crown",rank===3 ? 3 : 2)
  };
})();
