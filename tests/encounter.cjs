// node tests/encounter.cjs [Chrome実行ファイル]
// 新しい島で、鏡球と主役が同じフレームに出たときの余白・強度・停止を検査。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio");
const profiles=[{name:"Sky",world:2,records:Object.fromEntries(ids.map(id=>[id,2]))}];

async function exercise(gl,reduce,light) {
  const sky=window.skyTest;
  function check(ok,message) {
    if (!ok) throw Error([innerWidth,innerHeight,round?.romaji,round?.count,message].join(" "));
  }
  $("#quality").value=light?"0":"1";
  $("#quality").dispatchEvent(new Event("change"));
  let calls=0,triangles=0;
  const point=new THREE.Vector3();
  const boxes=new Map();
  THREE.Mesh.prototype.onAfterRender=function(renderer,scene,camera,geometry) {
    if (renderer.domElement!==$("#show3d")) return;
    let root=this;
    while (root.parent && root.parent!==scene) root=root.parent;
    const id=sky.identify(root) || (sky.balls.includes(root) && root.children[0]===this ? root : null);
    if (!id) return;
    const b=boxes.get(id) || {left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
    const pos=geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(this.matrixWorld).project(camera);
      const x=(.5+.5*point.x)*innerWidth,y=(.5-.5*point.y)*innerHeight;
      b.left=Math.min(b.left,x); b.right=Math.max(b.right,x);
      b.top=Math.min(b.top,y); b.bottom=Math.max(b.bottom,y);
    }
    boxes.set(id,b);
  };
  const apart=(a,b)=>a.right<=b.left || a.left>=b.right || a.top>=b.bottom || a.bottom<=b.top;
  function sample(n) {
    const lead=n<17 ? "dragon" : n<20 ? "whale" : "crown";
    const balls=light ? (n<17?1:2) : n<15 ? 1 : n<17 ? 2 : n<20 ? 3 : 4;
    const targets=$$("header,#level,#location,#progress,#target,#finger,#recallHint,#romajiReading,#romajiReward,#message,#keyboard,#drive")
      .filter(node=>node.checkVisibility());
    let start;
    for (let j=0;j<(reduce?1:5);j++) {
      boxes.clear();
      if (reduce) window.dispatchEvent(new Event("resize"));
      else sky.tick(120);
      check(sky.cast===lead && sky.balls.length===balls && boxes.size===balls+1,"主役と鏡球 "+sky.cast);
      check(sky.pending===Number(!reduce),"描画予約");
      calls=Math.max(calls,sky.calls);
      triangles=Math.max(triangles,sky.triangles);
      for (const [id,b] of boxes) {
        const name=typeof id==="string"?id:"鏡球";
        check(b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<=innerHeight,"見切れ "+name);
        for (const node of targets) check(apart(b,node.getBoundingClientRect()),name+" と "+node.id);
        for (const other of boxes.values()) if (other!==b) check(apart(b,other),name+" と他のモデル");
      }
      const ball=sky.balls[0];
      if (!j) start=ball.position.clone();
      if (reduce) check(!sky.breath && !sky.trails,"低減時の残留");
      if (j===4) {
        check(ball.position.distanceTo(start)>.01,"鏡球の移動");
        if (lead==="crown") check((n===20 ? sky.jaw>.75 : sky.jaw<.6) && !sky.breath,"天冠の顎 "+sky.jaw);
        else check(sky.breath===(light?72:192),"炎・潮");
      }
    }
  }
  for (const [key,lesson] of [["romaji-trio",18],["romaji-recall",19]]) {
    const island=$('#islands [data-stage="'+key+'"]');
    if (island.getAttribute("aria-pressed")!=="true") island.click();
    $("#start").click();
    $("#modes button").click();
    check(round.romaji===lesson && round.count===0,"開始");
    for (let i=1;i<=24;i++) {
      answer(round.sequence[i-1]);
      check(round.count===i,"連続入力");
      if (i===11) check(!sky.cast && $("#show3d").hidden,"早期表示");
      if (![12,15,17,20,21].includes(i)) continue;
      if (lesson===19) check($("#recallHint").checkVisibility() && !$(".key.active"),"想起のヒント漏れ");
      if (gl) sample(i);
      else check(!sky.pending && $("#show3d").hidden && $("#flight").checkVisibility(),"平面代替");
      if (i===21) {
        check($("#romajiReward").checkVisibility(),"完成絵");
        $("#help").click();
        sky.tick(150);
        const time=sky.time;
        sky.tick(1000);
        check(!sky.pending && sky.time===time,"ヘルプ中の更新");
        const closed=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
        guide.close();
        await closed;
        check(sky.pending===Number(gl && !reduce),"再開");
      }
    }
    check(finish.open && !sky.pending && !sky.cast && $("#show3d").hidden &&
      $("#romajiReward").hidden && (!gl || (!sky.balls.length && !sky.breath && !sky.particles)),"結果の後始末");
    $("#return").click();
  }
  if (gl) check(calls>0 && calls<=24 && triangles<=26000,"描画上限 "+calls+"/"+triangles);
  document.body.dataset.flight=encodeURIComponent([innerWidth+"×"+innerHeight,
    gl ? reduce?"静止":light?"軽量":"通常" : "SVG",calls+" calls",triangles+" triangles"].join(" "));
}

for (const [size,gl,reduce,trace] of [["1194,921",true],["834,1281",true],["500,931",true],
  ["844,477",true,false,true],["1024,727",true,true],["500,931",false]]) {
  browser(chrome,gl,exercise,profiles,reduce,{size,trace});
}
