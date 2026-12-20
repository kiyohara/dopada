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
      itemLevel("confetti",stars),itemLevel("sticks",stars),front,false,{intensity,rapid,glow:1,clock:1,horizon:100,x:0,y:0});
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
      {intensity:1,clock:1,glow:1,width:240,x:125,y:64,power:5,color:"#fff",fireworks});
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

// 波紋が終わった後の実描画を計測。前景と背景で同じ棒を重ねていないことも確認する。
function batons() {
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  function frame(count,compact) {
    const rods=[];
    function layer(near) {
      const pen=document.createElement("canvas").getContext("2d");
      pen.canvas.width=800;
      pen.canvas.height=300;
      let length;
      pen.lineTo=(x,y)=>{length=-y;};
      pen.stroke=()=>rods.push({near,length,width:pen.lineWidth,angle:pen.getTransform().b});
      pen.ellipse=()=>{throw Error("波紋が残留");};
      pen.quadraticCurveTo=()=>{throw Error("光線が残留");};
      return pen;
    }
    window.drawFestival(layer(false),1000,720,1,count,24,compact,6,5,layer(true),true,
      {intensity:1,glow:.8,clock:4.8,width:660,fireworks:3});
    check(rods.length===(compact ? 6 : 48)*3,"本数と残光");
    return rods.filter((_,i)=>i%3===1);
  }
  for(const compact of [false,true]) {
    const first=frame(17,compact), next=frame(18,compact);
    first.forEach(({near,length,width,angle},n)=>{
      const i=n>>1, z=.64+i%3*.26, sway=compact ? .45 : 1;
      const before=(near ? 300*1.85 : 720)*z*(.1+.028*Math.cos(i*4.2)+.094*sway);
      check(near===(i%4===1) && length>=before*1.5 && width>(near ? 300*.018 : 720*.009)*z,"棒の長さと太さ");
      check(angle===next[n].angle,"連打時に振りが飛ぶ");
    });
  }
}

function lifetime(ui,compact) {
  const el=s=>document.querySelector(s);
  const front=el("#festivalFront"), back=el("#resonance");
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const light=window.dopadaLight;
  const frames=new Map();
  let now=100, id=0;
  performance.now=()=>now;
  window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
  window.cancelAnimationFrame=n=>frames.delete(n);
  const advance=ms=>{
    now+=ms;
    check(frames.size===1,"描画予約の重複・欠落");
    const fn=frames.values().next().value;
    frames.clear();
    fn(now);
  };
  const ended=()=>check(!frames.size && front.hidden && back.hidden,"停止後の残留");
  const hit=n=>light("hit",{count:n,total:24,key:"F",level:5,od:practiceDrive.at(-1),stars:60});
  document.body.classList.toggle("lightFX",compact);
  el("#quality").value=compact?"0":"1";
  const draw=window.drawFestival;
  let pulse,glow;
  window.drawFestival=(...args)=>{
    pulse=args[3]; glow=args[11].glow;
    draw(...args);
  };
  const limit=compact ? 1900 : 2200;
  hit(16);
  advance(80);
  check(!front.hidden && pulse<1 && glow===1,"打鍵直後");
  advance(1000);
  check(pulse===1 && glow===1,"単打後の持続");
  for(let i=17;i<=22;i++) {
    hit(i);
    check(!front.hidden && !back.hidden,"連打の間の消灯");
    advance(70);
    check(glow===1,"連打中の明滅");
  }
  advance(1450);
  check(pulse===1 && glow>.25,"1.5秒後の光");
  advance(limit-1620);
  check(glow>0 && glow<.1,"余韻の減衰");
  advance(110);
  ended();
  for(const type of ["miss","pause","stop","start","resume"]) {
    hit(17); advance(900);
    light(type);
    ended();
  }
  hit(18); advance(800);
  document.dispatchEvent(new Event("visibilitychange"));
  ended();
  hit(19); advance(800);
  light("finish",{level:5,count:24,stars:60});
  advance(880);
  ended();
}

async function play(ui,stage,reduce,confetti=5) {
  const el=s=>document.querySelector(s);
  const check=(ok,msg)=>{ if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+stage+" "+msg); };
  const canvas=el("#resonance");
  const unit=stage==="romaji-recall"?4:6;
  const peak=unit*10;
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
  check(reduce ? counts.length===0 : counts.some(([n,total,p,b,f])=>n===peak && total===unit*12 && p===confetti && b===5 && f===3),"終盤の光と打数の接続");

  async function reachPeak() {
    let width=0;
    for (let n=1;n<=peak;n++) {
      ui.press(ui.nextKey());
      if ([1,2,4,5,6,7,8].includes(n/unit)) {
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
  check(ui.text("#lv")==="Lv.8MAX" && ui.text("#combo")===peak+"COMBO","打数");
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
  for (let n=peak+1;n<=unit*12;n++) ui.press(ui.nextKey());
  check(el("#finish").open && ui.text("#driveSummary").includes("ODLv.8MAX"),"即時結果");
  if(stage==="romaji-zenith" && confetti===5) ui.growth(54);
  check(innerWidth===widthAtStart && el("#again").getBoundingClientRect().right<=widthAtStart+1,"結果のタップ位置");
  const gallery=el("#romajiGallery");
  check(gallery.children.length===12,"完成絵の数");
  await Promise.all([...gallery.querySelectorAll("img")].map(img=>img.decode()));
  const dlg=el("#finish");
  check(dlg.scrollWidth<=dlg.clientWidth+1 && dlg.scrollHeight<=dlg.clientHeight+1,
    "結果の見切れ "+(dlg.scrollHeight-dlg.clientHeight));
  ui.click("#return");
  check(canvas.hidden && document.querySelectorAll("#resonance").length===1,"地図に光が残った");
}

checkInChrome(async ({send,run,load,seeds})=>{
  await run(density);
  await run(batons);
  const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
    "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word");
  seeds[0].records=Object.fromEntries(ids.map(id=>[id,3]));
  // 紙吹雪とサイリウムのレベルが異なる記録でも引数の順を検査する。
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  seeds[0].records["romaji-trio"]=seeds[0].records["romaji-recall"]=3;
  await load(true);
  await run(play,"romaji-recall",false,6);
  for(const compact of [false,true]) {
    await load(true);
    await run(ui=>{
      ui.click('[data-stage="0-0"]');
      ui.click("#start");
      ui.click("#modes button");
    });
    await run(lifetime,compact);
  }
  console.log("単打・連打・長さと太さ・減衰・軽量・停止 OK");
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
