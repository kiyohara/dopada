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
  let duration=8,cast,leadStage=null,entering=false,session=0;
  const showStages=new Map();
  const kindOf=id=>id==="crown" ? "dragon" : id;
  const supportsRig=()=>window.skySource?.load && window.readCinemaRig &&
    window.createSkyStage && window.createSkyCast;
  const companions=["crown","whale","dragon","manta","lion"];
  // 獅子は同期生成の専用モデル。GLBの読込・代替選択には混ぜず、1段階だけ保持。
  let lionStage, lionRank=0;
  function clearLion() {
    lionStage?.dispose();
    lionStage=null;
    lionRank=0;
  }
  function lionFor(rank) {
    if (rank===lionRank) return lionStage;
    clearLion();
    if (!rank || !window.createLionStage) return null;
    try {
      lionStage=window.createLionStage({T:THREE,renderer,rank});
      lionRank=rank;
      return lionStage;
    } catch {
      return null;
    }
  }
  function stageFor(id) {
    return id==="lion" ? lionFor(ranks.lion) : cast?.get(kindOf(id),ranks[id]);
  }
  const prizeFor=effect=>prizes.find(p=>p.effect===effect);
  const earned=(effect,total=starCount())=>itemLevel(effect,total)>0;
  let team=[], guests=[];
  // 共演は先読み済みの原版を借りる。交代中の個体を二重に描かない。
  function guestStage(id) {
    if (!active || !quality || reduced.matches || departure?.id===id || !guests.includes(id)) return null;
    return id==="lion" ? lionStage : cast?.get(kindOf(id),formLevel(id,round.stars));
  }
  // 個別鑑賞では選んだ形態、練習と集合では開始時点の形態を保つ。
  const ranks={};
  let frame,active=false,elapsed=0,last=0,angle=0,kick=0;
  let quality=1,windowStart=0,frames=0,slow=0,fast=0;
  let scale,mirrorLimit,fireworkLimit,sampledRate,fireTime=0;
  // 読み込みやカードの描画では鳴らさず、実際に出た技の周回だけを記憶。
  const waves=new Map();
  let sounding=false;
  function quietTide() {
    if(!sounding) return;
    sounding=false;
    try { window.tideSound?.("stop"); } catch { /* 音源の失敗は描画に影響させない */ }
  }
  function resetTide() {
    quietTide();
    waves.clear();
  }
  function stop() {
    resetTide();
    skyBursts.reset();
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    hideTeam();
    if (sparks) sparks.root.visible=false;
    if (disco) for (const ball of disco.balls) ball.visible=false;
    document.body.classList.remove("lightFX","whale3d","manta3d","lion3d","swoop");
    session++;
    showStages.clear();
    leadStage=null;
    entering=false;
    guests=[];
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
      if (formLevel("manta",starCount())>=3) manta.root.setForm(3);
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
      if (formLevel("whale",starCount())>=3) whale.root.setForm(3,quality===0);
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
    // 復旧待ちを仲間と炎の連続描画に含めない。打鍵と画面全体の計測は続ける。
    window.skyMeter?.frame?.({now:performance.now(),kind:null,rank:0,source:"none",fire:false,quality});
    cast?.clear();
    clearLion();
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
  const off=()=>$("#quality").value==="off";
  // 手動で3Dへ戻したときも、コンテキスト復旧時と同じ編成を再構築する。
  function restore() {
    const pending=window.skyPreload(round?.stars ?? starCount());
    if ($("#collection").open) {
      previewPrizes(starCount());
      pending?.then(()=>{
        if ($("#collection").open && !lost && !cinema.open) previewPrizes(starCount());
      });
    }
    // 休止中にも編成だけ戻す。resume が非表示・ヘルプ中の描画を抑え、閉じた後に再開する。
    else if (round && !round.finished && !finish.open && (round.lv>=3 || round.partner)) {
      $("#flight").classList.remove("hit");
      start(round.lv);
      refreshSky();
    }
  }
  function prepare() {
    if (off() || failed || lost) return false;
    if (renderer) return true;
    try {
      const antialias=!!supportsRig();
      const gl=canvas.getContext("webgl2",{alpha:true,antialias,powerPreference:"default"});
      if (!gl || typeof THREE === "undefined") throw Error("WebGL 2 / Three.js");
      const T=THREE;
      renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias});
      if (antialias) cast=window.createSkyCast(T,renderer);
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
      if (formLevel("crown",starCount())>=3) crown.root.setForm(3);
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
        if (!off()) restore();
      });
      // 初回の打鍵時にシェーダーのコンパイルを待たせない。
      renderer.setSize(8,8,false);
      renderer.render(scene,camera);
      prepareWhale(T);
      prepareManta(T);
      // 背景シーン自体は常に単位行列。原版の裏にある非表示モデルの
      // 全子孫まで毎回更新しない。カードや代替へ戻る時は表示した枝を再計算する。
      scene.matrixWorldAutoUpdate=false;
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
  function resize(w,h,density,cap=2100000) {
    scale=Math.min(density,Math.sqrt(cap/(w*h)),Math.min(4096,renderer.capabilities.maxTextureSize)/Math.max(w,h));
    const x=Math.max(1,Math.floor(w*scale)),y=Math.max(1,Math.floor(h*scale));
    if (canvas.width!==x || canvas.height!==y) renderer.setSize(x,y,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  function updateSize() {
    lanes=null;
    if (team.includes("whale") && !stageFor("whale")) whale.root.setForm(Math.min(3,ranks.whale),quality===0);
    document.body.classList.toggle("lightFX",quality===0 && !cinema.open);
    // 個別鑑賞は原版の精細さを優先し、手動の軽量指定だけを例外にする。
    const fine=cinema.open && solo && showStages.has(solo) && $("#quality").value!=="0";
    resize(window.innerWidth,window.innerHeight,Math.min(devicePixelRatio,fine ? 2 : levels[quality].ratio),
      fine ? 4200000 : 2100000);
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
    if (id==="lion") return 0;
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
      model.root.scale.setScalar(Math.min(width*.092,1.32)*17/12);
      model.root.rotation.set(.15,.85+.14*Math.sin(.92*t),-.16,"YXZ");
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
  // 各登場の冒頭で描画元を固定する。後から読み込めても飛行中に差し替えない。
  function switchFlight(id,now,dt) {
    if (id!==lead) {
      resetTide();
      // 再生では直前のフレームがいつ描かれたかによらず、交代打の接線から出る。
      if (round.playback && !reduced.matches && lead) {
        entryTime=((round.entryAt-replayStart)/1000-arrivalDelay)*flightRate;
        if (entryTime>=0) {
          departure=null;
          if (!leadStage && !entering) powerAtExit=encounter(lead,entryTime);
          hideTeam();
        }
      }
      // 打鍵の判定は即座に進める。退場中に次の節目を越えたら、行き先だけを更新する。
      if (lead && (lead!=="lion" || leadStage) && !entering && !reduced.matches && !departure && entryTime>.04) {
        departure=leadStage ?
          {id:lead,stage:leadStage,age:entryTime,sign:fromRight?-1:1,rate:flightRate,duration:.24} :
          departFlight(companion(lead),lead,entryTime,camera.aspect,powerAtExit);
        arrivalDelay=departure.duration;
      } else arrivalDelay=departure ? Math.max(0,-entryTime/flightRate) : 0;
      lead=id;
      leadStage=null;
      entering=true;
      window.skyMeter?.request?.(kindOf(id),ranks[id]);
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
      if (departure.stage) return;
      const strength=departure.draw(seconds);
      if (strength) breath.place(companion(departure.id),departure.id,departure.age+seconds,
        strength,null,scale,quality===0);
    } else {
      departure=null;
      entryTime=Math.max(0,entryTime);
      if (entering) {
        // 退場中と画面外の助走中だけ準備完了を拾う。打鍵・時計・背景は進める。
        const kind=kindOf(id);
        if (id!=="lion" && !reduced.matches && entryTime<.08 && cast?.pending(kind,ranks[id])) return;
        leadStage=stageFor(id) || null;
        entering=false;
      }
      if (!leadStage) powerAtExit=encounter(id,entryTime);
    }
  }
  function legacyShow(member,view,count) {
    if (member==="lion") return;
    // 読込失敗や描画中の退避でも、第三形態を第四形態と取り違えないようにする。
    if (view==="cinema" && ranks[member]===4) {
      const label=$("#showLabel");
      if (label.textContent!=="Lv.3で代替表示") label.textContent="Lv.3で代替表示";
    }
    if (member==="manta") poseManta(view,swimTime,count>1);
    else if (member==="whale") {
      whale.root.visible=true;
      poseWhale(view,swimTime,count);
    } else {
      const model=companion(member);
      model.root.visible=true;
      poseDragon(model,view,swimTime,count);
    }
  }
  // 練習では進退場だけを加算。集合では個別の画角を保ったまま空を分ける。
  function placement(view,i) {
    if (view==="cinema") return {time:swimTime};
    if (view==="show") {
      if (team.length===1) return {time:swimTime};
      if (team.length===4) return {time:swimTime,x:i%2 ? .49 : -.49,y:i<2 ? .33 : -.48,scale:.44};
      const trio=team.length===3;
      return {time:swimTime,x:trio ? [0,-.5,.5][i] : (i ? .5 : -.5),
        y:trio ? (i ? -.41 : .34) : -.14,scale:trio ? .48 : .5};
    }
    if (reduced.matches) {
      const {left,right,top,bottom}=stillLane();
      return {time:0,x:left+right-1,y:1-top-bottom,scale:Math.max(.01,Math.min(right-left,bottom-top))};
    }
    const exit=departure;
    const mirror=exit ? exit.sign<0 : reverse();
    const seconds=exit ? exit.duration+entryTime/flightRate : 0;
    const time=exit ? exit.age+seconds*exit.rate : entryTime;
    const leave=exit ? 2.4*(seconds/exit.duration)**2 : 0;
    const side=mirror ? -1 : 1;
    const member=exit ? exit.id : lead;
    if (member==="lion") return {time,mirror,x:side*(leave-2.4*Math.max(0,1-time/.32)**3)};
    // 原版の冒頭で飛龍とマンタは左、クジラは右を向く。奥から頭を先に入れ、
    // 元の旋回に速度差なく合流する。途中で交代しても同じ時計で進める。
    const approach=Math.max(0,1-time/.92)**2;
    const entry=member==="whale" ? -1.55 : 1.52;
    return {time,mirror,x:side*(entry*approach+leave),scale:1-.38*approach,y:.13*approach};
  }
  function renderBackground() {
    for (const object of scene.children) if (object.visible) object.updateMatrixWorld(true);
    renderer.render(scene,camera);
  }
  function liveVolley(rank) {
    // シェーダーの寿命1.65秒に丸め誤差の余裕を取る。全弾消灯後は送出しない。
    for (let i=0;i<rank*4;i+=2) if (fireTime-skyBursts.launches[i]<=1.66) return true;
    return false;
  }
  function renderCast(now,view,demo) {
    const id=demo ? team[0] : departure?.id || (entering ? null : lead);
    const current=demo ? showStages.get(id) : departure ? departure.stage : leadStage;
    let fire=!!breath?.mesh.visible && kindOf(id)==="dragon";
    let source=!id ? "none" : !current ? "fallback" : id==="lion" ? "model" : "glb";
    const combined=demo ? showStages.size : current;
    if (combined) {
      renderer.info.autoReset=false;
      renderer.info.reset();
    }
    try {
      renderBackground();
      if (combined) for(let i=0;i<(demo?team.length:1);i++) {
        const member=demo ? team[i] : id;
        const stage=demo ? showStages.get(member) : current;
        if (!stage) continue;
        try {
          const detail=view==="cinema" && $("#quality").value!=="0" ? 2 : quality;
          const result=stage.draw({aspect:camera.aspect,view,quality:detail,still:reduced.matches,kick,
            technique:member==="whale" || member==="manta",
            ...placement(view,i)});
          fire ||= !!result?.fire;
          if (Number.isInteger(result?.wave) && !departure && waves.get(member)!==result.wave) {
            waves.set(member,result.wave);
            sounding=true;
            try { window.tideSound?.(member,view); } catch { /* 描画を続行 */ }
          }
        } catch {
          // 単独の演出の失敗はその形態だけ軽量版へ。他の仲間と背景は残す。
          if (member==="lion") clearLion();
          else {
            cast.reject(stage);
            if (member!=="dragon") companion(member).root.setForm(Math.min(3,ranks[member]),quality===0);
          }
          if (member===id) source="fallback";
          if (demo) {
            showStages.delete(member);
            legacyShow(member,view,team.length);
            // 背景から描き直し、先に描いた原版も戻す。再試行ごとに原版が1体減る。
            return renderCast(now,view,demo);
          }
          if (departure) departure=null;
          else leadStage=null;
          powerAtExit=encounter(member,Math.max(0,entryTime));
          renderBackground();
        }
      }
      if(!demo) for(let i=0;i<guests.length;i++) {
        const member=guests[i], stage=guestStage(member);
        if(!stage) continue;
        try {
          stage.draw(window.skyEnsemble.escort(member,i,camera.aspect,now/1000));
        } catch {
          // 脇役の失敗はその一体だけ静止画に戻す。
          if(member==="lion") clearLion();
          else cast.reject(stage);
        }
      }
    } finally {
      if (combined) renderer.info.autoReset=true;
    }
    window.skyMeter?.frame?.({now,kind:id?kindOf(id):null,rank:id?ranks[id]:0,source,fire,quality,still:reduced.matches});
  }
  function draw(now,dt,stageOnly=false) {
    const demo=cinema.open;
    const t=elapsed;
    const aspect=camera.aspect;
    const od=demo ? null : round.od;
    const before=perfLab.measuring ? performance.now() : 0;
    swimTime=solo ? Math.min(duration,swimTime+dt) : swimTime+dt;
    hideTeam();
    if (!demo && team.length) switchFlight(subject(),now,dt);
    const view=solo ? "cinema" : "show", count=team.length;
    if (demo) for (const member of team) {
      if (!showStages.has(member)) legacyShow(member,view,count);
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
    if (burst) fireTime+=dt;
    sparks.root.visible=burst>0 && (demo || reduced.matches || stageOnly || liveVolley(burst));
    const particles=sparks.root.visible ? levels[quality].count * [0,.25,.5,1][burst] : 0;
    if (particles) {
      sparks.update(reduced.matches ? 1.8 : fireTime,aspect,scale,particles,joined ? 0 : kick,
        demo || reduced.matches ? null : skyBursts,burst);
    }
    if (!stageOnly) renderCast(now,demo ? view : "practice",demo);
    document.body.classList.toggle("swoop",!demo && !!team.length && !reduced.matches);
    document.body.classList.toggle("lion3d",!demo && lead==="lion" && (entering || !!leadStage));
    document.body.classList.toggle("manta3d",!demo && lead==="manta");
    document.body.classList.toggle("whale3d",!demo && (joined || lead==="crown"));
    if (stageOnly) return;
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
    frame=null;
    // 鑑賞を閉じてから close 通知が届くまでの間も resize が発生する。
    if (skyPaused() || reduced.matches) quietTide();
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
  function resume(defer=false) {
    cancelAnimationFrame(frame);
    frame=null;
    if (skyPaused() || reduced.matches) quietTide();
    if (!active || skyPaused()) return;
    last=frames=slow=fast=0;
    windowStart=performance.now();
    perfLab.sky(true);
    updateSize();
    if (defer===true) frame=requestAnimationFrame(loop);
    else loop(windowStart);
  }
  // 天冠・日輪・星核は同じ飛行経路を使う。成長段階は飛龍の星の表から取得する。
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
      if (cast && $("#quality").value==="auto") quality=2;
      elapsed=reduced.matches?1.8:0;
      angle=kick=fireTime=0;
    }
    for (const id of ["crown","whale","manta"]) if (members.includes(id)) {
      ranks[id]=subject===id && rank ? rank : formLevel(id,total);
      if (!stageFor(id)) companion(id).root.setForm(Math.min(3,ranks[id]),quality===0);
    }
    ranks.dragon=1;
    if (members.includes("lion")) {
      ranks.lion=subject==="lion" && rank ? rank : formLevel("lion",total);
      if (demo && !stageFor("lion")) {
        if (subject) return false;
        members.splice(members.indexOf("lion"),1);
      }
    }
    if (demo) for (const id of members) {
      const stage=stageFor(id);
      if (stage) showStages.set(id,stage);
    }
    duration=showStages.get(subject)?.duration ?? 8;
    team=members;
    guests=demo || skyLevel()<3 ? [] : window.skyEnsemble?.layout(round) ?? [];
    solo=subject;
    swimTime=0;
    mirrorLimit=balls ? itemLevel("disco",total) : 0;
    fireworkLimit=fireworks ? itemLevel("fireworks",total) : 0;
    // 原版では交代の時刻・背景・要求通知だけを打鍵と同期する。
    // 既に予約した描画を再利用し、連続昇格で自動画質の観測窓を捨てない。
    const defer=!demo && !reduced.matches && !skyPaused() &&
      (leadStage || departure?.stage || (team.length && (team[0]==="lion" || stageFor(team[0]))));
    const running=active && frame!=null;
    active=true;
    canvas.hidden=false;
    if (defer) {
      if (!running) resume(true);
      try { draw(performance.now(),0,true); }
      catch(error) { failed=true; fallback(error); }
    } else resume();
    return active;
  }
  function preview(ctx,effect,t) {
    if (active || effect==="rainbow" || !earned(effect) || !prepare()) return false;
    if (["crown","whale","manta"].includes(effect) && formLevel(effect,starCount())===4) {
      // 第四形態では星核などを持つ原版を使用。未準備なら同段階の静止画へ。
      const model=cast?.get(kindOf(effect),4);
      if (!model) return false;
      const {width:w,height:h}=ctx.canvas;
      resize(w,h,1);
      renderer.clear();
      const time=({crown:3.3,whale:5.05,manta:7.35})[effect]+.29*Math.sin(t*1.4);
      model.draw({time,aspect:w/h,view:"cinema",quality:0});
      ctx.drawImage(canvas,0,0,w,h);
      return true;
    }
    if (effect==="lion") {
      const model=lionFor(formLevel(effect,starCount()));
      if (!model) return false;
      const {width:w,height:h}=ctx.canvas;
      try {
        resize(w,h,1);
        renderer.clear();
        model.draw({time:t,aspect:w/h,view:"show",scale:1.1,quality:0,still:reduced.matches});
        ctx.drawImage(canvas,0,0,w,h);
        return true;
      } catch {
        clearLion();
        return false;
      }
    }
    if (effect==="manta" && !manta) return false;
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
      if (effect==="manta") {
        poseManta("card",t);
        // glide が毎回決め直す翼と星環だけを、一覧の余白に合わせる。
        for (const part of [manta.body,manta.ring]) {
          part.scale.multiplyScalar(1.23);
          part.position.y-=.65;
        }
      } else if (effect==="whale") {
        whale.root.visible=true;
        whale.swim("card",t,camera.aspect,0,reduced.matches);
        whale.root.scale.multiplyScalar(.93);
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
      renderBackground();
      ctx.drawImage(canvas,0,0,w,h);
      return true;
    } catch {
      // 1枚の失敗で他のカードや以後の練習まで3Dを無効にしない。
      // WebGL自体の喪失・復旧はキャンバスのイベントで扱う。
      return false;
    } finally {
      hideTeam();
    }
  }
  $("#quality").onchange=event=>{
    if (off()) {
      // 通信済みのデータは再利用し、未実行の生成予約と描画だけを取り消す。
      preloadTicket++;
      quality=null;
      fallback();
      if ($("#collection").open && !lost) previewPrizes(starCount());
      return;
    }
    const restarting=quality===null;
    quality=event.target.value==="auto" ? (cast?2:1) : Number(event.target.value);
    if (restarting) return restore();
    resume();
    if ($("#collection").open) previewPrizes(starCount());
  };
  const formsFor=total=>Object.fromEntries(drivePartners(total).filter(id=>id!=="lion").map(id=>[kindOf(id),formLevel(id,total)]));
  window.skyPreload=total=>{
    if (off() || !supportsRig() || cinema.open || lost || failed) return;
    if (active && round && total!==round.stars) return;
    const ticket=++preloadTicket;
    const forms=formsFor(total);
    // 練習開始のキー処理から生成を外す。別プレイヤーや鑑賞へ移った予約は破棄する。
    const rank=formLevel("lion",total);
    if (rank!==lionRank) setTimeout(()=>{
      if (ticket!==preloadTicket || cinema.open || document.hidden || lost || failed) return;
      if (!rank) clearLion();
      else if (prepare()) lionFor(rank);
    },0);
    if (cast) return cast.select(forms);
    // 初回の初期化は編成を決める打鍵のスタックから切り離す。
    return new Promise(resolve=>setTimeout(()=>{
      if (ticket!==preloadTicket || cinema.open || document.hidden || !prepare()) return resolve(false);
      resolve(cast?.select(forms));
    },0));
  };
  let preloadTicket=0;
  function watch(subject=null,rank=null) {
    if (rank!==null && (!Number.isInteger(rank) || rank<1 || rank>formLevel(subject,starCount()))) return false;
    if (cinema.open || active || !earned(subject || "dragon") || !prepare() ||
        (subject==="whale" && !whale) || (subject==="manta" && !manta)) return false;
    if (subject==="lion" && !lionFor(rank)) return false;
    stop();
    cinema.append(canvas,stats);
    $("#flyAgain").textContent=subject==="whale" ? "もう一度泳ぐ" : "もう一度飛ぶ";
    $("#showLabel").textContent=subject ? companionForm(prizeFor(subject),rank).name+
      (subject==="lion" ? " Lv."+rank : "") : "天空のショー";
    cinema.showModal();
    if (cast && subject!=="lion") {
      const ticket=session, label=$("#showLabel").textContent;
      const forms=formsFor(starCount());
      if (subject) forms[kindOf(subject)]=rank??1;
      $("#showLabel").textContent=label+"　準備中";
      cast.select(forms,kindOf(subject)).then(valid=>{
        if (!valid || session!==ticket || !cinema.open) return;
        $("#showLabel").textContent=label;
        if (!start(5,subject,rank)) cinema.close();
      });
      return true;
    }
    if (start(5,subject,rank) && (subject!=="lion" || showStages.has("lion"))) return true;
    cinema.close();
    return false;
  }
  $("#flyAgain").onclick=()=>{
    resetTide();
    angle=swimTime=kick=fireTime=0;
    elapsed=reduced.matches ? 1.8 : 0;
    resume();
  };
  cinema.onclose=()=>{
    if (cinema.open) return;
    stop();
    $("#flight").before(canvas,stats);
    preloadPlayer();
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
  function preloadPlayer() {
    if ((!round || round.finished) && !cinema.open && !document.hidden) window.skyPreload(starCount());
  }
  // 地図の初期化・プレイヤー切替・記録更新を拾う。途中の録画は開始時の★を優先。
  if (supportsRig()) {
    new MutationObserver(preloadPlayer).observe($("#starTotal"),{childList:true});
    document.addEventListener("DOMContentLoaded",preloadPlayer);
    document.addEventListener("visibilitychange",preloadPlayer);
    window.addEventListener("pageshow",event=>{
      if (!event.persisted || active || cinema.open) return;
      // 登場前に退避した練習では、開始時の編成で原版を用意し直す。
      if (round && !round.finished) window.skyPreload(round.stars);
      else preloadPlayer();
    });
    window.addEventListener("pagehide",()=>{ if (!active && !cinema.open) { cast?.clear(); clearLion(); } });
  } else setTimeout(()=>{if (!round && !document.hidden) prepare();},350);
  return {
    escorting:id=>!!guestStage(id),
    get light(){return quality===0;},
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
    watchLion:rank=>watch("lion",rank??itemLevel("lion",starCount())),
    watchManta:rank=>watch("manta",rank??itemLevel("manta",starCount())),
    watchDragon:()=>watch("dragon"),
    watchWhale:rank=>watch("whale",rank??itemLevel("whale",starCount())),
    watchCrown:(rank=2)=>rank>=2 && watch("crown",rank)
  };
})();
