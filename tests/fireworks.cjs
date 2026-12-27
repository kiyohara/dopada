// node tests/fireworks.cjs [Chrome実行ファイル]
// 打ち上げ中、開花、落下、消灯の順を、他のモデルを除いた描画バッファで調べる。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const keys=Array.from({length:10},(_,n)=>Math.floor(n/5)+"-"+n%5).concat(
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
  "romaji-kana","romaji-word","romaji-trio","romaji-recall");
const players=[{name:"Test",world:0,records:Object.fromEntries(keys.map(k=>[k,3]))}];

function exercise(gl,reduce) {
  // 旧録画の3体と最大密度の配置を固定。現行4体の交代は sky-tide と lion-flight で検査。
  growthPlan.levels=growthPlan.legacy;
  const sky=window.skyTest;
  const check=(ok,msg)=>{if(!ok) throw Error(msg+" "+round?.count)};
  const shots=skyBursts.launches;
  const fired=()=>Array.from(shots).filter((_,i)=>i%2).filter(n=>n>=0);
  const hit=()=>answer(round.sequence[round.count]);
  $("#quality").value="1";
  $("#quality").dispatchEvent(new Event("change"));
  startStage(false,"always");
  for(let i=0;i<47;i++) hit();
  check(!fired().length,"解放段階より早い発射");
  hit();
  check(fired().length===Number(!reduce),"最初の発射");
  window.dispatchEvent(new KeyboardEvent("keydown",{key:"z",code:"KeyZ"}));
  check(fired().length===Number(!reduce) && $(".mistyped"),"誤打で発射");
  if (gl && !reduce) {
    const scene=sky.hero.root.parent;
    const group=scene.children.find(o=>o.children[0]?.material?.uniforms?.shots);
    const canvas=document.createElement("canvas");
    canvas.width=300;
    canvas.height=210;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    function frame(ms) {
      sky.tick(ms);
      const hide=scene.children.filter(o=>o!==group && o.visible);
      for(const o of hide) o.visible=false;
      sky.render();
      ctx.clearRect(0,0,300,210);
      ctx.drawImage($("#show3d"),0,0,300,210);
      for(const o of hide) o.visible=true;
      const data=ctx.getImageData(0,0,300,210).data;
      let n=0,y=0,l=300,r=0;
      for(let i=0;i<data.length;i+=4) {
        if(data[i+3]<5) continue;
        const x=(i/4)%300;
        l=Math.min(l,x); r=Math.max(r,x);
        y+=Math.floor(i/1200); n++;
      }
      return {n,y:y/n,width:r-l};
    }
    const launch=frame(45), apex=frame(110);
    for(let i=0;i<3;i++) sky.tick(120);
    const bloom=frame(80);
    for(let i=0;i<5;i++) sky.tick(115);
    const rain=frame(55);
    check(launch.y>apex.y && bloom.width>60 && rain.y>bloom.y,"打上げ・大輪・落下");
    for(let i=0;i<4;i++) sky.tick(150);
    check(frame(50).n===0,"入力なしで再発射");
  }
  for(let n=49;n<=71;n++) { hit(); sky.tick(90); }
  check(fired().length===(reduce ? 0 : 6) && (reduce || Math.min(...fired())===66),"連打時の上限");
  check(sky.pending===Number(gl && !reduce),"予約の重複");
  hit();
  check(finish.open && !sky.pending && !fired().length,"終了後の残留");
}
for (const [gl,reduce] of [[true,false],[true,true],[false,false]]) {
  browser(chrome,gl,exercise,players,reduce,{size:"1194,921"});
  console.log(gl ? reduce ? "静止" : "WebGL 2" : "代替","打鍵と花火 OK");
}
