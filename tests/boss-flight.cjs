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
  // 旧録画の3体と最大密度の配置を固定。現行4体の交代は sky-tide と lion-flight で検査。
  growthPlan.levels=growthPlan.legacy;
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
  const models=new Map(), balls=new Set(), hues=new Set(), fixed=new Map();
  let calls=0, triangles=0, scene, objects;
  // 静止画と平面表示も含め、実際に星空が使用した色を記録する。
  const fill=skyPen.fillRect;
  skyPen.fillRect=function(...args) {
    const color=["#82faff","#90ffc9","#c9adff","#ffadcd","#ffdc74"][round.lv-1];
    if (this.fillStyle===color) hues.add(color);
    return fill.apply(this,args);
  };
  function idle() {
    check(canvas.hidden && !sky.pending && !sky.cast && !sky.balls.length && !sky.particles,"停止");
    check(!has("manta3d") && !has("whale3d") && !has("swoop"),"残像");
  }
  function inspect(hits) {
    const manta=stars>=26 && hits>=136;
    const whale=stars>=15 && hits>=(stars>=26 ? 72 : 104) && !manta;
    const lead=manta?"manta":whale?"whale":hits>=8?wing:"";
    check(round.count===hits && round.lv===[0,24,64,104,144].filter(n=>hits>=n).length,"通算強度");
    for (const name of ["whale","manta","dragon","crown"]) check(has(name)===(lead===name),"仲間 "+name);
    const rank=[104,116,128,136,144].filter(t=>hits>=t).length;
    const count=Math.min(stars<18 ? 1 : 6,rank===5 ? 6 : rank);
    const strength=Math.min(stars<12?0:stars<36?1:3,hits>=144?3:0);
    check(has("disco")===(rank>0) && has("fireworks")===(strength>0),"通算の背景演出");
    if (!gl) {
      idle();
      for (const [name,selector] of [["manta","#mantaSky"],["whale","#whaleSky"],[wing,wing==="crown"?"#crownSky":"#flight"]])
        check(visible(selector)===(lead===name),"平面の仲間 "+name);
      return;
    }
    sky.tick(100);
    if (lead) sky.enter();
    const cast=lead;
    if (!cast && !count) { idle(); return; }
    check(!canvas.hidden && sky.cast===cast,"主役 "+sky.cast+" / "+cast);
    check(has("manta3d")===(cast==="manta") && !visible("#mantaSky"),"二重表示");
    check(sky.pending===Number(!reduce),"予約数");
    check(sky.balls.length===count && sky.particles===(light?480:960)*[0,.25,.5,1][strength],"鏡球・花火の上限");
    if (reduce || light) check(!sky.trails,"航跡の省略");
    if (reduce) check(!sky.breath && !has("swoop"),"低減時の静止");
    for(const ball of sky.balls) {
      balls.add(ball);
      if (hits<169 && !reduce) continue;
      if (!fixed.has(ball)) fixed.set(ball,[ball.position.clone(),ball.scale.x]);
      const [position,radius]=fixed.get(ball);
      check(position.equals(ball.position) && radius===ball.scale.x,"交代後の鏡球");
    }
    if (!cast) return;
    const root=sky.hero.root;
    if (!models.has(lead)) models.set(lead,root);
    check(root===models.get(lead) && balls.size<=6,"モデルの再利用");
    if (!scene) {
      scene=root.parent;
      objects=scene.children.length;
    }
    check(root.parent===scene && scene.children.length===objects,"シーンの蓄積");
    if (lead===wing && hits===round.od.at && round.arrival===wing && !reduce) {
      const x=sky.hero.mouth.getWorldPosition(new THREE.Vector3()).project(sky.camera).x;
      const nose=new THREE.Vector3(0,0,1).applyQuaternion(root.quaternion);
      check(x*nose.x<0,"画面中央への進入 "+x);
    }
    calls=Math.max(calls,sky.calls);
    triangles=Math.max(triangles,sky.triangles);
    check(canvas.width*canvas.height<=2110000 && calls<=(light ? 18 : 25) && triangles<=26000,"描画負荷 "+calls+"/"+triangles);
  }
  for(let count=1;count<=200;count++) {
    answer(round.sequence[count-1]);
    check(round.count===count && !$("#bossBreak").open,"連打");
    if (count===200) break;
    if (count===82) {
      $("#back").click();
      check($("#bossBreak").open,"中断");
      window.dispatchEvent(new Event("resize"));
      sky.tick(30000);
      check($("#starscape").hidden,"中断中の再描画");
      idle();
      $("#bossResume").click();
      check(!$("#bossBreak").open && round.count===82,"再開");
    }
    if (count===145 || count===171) {
      const fired=Array.from(skyBursts.launches).some((n,i)=>i%2 && n===count);
      check(fired===(!reduce && stars>=12),"初回後・交代後の花火");
    }
    if (count===143 || count===144) {
      const fired=()=>Array.from(skyBursts.launches).filter((n,i)=>i%2 && n>=0);
      const expected=count===144 && !reduce && stars>=12 ? "144" : "";
      check(fired().join()===expected,"花火の初回打数");
      if (count===144) {
        window.dispatchEvent(new KeyboardEvent("keydown",{key:"1",code:"Digit1"}));
        check($(".mistyped") && fired().join()===expected,"誤打で花火が増えた");
      }
    }
    if (gl && [16,88].includes(count)) {
      canvas.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
      check(canvas.hidden,"描画喪失");
      canvas.dispatchEvent(new Event("webglcontextrestored"));
      check(!canvas.hidden,"仲間が復帰しない");
    }
    if (count%3===0 || [1,6,7,8,11,12,15,16,23,24,27,28,31,32,39,40,41,55,56,63,64,79,80,81,82,86,87,88,
        103,104,110,114,115,116,119,120,121,122,128,136,141,142,143,144,152,159,160,161,170,171,199].includes(count)) inspect(count);
    if (gl && !reduce && !light && count===102) {
      select("auto");
      sky.tick(1300);
      sky.tick(1300);
      sky.tick(100);
      check(has("lightFX") && sky.balls.length===0,"自動軽量化");
      select("1");
    }
  }
  check($("#bossResult").open && starCount()===stars,"完走");
  sky.tick(1000);
  idle();
  check(hues.size===5,"ODの配色 "+[...hues]);
  $("#bossReturn").click();
  check(!has("bossBattle") && !sky.pending,"地図への復帰");
  document.body.dataset.flight=encodeURIComponent([innerWidth,innerHeight,"★"+stars,
    !gl?"SVG":reduce?"静止":light?"軽量":"標準",calls+" calls",triangles+" triangles","200打 OK"].join(" "));
}

for(const [stars,size,gl,reduce=false,trace=false] of [
  [60,"1194,921",true],[15,"834,1281",true,false,true],[12,"844,477",true],
  [60,"1024,727",true,true],[60,"500,931",false]
]) {
  const records=Object.fromEntries(ids.slice(0,stars===60?20:12).map((id,i)=>
    [id,stars===60 ? 3 : i<stars-12 ? 2 : 1]));
  browser(chrome,gl,exercise,[{name:"Sky",world:1,records}],reduce,{size,trace});
}
