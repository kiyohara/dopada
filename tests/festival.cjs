// node tests/festival.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome} = require("./results.cjs");

function density() {
  // 1本は外光・色・芯の3本と持ち手の矩形2つ。前後の合計と振れ幅を調べる。
  function measure(count,total,compact=false,stars=60,rapid=1) {
    let lines=0, faces=0, swing=0;
    const steps=total===200 ? [0,8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144] : [0,2,4,7,9,12,14,16];
    const intensity=(steps.filter(n=>n<=count).length-1)/(steps.length-1);
    function layer() {
      const ctx=document.createElement("canvas").getContext("2d");
      ctx.stroke=()=>{ lines++; swing=Math.max(swing,Math.abs(ctx.getTransform().b)); };
      ctx.fillRect=()=>{ faces++; };
      return ctx;
    }
    const back=layer(), front=layer();
    window.drawFestival(back,300,150,.3,count,total,compact,
      itemLevel("confetti",stars),itemLevel("sticks",stars),front,false,{intensity,rapid,clock:1,horizon:100,x:0,y:0});
    const rods=(lines-(intensity ? 2 : 0))/3;
    for(const ctx of [back,front]) {
      if (ctx.globalAlpha!==1 || !ctx.getTransform().isIdentity) throw Error("描画状態の復元");
    }
    return {rods,flakes:faces-2*rods,swing};
  }
  for(const total of [24,200]) {
    const levels=total===24 ? [2,4,7,9,12,14,16] : [8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144];
    let prev=measure(0,total);
    for(let n=1;n<=total;n++) {
      const now=measure(n,total);
      if(levels.includes(n) ? now.flakes<=prev.flakes || now.rods<prev.rods :
        now.flakes!==prev.flakes || now.rods!==prev.rods) throw Error("段内の密度 "+n+"/"+total);
      prev=now;
    }
  }
  let last;
  for(let stars=0;stars<=60;stars++) {
    const {rods,flakes,swing}=measure(20,24,false,stars);
    const expected=(limits,values)=>values[limits.filter(n=>stars>=n).length];
    if (rods!==expected([13,27,39,51],[4,8,16,30,48]) ||
        flakes!==expected([10,21,33,45,57],[32,64,112,176,256,384]) ||
        (last && (rods>last.rods ? swing<=last.swing : swing!==last.swing))) throw Error("上限 ★"+stars);
    last={rods,swing};
  }
  if (measure(22,24,false,60,0).flakes>=measure(22,24).flakes ||
      measure(22,24,true).flakes>42) throw Error("連打の増量・軽量の上限");
  // 棒と紙片を数えた後、前景の波紋・光線と花火の残光だけを独立に照合。
  function traces(fireworks,compact) {
    const back=document.createElement("canvas").getContext("2d");
    const front=document.createElement("canvas").getContext("2d");
    let arcs=0,sparks=0,rays=0;
    front.ellipse=()=>arcs++;
    front.fillRect=()=>sparks++;
    front.quadraticCurveTo=()=>rays++;
    window.drawFestival(back,300,150,.3,22,24,compact,0,0,front,false,
      {intensity:1,width:240,x:125,y:64,power:5,color:"#fff",fireworks});
    return [arcs,sparks,rays].join("/");
  }
  for (const n of [0,1,2,3]) {
    if (traces(n,false)!=="1/"+(n*8)+"/2" || traces(n,true)!=="1/0/0") throw Error("前景の余韻 "+n);
  }
  for (const total of [20,24,28,30,32]) {
    const start=measure(1,total), first=measure(2,total), middle=measure(12,total);
    const before=measure(15,total), peak=measure(16,total), lite=measure(total-1,total,true);
    for (const k of ["rods","flakes"]) {
      if (measure(total-1,total)[k]!==peak[k] || start[k]!==0 || !first[k] || first[k]>=middle[k] || peak[k]<=before[k] ||
          !lite[k] || lite[k]>=peak[k]) throw Error("密度 "+k+" / "+total);
    }
  }
}

