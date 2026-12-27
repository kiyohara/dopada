// node tests/skyline.cjs [Chrome実行ファイル]
// 3D背景と前景の光が重なる練習画面を、合成後の画素と実際の入力経路で確認する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
  "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");

async function measure(ui,dark,bright) {
  const ctx=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
  ctx.canvas.width=innerWidth;
  ctx.canvas.height=innerHeight;
  // 背景だけを黒と白に振り、翼や炎の位置によらず同じ場所で比較する。
  const regions=['.key[data-key="S"]','.key[data-key="L"]',"#romajiReading .current","#target .current"];
  async function sample(png) {
    const image=new Image();
    image.src="data:image/png;base64,"+png;
    await image.decode();
    if(image.width!==innerWidth || image.height!==innerHeight) throw Error("計測画像の倍率");
    ctx.drawImage(image,0,0);
    return regions.map(selector=>{
      const {x,y,width:w,height:h}=document.querySelector(selector).getBoundingClientRect();
      return ctx.getImageData(x+w*.12,y+h*.12,w*.76,h*.76).data;
    });
  }
  const low=await sample(dark), high=await sample(bright);
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  // 通常のキーの中央部。縁や刻印など一部だけが透ける場合は除外する。
  const transmission=[0,1].map(n=>{
    const delta=[];
    for(let i=0;i<low[n].length;i+=4) delta.push(high[n][i+1]-low[n][i+1]);
    return median(delta);
  });
  // 最も明るい背景でも、かな・現在の英字の内側に明暗両方が十分残ること。
  const contrast=high.slice(2).map(data=>{
    const light=[];
    for(let i=0;i<data.length;i+=4) light.push(.213*data[i]+.715*data[i+1]+.072*data[i+2]);
    light.sort((a,b)=>a-b);
    return Math.round(light[Math.floor(light.length*.95)]-light[Math.floor(light.length*.05)]);
  });
  return {transmission,contrast};
}

function begin(ui,id,mode) {
  const q=document.querySelector("#quality");
  q.value="1";
  q.dispatchEvent(new Event("change"));
  const selector='#islands [data-stage="'+id+'"]';
  if(document.querySelector(selector).ariaPressed!=="true") ui.click(selector);
  ui.click("#start");
  ui.click("#modes button:nth-child("+mode+")");
}

function pulse(ui) {
  // 端末負荷にかかわらず打鍵から同じ時刻の光を測る。各寸法でページは読み直す。
  let now=performance.now(), ticket=0;
  const pending=new Map();
  performance.now=()=>now;
  window.requestAnimationFrame=fn=>{pending.set(++ticket,fn);return ticket;};
  window.cancelAnimationFrame=id=>pending.delete(id);
  function advance(ms) {
    now+=ms;
    for(const id of [...pending.keys()]) {
      const fn=pending.get(id);
      pending.delete(id);
      if(fn) fn(now);
    }
  }
  const el=s=>document.querySelector(s);
  const check=(ok,why)=>{if(!ok)throw Error(why+" "+ui.text("#count")+"打目");};
  const unit=round.sequence.length/12;
  for (const count of [3,5,6,8,10].map(q=>q*unit)) {
    while(+ui.text("#count")<count) {
      const before=+ui.text("#count");
      ui.press(ui.nextKey());
      check(+ui.text("#count")===before+1,"打鍵が停止");
    }
    check(document.body.matches(".playing.swoop") && el("#show3d").checkVisibility(),"仲間の表示");
    check(ui.text("#target .current")==="?" && !el(".key.active,.key.base") &&
      !el("#recallHint").checkVisibility(),"想起の答えの先出し");
    check(document.body.matches(".manta3d") === (count>=6*unit && count<8*unit) && !el("#mantaSky").checkVisibility(),"マンタの交代と二重表示");
    const front=el("#festivalFront");
    advance(80);
    const r=front.getBoundingClientRect();
    check(front.checkVisibility() && r.left<=1 && r.right>=innerWidth-1 &&
      front.width<=780 && getComputedStyle(front).pointerEvents==="none","前景の範囲と透過");
    const pixels=front.getContext("2d").getImageData(0,0,front.width,front.height).data;
    check(pixels.some((v,i)=>i%4===3 && v>0),"前景の発光");
    if(count===6*unit) {
      advance(1450);
      const pen=front.getContext("2d");
      const visible=()=>pen.getImageData(0,0,front.width,front.height).data.some((v,i)=>i%4===3 && v>0);
      check(!front.hidden && visible(),"波紋が消えた後のサイリウム");
      advance(800);
      check(front.hidden && !visible(),"前景光の残留");
    }
    ui.press("z");
    check(front.hidden && +ui.text("#count")===count && el(".mistyped")?.dataset.key==="Z" &&
      el("#target .current.masked"),"誤打の表示と光の消去");
  }
  for(let n=10*unit+1;n<=12*unit;n++)ui.press(ui.nextKey());
  check(el("#finish:modal") && !document.body.matches(".swoop") && el("#show3d").hidden &&
    +ui.text("#count")===12*unit,"終端の表示");
}

checkInChrome(async({load,seeds,send,run,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:2,records:Object.fromEntries(ids.map(id=>[id,3]))});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(1194,834);
  await load(true);
  await run(begin,"romaji-trio",3);
  await run(ui=>{
    for(let i=0;i<20;i++) ui.press(ui.nextKey());
    if(ui.text("#target .current")!=="n") throw Error("もなかの3打目");
  });
  await delay(1000);
  const capture=async invert=>{
    await run((ui,invert)=>{
      const bg=document.querySelector("#show3d");
      bg.style.backgroundColor="black";
      bg.style.filter="brightness(0) invert("+invert+")";
    },invert);
    return (await send("Page.captureScreenshot",{format:"png"})).data;
  };
  const {transmission,contrast}=await run(measure,await capture(0),await capture(1));
  console.log("鍵盤の背景差",transmission,"かなと英字の明暗差",contrast);
  assert.ok(transmission.every(v=>v>30 && v<230),"背景を通すガラス鍵盤");
  assert.ok(contrast.every(v=>v>90),"明るい背景でのお題");
  for(const lesson of ["romaji-recall","romaji-zenith"]) for(const [w,h] of [[1194,834],[834,1194],[390,844]]) {
    await size(w,h);
    await load(true);
    await run(begin,lesson,3);
    await run(pulse);
    console.log(lesson,w+"×"+h,"想起・接近・前景・誤打・完走 OK");
  }
},true);
