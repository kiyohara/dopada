// node tests/whale.cjs [Chrome実行ファイル]  実機の保存データを使わずに検査する。
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {execFileSync} = require("node:child_process");
const site = path.resolve(__dirname,"../public");
const read = name => fs.readFileSync(path.join(site,name),"utf8");
function checkModel() {
  const {THREE,buildWhale,createWhaleMotion} = new Function("document",
    ["vendor/three.min.js","js/whale.js","js/whale-motion.js","js/encounter.js"].map(read).join("\n")+
    "\nreturn {THREE,buildWhale,createWhaleMotion};"
  )({body:{classList:{contains:()=>false}}});

  const model = buildWhale(THREE);
  const size = new THREE.Box3().setFromObject(model.root,true).getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.z-1)<.04 && size.x<size.z && size.y<size.x,"全長と水平尾の向き");
  const motion = createWhaleMotion(model);
  assert.equal(motion.duration,8);
  function pose(time,still) {
    motion.swim("practice",time,4/3,.5,still);
    model.root.updateMatrixWorld();
    const result = [...model.root.matrixWorld.elements];
    model.root.traverse(node=>{
      if (!node.isMesh) return;
      result.push(...node.matrixWorld.elements);
      const p = node.geometry.attributes.position;
      for (const n of p.array) result.push(n);
    });
    assert.ok(result.every(Number.isFinite));
    return result;
  }
  assert.deepEqual(pose(0,true),pose(5,true),"動きの低減");
  assert.notDeepEqual(pose(0,false),pose(1,false),"遊泳");
  assert.deepEqual(pose(0,false),pose(0,false),"姿勢の再現性");
  console.log("造形・遊泳・静止 OK");
}

// 一時コピーの sky3d.js だけに時計と観測点を設ける。dialog のイベントはブラウザに任せる。
function instrument(source) {
  const entry="const skyShow = (() => {";
  assert.ok(source.includes(entry));
  // 表示名とは独立に、組み立て時の形態から描画中の個体を判別する。
  return source.replace(entry,"const originalDragon = buildDragon;\n"+entry+`
    const observedDragons={};
    function buildDragon(T,form="dragon") {
      return observedDragons[form]=originalDragon(T,form);
    }
    const dragonVisible=form=>!!observedDragons[form]?.root.visible;
    const wakeVisible=form=>!!observedDragons[form]?.wake.mesh.visible;
    let now=1000, ticket=0;
    const performance={now:()=>now};
    const pending=new Map();
    const requestAnimationFrame=fn=>{ pending.set(++ticket,fn); return ticket; };
    const cancelAnimationFrame=id=>pending.delete(id);
    window.skyTest={
      tick(ms) {
        now+=ms;
        const callbacks=[...pending.values()];
        pending.clear();
        for(const fn of callbacks) fn(now);
      },
      get clock(){ return now; },
      get exit(){ return departure?.id; },
      get entry(){ return entryTime; },
      get target(){ return lead; },
      // 退場直後と進入直後はまだ画面外。実際の予約を進め、次の主役が入るまで待つ。
      enter(min=.17){
        if (cinema.open || !team.length) return;
        for(let i=0; i<10 && pending.size && (departure || entryTime<min || lead!==subject()); i++) this.tick(50);
      },
      identify(root){
        return root===manta?.root ? "manta" : root===whale?.root ? "whale" : root===dragon.root ? "dragon" : root===crown.root ? "crown" : "";
      },
      get balls(){return disco ? disco.balls.filter(ball=>ball.visible) : [];},
      get breath(){return breath.mesh.visible ? breath.mesh.geometry.drawRange.count : 0;},
      get jaw(){return (dragonVisible("dragon") ? dragon : crown).jaw.rotation.x;},
      get camera(){ return camera; },
      get hero(){ return lead==="manta" ? manta : lead==="whale" ? whale : observedDragons[lead]; },
      get jet(){ return breath.mesh; },
      render(){ renderer.render(scene,camera); },
      get calls(){ return renderer.info.render.calls; },
      get triangles(){ return renderer.info.render.triangles; },
      get pending(){ return pending.size; },
      get pose(){ return whale.root.position.x; },
      get time(){ return swimTime; },
      get flying(){ return dragonVisible("dragon") && wakeVisible("dragon"); },
      get cast(){
        return ["dragon","whale","crown","manta"].filter(id=>
          id==="manta" ? manta?.root.visible : id==="whale" ? whale?.root.visible : dragonVisible(id)).join(" ");
      },
      get trails(){ return ["dragon","crown"].filter(wakeVisible).join(" "); },
      get glow(){ return whale.root.getObjectByName("whale-markings").material.color.r; },
      get particles(){ return sparks?.root.visible ? sparks.root.children[0].geometry.drawRange.count : 0; }
    };
  `);
}

