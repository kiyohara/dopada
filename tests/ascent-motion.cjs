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
#altitudeRail {position:absolute;right:0;top:10%;height:65%;width:48px}
#map {position:absolute;left:6%;top:10%;width:84%;height:65%;border:4px solid navy;
      overflow:auto;scroll-behavior:smooth}
.travel #map {height:76%}
#journey {position:relative;height:400%;margin-top:25px}
.island {position:absolute;width:80px;height:54px;transform:translate(-50%,-50%)}
#skipTrip {position:fixed;bottom:0;right:0}
</style>
<link rel="stylesheet" href="altitude.css">
<script defer src="ascent.js"></script>
<script defer src="effects.js"></script>
<canvas hidden id="starscape"></canvas><dialog id="guide"></dialog>
<script>
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const reduced=matchMedia("(prefers-reduced-motion: reduce)"), guide=$("#guide"), round=null;
const notes=[], emitCue=(type,data)=>notes.push({type,...data});
</script>
<header><button>地図</button></header>
<main id="world"><div id="map"><div id="journey">
<div class="ascentSky"></div><svg id="roads"></svg>
<div id="islands">
<button class="island" data-stage="1-0" style="left:26%;top:24%">B</button>
<button class="island" data-stage="0-4" style="left:69%;top:78%">A</button>
<button class="island" data-stage="1-2" style="left:73%;top:24%">C</button>
<button class="island" data-stage="1-3" style="left:68%;top:26%">D</button>
<button class="island" data-stage="1-4" style="left:44%;top:4%">E</button>
</div></div></div><div id="altitudeRail"></div></main>
<button id="skipTrip" hidden>スキップ</button>`;

function exercise(reduce) {
  const el=s=>document.querySelector(s);
  const map=el("#map"), world=el("#world"), skip=el("#skipTrip"), header=el("header");
  const rail=el("#altitudeRail");
  const keydown=key=>rail.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true}));
  const wheel=deltaY=>rail.dispatchEvent(new WheelEvent("wheel",{deltaY,cancelable:true}));
  syncAltitude();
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
    const sounds=notes.length;
    check(travelTo(from,to,()=>{
      arrivals++;
      check(arrivals===calls && !frames.size,"終了回数・予約");
      check(!world.inert && !header.inert && !document.body.classList.contains("travel"),"操作の復帰");
      check(skip.hidden && !el(".ascentBeacon") && !map.style.overflow,"演出の後始末");
      check(document.activeElement===dest(to) && aligned(to),"到着とフォーカス "+to);
    }),"移動受付");
    check(world.inert && header.inert && !skip.hidden && document.activeElement===skip,"移動中の操作制限");
    check(aligned(reduce ? to : from),"初期位置");
    const pos=map.scrollTop;
    wheel(123);
    keydown("End");
    check(rail.getAttribute("aria-disabled")==="true" && map.scrollTop===pos,"移動中に高度計が反応");
    check(!travelTo(to,from,()=>{throw Error("二重発火");}) && !centerAscent(from),"重複受付");
    check(notes.length===sounds+Number(!reduce),"効果音の重複");
    step(0);
  }
  function complete() {
    for (let i=0;i<100 && frames.size;i++) step();
    check(calls===arrivals && !frames.size,"完了しない");
  }

  check(centerAscent(A) && aligned(A) && !centerAscent("missing"),"即時配置");
  check(rail.querySelectorAll(".altitudeMark").length===4,"同じ高さの目盛り");
  dest(B).classList.add("opened");
  go(A,B);
  if (!reduce) check(notes.at(-1)?.type==="travel" && notes.at(-1).opened===true,"解放時の音");
  dest(B).classList.remove("opened");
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
  if (!reduce) check(notes.at(-1)?.type==="travel" && notes.at(-1).opened===false,"通常移動の音");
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
    const held=()=>dest(B).dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,repeat:true,cancelable:true}));
    check(skip.hidden && !held(),"長押しが到着先に貫通");
    dest(B).dispatchEvent(new KeyboardEvent("keyup",{key,bubbles:true}));
    check(held(),"キーを離しても操作が戻らない");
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
  header.inert=false;
  map.removeAttribute("style");
  map.style.height=rail.style.height=Math.floor(innerHeight*.65)+"px";
  map.style.overflowX="hidden";
  el("#journey").style.overflow="hidden";

  // 地図側が渡すのは表示できる段だけ。下から順に並べ、分岐は同じ高さに置く。
  function drawBands(rows,gap) {
    const height=map.clientHeight;
    el("#journey").style.marginTop="0";
    el("#journey").style.height=height+(rows.length-1)*gap+"px";
    el("#islands").replaceChildren();
    rows.forEach((row,i)=>row.forEach((key,j)=>{
      const button=document.createElement("button");
      button.className="island";
      button.dataset.stage=key;
      button.style.top=(height/2+(rows.length-1-i)*gap)+"px";
      button.style.left=(j+.5)*100/row.length+"%";
      button.setAttribute("aria-pressed",String(!i));
      el("#islands").append(button);
    }));
    syncAltitude();
  }
  function thumbPosition() {
    const track=el(".altitudeScale").getBoundingClientRect();
    return (center(el(".altitudeThumb"))[1]-track.top)/track.height;
  }
  // dispatchEvent で作ったポインターにはブラウザのキャプチャがないため、取得・解放も記録。
  let captured=null;
  rail.setPointerCapture=id=>{captured=id;};
  rail.hasPointerCapture=id=>captured===id;
  rail.releasePointerCapture=()=>{captured=null;};
  function pointer(type,ratio) {
    const box=el(".altitudeScale").getBoundingClientRect();
    rail.dispatchEvent(new PointerEvent(type,{pointerId:7,pointerType:"touch",isPrimary:true,
      clientY:box.top+box.height*ratio,button:0,bubbles:true,cancelable:true}));
  }
  const base=[["0-0"],["0-1","0-2","0-3"],["0-4"],["1-0"],["1-1","1-2","1-3"],["1-4"]];
  const orbit=["extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge","romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith"];
  const gap=Math.round(map.clientHeight*.8);
  function drawOrbit(keys,replay=false) {
    const rows=base.concat(keys.map(key=>[key]));
    drawBands(rows,gap);
    if (replay) {
      for (const key of keys) dest(key).classList.add("replayOnly");
      syncAltitude();
    }
    const max=(rows.length-1)*gap;
    check(rail.querySelectorAll(".altitudeMark").length===rows.length,"表示段だけに目盛り");
    check(map.scrollHeight-map.clientHeight===max && Number(rail.getAttribute("aria-valuemax"))===max,
      "表示段と高度計の範囲 "+rows.length);
  }
  drawOrbit([]);
  check(centerAscent("1-4") && map.scrollTop===0 && !centerAscent(orbit[0]),"観測所が上端");
  for (const [i,key] of orbit.entries()) {
    drawOrbit(orbit.slice(0,i+1));
    go(i ? orbit[i-1] : "1-4",key);
    if (!reduce) {
      step(550);
      check(map.scrollTop>0 && map.scrollTop<gap && thumbPosition()>0 &&
        thumbPosition()<1/(5+i),"上昇途中の高度計 "+key);
    }
    complete();
    check(map.scrollTop===0 && thumbPosition()<.001 && rail.tabIndex===0,"新しい上端 "+key);
  }
  check(el("#islands").childElementCount===20,"全20島");
  pointer("pointerdown",10/15);
  pointer("pointerup",10/15);
  check(Math.abs(map.scrollTop-10*gap)<gap*.05,"16段の高度計で観測所へ");
  go(orbit[9],"1-4");
  complete();
  check(Math.abs(thumbPosition()-10/15)<.003,"観測所への復帰");

  // 旧記録により途中の島だけが再挑戦可能。直前の全解放状態を残さない。
  drawOrbit([orbit[2]],true);
  keydown("Home");
  check(rail.querySelector(".altitudeThumb.replayOnly") && rail.getAttribute("aria-valuetext").includes("再挑戦"),
    "飛び地をつまみと読み上げで区別");
  check(aligned(orbit[2]) && !centerAscent(orbit[0]) && !centerAscent(orbit[1]) &&
    !centerAscent(orbit[3]) && !centerAscent(orbit[4]) && !centerAscent(orbit[5]) && !centerAscent(orbit[6]) &&
    !centerAscent(orbit[7]) && !centerAscent(orbit[8]) && !centerAscent(orbit[9]),"飛び地だけ再表示");
  keydown("End");
  check(!rail.querySelector(".altitudeThumb.replayOnly") && !rail.getAttribute("aria-valuetext").includes("再挑戦"),
    "本線へ戻ったのに再挑戦の表示が残った");
  check(aligned("0-0") && map.scrollTop===6*gap && thumbPosition()>.999,
    "飛び地から地上まで閲覧 "+[map.scrollTop,6*gap,thumbPosition(),center(dest("0-0"))[1]-center(map)[1]]);
  check(centerAscent(orbit[2]) && aligned(orbit[2]) && !frames.size,"再挑戦後は飛び地に復帰");

  // 本線が追いついたら、記録済みの「2文字」を越えて次の目的地へ移動できる。
  drawOrbit(orbit.slice(0,4));
  go(orbit[1],orbit[3]);
  if (!reduce) {
    step(750);
    check(Math.abs(map.scrollTop-gap)<gap*.15,"記録済みの島を通過");
  }
  complete();
  check(map.scrollTop===0 && thumbPosition()<.001,"飛び越し後に最上段へ到着");

  // 段間を固定したまま20島・30島へ伸ばす。
  const stage=i=>"test-"+i;
  const rebuild=n=>drawBands(Array.from({length:n},(_,i)=>[stage(i)]),480);
  let lastHeight=0;
  for (const n of [20,30]) {
    rebuild(n);
    syncAltitude();
    const max=map.scrollHeight-map.clientHeight;
    const limit=Number(rail.getAttribute("aria-valuemax"));
    check(max>lastHeight && limit===max,n+"島の高さ "+max+" / 高度計 "+limit);
    lastHeight=max;
    check(rail.tabIndex===0 && rail.querySelectorAll(".altitudeThumb").length===1,"高度計の重複");
    const mid=stage(n/2);
    go(stage(0),mid);
    complete();
    check(Math.abs(thumbPosition()-map.scrollTop/max)<.003,"中間到着後のつまみ");
    keydown("Home");
    check(map.scrollTop===0 && thumbPosition()<.001,"上端");
    wheel(112);
    check(map.scrollTop===112,"ホイールの重複");
    keydown("PageDown");
    check(Math.abs(map.scrollTop-112-map.clientHeight*.85)<2,"ページ送り");
    keydown("End");
    check(map.scrollTop===max && thumbPosition()>.999,"下端");
    keydown("ArrowUp");
    check(map.scrollTop<max,"上向き");
    pointer("pointerdown",.5);
    check(captured===7 && Math.abs(map.scrollTop/max-.5)<.005,"中央タップ");
    pointer("pointermove",-.2);
    check(map.scrollTop===0,"上限");
    pointer("pointermove",1.1);
    pointer("pointerup",1.1);
    pointer("pointermove",0);
    check(!captured && map.scrollTop===max,"下限とドラッグ終了");
    map.scrollTo({top:max*.31,behavior:"instant"});
    map.dispatchEvent(new Event("scroll"));
    check(Math.abs(thumbPosition()-.31)<.003,"手動スクロール連動");
    check(el('[aria-pressed="true"]')===dest(stage(0)),"閲覧で島の選択が変わった");
    pointer("pointerdown",.3);
    pointer("pointercancel",.3);
    check(!captured,"タッチ中断時にキャプチャが残った");
    pointer("pointerdown",.3);
  }
  rebuild(1);
  const original=map.scrollTop;
  keydown("Home");
  wheel(300);
  check(!captured && map.scrollTop===original && rail.tabIndex===-1 &&
    rail.getAttribute("aria-disabled")==="true" && !el(".altitudeMark"),"切替後の高度・操作の残留");
}

const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-ascent-"));
try {
  for (const file of ["js/ascent.js","js/effects.js","css/altitude.css"]) {
    fs.copyFileSync(path.resolve(__dirname,"../public",file),path.join(dir,path.basename(file)));
  }
  const index=path.join(dir,"index.html");
  for (const [size,reduce] of [["1194,834",false],["834,1194",false],["1194,834",true],["834,1194",true]]) {
    const script='<script>window.addEventListener("load",()=>{try{('+exercise.toString()+')('+reduce+
      ');document.title="PASS"}catch(e){document.title="FAIL "+e.message}})</script>';
    fs.writeFileSync(index,fixture+script);
    const html=execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
      "--user-data-dir="+path.join(dir,"profile"),"--window-size="+size,"--dump-dom",
      ...(reduce ? ["--force-prefers-reduced-motion"] : []),pathToFileURL(index).href],
      {encoding:"utf8",timeout:30000,stdio:["ignore","pipe","pipe"]});
    assert.equal(html.match(/<title>(.*?)<\/title>/)?.[1],"PASS");
    console.log(size,reduce ? "視差低減" : "通常","移動・復帰・高度計・20島と飛び地・20島と30島 OK");
  }
} finally {
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
