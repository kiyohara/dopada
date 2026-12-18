// node tests/routes.cjs [Chrome実行ファイル]
// ボス戦の強度だけ通算にした場合も、登場する仲間は幕内の打数で切り替わる。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const islands=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat("extra-lower");
const profiles=[1,3].map((stars,index)=>({
  name:"Flight"+index,world:0,records:Object.fromEntries(islands.map(key=>[key,stars]))
}));

function exercise() {
  const sky=window.skyTest;
  window.skyHits=()=>round.count;
  const check=(ok,label)=>{if(!ok) throw Error(round.count+"打 "+label);};
  const start=player=>{
    switchPlayer(player);
    $("#bossGate").click();
    $("#bossModes button[data-mode=none]").click();
  };
  function playTo(n) {
    while(round.count<n) answer(round.sequence[round.count]);
    sky.tick(50);
  }
  start(0);
  playTo(12);
  // 仲間の交代がない場合に20打・33打で飛龍が出発点へ瞬間移動しない。
  for(const n of [20,33]) {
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
  for(const offset of [0,40]) {
    for(const [n,who] of [[7,"manta"],[12,"crown"],[17,"whale"],[20,"crown"],[27,"whale"],[33,"crown"]]) {
      playTo(offset+n);
      check(sky.cast===who,who+" への交代 "+sky.cast);
      if(who==="whale") continue;
      const node=sky.hero.body || sky.hero.root;
      const from=node.position.clone();
      check(offset ? from.x>0 : from.x<0,"進入側");
      for(let i=0;i<20;i++) {
        const previous=node.position.clone();
        const direction=new THREE.Vector3(0,0,1).applyQuaternion(node.quaternion);
        sky.tick(50);
        check(direction.dot(node.position.clone().sub(previous))>0,who+" 逆走");
      }
      check(sky.pending===1,"予約の重複");
    }
  }
  $("#back").click();
  $("#bossLeave").click();
  check(!sky.pending && !sky.cast,"地図への残留");
}
browser(chrome,true,exercise,profiles);
console.log("通算強度・幕内の交代・旋回の連続性 OK");
