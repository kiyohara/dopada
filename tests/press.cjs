// node tests/press.cjs [Chrome実行ファイル]  お題の押下・波紋を実際のCSSで検査する。
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {pathToFileURL} = require("node:url");

function exercise(reduce) {
  const el = selector => document.querySelector(selector);
  const target = el("#target"), prompt = el("#prompt");
  const count = () => Number(el("#count").textContent);
  // ::after の波紋も含めて、ブラウザが実際に生成したアニメーションを取得する。
  const effects = () => target.getAnimations({subtree:true});
  let step = "起動", total = 0, peak = 0;
  function check(ok,message) {
    if (!ok) throw Error(step+" "+message);
  }
  function press(key) {
    const code = key===";" ? "Semicolon" : "Key"+key.toUpperCase();
    const event = new KeyboardEvent("keydown",{key,code,bubbles:true,cancelable:true});
    const t = performance.now();
    document.body.dispatchEvent(event);
    total += performance.now()-t;
  }
  function miss() {
    // 直前の成功が表示中でも、新しい成功を開始してはいけない。
    const before = effects(), n = count();
    press("q");
    check(count()===n && effects().every(a=>before.includes(a)),"誤打で再発火");
  }

  check(matchMedia("(prefers-reduced-motion: reduce)").matches===reduce,"視差設定");
  if (el("#sound").getAttribute("aria-pressed")==="true") el("#sound").click();
  for (const [id,pairedHits] of [["0-0",0],["extra-lower",16],["extra-pair",24]]) {
    const pair=id==="extra-pair";
    const b=el('[data-stage="'+id+'"]');
    if(b.getAttribute("aria-pressed")!=="true") b.click();
    el("#start").click();
    el(pair ? "#modes button:last-child" : "#modes button:first-child").click();
    step = id;
    check(!effects().length && count()===0,"開始時の残留");
    miss();
    // フレームを待たずに24打。キーボード側の既存の粒子は集計対象外。
    const nodes = prompt.querySelectorAll("*").length;
    const sizes = new Map(), waves = new Map();
    for (let i=0;i<24;i++) {
      step = id+" "+(i+1)+"打目";
      press(el("#target .current").textContent);
      const power = Number(document.body.dataset.lv);
      const side=i<pairedHits ? i%2 : 0;
      const boundary=i===15 && pairedHits===16;
      check(target.dataset.strike===String(side) &&
        target.classList.contains("pair")===(i+1<pairedHits || pair),"押下と次のお題");
      if(boundary) check(target.children[1]?.matches(".strikeSlot") &&
        target.textContent.length===1 && target.firstElementChild.matches(".glyph.current"),"往復から単打");
      check(count()===i+1,"連打中の入力取りこぼし");
      const active = effects();
      peak = Math.max(peak,active.length);
      if (reduce) {
        const frames = active.flatMap(a=>a.effect.getKeyframes());
        check(frames.some(f=>Object.keys(f).some(k=>/color|shadow|filter/i.test(k))) &&
          !frames.some(f=>f.transform || f.translate || f.scale || f.rotate),"低減時の光と動き");
      }
      for (const name of ["keyPress","keyWave"]) {
        const expected = !reduce && (name==="keyPress" || power>=3);
        check(active.some(a=>a.animationName===name)===expected,"Lv."+power+" "+name);
      }
      check(active.some(a=>a.animationName==="keySparks")===(!reduce && power===5),"MAXの光片");
      if (!reduce && (i===0 || i===7 || boundary || i===16)) {
        // 時計を進めず、実際に打った側の面が沈み、元の高さに戻ることを照合。
        const face=target.children[side], down=active.find(a=>a.animationName==="keyPress");
        const top=()=>face.getBoundingClientRect().top;
        down.currentTime=0;
        const rest=top(), duration=down.effect.getTiming().duration;
        down.currentTime=duration*.28;
        check(top()>rest+1,"キーが沈まない");
        down.currentTime=duration*.99;
        check(Math.abs(top()-rest)<1,"キーが戻らない");
      }
      for (const a of active) {
        const timing = a.effect.getComputedTiming();
        check(a.playState==="running" && timing.activeDuration>0 &&
          Number.isFinite(timing.endTime),a.animationName+" の再生時間");
        if (a.animationName==="keyWave" && side===0 && !waves.has(power)) {
          const style = getComputedStyle(a.effect.target,a.effect.pseudoElement);
          waves.set(power,[style.borderColor,style.boxShadow,style.backgroundImage].join(" "));
        }
      }
      // 開始時の要素数と、同じ強さ・同じ側の初回の同時実行数を上限にする。
      const key = power+"-"+side;
      if (!sizes.has(key)) sizes.set(key,active.length);
      check(prompt.querySelectorAll("*").length<=nodes && active.length<=sizes.get(key),"押下演出の蓄積");
      if (i===0 || i===6 || i===16) miss();
      // 時計に依存せず終了状態へ進め、演出終了後の誤打も調べる。
      if (i===20 || i===23) {
        for (const a of active) a.finish();
        check(effects().every(a=>a.playState==="finished" &&
          getComputedStyle(a.effect.target,a.effect.pseudoElement).opacity==="0"),"終了した演出の残留");
        if (i===20) miss();
      }
    }
    check(sizes.has("1-0") && sizes.has("3-0") && sizes.has("5-0"),"強化段階の未通過");
    if (!reduce) check(waves.get(3)!==waves.get(5),"MAXの波紋がLv.3と同じ");
    // 旧記録の2文字を更新して合計★5へ進む。解放画面を通ってから地図へ戻る。
    if (pair) el("#unlockCutin").click();
    check(el("#finish").open && !el("#resultPanel").hidden,"通常結果への遷移");
    el("#return").click();
  }
  return "72打 最大同時演出 "+peak+" 入力処理合計（誤打含む） "+total.toFixed(1)+" ms";
}