async function play(ui,stage,reduce,confetti=5) {
  const el=s=>document.querySelector(s);
  const check=(ok,msg)=>{ if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+stage+" "+msg); };
  const canvas=el("#resonance");
  const widthAtStart=innerWidth;
  const island=el('#islands [data-stage="'+stage+'"]');
  if(island.getAttribute("aria-pressed")!=="true") island.click();
  ui.click("#start");
  ui.click("#modes button:first-child");
  const hint=el("#recallHint");
  if (stage!=="romaji-trio") {
    const r=hint.getBoundingClientRect();
    check(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===hint,"ヒントのタップ領域");
    check(el("#target .current.masked") && !el(".key.active"),"想起前のガイド");
    ui.click("#recallHint");
    check(!el("#target .current.masked") && el("#target .upcoming.masked"),"現在の1打だけ開示");
  }
  const draw=window.drawFestival, counts=[];
  window.drawFestival=(...args)=>{
    counts.push([args[4],args[5],args[7],args[8],args[11].fireworks]);
    return draw(...args);
  };
  try {
    await reachPeak();
  } finally { window.drawFestival=draw; }
  check(reduce ? counts.length===0 : counts.some(([n,total,p,b,f])=>n===20 && total===24 && p===confetti && b===5 && f===3),"終盤の光と打数の接続");

  async function reachPeak() {
    let width=0;
    for (let n=1;n<=20;n++) {
      ui.press(ui.nextKey());
      if ([2,4,7,9,12,14,16].includes(n)) {
        const style=getComputedStyle(el("#levelUp"));
        check(style.animationName===(reduce ? "none" : "levelRush"),"昇格 "+n);
        check(canvas.dataset.pulse==="up","昇格の光 "+n);
        const up=el("#levelUp");
        if (!reduce) {
          const rush=up.getAnimations().find(a=>a.animationName==="levelRush");
          rush.pause();
          rush.currentTime=0;
          check(up.getBoundingClientRect().right<=0,"左端から進入");
          rush.currentTime=360;
          const r=up.getBoundingClientRect();
          check(r.width>width && r.top>=el("#keyboard").getBoundingClientRect().top-1 &&
            r.bottom<=el('.key[data-key="Q"]').getBoundingClientRect().top,"昇格の位置と拡大 "+n);
          width=r.width;
          rush.finish();
          check(up.getBoundingClientRect().left>=widthAtStart,"右端へ退場");
          check(document.documentElement.scrollWidth<=widthAtStart+1,"昇格の横溢れ");
        } else check(+style.opacity===1,"低減時の静止文字");
      }
    }
    await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  check(ui.text("#lv")==="Lv.8MAX" && ui.text("#combo")==="20COMBO","打数");
  const combo=el("#combo").getBoundingClientRect();
  const progress=el("#progress").getBoundingClientRect();
  check(el("#progress").nextElementSibling===el("#combo") && combo.top>=progress.bottom-1 &&
    combo.left>innerWidth/2 && combo.right<=innerWidth,"コンボの位置");
  check(canvas.checkVisibility() && getComputedStyle(canvas).pointerEvents==="none","入力の透過");
  for (const name of ["#lv","#combo","#drive","#target","#romajiReading","#message","#keyboard",
    "#recallHint","#finger","#romajiReward","#progress","#location"]) {
    const box=el(name).getBoundingClientRect();
    if(!box.width) continue;
    check(box.top>=-1 && box.bottom<=innerHeight+1 && box.left>=-1 && box.right<=innerWidth+1,name);
  }
  ui.press("z");
  check(canvas.hidden && !el("#levelUp.hit") && ui.text("#lv")==="Lv.8MAX" && ui.text("#combo")==="0COMBO","誤打直後");
  for (let n=21;n<=24;n++) ui.press(ui.nextKey());
  check(el("#finish").open && ui.text("#driveSummary").includes("ODLv.8MAX"),"即時結果");
  if(stage==="romaji-zenith" && confetti===5) ui.growth(54);
  check(innerWidth===widthAtStart && el("#again").getBoundingClientRect().right<=widthAtStart+1,"結果のタップ位置");
  const gallery=el("#romajiGallery");
  check(gallery.children.length===(stage==="romaji-recall"?6:4),"完成絵の数");
  await Promise.all([...gallery.querySelectorAll("img")].map(img=>img.decode()));
  const dlg=el("#finish");
  check(dlg.scrollWidth<=dlg.clientWidth+1 && dlg.scrollHeight<=dlg.clientHeight+1,
    "結果の見切れ "+(dlg.scrollHeight-dlg.clientHeight));
  ui.click("#return");
  check(canvas.hidden && document.querySelectorAll("#resonance").length===1,"地図に光が残った");
}

checkInChrome(async ({send,run,load,seeds})=>{
  await run(density);
  const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
    "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word");
  seeds[0].records=Object.fromEntries(ids.map(id=>[id,3]));
  // 紙吹雪とサイリウムのレベルが異なる記録でも引数の順を検査する。
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  seeds[0].records["romaji-trio"]=seeds[0].records["romaji-recall"]=3;
  await load(true);
  await run(play,"romaji-recall",false,6);
  delete seeds[0].records["romaji-trio"];
  delete seeds[0].records["romaji-recall"];
  for(const [width,height,reduce] of [[1194,834,false],[834,1194,false],[568,320,true],[320,568,true],[844,390,false],[390,844,true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await load(true);
    for (const stage of ["romaji-trio","romaji-recall","romaji-zenith"]) await run(play,stage,reduce);
    console.log(width+"×"+height,"紙吹雪・発光スティック・想起・完成絵・結果 OK");
  }
});