async function exercise(gl) {
  const check = (ok,name)=>{ if (!ok) throw Error(name); };
  const has = key=>document.body.classList.contains(key);
  const sky=window.skyTest, canvas=$("#show3d");
  function unlockWhale() {
    const cutin=$("#unlockCutin");
    check(finish.open && finish.classList.contains("cutin") && $("#resultPanel").hidden &&
      !cutin.hidden && cutin.dataset.effect==="whale" && $("#unlockName").textContent==="天空のクジラ",
      "クジラの新規解放");
    cutin.click();
    $("#resultMore").click();
    check($("#resultDetails").open && $("#prizeResult").checkVisibility() && finish.open && cutin.hidden && !$("#resultPanel").hidden &&
      $("#prizeResult").classList.contains("discovered") && $("#prizeResult").textContent.includes("天空のクジラ"),
      "解放から今回の結果へ");
  }
  const typeTo = n=>{
    while (round.count<n) {
      const i = round.count;
      const key = round.sequence[i];
      const code = key===";" ? "Semicolon" : "Key"+key;
      window.dispatchEvent(new KeyboardEvent("keydown",{key,code}));
      check(round.count===i+1,"キー入力 "+i);
    }
  };
  $("#quality").value="1";
  $("#quality").dispatchEvent(new Event("change"));
  check(starCount()===14,"旧セーブ");
  openCollection();
  check($("#dragonWatch") && !$("#whaleWatch") && !$("#crownWatch") && $$("#showcase > *").length===15 && !$("#mantaWatch") && !$("#lionWatch"),"未解放");
  $("#collection").close();
  showMap(0);
  startStage(false,"none");
  typeTo(17);
  check(has("fireworks") && !has("whale"),"★14 花火");
  if (gl) sky.tick(50); // 打鍵後の描画フレームで発射数を確認する。
  const particles=gl && sky.particles;
  typeTo(24);
  check(starCount()===16,"★14→16");
  unlockWhale();
  $("#prizeResult").click();
  $("#theater").click();
  $("#whaleWatch").click();
  check(gl ? $("#cinema").open && $("#showLabel").textContent==="天空のクジラ" :
    $("#whaleStill").open,"単独鑑賞");
  const viewer=$(gl ? "#cinema" : "#whaleStill");
  if (gl) {
    check(viewer.contains(canvas) && sky.time===0 && sky.cast==="whale" && !sky.trails,"鑑賞開始");
    const start=sky.pose;
    sky.tick(4000);
    check(sky.time===4 && sky.pose!==start && sky.cast==="whale" && !sky.trails,"鑑賞中");
    sky.tick(4000);
    check(sky.time===8 && !sky.pending && viewer.open,"8秒で静止");
    $("#flyAgain").click();
    check(sky.time===0 && sky.pose===start,"再生開始");
    sky.tick(500);
    check(sky.time===.5 && sky.pose!==start,"再生継続");
  }
  const closed=new Promise(resolve=>viewer.addEventListener("close",resolve,{once:true}));
  viewer.querySelector(".close").click();
  await closed;
  check(!viewer.open && $("#collection").open,"一覧へ復帰");
  if (gl) check(!canvas.closest("dialog") && !sky.pending,"鑑賞後の描画先復帰");
  check($("#showPicker").open,"鑑賞の選択に復帰");
  $("#showPicker .close").click();
  $("#collection").close();
  $("#resultDetails .close").click();
  check(finish.open && $("#unlockCutin").hidden && !$("#resultPanel").hidden,"鑑賞後は通常の結果へ復帰");
  finish.close();
  switchPlayer(1);
  check(starCount()===15,"既到達");
  openCollection();
  check($("#whaleWatch"),"★15 鑑賞");
  $("#collection").close();
  showMap(0);
  startStage(false,"none");
  typeTo(11);
  check(round.lv===3 && !has("whale"),"OD Lv.5");
  if (gl) sky.enter();
  if (gl) check(sky.flying,"飛龍と航跡");
  typeTo(12);
  check(round.lv===4 && has("whale") && round.sequence.length-round.count===12,"OD Lv.6 残り12文字");
  check(has("whale3d")===gl && (getComputedStyle($("#whaleSky")).display==="none")===gl,"3D・SVG切替");
  if (gl) {
    check(sky.exit==="dragon" && sky.cast==="dragon","飛龍が飛び去る前に消えた");
    sky.enter();
    const rect=canvas.getBoundingClientRect();
    check(canvas.isConnected && !canvas.closest("dialog") && rect.width>0 && rect.height>0 &&
      getComputedStyle(canvas).visibility==="visible" && sky.cast==="whale","練習中の描画領域と交代");
    typeTo(16); sky.tick(50); sky.enter();
    // ★14も★15も花火はLv.1。標準画質では最大960点の1/4を維持する。
    check(particles===240 && sky.particles===particles,"花火の上限とクジラ合流 "+particles+" "+sky.particles);
    for (let i=0;i<5;i++) sky.tick(150);
    const dim=sky.glow;
    typeTo(18);
    sky.tick(100);
    check(sky.glow>dim,"正解で発光");
  }
  typeTo(24);
  check(!has("whale") && !has("whale3d") && !$("#prizeResult").classList.contains("discovered") &&
    $("#unlockCutin").hidden && !$("#resultPanel").hidden,"終了・再解放なし");
  $("#repeatIsland").click();
  check(!$("#difficulty").open && round.count===0,"再挑戦を即開始");
  typeTo(11);
  check(round.lv===3 && !has("whale") && (!gl || sky.flying),"再挑戦時の飛龍");
  showMap(0);
  switchPlayer(2);
  check(starCount()===0,"別プレイヤー");
  battle.showMenu("training");
  $("#bossModes button").click();
  typeTo(round.sequence.length);
  check(starCount()===0 && $("#bossResult").open,"体験の記録除外");
  $("#bossReturn").click();
  switchPlayer(3);
  showMap(0);
  startStage();
  typeTo(17);
  check(starCount()===12 && has("fireworks") && !has("whale"),"★12の既存演出");
  showMap(0);
  switchPlayer(4);
  showMap(0);
  startStage(false,"delay");
  typeTo(24);
  check(starCount()===15,"★14→15");
  unlockWhale();
}

