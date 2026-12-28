// node tests/encounter.cjs [Chrome実行ファイル]
// 新しい島で、鏡球と主役が同じフレームに出たときの余白・強度・停止を検査。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall");
const profiles=[{name:"Sky",world:2,records:Object.fromEntries(ids.map(id=>[id,3]))}];

async function exercise(gl,reduce,light) {
  // 旧録画の3体と最大密度の配置を固定。現行4体の交代は sky-tide と lion-flight で検査。
  growthPlan.levels=growthPlan.legacy;
  const sky=window.skyTest;
  function check(ok,message) {
    if (!ok) throw Error([innerWidth,innerHeight,round?.romaji,round?.count,message].join(" "));
  }
  $("#quality").value=light?"0":"1";
  $("#quality").dispatchEvent(new Event("change"));
  let calls=0,triangles=0;
  const point=new THREE.Vector3();
  const boxes=new Map();
  const instance=new THREE.Matrix4();
  function measure(id,geometry,matrix,camera) {
    const b=boxes.get(id) || {left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
    const pos=geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(matrix).project(camera);
      const x=(.5+.5*point.x)*innerWidth,y=(.5-.5*point.y)*innerHeight;
      b.left=Math.min(b.left,x); b.right=Math.max(b.right,x);
      b.top=Math.min(b.top,y); b.bottom=Math.max(b.bottom,y);
    }
    boxes.set(id,b);
  }
  THREE.Mesh.prototype.onAfterRender=function(renderer,scene,camera,geometry) {
    if (renderer.domElement!==$("#show3d")) return;
    let root=this;
    while (root.parent && root.parent!==scene) root=root.parent;
    const id=sky.identify(root);
    if (id) return measure(id,geometry,this.matrixWorld,camera);
    if (this.name!=="mirrorTiles") return;
    // 描画された各球の頂点を、GPUに渡した行列で個別に画面へ投影する。
    const balls=sky.balls;
    check(this.isInstancedMesh && this.count===balls.length,"一括描画した鏡球の数");
    for (let i=0;i<this.count;i++) {
      this.getMatrixAt(i,instance);
      instance.premultiply(this.matrixWorld);
      check(point.setFromMatrixPosition(instance).distanceTo(balls[i].position)<.0001,"鏡球の配置");
      measure(balls[i],geometry,instance,camera);
    }
  };
  const apart=(a,b)=>a.right<=b.left || a.left>=b.right || a.top>=b.bottom || a.bottom<=b.top;
  const settled=new Map();
  function sample(n) {
    const lead=n<9 ? "crown" : n<16 ? "whale" : "manta";
    const balls=n<12 ? 0 : n<14 ? 1 : n<16 ? 3 : 6;
    const targets=$$("header,#level,#location,#progress,#combo,#target,#finger,#recallHint,#romajiReading,#romajiReward,#message,#keyboard,#drive")
      .filter(node=>node.checkVisibility());
    // リサイズをきっかけとする再描画に頼らず、打鍵だけで更新されること。
    if (reduce && [15,20,22].includes(n)) {
      check(sky.balls.length===balls && sky.particles===({15:0,20:960,22:960})[n],"静止中の鏡球と花火");
    }
    if (!reduce) sky.tick(50);
    const falling=new Map();
    for (const ball of sky.balls) falling.set(ball,ball.position.y);
    sky.enter(.1);
    let peakJaw=0;
    for (let j=0;j<(reduce?1:5);j++) {
      boxes.clear();
      if (reduce) window.dispatchEvent(new Event("resize"));
      else sky.tick(120);
      check(sky.cast===lead && sky.balls.length===balls && boxes.has(lead) && sky.balls.every(ball=>boxes.has(ball) ||
        (!reduce && !j && ball.position.clone().project(sky.camera).y>1)),"主役と鏡球 "+sky.cast);
      check(sky.pending===Number(!reduce),"描画予約");
      calls=Math.max(calls,sky.calls);
      triangles=Math.max(triangles,sky.triangles);
      for (const [id,b] of boxes) {
        const name=typeof id==="string"?id:"鏡球";
        if (!reduce && typeof id==="string") {
          check(b.right>0 && b.left<innerWidth && b.top<innerHeight && b.bottom>0,"主役が画面外 "+name);
          continue;
        }
        if (name==="鏡球" && !reduce && !settled.has(id) && j<4) {
          continue;
        }
        check(b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<=innerHeight,"見切れ "+name);
        for (const node of targets) check(apart(b,node.getBoundingClientRect()),name+" と "+node.id);
        for (const [key,other] of boxes) if (other!==b && (reduce || typeof key!=="string")) check(apart(b,other),name+" と他のモデル");
      }
      for (const ball of sky.balls) {
        if (!j && !falling.has(ball)) falling.set(ball,ball.position.y);
        if (settled.has(ball)) {
          const {position,size}=settled.get(ball);
          check(position.equals(ball.position) && size===ball.scale.x,"既存球の移動・縮小");
        } else if (reduce || j===4) {
          check(reduce || falling.get(ball)>ball.position.y,"新しい球だけ降下");
          settled.set(ball,{position:ball.position.clone(),size:ball.scale.x});
        }
      }
      if (reduce) check(!sky.breath && !sky.trails,"低減時の残留");
      if (lead==="crown") peakJaw=Math.max(peakJaw,sky.jaw);
      if (j===4) {
        if (lead==="crown") check(n===2 ? peakJaw>.75 : sky.jaw<.6,"天冠の顎 "+[peakJaw,sky.jaw]);
        check(sky.breath===(lead==="manta"?0:light?72:192),"炎・潮");
      }
    }
  }
  for (const [key,lesson] of [["romaji-trio",18],["romaji-recall",19]]) {
    settled.clear();
    const island=$('#islands [data-stage="'+key+'"]');
    if (island.getAttribute("aria-pressed")!=="true") island.click();
    $("#start").click();
    $("#modes button").click();
    check(round.romaji===lesson && round.count===0,"開始");
    const unit=lesson===18?6:4;
    const beats=[unit,5*unit,6*unit,7*unit,8*unit,8*unit+1,9*unit,9*unit+1,10*unit];
    for (let i=1;i<=unit*12;i++) {
      answer(round.sequence[i-1]);
      check(round.count===i,"連続入力");
      if (i===1) check(!sky.cast && $("#show3d").hidden,"早期表示");
      if (i>=unit && i<5*unit) {
        check(gl ? sky.cast==="crown" && !sky.balls.length : $("#crownSky").checkVisibility(),"天冠の登場");
      }
      const step=[2,9,12,15,16,17,20,21,22][beats.indexOf(i)];
      if (!step) continue;
      if (lesson===19) check($("#recallHint").checkVisibility() && !$(".key.active"),"想起のヒント漏れ");
      if (gl) sample(step);
      else check(!sky.pending && $("#show3d").hidden && !$("#flight").checkVisibility() && $(step<9?"#crownSky":step<16?"#whaleSky":"#mantaSky").checkVisibility(),"平面代替");
      if (step===20) check($("#romajiReward").checkVisibility(),"語の完成直後の絵");
      if (step===21) {
        check($("#romajiReward").hidden,"次の正解で完成絵を消去");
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
    check(finish.open && !document.body.classList.contains("swoop") && !sky.pending && !sky.cast && $("#show3d").hidden &&
      $("#romajiReward").hidden && (!gl || (!sky.balls.length && !sky.breath && !sky.particles)),"結果の後始末");
    $("#return").click();
  }
  if (gl) check(calls>0 && calls<=(light ? 18 : 25) && triangles<=26000,"描画上限 "+calls+"/"+triangles);
  document.body.dataset.flight=encodeURIComponent([innerWidth+"×"+innerHeight,
    gl ? reduce?"静止":light?"軽量":"通常" : "SVG",calls+" calls",triangles+" triangles"].join(" "));
}

for (const [size,gl,reduce,trace] of [["1194,921",true],["834,1281",true],["500,931",true],
  ["844,477",true,false,true],["1024,727",true,true],["500,931",false]]) {
  browser(chrome,gl,exercise,profiles,reduce,{size,trace});
}

// 閾値前後で実際に描かれた球・光点と回転を調べる。未解放へ切り替えた場合も含む。
const totals=[91,4,5,11,12,17,18,32,33,35,36,56,57,78,79,90];
const allIds=[
  "0-0","0-1","0-2","0-3","0-4","1-0","1-1","1-2","1-3","1-4",
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
  "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith",
  "voyage-vowels","romaji-phrase","voyage-words","voyage-particles","voyage-sail",
  "voyage-signal","voyage-echo","story-spray","story-chart","story-bells",
  "amber-31","amber-32","amber-33","amber-34",
  "twin-35","twin-36","twin-37","twin-38","twin-39","twin-40",
  "symbol-41","symbol-42","symbol-43","symbol-44","symbol-45","symbol-46"
];
const saves=totals.map((total,i)=>({name:"Sky"+i,world:0,growth:{v:1,floor:{}},
  records:Object.fromEntries(allIds.slice(0,Math.ceil(total/3)).map((id,n)=>[id,Math.min(3,total-n*3)]))}));
function limits() {
  const sky=window.skyTest;
  $("#quality").value="1";
  $("#quality").dispatchEvent(new Event("change"));
  const speeds=[0];
  for (let i=0;i<profiles.length;i++) {
    switchPlayer(i);
    world=0; // 島数にかかわらず同じ24打の島で比較する。
    showMap(0);
    startStage(false,"none");
    if(round.sequence.length!==24 || round.romaji) throw Error("先頭の島");
    const stars=round.stars;
    const owned=thresholds=>thresholds.filter(t=>stars>=t).length;
    const cap=owned([5,18,33,57,91]), fire=owned([12,36,79]);
    for (let n=1;n<=23;n++) {
      answer(round.sequence[n-1]);
      if (n<11) continue;
      const rank=Math.min(cap,[12,14,14,16,16].filter(t=>n>=t).length);
      const count=rank===5 ? 6 : rank;
      const density=Math.min(fire,n>=16 ? 3 : 0);
      sky.tick(100);
      const message="★"+stars+" "+n+"打";
      if (sky.balls.length!==count || sky.particles!==[0,240,480,960][density])
        throw Error(message+" 鏡球 "+sky.balls.length+" 花火 "+sky.particles);
      if (!count) continue;
      const tile=sky.balls[0].children[0];
      const previous=tile.rotation.y;
      sky.tick(100);
      // 全打で同じ間隔とキックを与える。回転速度も段階に連動し、上限を超えない。
      const speed=(tile.rotation.y-previous)/.1;
      speeds[rank] ??= speed;
      if (Math.abs(speed-speeds[rank])>.001)
        throw Error(message+" 回転速度 "+speed);
    }
    showMap(0);
    if (sky.balls.length || sky.particles || sky.pending) throw Error("地図に残留");
  }
  for(let rank=1;rank<=5;rank++) {
    if(!(speeds[rank]>speeds[rank-1])) throw Error("鏡球の回転速度 "+rank);
  }
}
browser(chrome,true,limits,saves);
console.log("★上限・打数と鏡球数・回転・花火の密度 OK");
