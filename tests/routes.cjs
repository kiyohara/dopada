// node tests/routes.cjs [Chrome実行ファイル]
// 旧境界での連続性と解放済みの仲間の交代を実際の軌道で確認する。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const islands=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat("extra-lower","extra-lower-all");
const profiles=[1,3].map((stars,index)=>({
  name:"Flight"+index,world:0,records:Object.fromEntries(islands.map(key=>[key,stars]))
}));

function exercise() {
  const sky=window.skyTest;
  const check=(ok,label)=>{if(!ok) throw Error(round.count+"打 "+label);};
  const start=player=>{
    switchPlayer(player);
    $("#bossGate").click();
    $("#bossModes button[data-mode=none]").click();
    if($("#restartPrompt").open) $("#replaceAttempt").click();
  };
  function playTo(n) {
    while(round.count<n) answer(round.sequence[round.count]);
    sky.tick(50);
  }
  start(0);
  playTo(16);
  // 仲間の交代がない場合に20打・33打で飛龍が出発点へ瞬間移動しない。
  for(const n of [20,33,40,41,80,81,120,121,160,161]) {
    playTo(n-1);
    for(let j=0;j<8;j++) sky.tick(50);
    const root=sky.hero.root;
    const old=root.position.clone();
    playTo(n);
    check(sky.cast==="dragon" && root.position.distanceTo(old)<2,"飛行の連続性");
  }
  $("#back").click();
  $("#bossLeave").click();
  start(1);
  for(const [n,who] of [[8,"crown"],[72,"whale"],[136,"manta"]]) {
    playTo(n-1);
    const previous=sky.cast, old=sky.hero?.body || sky.hero?.root;
    const before=old?.position.clone();
    answer(round.sequence[n-1]);
    check(sky.target===who,"交代の遅れ");
    let side=0;
    if (previous) {
      check(sky.exit===previous && sky.cast===previous && before.distanceTo(old.position)<1e-6,"退場前の飛躍");
      for(let i=0;i<5;i++) {
        const from=old.position.clone();
        const nose=new THREE.Vector3(0,0,1).applyQuaternion(old.quaternion);
        sky.tick(42);
        check(sky.cast===previous && nose.dot(old.position.clone().sub(from))>0,"後ろ向きの退場");
      }
      side=old.position.clone().project(sky.camera).x;
      check(Math.abs(side)>1,"退場位置 "+side);
      sky.tick(34);
    }
    check(sky.cast===who && !sky.exit,who+" への交代 "+sky.cast);
    const node=sky.hero.body || sky.hero.root;
    const startX=node.position.clone().project(sky.camera).x;
    check(Math.abs(startX)>1 && (!previous || side*startX<0),"進入側 "+[side,startX]);
    for(let i=0;i<20;i++) {
      const previous=node.position.clone();
      const direction=new THREE.Vector3(0,0,1).applyQuaternion(node.quaternion);
      sky.tick(50);
      check(direction.dot(node.position.clone().sub(previous))>0,who+" 逆走");
    }
    check(sky.pending===1,"予約の重複");
  }
  $("#back").click();
  $("#bossLeave").click();
  start(1);
  playTo(8);
  sky.enter();
  // 描画が追いつく前に複数の交代を通過。古い予約を順繰りに再生しない。
  playTo(72);
  playTo(136);
  check(sky.exit==="crown" && sky.target==="manta" && sky.pending===1,"高速交代");
  sky.tick(150);
  check(sky.cast==="manta" && !sky.exit,"退場時間の引き延ばし");
  sky.enter();
  playTo(199);
  check(sky.cast==="manta" && !sky.exit,"MAXのまま交代しない");
  $("#back").click();
  $("#bossLeave").click();
  sky.tick(500);
  check(!sky.pending && !sky.cast && !sky.exit && !sky.target,"地図への残留");

  // 同じリプレイで直前の描画が間引かれても、交代打から同じ時刻の位置を再現する。
  function replayPositions(stride) {
    start(1);
    round.playback={events:[],index:0};
    const zero=sky.clock;
    round.since=zero;
    round.time=0;
    for(let i=1;i<=71;i++) {
      answer(round.sequence[i-1],undefined,zero+50*i);
      if(i%stride===0) sky.tick(stride*50);
    }
    const body=sky.hero.root;
    answer(round.sequence[71],undefined,zero+3600);
    sky.tick(zero+3700-sky.clock);
    check(sky.exit==="crown","再生の退場");
    const exit=body.position.clone();
    sky.tick(300);
    check(sky.cast==="whale","再生の進入");
    const entry=sky.hero.root.position.clone();
    round.playback=null;
    $("#back").click();
    $("#bossLeave").click();
    return [exit,entry];
  }
  const regular=replayPositions(1), skipped=replayPositions(5);
  check(regular.every((point,i)=>point.distanceTo(skipped[i])<1e-6),"再生時刻のずれ");
}
browser(chrome,true,exercise,profiles);
console.log("通算強度・仲間の交代・旋回の連続性 OK");
