// node tests/ascent-motion.cjs [Chrome実行ファイル]
// ゲームや素材の変更を待たず、仮の地図と制御可能な描画時計だけで検査する。
"use strict";
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const {pathToFileURL}=require("node:url");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const fixture=`<!doctype html><meta charset="utf-8">
<style>
body {margin:0}
#map {position:absolute;left:6%;top:10%;width:84%;height:65%;border:4px solid navy;
      overflow:auto;scroll-behavior:smooth}
.travel #map {height:76%}
#journey {position:relative;height:400%;margin-top:25px}
.island {position:absolute;width:80px;height:54px;transform:translate(-50%,-50%)}
#skipTrip {position:fixed;bottom:0;right:0}
</style>
<script defer src="ascent.js"></script>
<header><button>地図</button></header>
<main id="world"><div id="map"><div id="journey">
<div class="ascentSky"></div><svg id="roads"></svg>
<div id="islands">
<button class="island" data-stage="1-0" style="left:26%;top:24%">B</button>
<button class="island" data-stage="0-4" style="left:69%;top:78%">A</button>
<button class="island" data-stage="1-2" style="left:73%;top:24%">C</button>
<button class="island" data-stage="1-3" style="left:68%;top:26%">D</button>
<button class="island" data-stage="1-4" style="left:44%;top:4%">E</button>
</div></div></div></main>
<button id="skipTrip" hidden>スキップ</button>`;

