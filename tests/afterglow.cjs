// node tests/afterglow.cjs [Chrome実行ファイル]
// 同じ鍵盤の後ろに黒と白を交互に置き、モデルの色やGPUによらず実際の透過を測る。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

async function exercise(ui) {
  const el=s=>document.querySelector(s);
  const check=(ok,msg)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+msg);};
  const island='#islands [data-stage="romaji-recall"]';
  if(el(island).getAttribute("aria-pressed")!=="true") ui.click(island);
  ui.click("#start");
  ui.click("#modes button:first-child");
  const title=el(".status > :first-child").getBoundingClientRect();
  for(const selector of ["#mode","#back","#romajiReading","#progress","#combo"]) {
    const b=el(selector).getBoundingClientRect();
    check(title.left>=0 && title.top>=0 && (title.right<=b.left || title.left>=b.right ||
      title.bottom<=b.top || title.top>=b.bottom),"島名と "+selector);
  }
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const draw=window.drawFestival;
  let hit;
  window.drawFestival=(...args)=>{hit={...args[11]};draw(...args);};
  try {
    for(let n=1;n<=44;n++) {
      const key=ui.nextKey();
      ui.press(key);
      if (![24,32,40,44].includes(n)) continue;
      const waves=el("#target").getAnimations({subtree:true}).map(a=>a.animationName);
      check(waves.includes("keyWave") && waves.includes("answerHalo"),"連打時の波紋 "+n);
      await frame();
      check(!el(".key.active,.key.base") && ui.text("#target .current")==="?","想起 "+n);
      const cap=el('.key[data-key="'+key.toUpperCase()+'"]');
      const board=el("#keyboard").getBoundingClientRect(), front=el("#festivalFront");
      const x=board.left+board.width*(parseFloat(cap.style.left)+parseFloat(cap.style.width)/2)/100;
      const y=(parseFloat(cap.style.top)+parseFloat(cap.style.height)/2)/100;
      check(Math.abs(hit.x/front.width*innerWidth-x)<1 && Math.abs(hit.y/front.height-y)<.001,
        "直前の正解位置 "+n);
      check(hit.fireworks===(n>=32 ? 2 : 0),"花火の段階 "+n);
    }
    for(const stars of [0,11,12,35,36,47,48,57,78,79]) {
      window.dopadaLight("hit",{stars,drive:22,total:24,level:5,key:"F"});
      await frame();
      check(hit.fireworks===[12,36,79].filter(n=>n<=stars).length,"未解放の残光 ★"+stars);
    }
  } finally {window.drawFestival=draw;}
  // この検査はWebGLなし。接近中のCSSだけを再現して同じ条件で合成を比べる。
  document.body.classList.add("swoop");
  el("#show3d").hidden=false;
  const r=el("#recallHint").getBoundingClientRect();
  check(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el("#recallHint"),"ヒント操作");
  ui.press("z");
  check(el("#festivalFront").hidden && el(".mistyped")?.dataset.key==="Z" &&
    ui.text("#target .current")===ui.nextKey() && ui.text("#target .upcoming")==="?" &&
    el(".key.active")?.dataset.key===ui.nextKey().toUpperCase(),"誤打で現在の1字だけ案内");
  check(getComputedStyle(el(".mistyped"),"::after").zIndex==="-1","誤打の刻印");
  for(const s of ["#romajiReading","#message","#progress","#combo"]) {
    check(getComputedStyle(el(s)).backgroundColor!=="rgba(0, 0, 0, 0)","下地 "+s);
  }
  return el('.key[data-key="P"]').getBoundingClientRect().toJSON();
}

async function luminance(ui,data) {
  const image=new Image();
  image.src="data:image/png;base64,"+data;
  await image.decode();
  const c=document.createElement("canvas").getContext("2d");
  c.drawImage(image,0,0);
  const pixels=c.getImageData(0,0,image.width,image.height).data;
  return pixels.reduce((sum,v,i)=>sum+(i%4===3?0:v),0)/(pixels.length*.75);
}

checkInChrome(async ({send,run,load,seeds,delay})=>{
  const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
    "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
    "romaji-kana","romaji-word","romaji-trio","romaji-recall");
  seeds[0].growth={v:1,floor:{}};
  seeds[0].records=Object.fromEntries(ids.map(id=>[id,3]));
  for(const [width,height] of [[1194,834],[834,1194],[760,500],[568,320],[390,844]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1});
    await load(true);
    const r=await run(exercise);
    await delay(800);
    const clip={x:r.x+r.width*.1,y:r.y+r.height*.1,width:r.width*.78,height:r.height*.78,scale:1};
    async function contrast(swoop) {
      const samples=[];
      for(const color of ["black","white"]) {
        await run((ui,on,c)=>{
          document.body.classList.toggle("swoop",on);
          document.querySelector("#show3d").style.background=c;
        },swoop,color);
        const {data}=await send("Page.captureScreenshot",{clip});
        samples.push(await run(luminance,data));
      }
      return Math.round(samples[1]-samples[0]);
    }
    const glass=await contrast(true), normal=await contrast(false);
    assert.ok(glass>50 && glass<200 && Math.abs(normal)<4,"透過の差 "+glass+" / "+normal);
    console.log(width+"×"+height,"鍵盤内の明度差",glass,"通常",normal,"波紋・想起・花火 OK");
  }
});
