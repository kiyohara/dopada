// node tests/return-motion.cjs [Chrome実行ファイル]
// 実画面のキーと、ホログラムの金色の指先・代替の指先を同じ座標で比較する。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,2]));
for(const id of ["lower","lower-all","pair","lower-pair"]) records["extra-"+id]=1;

function exercise(gl,reduce) {
  const target=$("#target"), motion=$("#motion"), glass=$("#glass");
  const bases=Object.fromEntries([..."QWERTYUIOPGHZXCVBNM"].map((k,i)=>[k,"ASDFFJJKL;FJASDFFJJ"[i]]));
  const check=(ok,why)=>{if(!ok) throw Error(id()+" "+round?.count+" "+why);};
  if (sound.getAttribute("aria-pressed")==="true") sound.click();
  $("#quality").value="1";
  $("#quality").dispatchEvent(new Event("change"));

  // 一時ページで手の時計を進める。描画間隔や実行機の負荷に依存せず、静止時は進めない。
  let now=1000, serial=0, samples=0, maxX=0;
  const frames=new Map();
  performance.now=()=>now;
  window.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial;};
  window.cancelAnimationFrame=id=>frames.delete(id);
  function advance(ms) {
    const fn=frames.get(motionFrame);
    check(fn,"手の描画予約");
    frames.delete(motionFrame);
    now+=ms;
    fn(now);
  }
  function type(k) {
    const old=motionFrame;
    window.dispatchEvent(new KeyboardEvent("keydown",{key:k.toLowerCase(),code:k===";"?"Semicolon":"Key"+k}));
    check(!frames.has(old),"前の手が動き続けている");
  }
  function start(number,mode="always") {
    world=Math.floor((number-1)/5);
    showMap((number-1)%5);
    startStage(false,mode);
    check(round && round.count===0,"開始");
  }
  function hidden() {
    check(glass.hidden && !motion.checkVisibility() && !motion.childElementCount && $("#compat").hidden &&
      !$$(".key.active,.key.base,.key.down").some(n=>n.checkVisibility()) && !frames.has(motionFrame),"前の案内の残留");
    if (round) check($("#repeatCue").hidden && !/[左右]/.test($("#finger").textContent) &&
      !/[a-z;]/i.test($("#message").textContent),"ヒント前のキー・指の案内");
  }
  function guide(key) {
    const base=bases[key] || key;
    check($(".key.active")===keys.get(key) && $(".key.base")===(key===base ? null : keys.get(base)),"強調 "+key);
    const i="ASDFJKL;".indexOf(base);
    const finger=(i<4?"左":"右")+"手の"+["小指","薬指","中指","人さし指"][Math.min(i,7-i)];
    check($("#finger").textContent===finger && $("#target .current").textContent===key.toLowerCase(),"指とお題 "+key);
    check(glass.hidden!==gl && $("#compat").hidden===gl && !!$("#tip")!==gl && !!$("#contact")===gl,"描画方式");
    check(frames.has(motionFrame)!==reduce,"視差低減時の描画予約");
    if (key!==base) check($("#motion text")?.textContent===base.toLowerCase(),"戻り先 "+base);
    if ("ZXCVBNM".includes(key)) check($$("#motion text").at(-1).textContent===key.toLowerCase(),"下段の印字");
  }
  function tipAt(k) {
    let x,y;
    if (gl) {
      // 既定のCPU生成メッシュの指先断面を平均し、頂点シェーダーと同じ角度で投影。
      const {points,sides}=perfLab.engine;
      let i=0;
      while (i<points.length && points[i+6]!==1) i+=7;
      check(i<points.length,"強調された指がない");
      x=y=0;
      for(let j=0;j<sides;j++,i+=7) {
        x+=points[i];
        y+=points[i+1]-.145*points[i+2];
      }
      const unit=$("#motion > g").transform.baseVal.getItem(0).matrix.a;
      x*=unit/sides;
      y*=unit/sides;
    } else {
      x=Number($("#tip").getAttribute("cx"));
      y=Number($("#tip").getAttribute("cy"));
    }
    const cap=keys.get(k), dx=Math.abs(x-cap.offsetLeft-cap.offsetWidth/2)/cap.offsetWidth;
    const dy=(y-cap.offsetTop)/cap.offsetHeight;
    // 小指はホームで下縁にかかる。キー押下の拡縮前の位置を基準にする。
    check(dx<.04 && dy>.5 && dy<(bases[k]?1:1.1),"指先 "+[k,dx,dy]);
    maxX=Math.max(maxX,dx);
    samples++;
  }
  function demonstrate(key) {
    const base=bases[key] || key;
    if (!reduce) {
      tipAt(base);
      advance(1000);
    }
    tipAt(key);
    if (gl) check($(".key.down")===keys.get(key),"押下 "+key);
    if (!reduce) {
      advance(1090);
      tipAt(base);
      check(!$(".key.down"),"押下解除");
    }
  }
  function phase(pair) {
    const label=$("#returnGuide");
    check(target.dataset.phase===(pair?"return":"single") && target.classList.contains("pair")===pair &&
      $$("#target .glyph").length===(pair?2:1),"提示切替");
    check(label?.checkVisibility() && label.textContent.includes(pair?"同じ指で打つ":"指を戻す"),"戻りの案内");
  }

  // 同じ指の往復を全種類実演し、単打へ切り替わった直後にも指先を追う。
  const seen=new Set();
  for(const [number,end] of [[5,8],[6,16],[7,16],[8,16],[9,16],[11,16],[12,14]]) {
    start(number);
    for(let i=0;i<=end;i++) {
      const k=round.sequence[i];
      phase(i<end);
      guide(k);
      if (i<end && i%2===0) {
        check(bases[k]===round.sequence[i+1],"往復の指 "+k);
        if (!seen.has(k)) demonstrate(k);
        seen.add(k);
      }
      if (i===end-1) {
        type("X");
        check(round.count===i && $("#target .done") && $(".mistyped"),"戻りの誤打");
        guide(k);
        showMap(selected);
        hidden();
        startStage(false,"always",true);
        check(round.count===i && $("#target .done"),"戻りで再開");
        guide(k);
        demonstrate(k);
      }
      if (i===end) {
        const slot=$("#target .strikeSlot");
        check(!$("#target .done") && target.dataset.strike==="1" && slot && !slot.textContent &&
          slot.offsetLeft>$("#target .current").offsetLeft,"最後の戻りと単打");
        demonstrate(k);
      }
      type(k);
      check(round.count===i+1,"入力の進行");
      if(gl && i===1) check(skyTest.cast==="dragon","★24の2打目は進化前の飛龍");
    }
    phase(false);
    guide(round.sequence[round.count]);
    if (number===6 || number===11) {
      check(round.sequence.length-round.count===7 && round.lv===5,"残り7打");
      // ホームへ戻す操作から単打へ移った後も、主役の交代中に案内を保つ。
      if (gl) skyTest.enter();
      if (gl) check(skyTest.cast==="whale","17打目のクジラ");
      while (round.count<20) {
        if (gl) check(skyTest.cast==="whale","クジラの継続 "+round.count);
        type(round.sequence[round.count]);
        phase(false);
        guide(round.sequence[round.count]);
      }
      if (gl) {
        skyTest.tick(100);
        skyTest.tick(100);
        skyTest.enter();
        check(skyTest.cast==="whale","20打目もクジラ");
      }
    }
  }
  check(Object.keys(bases).every(k=>seen.has(k)),"未確認の往復");
  // 総合練習の2文字は、同じ指で戻る組が含まれても往復の案内を持ち越さない。
  for (const number of [13,14,15]) {
    start(number);
    for (let i=0;i<24;i++) {
      check($("#returnGuide").hidden && !target.dataset.phase && target.classList.contains("pair"),"総合の2文字");
      guide(round.sequence[i]);
      if (i<23) type(round.sequence[i]);
    }
  }
  for (const mode of ["none","delay"]) {
    start(6,mode);
    for(let i=0;i<=16;i++) {
      phase(i<16);
      hidden();
      if (i===15 || i===16) {
        now+=1999;
        drawHint();
        hidden();
        now++;
        drawHint();
        if (mode==="delay") guide(round.sequence[i]);
        else hidden();
      }
      type(round.sequence[i]);
    }
    hidden();
  }
  showMap(selected);
  hidden();
  document.body.dataset.flight=encodeURIComponent([innerWidth+"×"+innerHeight,gl?"WebGL":"SVG",
    reduce?"静止":"動作",seen.size+"往復",samples+"点","横ずれ最大 "+(maxX*100).toFixed(2)+"%"].join(" "));
}

for (const [gl,reduce,size] of [[true,false,"1194,834"],[true,true,"834,1281"],
    [false,false,"834,1281"],[false,true,"1024,727"]]) {
  browser(chrome,gl,exercise,[{name:"Test",world:0,records}],reduce,{size});
}