function exercise(reduce) {
  const el=s=>document.querySelector(s);
  const map=el("#map"), world=el("#world"), skip=el("#skipTrip"), header=el("header");
  const dest=key=>el('[data-stage="'+key+'"]');
  const A="0-4", B="1-0", C="1-2", D="1-3", E="1-4";
  const check=(ok,message)=>{ if (!ok) throw Error(message); };
  check(matchMedia("(prefers-reduced-motion: reduce)").matches===reduce,"視差の設定");
  let now=1000,id=0,calls=0,arrivals=0;
  const frames=new Map();
  window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
  window.cancelAnimationFrame=key=>frames.delete(key);
  function step(ms=20) {
    now+=ms;
    const list=[...frames.values()];
    frames.clear();
    check(list.length<=1,"描画ループの重複");
    for (const callback of list) callback(now);
  }
  // ゲーム側のキーボード処理がスキップボタンに送るクリックを再現する。
  window.addEventListener("keydown",event=>{
    if (skip.hidden) return;
    event.preventDefault();
    if (!event.repeat && ["Escape","Enter"," "].includes(event.key)) skip.click();
  });
  const center=node=>{
    const r=node.getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  };
  function aligned(key) {
    const y=center(dest(key))[1]-center(map)[1];
    return Math.abs(y)<2 || (map.scrollTop===0 && y<0) ||
      (map.scrollTop>=map.scrollHeight-map.clientHeight-1 && y>0);
  }
  function go(from,to) {
    calls++;
    check(flyAscent(from,to,()=>{
      arrivals++;
      check(arrivals===calls && !frames.size,"終了回数・予約");
      check(!world.inert && !header.inert && !document.body.classList.contains("travel"),"操作の復帰");
      check(skip.hidden && !el(".ascentBeacon") && !map.style.overflow,"演出の後始末");
      check(document.activeElement===dest(to) && aligned(to),"到着とフォーカス "+to);
    }),"移動受付");
    check(world.inert && header.inert && !skip.hidden && document.activeElement===skip,"移動中の操作制限");
    check(aligned(reduce ? to : from),"初期位置");
    check(!flyAscent(to,from,()=>{throw Error("二重発火");}) && !centerAscent(from),"重複受付");
    step(0);
  }
  function complete() {
    for (let i=0;i<100 && frames.size;i++) step();
    check(calls===arrivals && !frames.size,"完了しない");
  }

  check(centerAscent(A) && aligned(A) && !centerAscent("missing"),"即時配置");
  go(A,B);
  const source=map.scrollTop, samples=[];
  let reads=0;
  const rect=Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect=function(){reads++;return rect.call(this);};
  for (let i=0;i<(reduce ? 10 : 70);i++) {
    step();
    samples.push(map.scrollTop);
  }
  Element.prototype.getBoundingClientRect=rect;
  check(reads===0,"移動中の座標再測定");
  if (reduce) {
    check(samples.every(n=>n===source),"視差低減時の移動");
  } else {
    const speed=samples.map((n,i)=>(samples[i-1]??source)-n);
    check(speed.every(n=>n>=0) && Math.max(...speed)<map.clientHeight*.1,"上昇中の逆走・飛び");
    check(speed[0]===0 && speed[34]>speed[13] && speed[34]>speed[60] && speed.at(-1)===0,"加減速");
    check(aligned(B) && arrivals===0,"到着地点の静止");
  }
  complete();
  map.scrollTo({top:37,behavior:"instant"});
  step(2000);
  check(map.scrollTop===37,"終了後の巻き戻り");

  go(B,C);
  if (!reduce) {
    const light=el(".ascentBeacon").lastElementChild;
    const [x,y]=center(dest(B));
    step(530);
    const [lx,ly]=center(light);
    check(lx>x+15 && lx<center(dest(C))[0] && ly<y-10,"横移動の弧");
  }
  complete();
  go(C,D);
  if (!reduce) {
    step(445);
    const tail=el(".ascentBeacon").children[1].getBoundingClientRect();
    const [x,y]=center(dest(C)), [u,v]=center(dest(D));
    check(tail.width<=Math.hypot(u-x,v-y)+10,"短距離の光の尾");
  }
  complete();
  go(D,A);
  const top=map.scrollTop;
  step(reduce ? 50 : 620);
  if (!reduce) check(map.scrollTop>top && !aligned(A),"下降");
  Object.defineProperty(document,"hidden",{configurable:true,value:true});
  document.dispatchEvent(new Event("visibilitychange"));
  check(!frames.size,"背景での描画");
  step(60000);
  delete document.hidden;
  document.dispatchEvent(new Event("visibilitychange"));
  step();
  check(!skip.hidden,"背景時間を加算");
  map.style.width="62%";
  map.style.height="54%";
  el("#journey").style.height="520%";
  dest(A).style.top="66%";
  window.dispatchEvent(new Event("resize"));
  step();
  complete();
  go(A,E);
  complete();

  for (const key of ["Escape","Enter"," "]) {
    go(A,B);
    skip.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,repeat:true}));
    check(!skip.hidden,"リピートでスキップ");
    skip.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true}));
    skip.click();
    complete();
  }
  go(A,B);
  let taps=0;
  dest(B).onclick=()=>taps++;
  const tap=node=>node.dispatchEvent(new MouseEvent("click",{detail:1,bubbles:true,cancelable:true,clientX:80,clientY:95}));
  tap(skip);
  tap(dest(B));
  check(!taps,"二度目のタップが貫通");
  dest(B).click();
  check(taps===1,"キーボード操作を妨げる");
  complete();
  let immediate=0;
  flyAscent("missing",A,()=>immediate++);
  flyAscent(A,A,()=>immediate++);
  check(immediate===2 && aligned(A) && !frames.size && skip.hidden,"移動不要時の復帰");
  header.inert=true;
  map.style.setProperty("overflow-y","scroll","important");
  flyAscent(A,C,()=>immediate++);
  skip.click();
  check(header.inert && !world.inert && map.style.overflowY==="scroll" &&
    map.style.getPropertyPriority("overflow-y")==="important" && immediate===3,"既存状態の保護");
}

const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-ascent-"));
try {
  fs.copyFileSync(path.resolve(__dirname,"../public/js/ascent.js"),path.join(dir,"ascent.js"));
  const index=path.join(dir,"index.html");
  for (const [size,reduce] of [["1194,834",false],["834,1194",false],["834,1194",true]]) {
    const script='<script>window.addEventListener("load",()=>{try{('+exercise.toString()+')('+reduce+
      ');document.title="PASS"}catch(e){document.title="FAIL "+e.message}})</script>';
    fs.writeFileSync(index,fixture+script);
    const html=execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
      "--user-data-dir="+path.join(dir,"profile"),"--window-size="+size,"--dump-dom",
      ...(reduce ? ["--force-prefers-reduced-motion"] : []),pathToFileURL(index).href],
      {encoding:"utf8",timeout:30000,stdio:["ignore","pipe","pipe"]});
    assert.equal(html.match(/<title>(.*?)<\/title>/)?.[1],"PASS");
    console.log(size,reduce ? "視差低減" : "通常","移動・中断・復帰 OK");
  }
} finally {
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
