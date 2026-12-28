// node tests/manta.cjs [Chrome実行ファイル]
// 合成した境界値の記録で、星環の通過と他の演出への引継ぎを検査する。
"use strict";
const {browser,watchInChrome}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");
const profiles=[25,33,37].map((total,i)=>({name:"Sky"+i,world:0,records:
  Object.fromEntries(ids.slice(0,Math.ceil(total/3)).map((id,n)=>[id,Math.min(3,total-n*3)]))}));

async function exercise(gl,reduce,light) {
  const sky=window.skyTest, canvas=$("#show3d");
  const has=name=>document.body.classList.contains(name);
  const check=(ok,msg)=>{if (!ok) throw Error([innerWidth,innerHeight,round?.count,msg].join(" "));};
  const typeTo=n=>{
    while(round.count<n) {
      const i=round.count;
      answer(round.sequence[i]);
      check(round.count===i+1,"連打");
    }
  };
  function practice(i) {
    switchPlayer(i);
    showMap(0);
    startStage(false,"always");
  }
  async function close(view) {
    const done=new Promise(resolve=>view.addEventListener("close",resolve,{once:true}));
    view.querySelector(".close").click();
    await done;
  }
  $("#quality").value=light?"0":"1";
  $("#quality").dispatchEvent(new Event("change"));
  check(starCount()===25 && !skyShow.watchManta(),"解放前の直接鑑賞");
  openCollection();
  check(!$("#mantaWatch") && !$(".mantaStill"),"解放前の一覧");
  $("#collection").close();
  showMap(0);
  startStage(false,"always");
  typeTo(11);
  check(!has("manta") && (!gl || sky.cast==="dragon") && !$("#mantaSky").checkVisibility(),"先出し");
  typeTo(12);
  if (gl) sky.enter();
  if (gl) check(sky.cast==="whale" && sky.balls.length===1,"従来の出番");
  showMap(0);
  practice(1);
  check(round.stars===33,"天冠・鏡球3個とマンタ");
  typeTo(1);
  check(!has("manta") && !sky.cast && canvas.hidden,"1打目");
  typeTo(2);
  check(has("crown"),"最初の主役");
  typeTo(9);
  check(has("whale"),"クジラに交代");
  typeTo(16);
  if(gl) sky.enter(0);
  check(has("manta") && has("manta3d")===gl && $("#mantaSky").checkVisibility()!==gl,"代替の排他");
  let detail="SVG";
  if (gl) {
    check(sky.cast==="manta" && !sky.trails && !sky.breath && sky.balls.length===3,"滑空と鏡球");
    check(sky.calls<=32 && sky.triangles<=32000 && canvas.width*canvas.height<=2110000,"進入時の負荷上限");
    const {body,ring}=sky.hero;
    check(!ring.visible && !ring.parent,"星環は★50まで未解放");
    // 星環の通過と単体の描画負荷は同じ滑空姿勢の第2形態で計測する。
    sky.hero.setForm(2);
    const phase=()=>body.material.uniforms.phase.value;
    const z=body.position.z, size=body.scale.x, start=phase();
    for(let i=0;i<4;i++) sky.tick(150);
    check(sky.pending===Number(!reduce),"描画予約");
    if (reduce) check(phase()===start && body.position.z===z && !has("swoop"),"静止");
    else check(phase()!==start && z<ring.position.z && body.position.z>ring.position.z &&
      body.scale.x===size && has("swoop"),"羽ばたきと星環の通過");
    const others=sky.hero.root.parent.children.filter(o=>o!==sky.hero.root && o.visible);
    for(const o of others) o.visible=false;
    sky.render();
    check(sky.calls===2 && sky.triangles<=6500,"星環と本体の描画");
    detail=sky.calls+" calls "+sky.triangles+" triangles";
    // シェーダーで変形した後の翼端を読む。環は幅の集計から除く。
    const image=document.createElement("canvas"),ctx=image.getContext("2d");
    image.width=canvas.width; image.height=canvas.height;
    ring.visible=false;
    sky.render();
    ctx.drawImage(canvas,0,0);
    ring.visible=true;
    sky.hero.setForm(1);
    for(const o of others) o.visible=true;
    sky.render();
    const pixels=ctx.getImageData(0,0,image.width,image.height).data;
    let left=image.width,right=-1;
    for(let i=3;i<pixels.length;i+=4) if(pixels[i]>100) {
      const x=(i>>2)%image.width;
      left=Math.min(left,x); right=Math.max(right,x);
    }
    const width=(right-left+1)/image.width;
    check(width>(reduce ? .02 : light ? .55 : .7),"投影幅 "+width);
    detail+=" 幅 "+Math.round(width*100)+"%";
    canvas.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
    check(!has("manta3d") && !sky.pending && $("#mantaSky").checkVisibility(),"途中喪失");
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    check(has("manta3d") && sky.cast==="manta" && !$("#mantaSky").checkVisibility(),"途中復帰");
  }
  for(const n of [17,20,23]) {
    typeTo(n);
    sky.tick(100);
    check(has("manta") && has("manta3d")===gl && $("#mantaSky").checkVisibility()!==gl,"MAX中の代替");
    if(gl) check(sky.cast==="manta" && sky.balls.length===3,"MAX中の主役と鏡球");
  }
  typeTo(24);
  check(finish.open && !sky.pending && !sky.cast && canvas.hidden,"終了");
  finish.close();
  switchPlayer(2);
  showMap(0);
  openCollection();
  const live=gl && !reduce && !light;
  check(starCount()===37 && !!$("#mantaWatch") && !!$("canvas.mantaStill")!==live,"全解放と一覧");
  const card=$("#showcase canvas[data-effect=manta]");
  const rgba=card.getContext("2d").getImageData(0,0,card.width,card.height).data;
  check(rgba.some((v,i)=>i%4===3 && v>100)===live &&
    (getComputedStyle(card).backgroundImage==="none")===live,"一覧の描画");
  $("#theater").click();
  $("#mantaWatch").click();
  const view=$(gl?"#cinema":"#mantaStill");
  check(view.open,"個別鑑賞");
  if(gl) {
    check(sky.cast==="manta" && !sky.balls.length && !sky.particles,"単独鑑賞の混入");
    sky.tick(8000);
    check(!sky.pending && (reduce || sky.time===8),"鑑賞停止");
    $("#flyAgain").click();
    check(sky.cast==="manta" && sky.time===0 && sky.pending===Number(!reduce),"再生");
  }
  await close(view);
  check($("#collection").open && !sky.pending && !canvas.closest("dialog"),"一覧復帰");
  if(gl) {
    for(const [button,cast] of [["#allWatch","whale crown manta"],["#crownWatch","crown"]]) {
      $(button).click();
      check(view.open && sky.cast===cast,"鑑賞切替 "+sky.cast);
      await close(view);
    }
  }
  $("#showPicker .close").click();
  $("#collection").close();
  practice(0);
  typeTo(10);
  check((!gl || sky.cast==="dragon") && !has("manta") && sky.pending===Number(gl && !reduce) && !skyShow.watchManta(),"別プレイヤーへの残留");
  document.body.dataset.flight=encodeURIComponent([innerWidth,innerHeight,reduce?"静止":light?"軽量":"通常",detail,"OK"].join(" "));
}
browser(chrome,false,exercise,profiles,false,{size:"500,931"});
watchInChrome(exercise,profiles,[
  [1194,834],[834,1194],[500,844,false,true],[1024,640,true]
]);
