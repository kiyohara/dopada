// node tests/romaji-motion.cjs [Chrome実行ファイル]
// クジラの検査用ブラウザで、実際の打鍵経路・手と完成絵・空の描画を一緒に追う。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// 旧15島を各★1でクリアした状態と、16島まで進んで天冠に進化した状態。
const old=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,1]));
for (const id of ["lower","lower-all","pair","lower-pair","twin-bridge"]) old["extra-"+id]=1;
const full={...old,"romaji-kana":1,"0-0":3,"0-1":3,"0-2":3,"0-3":3,"0-4":3,"1-0":3};
const profiles=[{name:"Bridge",world:2,records:old},{name:"Sky",world:2,records:full}];

async function exercise(gl,reduce,light) {
  const sky=window.skyTest, sceneCanvas=$("#show3d"), reward=$("#romajiReward");
  const reading=$("#romajiReading"), target=$("#target"), hand=$("#glass"), motion=$("#motion");
  const words=["ねこ","はな","くも","かぎ","ごま","みせ","かみ","こま","はこ","かご","はね","せみ"];
  const spelling=["neko","hana","kumo","kagi","goma","mise","kami","koma","hako","kago","hane","semi"];
  const kana="kakokunanemamimohagigose", text=spelling.join("");
  const check=(ok,label)=>{
    if (!ok) throw Error([innerWidth,innerHeight,round?.romaji,round?.count,label].join(" "));
  };
  if (sound.getAttribute("aria-pressed")==="true") sound.click();
  $("#quality").value=light?"0":"1";
  $("#quality").dispatchEvent(new Event("change"));
  function select(lesson) {
    const id=lesson===16 ? "romaji-kana":"romaji-word";
    const island=$('#islands [data-stage="'+id+'"]');
    check(island?.checkVisibility(),"未表示 "+id);
    if (island.getAttribute("aria-pressed")!=="true") island.click();
    $("#start").click();
    check($("#difficulty").open,"難易度 "+id);
  }
  function start(lesson,mode="always") {
    select(lesson);
    $$("#modes button")[["always","delay","none"].indexOf(mode)].click();
    if ($("#restartPrompt").open) $("#replaceAttempt").click();
    check(round?.romaji===lesson && !round.trial && round.count===0 && reward.hidden,"開始");
  }
  function type(letter) {
    window.dispatchEvent(new KeyboardEvent("keydown",{key:letter,code:"Key"+letter.toUpperCase()}));
  }
  function quiet() {
    check(hand.hidden && !motion.checkVisibility() && !motion.childElementCount &&
      $("#compat").hidden && !frames.has(motionFrame),"手の残留");
  }
  const fallback=()=>$$("#flight,#whaleSky,#crownSky,#mantaSky").filter(n=>n.checkVisibility());
  function stopped() {
    quiet();
    check(reward.hidden && !sky.cast && !sky.pending && sceneCanvas.hidden && !fallback().length &&
      !document.body.matches(".whale3d,.manta3d,.swoop"),"完成絵・編隊の残留");
  }

  // 入力間に描画を待たず、古い指の予約が毎回取り消されることも確認する。
  const frames=new Map();
  let now=1000, ticket=0;
  performance.now=()=>now;
  window.requestAnimationFrame=fn=>{frames.set(++ticket,fn);return ticket;};
  window.cancelAnimationFrame=id=>frames.delete(id);
  function guideAt(letter,visible=true) {
    const key=letter.toUpperCase(), cap=keys.get(key);
    const base=({N:"J",M:"J",H:"J",U:"J",I:"K",O:"L",G:"F",E:"D"})[key] || key;
    check($("#target .current")?.textContent===letter && target.checkVisibility(),"お題 "+letter);
    if (!visible) {
      quiet();
      check(!$(".key.active,.key.base,.key.down") && !/[左右]/.test($("#finger").textContent) &&
        !/[a-z]/i.test($("#message").textContent),"ヒント前の指・キー");
      return;
    }
    const i="ASDFJKL;".indexOf(base);
    const finger=(i<4?"左":"右")+"手の"+["小指","薬指","中指","人さし指"][Math.min(i,7-i)];
    check($("#finger").textContent===finger && $(".key.active")===cap &&
      $(".key.base")===(key===base?null:keys.get(base)),"指とホーム "+letter);
    check(hand.hidden!==gl && $("#compat").hidden===gl && motion.checkVisibility() &&
      frames.has(motionFrame)!==reduce,"手の描画方式");
    // 「くも」の u → m は同じ指で上段から下段へ。両方の押下まで進める。
    const touch=round.romaji===17 && [9,10].includes(round.count);
    if (touch && !reduce) {
      const draw=frames.get(motionFrame);
      frames.delete(motionFrame);
      now+=1000;
      draw(now);
    }
    if (gl) check(hand.checkVisibility({opacityProperty:true,visibilityProperty:true}),"ガラスの手の視認性");
    if (touch && gl) check($(".key.down")===cap,"押下 "+letter);
    const point=$(gl?"#contact":"#tip");
    // 連打直後のキーは反動で縮むため、接触点と平面の指先を元のキー枠で判定する。
    const unit=gl ? point.parentNode.transform.baseVal.getItem(0).matrix.a : 1;
    const box=keys.get(gl || reduce || touch ? key : base);
    const x=(point.cx.baseVal.value*unit-box.offsetLeft)/box.offsetWidth;
    const y=(point.cy.baseVal.value*unit-box.offsetTop)/box.offsetHeight;
    check(Math.abs(x-.5)<.04 && y>.5 && y<1,"指先 "+letter);
  }
  function press(source,i) {
    const old=motionFrame;
    type(source[i]);
    check(round.count===i+1 && !frames.has(old),"連続入力 "+i);
  }
  function separate(a,b,label) {
    check(a.right<=b.left || a.left>=b.right || a.bottom<=b.top || a.top>=b.bottom,"重なり "+label);
  }
  // ヘッダの空白は完成絵に使える。操作部とは重ねない。
  const ui="#romajiReading,#target,#finger,#message,#progress,#combo,#location,#level,#keyboard,#drive,header button,#mode";
  function completed(index) {
    const img=reward.querySelector("img");
    check(reward.checkVisibility() && reward.textContent.includes(words[index]) &&
      img.src.endsWith("/romaji-"+spelling[index]+".svg"),"完成語 "+words[index]);
    const r=reward.getBoundingClientRect();
    check(r.width>0 && r.height>0 && r.left>=0 && r.top>=0 && r.right<=innerWidth &&
      r.bottom<=innerHeight,"完成絵の見切れ");
    for (const node of $$(ui).filter(n=>n.checkVisibility())) separate(r,node.getBoundingClientRect(),"完成絵 "+node.id);
  }

  // 実際に描いた仲間の頂点だけを画面座標へ投影する。非対応時は代替画像を測る。
  let measuring=false, samples=0, board;
  const passes=new Set();
  const boxes=new Map(), point=new THREE.Vector3();
  THREE.Mesh.prototype.onAfterRender=function(renderer,scene,camera,geometry) {
    if (!measuring || renderer.domElement!==sceneCanvas) return;
    let root=this;
    while (root.parent && root.parent!==scene) root=root.parent;
    const id=sky.identify(root);
    if (!id) return;
    const b=boxes.get(id) || {left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
    const positions=geometry.attributes.position;
    for (let i=0;i<positions.count;i++) {
      point.fromBufferAttribute(positions,i).applyMatrix4(this.matrixWorld).project(camera);
      const x=(.5+.5*point.x)*innerWidth, y=(.5-.5*point.y)*innerHeight;
      if (x>=board.left && x<=board.right && y>=board.top && y<=board.bottom) b.behindKeys=true;
      b.left=Math.min(b.left,x);
      b.right=Math.max(b.right,x);
      b.top=Math.min(b.top,y);
      b.bottom=Math.max(b.bottom,y);
    }
    boxes.set(id,b);
  };
  // pointer-events:none の背景も一時的にヒットテストへ含めて実際の重なり順を調べる。
  function behind(node) {
    const r=node.getBoundingClientRect();
    check(r.width>0 && r.height>0,"寸法 "+node.id);
    const stack=document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2);
    const front=stack.indexOf(node);
    check(front>=0 && front<stack.indexOf(sceneCanvas),"3Dより手前 "+node.id);
  }
  function sample(ms=0) {
    boxes.clear();
    const evolved=round.stars>=28;
    const lead=evolved ? (round.od.level<5?"crown":round.od.level<8?"whale":"manta") :
      round.od.level<6?"dragon":"whale";
    if (gl) {
      if (!reduce) sky.enter();
      board=$("#keyboard").getBoundingClientRect();
      measuring=true;
      if (ms) sky.tick(ms);
      else window.dispatchEvent(new Event("resize"));
      measuring=false;
      check(!sceneCanvas.hidden && !fallback().length && sky.pending===(reduce?0:1),"空の描画予約");
      check(sky.cast===lead,"主役 "+sky.cast+" / "+lead);
      check(boxes.size===sky.cast.split(" ").length,"実描画数");
    } else {
      check(sceneCanvas.hidden && !sky.pending,"非対応時の停止");
      for (const node of fallback()) boxes.set(node.id,node.getBoundingClientRect());
      check(boxes.size===1 && boxes.has(lead==="dragon"?"flight":lead+"Sky"),"代替の仲間と進化");
    }
    // 接近時だけは画面外への飛び出しと、鍵盤・お題の背面への進入を許す。
    const swoop=gl && !reduce;
    check(document.body.classList.contains("swoop")===swoop,"接近表示の切替");
    if (swoop) {
      check(getComputedStyle(sceneCanvas).pointerEvents==="none","3Dが操作を奪う");
      const probe=document.createElement("style");
      probe.textContent="#show3d,#keyboard,#target,#romajiReading,#romajiReward {pointer-events:auto!important}";
      document.head.append(probe);
      try {
        for (const node of [reading,target,$("#keyboard"),reward]) if (node.checkVisibility()) behind(node);
      } finally { probe.remove(); }
    }
    for (const [name,b] of boxes) {
      if (swoop) {
        const w=Math.min(innerWidth,b.right)-Math.max(0,b.left);
        const h=Math.min(innerHeight,b.bottom)-Math.max(0,b.top);
        check(w>innerWidth*.025 && h>0,"画面内にいる主役 "+name);
        if (b.behindKeys && w>=innerWidth*.45) passes.add(name);
        continue;
      }
      check(b.left>=0 && b.top>=0 && b.right<=innerWidth && b.bottom<=innerHeight &&
        b.right-b.left>innerWidth*.025,"見切れ・寸法 "+name);
      for (const [other,r] of boxes) if (name!==other) separate(b,r,name+" "+other);
      for (const node of $$(ui+",#romajiReward").filter(n=>n.checkVisibility())) {
        separate(b,node.getBoundingClientRect(),name+" "+node.id+" "+sky.time);
      }
    }
    samples++;
  }

  // 本編の島を選び、ひらがなを完走して初めてことばへ進める。
  check(!$("#romajiTrial,#romajiMenu,[data-stage=romaji-word]"),"試作入口・未解放の島");
  start(16);
  for (let i=0;i<24;i++) {
    guideAt(kana[i]);
    check(reading.checkVisibility() && reward.hidden && !sky.cast.includes("crown") &&
      !$("#crownSky").checkVisibility(),"ひらがな・未解放の天冠");
    if (i===17) sample();
    press(kana,i);
  }
  stopped();
  $("#return").click();
  start(17);
  for (let i=0;i<3;i++) press(text,i);
  type("x");
  check(round.count===3 && $(".key.mistyped")===keys.get("X"),"nek 後の誤打");
  guideAt("o");
  $("#help").click();
  check(guide.open && round.since===null,"ヘルプ中の計時");
  type("o");
  const closed=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
  guide.close();
  await closed;
  check(round.count===3 && round.since!==null,"ヘルプから復帰");
  guideAt("o");
  $("#back").click();
  stopped();
  select(17);
  check(!$("#continue").hidden,"中断から再開");
  $("#continue").click();
  check(round.count===3 && $("#romajiReading .done")?.textContent==="ね" &&
    $("#target .done")?.textContent==="k","nek 復帰");
  guideAt("o");
  press(text,3);
  completed(0);
  guideAt("h");
  press(text,4);
  guideAt("a");
  // 速打ちが通った後でのみ、完成絵のタイマーを待つ。
  await new Promise(resolve=>setTimeout(resolve,1250));
  check(reward.hidden && round.count===5,"前の語の消去");
  guideAt("a");
  $("#back").click();
  stopped();

  switchPlayer(1);
  for (const mode of ["delay","none"]) {
    start(17,mode);
    for (let i=0;i<3;i++) press(text,i);
    now+=1999;
    drawHint();
    guideAt("o",false);
    type("x");
    guideAt("o",mode==="delay");
    press(text,3);
    guideAt("h",false);
    now+=2000;
    drawHint();
    guideAt("h",mode==="delay");
    $("#back").click();
    stopped();
  }

  start(17);
  for (let i=0;i<48;i++) {
    const word=words[Math.floor(i/4)];
    check(reading.textContent===word && $("#romajiReading .current")?.textContent===word[(i>>1)%2] &&
      target.textContent===text.slice(i-i%2,i-i%2+2),"かなと綴り "+word);
    guideAt(text[i]);
    if (i && i%4===0) completed(i/4-1);
    if ([4,20,24,32,33,36,40].includes(i)) {
      check(round.lv===(i===4?2:i<24?3:i<32?4:5),"オーバードライブ");
      sample();
      if ((i===4 || i===20 || i===33 || i===40) && gl && !reduce) {
        for (let j=0;j<(i===33?4:10);j++) sample(150);
        if (light && i===40) sample(150);
      }
    }
    press(text,i);
  }
  // 横向きの通常画質では、両方が大きく映る瞬間に実際の頂点が鍵盤の裏を通る。
  if (gl && !reduce && !light && innerWidth>=1100) {
    for (const name of ["whale","crown"]) check(passes.has(name),"鍵盤越しの接近 "+name);
  }
  type("e");
  check(finish.open && round.count===48 && $$("#romajiGallery figure").length===12,"48打で終了");
  stopped();
  check($("#repeatIsland").checkVisibility(),"この島をもう一度の表示");
  $("#repeatIsland").click();
  check($("#difficulty").open,"再挑戦の難易度");
  $("#modes button").click();
  check(round.count===0 && reward.hidden && !sky.cast,"再挑戦");
  guideAt("n");
  $("#back").click();
  stopped();
  document.body.dataset.flight=encodeURIComponent([innerWidth+"×"+innerHeight,gl?"WebGL":"SVG",
    reduce?"静止":light?"軽量":"通常",samples+"場面 OK"].join(" "));
}

for (const [gl,reduce,light,size] of [[true,false,false,"1194,921"],[true,false,false,"834,1281"],
  [true,false,false,"844,477"],
  [true,false,true,"1024,727"],[true,true,false,"834,1281"],[false,false,false,"1194,921"],
  [false,true,false,"500,931"]]) {
  browser(chrome,gl,exercise,profiles,reduce,{size,trace:light});
}
