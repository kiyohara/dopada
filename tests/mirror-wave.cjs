// node tests/mirror-wave.cjs [Chrome実行ファイル]
"use strict";
const {browser,watchInChrome}=require("./whale.cjs");
const {records}=require("./drive-flow.cjs");

async function exercise(gl,still,light) {
  const sky=window.skyTest;
  const check=(ok,msg)=>{if (!ok) throw Error([innerWidth,innerHeight,msg].join(" "));};
  function select(value) {
    $("#quality").value=value;
    $("#quality").dispatchEvent(new Event("change"));
  }
  for(const [stars,cap] of [[4,0],[5,1],[17,1],[18,2],[32,2],[33,3],[56,3],[57,4],[90,4],[91,6],[120,6]]) {
    for(const [mirrors,limit] of [0,1,2,3,4,6].entries()) {
      check(mirrorCount(growthPlan.levels(stars).disco,{mirrors})===Math.min(cap,limit),"★上限 "+stars);
    }
  }
  select(light ? "0" : "1");
  const flat=[], draw=mirrorBall, clear=skyPen.clearRect;
  skyPen.clearRect=function(...args) {
    flat.length=0;
    return clear.apply(this,args);
  };
  mirrorBall=function(ctx,x,y,r,...args) {
    if (ctx===skyPen) flat.push({x,y,r});
    draw(ctx,x,y,r,...args);
  };
  function inspect(count) {
    if(gl) {
      sky.tick(90);
      check(sky.balls.length===count && !flat.length,"3Dの数 "+count);
    } else {
      refreshSky();
      check($("#show3d").hidden && flat.length===count,"2Dの数 "+round.count+"打 "+flat.length+" / "+count);
    }
  }
  showMap(0);
  choose(0,0);
  startStage(false,"none");
  const settled=[];
  const near=(a,b)=>Math.abs(a-b)<1e-5;
  for(let n=1;n<=16;n++) {
    answer(round.sequence[n-1]);
    if(n<11) continue;
    const count=n<12?0:n<14?1:n<16?3:6;
    inspect(count);
    if (!gl) continue;
    if(n===16) {
      if(!still) sky.tick(90);
      const before=sky.balls.map(b=>b.position.clone());
      for(const value of ["0","2","0","1",light?"0":"1"]) {
        select(value);
        check(sky.balls.length===6 && sky.balls.every((b,i)=>b.position.equals(before[i])),"画質切替時の降下位置");
        check(sky.balls.every(b=>b.children[1].visible===(value!=="0")),"光線だけを軽量化");
      }
      if(!still) {
        sky.tick(90);
        check(sky.balls[5].position.y<before[5].y,"降下を継続");
      }
    }
    if(!still) for(let frame=0;frame<(n%2 ? 1 : 4);frame++) sky.tick(145);
    const balls=sky.balls;
    check(balls.length===count,"出現数 "+n+" "+balls.length);
    let balance=0;
    for(const [i,b] of balls.entries()) {
      const p=b.position;
      check(p.x!==0 && b.scale.x>0,"中央の文字を避ける");
      balance+=Math.sign(p.x);
      check(Math.abs(balance)<=1,"左右差");
      if(i%2===1) {
        const twin=balls[i-1];
        check(near(twin.position.x,-p.x) && near(twin.position.y,p.y) && near(twin.scale.x,b.scale.x),"対称 "+i);
      }
      if(settled[i]) {
        check(settled[i].position.equals(p) && settled[i].radius===b.scale.x,"位置と大きさ "+n);
      } else settled[i]={position:p.clone(),radius:b.scale.x};
    }
    if(count===1) check(balance===-1,"最初の1個は左");
    if(count===3) check(balance===1,"3個目は右");
    if(still) check(!sky.pending,"動きの低減");
  }
  if(gl && !still) {
    select("auto");
    for(let i=0;i<3;i++) sky.tick(1300);
    check(document.body.classList.contains("lightFX") && sky.balls.length===6,"自動軽量化");
    const canvas=$("#show3d");
    canvas.dispatchEvent(new Event("webglcontextlost",{cancelable:true}));
    check(canvas.hidden && flat.length===6,"途中喪失");
    flat.forEach(({x,y,r},i)=>{
      const {position:p,radius}=settled[i], unit=innerHeight/(10*14/12);
      check(near(x,innerWidth/2+p.x*unit) && near(y,innerHeight/2-p.y*unit) && near(r,radius*unit),"代替の位置");
    });
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    check(sky.balls.length===6 && sky.balls.every((b,i)=>b.position.equals(settled[i].position)),"復旧の位置");
  }
  if(!gl) {
    if(!still) {
      // 仮想時計でも次フレームが保証されるよう、星空の予約だけを進める。
      const request=window.requestAnimationFrame;
      try {
        let paint;
        window.requestAnimationFrame=fn=>{ paint=fn; return 0; };
        refreshSky();
        const start=performance.now();
        for(let i=1;i<=5;i++) paint(start+100*i);
      } finally { window.requestAnimationFrame=request; }
    }
    inspect(6);
    for(const {x,y,r} of flat) check(r>0 && x>=r && x+r<=innerWidth && y>=r && y+r<=innerHeight,["平面の範囲",x,y,r]);
    const before=JSON.stringify(flat);
    for(const value of ["0","2","auto"]) {
      select(value);
      inspect(6);
      check(JSON.stringify(flat)===before,"平面の配置");
    }
  }
  showMap(0);
  check(!sky.balls.length && !sky.pending,"終了");
  if(innerWidth===1194) {
    select("0");
    choose(5,2);
    startStage(false,"none");
    check(round.romaji===16,"日本語の開始");
    for(let n=1;n<=16;n++) {
      answer(round.sequence[n-1]);
      if(n%2===0 && n>=10) inspect(n<12?0:n<14?1:n<16?3:6);
    }
    showMap(0);
    choose(0,3);
    startStage(false,"none");
    check(round.romaji==="phrase","長文の開始");
    for(let i=0;i<round.sequence.length && !round.od.full;i++) {
      const level=round.od.level;
      answer(round.spell.view().next);
      if(level!==round.od.level && round.od.level>=6) inspect([1,3,6][round.od.level-6]);
    }
    check(round.od.full,"長文MAX");
    showMap(0);
    battle.showMenu("keys");
    $("#bossModes button[data-mode=none]").click();
    for(let n=1;n<=145;n++) {
      answer(round.sequence[n-1]);
      const count=({103:0,104:1,116:2,128:3,136:4,144:6})[n];
      if(count!=null) inspect(count);
    }
    check(round.count===145 && round.boss,"ボス戦");
    const before=gl ? sky.balls.map(b=>b.position.clone()) : JSON.stringify(flat);
    $("#back").click();
    check($("#bossBreak").open && !sky.pending && $("#starscape").hidden,"休憩");
    $("#bossResume").click();
    check(gl ? sky.balls.length===6 && sky.balls.every((b,i)=>b.position.equals(before[i])) :
      JSON.stringify(flat)===before,"休憩後の降下位置");
    inspect(6);
    showMap(0);
    // 旧録画は綴りなし、新録画は入力した綴りあり。現在の★93とは別の上限を再現する。
    for(const stars of [42,54]) {
      const questions=romaji.wordBattle().steps.join("");
      const events=Array.from(questions,(_,i)=>[i<160?0:60000,0]);
      const data={v:1,stars,mode:"none",questions,events};
      if(stars===54) data.typed=questions;
      profiles[current].wordsReplay=readBattleReplay(data,starCount(),"words");
      battle.showMenu("words");
      $("#bossMenu .watchReplay").click();
      for(let i=0;i<200 && round?.count!==160;i++) await new Promise(resolve=>setTimeout(resolve,50));
      check(round?.playback && round.count===160 && round.stars===stars,"録画の★ "+stars);
      inspect(stars===54 ? 6 : 4);
      $("#stopReplay").click();
      $("#bossMenu").close();
    }
    check(starCount()===93,"記録の維持");
    if(gl) {
      check(skyShow.watchAll() && sky.balls.length===2,"集合鑑賞の左右2球");
      $("#cinema").close();
    }
  }
  document.body.dataset.flight=encodeURIComponent([innerWidth,innerHeight,gl?"WebGL":"2D",still?"静止":light?"軽量":"標準","鏡球 OK"].join(" "));
}
const profiles=[{name:"Test",world:0,records:{...records(20),
  ...Object.fromEntries(["voyage-vowels","romaji-phrase","voyage-words","voyage-particles","voyage-sail",
    "voyage-signal","voyage-echo","story-spray","story-chart","story-bells","amber-31"].map(id=>[id,3]))}}];
const chrome=process.argv[2] || process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
browser(chrome,false,exercise,profiles,false,{size:"1194,921"});
browser(chrome,false,exercise,profiles,true,{size:"390,931"});
watchInChrome(exercise,profiles,
  [[1194,834],[834,1194],[1024,768,true],[390,844,true],[667,375,false,true]]);