// 打鍵と結果画面の検査で同じ起動条件を使う。保存領域は実行ごとに分離する。
function runChrome(exercise,setup="") {
  const chrome = process.argv[2] || process.env.CHROME_BIN ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const root = fs.mkdtempSync(path.join(os.tmpdir(),"dopada-press-"));
  try {
    runModes(root,chrome,exercise,setup);
  } finally {
    fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
  }
}
function runModes(root,chrome,exercise,setup) {
  const site = path.join(root,"public");
  fs.cpSync(path.resolve(__dirname,"../public"),site,{recursive:true});
  const index = path.join(site,"index.html");
  const html = fs.readFileSync(index,"utf8");
  for (const reduce of [false,true]) {
    const mode = reduce ? "視差低減" : "通常";
    const script = '<script>'+setup+'window.addEventListener("load",()=>{try{document.querySelector("#openingStart")?.click();'+
      'window.playCountdown=done=>done();'+
      'const play=playIslandFinish;window.playIslandFinish=done=>{play(done);document.querySelector("#islandFinish").click()};'+
      'document.title="PASS "+('+exercise.toString()+')('+reduce+')'+
      '}catch(e){document.title="FAIL "+e.message}})</script>';
    fs.writeFileSync(index,html.replace("</body>",()=>script+"</body>"));
    const dump = execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
      "--user-data-dir="+path.join(root,String(reduce)),"--window-size=1194,834","--disable-webgl",
      "--mute-audio","--dump-dom",...(reduce ? ["--force-prefers-reduced-motion"] : []),
      pathToFileURL(index).href],{encoding:"utf8",timeout:30000,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]});
    const result = dump.match(/<title>(.*?)<\/title>/)?.[1];
    if (!result?.startsWith("PASS ")) throw Error(mode+" "+(result||"検査結果なし"));
    console.log(mode,result);
  }
}
if (require.main===module) {
  const seed={current:0,profiles:[{name:"Test",style:"A",records:{"0-0":1,"extra-lower":2,"extra-pair":1}}]};
  runChrome(exercise,'localStorage.setItem("dopada.profiles.v4",'+JSON.stringify(JSON.stringify(seed))+');');
}
module.exports = {runChrome};
