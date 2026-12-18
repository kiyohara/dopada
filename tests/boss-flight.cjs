// node tests/boss-flight.cjs [Chrome実行ファイル]
// 実際の出題を連打し、3Dの描画時計だけを進める。実機のFPSは測定しない。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");

async function exercise(gl,reduce,light) {
  const sky=window.skyTest,canvas=$("#show3d"),stars=starCount();
  const check=(ok,msg)=>{if (!ok) throw Error("★"+stars+" "+round?.count+"打 "+msg);};
  const has=name=>document.body.classList.contains(name);
  const visible=id=>$(id).checkVisibility();
  const quality=$("#quality");
  function select(value) {
    quality.value=value;
    quality.dispatchEvent(new Event("change"));
  }
  select(light?"0":"1");
  $("#bossGate").click();
  $("#bossModes button[data-mode=none]").click();
  check(round?.boss && round.count===0 && round.stars===stars,"開始");
  const wing=stars>=24 ? "crown" : "dragon";
  const models=new Map(), balls=new Set(), hues=new Set();
  let calls=0, triangles=0, scene, objects;
  // 静止画と平面表示も含め、実際に星空が使用した色を記録する。
  const fill=skyPen.fillRect;
  skyPen.fillRect=function(...args) {
    const color=["#82faff","#90ffc9","#c9adff","#ffadcd","#ffdc74"][skyAct()];
    if (round.count%40===12 && this.fillStyle===color) hues.add(color);
    return fill.apply(this,args);
  };
  function idle() {
    check(canvas.hidden && !sky.pending && !sky.cast && !sky.balls.length && !sky.particles,"停止");
    check(!has("manta3d") && !has("whale3d") && !has("swoop"),"残像");
  }
  function inspect(i,n) {
    const whale=stars>=15 && ((n>=17 && n<20) || (n>=27 && n<33));
    const lead=n<7 ? "" : n<12 ? (stars>=32?"manta":"") : whale?"whale":wing;
    const hits=i*40+n;
    check(skyHits()===hits && skyAct()===i,"通算強度・幕");
    for (const name of ["whale","manta","dragon","crown"]) check(has(name)===(lead===name),"仲間 "+name);
    const rank=[104,120,144,152,160].filter(t=>hits>=t).length;
    const count=Math.min(stars<18 ? 1 : light ? 2 : 6,rank===5 ? 6 : rank);
    const strength=Math.min(stars<12?0:stars<36?1:3,Math.max(0,rank-2));
    check(has("disco")===(rank>0) && has("fireworks")===(strength>0),"通算の背景演出");
    if (!gl) {
      idle();
      for (const [name,selector] of [["manta","#mantaSky"],["whale","#whaleSky"],[wing,wing==="crown"?"#crownSky":"#flight"]])
        check(visible(selector)===(lead===name),"平面の仲間 "+name);
      return;
    }
    sky.tick(100);
    // 幕内の飛行に未対応の描画器では、2幕以降のマンタは平面で登場する。
    const flat=lead==="manta" && i>0 && visible("#mantaSky");
    const cast=flat ? "" : lead;
    if (!cast && !count) { idle(); return; }
    check(!canvas.hidden && sky.cast===cast,"主役 "+sky.cast+" / "+cast);
    check(has("manta3d")===(cast==="manta") && visible("#mantaSky")===flat,"二重表示");
    check(sky.pending===Number(!reduce),"予約数");
    check(sky.balls.length===count && sky.particles===(light?480:960)*[0,.25,.5,1][strength],"鏡球・花火の上限");
    if (reduce || light) check(!sky.trails,"航跡の省略");
    if (reduce) check(!sky.breath && !has("swoop"),"低減時の静止");
    for(const ball of sky.balls) balls.add(ball);
    if (!cast) return;
    const root=sky.hero.root;
    if (!models.has(lead)) models.set(lead,root);
    check(root===models.get(lead) && balls.size<=6,"モデルの再利用");
    if (!scene) {
      scene=root.parent;
      objects=scene.children.length;
    }
    check(root.parent===scene && scene.children.length===objects,"シーンの蓄積");
    if (n===12 && !reduce) {
      const x=sky.hero.mouth.getWorldPosition(new THREE.Vector3()).project(sky.camera).x;
      check(i%2 ? x>0 : x<0,"進入方向 "+x);
      if (count===1) check(sky.balls[0].position.x*x<0,"鏡球の位置");
    }
    calls=Math.max(calls,sky.calls);
    triangles=Math.max(triangles,sky.triangles);
    check(canvas.width*canvas.height<=2110000 && calls<=(light ? 18 : 25) && triangles<=26000,"描画負荷 "+calls+"/"+triangles);
  }
  for(let i=0;i<5;i++) {
    if (i===1) $("#bossRest").click();
    for(let n=1;n<=40;n++) {
      const count=40*i+n;
      answer(round.sequence[count-1]);
      check(round.count===count,"連打");
      if (count===200) break;
      if (count===80) {
        check($("#bossBreak").open,"幕末の休憩");
        window.dispatchEvent(new Event("resize"));
        sky.tick(30000);
        check($("#starscape").hidden,"休憩中の再描画");
        idle();
        $("#bossResume").click();
        check(!$("#bossBreak").open && round.count===80,"再開");
      }
      if (gl && count===12) {
        canvas.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
        check(canvas.hidden,"第1幕の描画喪失");
        canvas.dispatchEvent(new Event("webglcontextrestored"));
        check(!canvas.hidden,"第1幕の飛龍が復帰しない");
      }
      if ([1,6,7,11,12,15,17,20,22,23,24,27,31,32,33,39,40].includes(n)) inspect(i,n);
      if (gl && !reduce && !light && i===2 && n===22) {
        // 長いフレーム間隔を2区間連続で与え、自動画質が下がることを確認。
        select("auto");
        sky.tick(1300);
        sky.tick(1300);
        sky.tick(100);
        check(has("lightFX") && sky.balls.length<=2,"自動軽量化");
        select("1");
      }
    }
  }
  check($("#bossResult").open && starCount()===stars,"完走");
  sky.tick(1000);
  idle();
  check(hues.size===5,"幕の配色 "+[...hues]);
  $("#bossReturn").click();
  check(!has("bossBattle") && !sky.pending,"地図への復帰");
  document.body.dataset.flight=encodeURIComponent([innerWidth,innerHeight,"★"+stars,
    !gl?"SVG":reduce?"静止":light?"軽量":"標準",calls+" calls",triangles+" triangles","200打 OK"].join(" "));
}

for(const [stars,size,gl,reduce=false,trace=false] of [
  [60,"1194,921",true],[15,"834,1281",true,false,true],[10,"844,477",true],
  [60,"1024,727",true,true],[60,"500,931",false]
]) {
  const records=Object.fromEntries(ids.slice(0,stars===60?20:10).map((id,i)=>
    [id,stars===60 ? 3 : i<stars-10 ? 2 : 1]));
  browser(chrome,gl,exercise,[{name:"Sky",world:1,records}],reduce,{size,trace});
}