// 旧モデルの頂点・光跡・時計を調べる検査では、原版を利用できない環境を再現する。
// sky-cast は原版を有効にし、実際の骨格描画と失敗時の切替を検査する。
function instrumentedSite(root, original=false) {
  fs.cpSync(site,root,{recursive:true});
  const source = instrument(read("js/sky3d.js"));
  fs.writeFileSync(path.join(root,"js/sky3d.js"), original ? source :
    source.replace("const skyShow = (() => {", "window.skySource = undefined;\nconst skyShow = (() => {"));
}

function browser(chrome,gl,exercise,profiles,reduce=false,{size="1194,834",trace=false}={}) {
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"dopada-whale-"));
  try {
    const root=path.join(dir,"public");
    instrumentedSite(root);
    const index=path.join(root,"index.html");
    const script='<script>localStorage.setItem("dopada.profiles.v4",'+
      JSON.stringify(JSON.stringify({profiles,current:0}))+');'+
      'window.addEventListener("load",async()=>{try{window.playCountdown=done=>done();'+
      'const play=playIslandFinish;window.playIslandFinish=done=>{play(done);document.querySelector("#islandFinish").click()};'+
      'document.querySelector("#openingStart")?.click();await ('+exercise.toString()+')('+gl+','+reduce+','+trace+');document.title="PASS"}'+
      'catch(e){document.title="FAIL "+e.message}});</script>';
    fs.writeFileSync(index,read("index.html").replace("</body>",()=>script+"</body>"));
    const html=execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
      "--user-data-dir="+path.join(dir,"profile"),"--window-size="+size,"--virtual-time-budget=45000","--dump-dom","--mute-audio",
      ...(reduce?["--force-prefers-reduced-motion"]:[]),
      ...(gl?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--disable-webgl"]),
      pathToFileURL(index).href],{encoding:"utf8",timeout:60000,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]});
    assert.equal(html.match(/<title>(.*?)<\/title>/)?.[1],"PASS");
    const metrics=html.match(/data-flight="([^"]+)"/);
    if (metrics) console.log(decodeURIComponent(metrics[1]));
  } finally {
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}
// 仮想時間での DOM 採取は、連続鑑賞の close 通知より先に終わることがある。
// 実際の通知と検査全体の Promise が完了するまで CDP で待つ。
function watchInChrome(exercise,profiles,screens) {
  const {checkInChrome}=require("./results.cjs");
  const root=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"dopada-show-"));
  process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  instrumentedSite(root);
  checkInChrome(async ({send,seeds,load,read})=>{
    seeds.splice(0,seeds.length,...profiles);
    for(const [width,height,reduce=false,trace=false] of screens) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      await send("Emulation.setEmulatedMedia",{features:[
        {name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}
      ]});
      await load(true);
      await read("("+exercise.toString()+")(true,"+reduce+","+trace+")");
      const metrics=await read("document.body.dataset.flight");
      console.log(metrics ? decodeURIComponent(metrics) : "WebGL 2 鑑賞・復帰 OK");
    }
  },true,path.join(root,"index.html"));
}
module.exports={browser,instrumentedSite,watchInChrome};
if (require.main===module) {
  checkModel();
  if (process.argv[2]) {
    const profiles=[[1,3,3,3,3,1],[3,3,3,3,3],[],[3,3,3,3],[1,3,3,3,3,1]].map((scores,i)=>({
      name:"test"+i,world:0,style:i===1?"D":"A",
      records:Object.fromEntries(scores.map((n,j)=>[Math.floor(j/5)+"-"+j%5,n]))
    }));
    for (const gl of [false,true]) {
      browser(process.argv[2],gl,exercise,profiles);
      console.log(gl?"WebGL 2":"SVG","解放・鑑賞・入力・合流・終了・記録分離 OK");
    }
  }
}
