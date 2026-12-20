// node tests/mirror-wave.cjs [Chrome実行ファイル]
"use strict";
const {watchInChrome}=require("./whale.cjs");
const {records}=require("./drive-flow.cjs");

function exercise(gl,still,light) {
  const sky=window.skyTest;
  const check=(ok,msg)=>{if (!ok) throw Error([innerWidth,innerHeight,msg].join(" "));};
  $("#quality").value=light ? "0" : "1";
  $("#quality").dispatchEvent(new Event("change"));
  showMap(0);
  startStage(false,"none");
  const settled=[];
  const near=(a,b)=>Math.abs(a-b)<1e-5;
  for(let n=1;n<=16;n++) {
    answer(round.sequence[n-1]);
    if(n<11) continue;
    const count=Math.min(light?2:6,n<12?0:n<14?1:n<16?3:6);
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
  showMap(0);
  check(!sky.balls.length && !sky.pending,"終了");
  document.body.dataset.flight=encodeURIComponent([innerWidth,innerHeight,still?"静止":light?"軽量":"標準","鏡球 OK"].join(" "));
}
watchInChrome(exercise,[{name:"Test",world:0,records:records(19)}],
  [[1194,834],[834,1194],[1024,768,true],[390,844,true],[667,375,false,true]]);
