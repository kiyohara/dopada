// node tests/dragon-motion.cjs [Chrome実行ファイル]
// 主役の交代と鑑賞の検査。時計と一時プロファイルはクジラの検査と共有する。
"use strict";
const {browser,watchInChrome}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profiles=[7,15,28,8].map((stars,index)=>{
  const records={};
  for (let i=0;stars>0;i++,stars-=3) records[Math.floor(i/5)+"-"+i%5]=Math.min(3,stars);
  return {name:"Test"+index,style:"ABCD"[index],world:0,records};
});
// 初回の橋へ進める旧記録。合計★24で進化前の飛龍とクジラが登場する。
const bridgeScores=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,2]));
for (const id of ["lower","lower-all","pair","lower-pair"]) bridgeScores["extra-"+id]=1;
profiles.push({name:"Bridge",style:"A",world:2,records:bridgeScores});

async function exercise(gl,reduce,trace) {
  const sky=window.skyTest, canvas=$("#show3d"), cinema=$("#cinema");
  const check=(ok,why)=>{ if (!ok) throw Error(why); };
  const quality=n=>{
    $("#quality").value=String(n);
    $("#quality").dispatchEvent(new Event("change"));
  };
  const practice=(i,n,hints="always")=>{
    switchPlayer(i);
    showMap(i===4 ? 4 : 0);
    startStage(false,hints);
    check(document.body.classList.contains("hologram") && !$("#styles, [data-style]"),"ガイド固定");
    if (i===4) check(round.pair && id()==="extra-twin-bridge","橋の2文字");
    for (let j=0;j<n;j++) answer(round.sequence[j]);
    check(round.count===n,"打鍵数");
  };
  if (sound.getAttribute("aria-pressed")==="true") sound.click();
  quality(1);
  const glass=$("#glass"), motion=$("#motion");
  function guideAt(from,to,flat) {
    check($("#finger").textContent===(from==="F" ? "左" : "右")+"手の人さし指","指の左右 "+to);
    check($(".key.active")===keys.get(to) && $(".key.active b").textContent===to.toLowerCase(),"刻印 "+to);
    check($(".key.base")===(from===to ? null : keys.get(from)),"ホーム位置 "+from);
    check(motion.checkVisibility() && glass.hidden===flat && $("#compat").hidden!==flat,"手の表示 "+to);
    if (from!==to) check($("#motion text")?.textContent===from.toLowerCase(),"出発点 "+from);
    const point=$(flat ? "#tip" : "#contact");
    check(point && !$(flat ? "#contact" : "#tip"),"指先の重複 "+to);
    const cap=keys.get(flat && !reduce ? from : to);
    const tip=new DOMPoint(point.cx.baseVal.value,point.cy.baseVal.value).matrixTransform(point.getScreenCTM());
    const r=cap.getBoundingClientRect();
    check(Math.abs(tip.x-r.left-r.width*.5)<r.width*.08 && tip.y>r.top+r.height*.5 && tip.y<r.bottom,
      "指先とキー "+to);
  }
  if (!trace) {
    practice(4,0);
    guideAt("F","G",!gl);
    if (gl) {
      const loss=new Event("webglcontextlost",{cancelable:true});
      glass.dispatchEvent(loss);
      check(loss.defaultPrevented,"手の描画喪失");
      guideAt("F","G",true);
    }
    answer("G");
    guideAt("F","F",true);
    answer("F");
    guideAt("J","H",true);
    if (gl) {
      glass.dispatchEvent(new Event("webglcontextrestored"));
      guideAt("J","H",false);
    }
    answer("H");
    guideAt("J","J",!gl);
    showMap(0);
    practice(4,17,"none");
    if (gl) for (const event of ["webglcontextlost","webglcontextrestored"]) glass.dispatchEvent(new Event(event));
    check(glass.hidden && !motion.checkVisibility() && !motion.childElementCount && $("#compat").hidden &&
      !$(".key.active, .key.base, .key.down"),"ヒントなしでの手の残留");
    showMap(0);
  }
  practice(0,17);
  check(!sky.cast && !sky.trails && !skyShow.watchDragon(),"未解放の飛龍");
  showMap(0);
  check(!skyShow.watchDragon() && !skyShow.watchCrown(),"未解放の鑑賞");
  openCollection();
  check(!$("#showcase .dragonStill, #showcase .crownStill, #showcase .whaleStill"),"未解放の代替画像");
  $("#collection").close();

  if (!gl) {
    practice(2,12);
    check(canvas.hidden && !sky.pending && !document.body.classList.contains("whale3d"),"非対応時の停止");
    check(!$("#flight").checkVisibility(),"進化前の飛龍が残留");
    for (const id of ["whaleSky","crownSky"]) {
      check($("#"+id).checkVisibility()===(id==="whaleSky"),"代替表示 "+id);
    }
    showMap(0);
    openCollection();
    check(!$("#showcase canvas.dragonStill"),"進化前のカードが重複");
    for (const name of ["whale","crown"]) {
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
    const box=drawn.get(root) || {id:sky.identify(root),left:1,right:0,top:1,bottom:0};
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
  function sample(ms,expected,sweep=false) {
    if (!cinema.open && !reduce) sky.enter();
    drawn.clear();
    observe=true;
    if (reduce || !ms) window.dispatchEvent(new Event("resize"));
    else sky.tick(ms);
    observe=false;
    check(!canvas.hidden && sky.cast===expected,"編隊 "+sky.cast+" / "+expected);
    check(sky.pending===(reduce || sky.time>=8 && cinema.open && !sweep ? 0 : 1),"描画ループ数");
    const boxes=[...drawn].map(([root,b])=>{
      point.copy(root.position).project(sky.camera);
      return {...b,x:point.x*.5+.5,y:.5-point.y*.5,z:root.position.z,scale:root.scale.x,width:b.right-b.left};
    });
    check(boxes.length===expected.split(" ").length,"実描画数 "+JSON.stringify(boxes));
    const guides=$$("#prompt, #returnGuide, #keyboard, #progress, #combo, #level, #location, #finger, #message, #romajiReward, header").filter(n=>n.checkVisibility());
    const moving=!reduce && !cinema.open;
    check(document.body.classList.contains("swoop")===moving,"鍵盤透過の切替");
    for (const b of boxes) {
      if (moving) {
        const w=Math.min(1,b.right)-Math.max(0,b.left);
        const h=Math.min(1,b.bottom)-Math.max(0,b.top);
        check(w>.04 && h>.025,"画面外への離脱 "+JSON.stringify(b));
        continue;
      }
      check(b.left>0 && b.right<1 && b.top>0 && b.bottom<1 && b.width>(sweep ? .035 : .065),
        "大きさ・見切れ "+[innerWidth,innerHeight,sky.time]+" "+JSON.stringify(b));
      if (cinema.open) check(b.top*innerHeight>$(".cinemaBar").getBoundingClientRect().bottom,"鑑賞ラベル "+b.id);
      else for (const guide of guides) {
        const r=guide.getBoundingClientRect();
        check(b.right*innerWidth<r.left || b.left*innerWidth>r.right ||
          b.bottom*innerHeight<r.top || b.top*innerHeight>r.bottom,"重なり "+[guide.id,sky.time,innerWidth,innerHeight]+" "+JSON.stringify(b));
      }
    }
    for (const a of boxes) for (const b of boxes) {
      if (a!==b) check(a.right<b.left || b.right<a.left || a.bottom<b.top || b.bottom<a.top,
        "仲間同士の重なり "+[sky.time,innerWidth,innerHeight,a.id,b.id]);
    }
    return boxes;
  }
  if (trace) {
    const report=[innerWidth+"×"+innerHeight+" 最大幅・幅比・中心の移動範囲・最接近時刻"];
    const pair="dragon whale";
    function path(label,cast,steps,ms) {
      const samples=[],times=[],startClock=sky.clock;
      const solo=cinema.open && !cast.includes(" ");
      let calls=0,triangles=0;
      for (let i=0;i<=steps;i++) {
        samples.push(sample(i ? ms : 0,cast,true));
        times.push(sky.clock-startClock); // 画面外からの進入も初回接近の所要時間に含める。
        calls=Math.max(calls,sky.calls);
        triangles=Math.max(triangles,sky.triangles);
      }
      // 表示幅は全頂点、位置は胴体の原点。羽ばたきだけを接近と数えない。
      const arrivals=new Set();
      for (const id of cast.split(" ")) {
        const series=samples.map(row=>row.find(b=>b.id===id));
        const start=solo ? series : series.slice(0,11);
        const values=key=>start.map(b=>b[key]);
        const span=key=>Math.max(...values(key))-Math.min(...values(key));
        const widths=values("width"), peak=Math.max(...widths);
        const travel=Math.hypot(span("x"),span("y"));
        const ratio=peak/Math.min(...widths);
        const closest=times[values("z").indexOf(Math.max(...values("z")))];
        arrivals.add(closest);
        const result=[label,id,Math.round(peak*100)+"%",ratio.toFixed(2)+"倍",
          (travel*100).toFixed(1)+"%",closest+"ms"].join(" ");
        check(span("scale")<.00001 && span("z")>1 && closest>0 && peak>.065 &&
          ratio>(solo ? 1.8 : 1.2) && travel>.015,"接近・旋回 "+result);
        if (!cinema.open) {
          check(closest<=900,"初回接近が遅い "+result);
          if (innerWidth===1194 && innerHeight===834) {
            // 同じ表示域での従来の最大幅は飛龍11%、クジラ13%、天冠12%。
            const old={dragon:.11,whale:.13,crown:.12}[id];
            check(peak>.70 && ratio>1.35 && travel>.30,"接近の大きさ "+result);
            report.push("従来比 "+(peak/old).toFixed(2)+"倍");
          }
        }
        report.push(result);
      }
      if (cast===pair) check(arrivals.size===2,"2体の接近時刻が重複 "+label);
      check(calls>0 && calls<=32 && triangles>0 && triangles<=32000,"描画負荷 "+[calls,triangles]);
      report.push(calls+" calls / "+triangles+" triangles");
    }
    for (const [who,n,cast] of [[3,12,"dragon"],[1,17,"whale"],[2,2,"crown"]]) {
      practice(who,n);
      path("★"+round.stars,cast,who===2 ? 32 : 10,150);
      showMap(0);
    }
    for (const hints of ["always","delay","none"]) {
      practice(4,17,hints);
      path("2文字 "+hints,"whale",hints==="always" ? 32 : 10,150);
      showMap(0);
    }
    // 上段と下段で往復から単打に切り替わっても、クジラが案内欄を避ける。
    for (const w of [1,2]) {
      world=w;
      showMap(0);
      startStage(false,"always");
      for (let i=0;i<15;i++) answer(round.sequence[i]);
      check($("#target.pair[data-phase=return]") && $("#returnGuide").checkVisibility(),"最後の戻り");
      sample(0,"whale",true);
      answer(round.sequence[15]);
      check($("#target[data-phase=single]") && $("#returnGuide").checkVisibility(),"単打への切替");
      sample(0,"whale",true);
      answer(round.sequence[16]);
      check(round.sequence.length-round.count===7,"単打の残り7打");
      path(w===1 ? "上段単打" : "下段単打","whale",10,150);
      showMap(0);
    }
    switchPlayer(2);showMap(0);openCollection();
    $("#theater").click();
    for (const id of ["dragon","crown","whale","theater"]) {
      if(id==="theater") {
        $("#collection").close();
        switchPlayer(4);showMap(0);openCollection();$("#theater").click();
      }
      $("#"+(id==="theater" ? "allWatch" : id+"Watch")).click();
      const show=id==="theater";
      path(id,show ? pair : id,show ? 32 : 31,show ? 150 : 250);
      const closed=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
      cinema.close();
      await closed;
    }
    document.body.dataset.flight=encodeURIComponent(report.join("\n"));
    return;
  }
  practice(1,17);
  sample(100,"whale");
  showMap(0);
  for (const setting of [1,0]) {
    quality(setting);
    practice(2,2);
    for (const [id,n] of [["crown",2],["whale",12]]) {
      while (round.count<n) answer(round.sequence[round.count]);
      const flight=[sample(0,id,true)[0]];
      if (reduce) {
        check(!sky.pending && !sky.trails && !sky.breath,"静止時の動き");
        continue;
      }
      for (let j=0;j<10;j++) flight.push(sample(150,id,true)[0]);
      const z=flight.map(b=>b.z), widths=flight.map(b=>b.width);
      check(Math.max(...z)-Math.min(...z)>1 && Math.max(...widths)>.065 && Math.max(...widths)>1.2*Math.min(...widths),"接近 "+id);
      if (!setting) check(!sky.trails,"軽量時の航跡");
    }
    showMap(0);
  }
  quality(1);
  practice(2,2);
  sample(120,"crown",true);
  const loss=new Event("webglcontextlost",{cancelable:true});
  canvas.dispatchEvent(loss);
  check(loss.defaultPrevented && !sky.pending && canvas.hidden && !sky.cast &&
    !document.body.matches(".whale3d,.swoop") && !$("#flight").checkVisibility() && $("#crownSky").checkVisibility(),"描画喪失");
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  sample(100,"crown");
  check(document.body.classList.contains("whale3d") && !$("#flight").classList.contains("hit"),"描画復帰");
  showMap(0);
  openCollection();
  $("#theater").click();
  for (const id of ["dragon","crown"]) {
    $("#"+id+"Watch").click();
    check(cinema.open && sky.cast===id && !sky.particles,"単独鑑賞 "+id);
    for (const ms of [2000,1600]) sample(ms,id);
    check(reduce ? !sky.breath : sky.breath>0,"鑑賞の炎 "+id);
    for (const ms of [400,2000,2000]) sample(ms,id);
    check(!sky.pending,"鑑賞終了");
    $("#flyAgain").click();
    check(sky.time===0 && sky.pending===Number(!reduce),"再生");
    const closed=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
    cinema.close();
    await closed;
    check(!sky.pending && canvas.hidden && !sky.cast && !canvas.closest("dialog"),"鑑賞後の復帰");
  }
  $("#showPicker .close").click();
  $("#collection").close();
  practice(0,17);
  check(!sky.cast && !sky.trails && !document.body.classList.contains("whale3d"),"切替後に残留");
}
for (const reduce of [false,true]) {
  browser(chrome,false,exercise,profiles,reduce);
  console.log("SVG",reduce ? "静止" : "通常","飛龍の表示・切替 OK");
}

// WebGL 鑑賞では各ダイアログの close 通知まで待つ。仮想時間の終了で途中の DOM を採取しない。
watchInChrome(exercise,profiles,[
  [1194,834],[1194,834,true],
  ...[[1194,834],[834,1194],[1024,640],[500,844],[390,844]].map(([w,h])=>[w,h,false,true])
]);
