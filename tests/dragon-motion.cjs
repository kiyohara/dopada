// node tests/dragon-motion.cjs [Chrome実行ファイル]
// 編隊と鑑賞の検査。時計と一時プロファイルはクジラの検査と共有する。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profiles=[7,15,24].map((stars,index)=>{
  const records={};
  for (let i=0;stars>0;i++,stars-=3) records[Math.floor(i/5)+"-"+i%5]=Math.min(3,stars);
  return {name:"Test"+index,style:"A",world:0,records};
});

async function exercise(gl,reduce) {
  const sky=window.skyTest, canvas=$("#show3d"), cinema=$("#cinema");
  const check=(ok,why)=>{ if (!ok) throw Error(why); };
  const quality=n=>{
    $("#quality").value=String(n);
    $("#quality").dispatchEvent(new Event("change"));
  };
  const practice=(i,n)=>{
    switchPlayer(i);
    showMap(0);
    startStage(false,"always");
    for (let j=0;j<n;j++) answer(round.sequence[j]);
    check(round.count===n,"打鍵数");
  };
  if (sound.getAttribute("aria-pressed")==="true") sound.click();
  quality(1);
  practice(0,17);
  check(!sky.cast && !sky.trails && !skyShow.watchDragon(),"未解放の飛龍");
  showMap(0);
  check(!skyShow.watchDragon() && !skyShow.watchCrown(),"未解放の鑑賞");
  openCollection();
  check(!$("#showcase .dragonStill, #showcase .crownStill, #showcase .whaleStill"),"未解放の代替画像");
  $("#collection").close();

  if (!gl) {
    practice(2,17);
    check(canvas.hidden && !sky.pending && !document.body.classList.contains("whale3d"),"非対応時の停止");
    for (const id of ["flight","whaleSky","crownSky"]) {
      check($("#"+id).checkVisibility(),"代替表示 "+id);
    }
    showMap(0);
    openCollection();
    for (const name of ["dragon","whale","crown"]) {
      check($("#showcase canvas."+name+"Still"),"代替カード "+name);
    }
    return;
  }

  // visible のフラグだけでなく、実際に描画されたメッシュをルートごとに画面へ投影。
  const drawn=new Map(), point=new THREE.Vector3();
  let observe=false;
  THREE.Mesh.prototype.onAfterRender=function(renderer,scene,camera,geometry) {
    // 専用シェーダーのミラーボールは対象外。
    if (!observe || renderer.domElement!==canvas || this.material.isShaderMaterial) return;
    let root=this;
    while (root.parent && root.parent!==scene) root=root.parent;
    const box=drawn.get(root) || {left:1,right:0,top:1,bottom:0};
    const pos=geometry.attributes.position;
    for (let j=0;j<pos.count;j++) {
      point.fromBufferAttribute(pos,j).applyMatrix4(this.matrixWorld).project(camera);
      box.left=Math.min(box.left,.5+.5*point.x);
      box.right=Math.max(box.right,.5+.5*point.x);
      box.top=Math.min(box.top,.5-.5*point.y);
      box.bottom=Math.max(box.bottom,.5-.5*point.y);
    }
    drawn.set(root,box);
  };
  function sample(ms,expected) {
    drawn.clear();
    observe=true;
    if (reduce) window.dispatchEvent(new Event("resize"));
    else sky.tick(ms);
    observe=false;
    check(!canvas.hidden && sky.cast===expected,"編隊 "+sky.cast+" / "+expected);
    check(sky.pending===(reduce || sky.time>=8 && cinema.open ? 0 : 1),"描画ループ数");
    const boxes=[...drawn.values()];
    check(boxes.length===expected.split(" ").length,"実描画数 "+JSON.stringify(boxes));
    const guides=$$("#prompt, .hand, #keyboard").filter(n=>n.checkVisibility());
    for (const b of boxes) {
      check(b.left>0 && b.right<1 && b.top>0 && b.bottom<1 && b.right-b.left>.065,
        "大きさ・見切れ "+JSON.stringify(b));
      if (!cinema.open) for (const guide of guides) {
        const r=guide.getBoundingClientRect();
        check(b.right*innerWidth<r.left || b.left*innerWidth>r.right ||
          b.bottom*innerHeight<r.top || b.top*innerHeight>r.bottom,"重なり "+guide.id);
      }
    }
  }
  practice(1,17);
  sample(100,"dragon whale");
  showMap(0);
  practice(2,12);
  sample(100,"dragon");
  for (let i=12;i<17;i++) answer(round.sequence[i]);
  check(sky.cast==="dragon whale crown","Lv.5 の初回に合流");
  sample(100,"dragon whale crown");
  changeStyle("D");
  sample(100,"dragon whale crown");
  changeStyle("A");
  quality(0);
  if (reduce) {
    check(!sky.pending && !sky.trails,"静止時の動き");
  } else {
    sample(100,"crown");
    for (const next of ["whale","dragon"]) {
      for (let j=0;j<19;j++) sky.tick(150);
      sample(150,next);
      check(!sky.trails,"軽量時の航跡");
    }
  }
  quality(1);
  sample(120,"dragon whale crown");
  const loss=new Event("webglcontextlost",{cancelable:true});
  canvas.dispatchEvent(loss);
  check(loss.defaultPrevented && !sky.pending && canvas.hidden && !sky.cast &&
    !document.body.classList.contains("whale3d") && $("#flight").classList.contains("hit"),"描画喪失");
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  sample(100,"dragon whale crown");
  check(document.body.classList.contains("whale3d") && !$("#flight").classList.contains("hit"),"描画復帰");
  showMap(0);
  openCollection();
  for (const id of ["dragon","crown"]) {
    $("#"+id+"Watch").click();
    check(cinema.open && sky.cast===id && !sky.particles,"単独鑑賞 "+id);
    for (const ms of [2000,2000,2000,2000]) sample(ms,id);
    check(!sky.pending,"鑑賞終了");
    $("#flyAgain").click();
    check(sky.time===0 && sky.pending===Number(!reduce),"再生");
    const closed=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
    cinema.close();
    await closed;
    check(!sky.pending && canvas.hidden && !sky.cast && !canvas.closest("dialog"),"鑑賞後の復帰");
  }
  $("#collection").close();
  practice(0,17);
  check(!sky.cast && !sky.trails && !document.body.classList.contains("whale3d"),"切替後に残留");
}
for (const [gl,reduce] of [[true,false],[true,true],[false,false]]) {
  browser(chrome,gl,exercise,profiles,reduce);
  console.log(gl ? reduce ? "WebGL 2 静止" : "WebGL 2" : "SVG","飛龍の表示・切替 OK");
}
