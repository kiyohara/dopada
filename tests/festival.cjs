// node tests/festival.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome} = require("./results.cjs");

function density() {
  // 同じ描画面で層の数を比較。1本の棒は外光・色・芯の3本と持ち手の矩形2つ。
  function measure(count,total,compact=false) {
    const ctx = document.createElement("canvas").getContext("2d");
    let lines=0, faces=0;
    const stroke=ctx.stroke.bind(ctx), fill=ctx.fillRect.bind(ctx);
    ctx.stroke=()=>{ lines++; stroke(); };
    ctx.fillRect=(...args)=>{ faces++; fill(...args); };
    window.drawFestival(ctx,300,150,.3,count,total,compact);
    const rods=lines/3;
    if (ctx.globalAlpha!==1 || !ctx.getTransform().isIdentity) throw Error("描画状態の復元");
    return {rods,flakes:faces-2*rods};
  }
  for (const total of [20,24,28,30,32]) {
    const start=measure(1,total), first=measure(3,total), middle=measure(12,total);
    const before=measure(total-5,total), peak=measure(total-4,total), lite=measure(total-1,total,true);
    for (const k of ["rods","flakes"]) {
      if (start[k]!==0 || !first[k] || first[k]>=middle[k] || peak[k]<=before[k] ||
          !lite[k] || lite[k]>=peak[k]) throw Error("密度 "+k+" / "+total);
    }
  }
}

async function play(ui,stage,reduce) {
  const el=s=>document.querySelector(s);
  const check=(ok,msg)=>{ if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+stage+" "+msg); };
  const canvas=el("#resonance");
  const island=el('#islands [data-stage="'+stage+'"]');
  if(island.getAttribute("aria-pressed")!=="true") island.click();
  ui.click("#start");
  ui.click("#modes button:first-child");
  const hint=el("#recallHint");
  if (stage==="romaji-recall") {
    const r=hint.getBoundingClientRect();
    check(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===hint,"ヒントのタップ領域");
    check(el("#target .current.masked") && !el(".key.active"),"想起前のガイド");
    ui.click("#recallHint");
    check(!el("#target .current.masked") && el("#target .upcoming.masked"),"現在の1打だけ開示");
  }
  const draw=window.drawFestival, counts=[];
  window.drawFestival=(...args)=>{
    counts.push([args[4],args[5]]);
    return draw(...args);
  };
  try {
    await reachPeak();
  } finally { window.drawFestival=draw; }
  check(reduce ? counts.length===0 : counts.some(([n,total])=>n===20 && total===24),"終盤の光と打数の接続");

  async function reachPeak() {
    for (let n=1;n<=20;n++) {
      ui.press(ui.nextKey());
      if ([3,7,12,17].includes(n)) {
        const style=getComputedStyle(el("#levelUp"));
        check(style.animationName===(reduce ? "none" : "levelRush"),"昇格 "+n);
        check(canvas.dataset.pulse==="up","昇格の光 "+n);
      }
    }
    await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  check(ui.text("#lv")==="Lv.20" && ui.text("#combo")==="20COMBO","打数");
  check(canvas.checkVisibility() && getComputedStyle(canvas).pointerEvents==="none","入力の透過");
  for (const name of ["#lv","#combo","#drive","#target","#romajiReading","#message","#keyboard",
    "#recallHint","#finger","#romajiReward","#progress","#location"]) {
    const box=el(name).getBoundingClientRect();
    if(!box.width) continue;
    check(box.top>=-1 && box.bottom<=innerHeight+1 && box.left>=-1 && box.right<=innerWidth+1,name);
  }
  ui.press("z");
  check(canvas.hidden && ui.text("#lv")==="Lv.20" && ui.text("#combo")==="0COMBO","誤打直後");
  for (let n=21;n<=24;n++) ui.press(ui.nextKey());
  check(el("#finish").open && ui.text("#driveSummary").includes("Lv.24MAX"),"即時結果");
  const gallery=el("#romajiGallery");
  check(gallery.children.length===(stage==="romaji-trio"?4:6),"完成絵の数");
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
  for(const [width,height,reduce] of [[1194,834,false],[834,1194,false],[568,320,true],[320,568,true],[844,390,false],[390,844,true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await load(true);
    for (const stage of ["romaji-trio","romaji-recall"]) await run(play,stage,reduce);
    console.log(width+"×"+height,"紙吹雪・発光スティック・想起・完成絵・結果 OK");
  }
});
