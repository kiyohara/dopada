"use strict";

// 相棒の状態は表示中だけ持つ。成長は島の最高★、再生中は収録時の★から計算する。
const kiibo = (() => {
  const partner = id => {
    const node=document.createElement("span");
    node.className="partner";
    node.id=id;
    node.setAttribute("aria-hidden","true");
    return node;
  };
  const map=partner("kiiboMap"), result=partner("kiiboWin");
  const play=document.getElementById("kiiboPlay"), unlock=document.getElementById("kiiboUnlock");
  const message=document.getElementById("message");
  const timers=new Map();
  // 一打の反応は声援や大技と別に管理。速打ちでも同時に動かすのは一つ。
  const gestures=[
    [".kbo-head","translateY(17px) rotate(5deg)"],
    [".kbo-right .kbo-wing","rotate(-23deg)"],
    [".kbo-stars","rotate(14deg) scale(.88)"],
    [".kbo-diadem","translateY(-12px) scale(1.1)"],
  ];
  const quiet=matchMedia("(prefers-reduced-motion: reduce)");
  let glint, gesture;
  function settle() {
    clearTimeout(glint);
    gesture?.cancel();
    gesture=null;
    delete play.dataset.beat;
  }
  quiet.addEventListener("change",settle);
  function beat(data) {
    settle();
    const model=play.firstElementChild;
    if (!model) return;
    if (["miss","hint"].includes(model.dataset.motion)) idle(play);
    const peak=data.od.full && data.up;
    const strong=peak || data.combo>0 && data.combo%10===0;
    play.dataset.beat=peak ? "boost" : strong ? "cheer" : "tap";
    glint=setTimeout(settle,strong ? 460 : 180);
    if (strong || quiet.matches || document.body.classList.contains("lightFX") ||
        document.getElementById("quality")?.value==="0" ||
        ["spin","boost","cheer"].includes(model.dataset.motion)) return;
    const [part,transform]=gestures[Number(play.dataset.level)-1];
    const node=model.querySelector(part);
    if (!node?.animate) return;
    const apex={transform,offset:.32};
    if (part===".kbo-stars") apex.opacity=1;
    gesture=node.animate([{},apex,{}],{duration:170,easing:"ease-out"});
  }
  let departure, flight, hesitation, spark, voice, guide, free=false, misses=0, last=-Infinity;
  function idle(host) {
    clearTimeout(timers.get(host));
    timers.delete(host);
    if (host.firstElementChild) host.firstElementChild.dataset.motion="idle";
  }
  function mount(host,level) {
    const total=host===play && round?.playback ? round.stars : starCount();
    const special=level===4 && itemLevel("diadem",total)>0;
    if (host.dataset.level===String(level) && host.dataset.regalia===String(special) && host.firstElementChild) return;
    idle(host);
    const model=window.KiiboArt?.create(level,special);
    if (!model) return;
    host.dataset.regalia=String(special);
    host.dataset.level=level;
    model.dataset.motion="idle";
    host.replaceChildren(model);
  }
  function act(host,motion) {
    const model=host.firstElementChild;
    if (!model) return;
    const repeat=model.dataset.motion===motion;
    idle(host);
    if (repeat && !reduced.matches) void model.offsetWidth;
    model.dataset.motion=motion;
    timers.set(host,setTimeout(()=>idle(host),1200));
  }
  function fly(host,from) {
    flight?.cancel();
    if (!from?.width || reduced.matches || !host.animate) return;
    const to=host.getBoundingClientRect();
    // 練習への飛び込みは案内の左端に収め、次の文字の上を横切らない。
    const x=host===play ? -to.width*(from.x>to.x ? .3 : .15) : from.x-to.x+(from.width-to.width)/2;
    const y=host===play ? 0 : from.y-to.y+(from.height-to.height)/2;
    if (Math.abs(y)>innerHeight || Math.hypot(x,y)<3) return;
    flight=host.animate([
      {transform:"translate("+x+"px,"+y+"px) scale(.85)",opacity:.15},
      {transform:"translate("+x*.46+"px,"+(y*.46-(host===play ? 0 : 22))+"px) rotate(9deg)",offset:.48},
      {transform:"none"}
    ],{duration:400,easing:"cubic-bezier(.24,.65,.33,1)"});
  }
  // 絵は選択中の島に同行。操作面だけを同じ航路上に置き、島のボタンから独立させる。
  const tap=document.getElementById("kiiboTap"), tip=document.getElementById("kiiboTip");
  const viewport=document.getElementById("map"), journey=document.getElementById("journey");
  const tips=["f と j の突起が目印","打ったら指をホームへ","画面を見たまま打つ","連打は一打ずつ指を離す"];
  let replies=0, dismiss, press;
  function clearTip() {
    press=null;
    if (!dismiss) return;
    clearTimeout(dismiss);
    dismiss=null;
    tip.textContent="";
    tap.classList.remove("reply");
  }
  function alignTap() {
    clearTip();
    const island=map.closest(".island");
    tap.hidden=!island || !map.offsetWidth;
    if (tap.hidden) return;
    const base=journey.getBoundingClientRect(), box=island.getBoundingClientRect();
    tap.style.left=box.left-base.left+map.offsetLeft+map.offsetWidth/2+"px";
    tap.style.top=box.top-base.top+map.offsetTop+map.offsetHeight/2+"px";
    tap.style.width=Math.max(44,map.offsetWidth)+"px";
  }
  const resize=new ResizeObserver(alignTap);
  resize.observe(viewport);
  resize.observe(map);
  function advise(line) {
    const box=tap.getBoundingClientRect(), area=viewport.getBoundingClientRect();
    const center=box.left+box.width/2;
    tip.textContent=line;
    const w=tip.offsetWidth, h=tip.offsetHeight;
    const rail=document.getElementById("altitudeRail").getBoundingClientRect();
    const right=rail.left-6;
    // 現在地の旗より上、または左右の空きに収める。余白がないときは身振りだけ。
    const island=map.parentElement;
    const above=island.getBoundingClientRect().top-parseFloat(getComputedStyle(island).fontSize)*2.6-h-9;
    const middle=box.top+(box.height-h)/2;
    const obstacles=[...journey.querySelectorAll(".label,.hzGate b,button[aria-haspopup]:not([hidden])")]
      .map(node=>node.getBoundingClientRect());
    const spot=[
      [Math.max(area.left+6,Math.min(center-w/2,right-w)),above,"above"],
      [box.right+10,middle,"right"],
      [box.left-10-w,middle,"left"]
    ].find(([x,y])=>x>=area.left+5 && x+w<=right && y>=rail.top+5 && y+h<=area.bottom-5 &&
      !obstacles.some(r=>r.right>x-5 && r.left<x+w+5 && r.bottom>y-4 && r.top<y+h+5));
    if (!spot) { tip.textContent=""; return; }
    const [x,y,side]=spot;
    tip.dataset.side=side;
    const base=journey.getBoundingClientRect();
    tip.style.left=x-base.left+"px";
    tip.style.top=y-base.top+"px";
    tip.style.setProperty("--tail",Math.max(16,Math.min(center-x,w-16))+"px");
  }
  tap.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return;
    tap.setPointerCapture(e.pointerId);
    press=flight?.playState==="running" ? null : e;
  };
  tap.onpointermove=e=>{
    if (press?.pointerId===e.pointerId && Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>8) press=null;
  };
  tap.onpointercancel=clearTip;
  tap.onclick=e=>{
    if ((e.detail && !press) || tap.hidden || document.hidden || document.querySelector("dialog[open]") ||
        !map.closest(".island") || flight?.playState==="running") return;
    clearTip();
    act(map,["cheer","spin","hello","win"][replies%4]);
    tap.classList.add("reply");
    if (replies%2===0) advise(tips[(replies/2)%tips.length]);
    replies++;
    dismiss=setTimeout(clearTip,2200);
  };
  viewport.addEventListener("scroll",clearTip);
  document.addEventListener("visibilitychange",clearTip);
  const leave=e=>{if (dismiss && e.target!==tap) clearTip();};
  document.addEventListener("pointerdown",leave,true);
  document.addEventListener("keydown",leave,true);
  function land(island) {
    map.style.removeProperty("transform");
    map.classList.toggle("inward",parseFloat(island.style.left)>70);
    island.append(map);
    alignTap();
    act(map,"hello");
  }
  function follow(island,stars) {
    if (!island || map.parentNode===island) return;
    const from=map.getBoundingClientRect();
    flight?.cancel();
    mount(map,itemLevel("kiibo",stars));
    land(island);
    if (!from.width && play.firstElementChild && !reduced.matches && map.animate)
      flight=map.animate([{transform:"translateY(-65%) scale(.7)",opacity:0},{transform:"none",opacity:1}],
        {duration:360,easing:"ease-out"});
    else fly(map,from);
  }
  function board(layer) {
    flight?.cancel();
    layer.append(map);
    alignTap();
    act(map,"boost");
    return map;
  }
  function launch() {
    clearTip();
    stop();
    departure=map.getBoundingClientRect();
    flight?.cancel();
    idle(map);
    mount(play,itemLevel("kiibo",round.playback ? round.stars : starCount()));
    last=-Infinity;
    misses=0;
  }
  function stop() {
    settle();
    clearTimeout(hesitation);
    clearTimeout(spark);
    silence();
    idle(play);
    play.classList.remove("pulse");
  }
  function silence() {
    if (!voice) return;
    clearTimeout(voice.timer);
    if (message.textContent===voice.line) message.textContent=guide;
    voice=null;
  }
  // 汎用案内の間だけ声援を保ち、期限後は最新の案内に戻す。
  function advice(available) {
    free=available;
    guide=message.textContent;
    if (!free) silence();
    else if (voice) message.textContent=voice.line;
  }
  function tell(motion,line,urgent=false) {
    const now=performance.now();
    if (!urgent && now-last<2000) return;
    act(play,motion);
    if (!free || (motion!=="miss" && now-last<1400)) return;
    last=now;
    silence();
    message.textContent=line;
    if (!["miss","hint"].includes(motion)) speak(motion==="hello" ? "hello" : "cheer");
    voice={motion,line,timer:setTimeout(silence,1250)};
  }
  function speak(voice) {
    if (!round.playback && !document.hidden && sound.getAttribute("aria-pressed")==="true")
      soundOnly("kiibo",{voice});
  }
  function react(type,data) {
    if(type==="finish" && !round.trial) speak("win");
    if (flight?.effect?.target===play && type!=="start") flight.cancel();
    if (["stop","pause","finish"].includes(type)) return stop();
    if (!data.active || round.playback || !["start","resume","miss","hit"].includes(type)) return;
    clearTimeout(hesitation);
    if (type==="start" || type==="resume") {
      if (departure) fly(play,departure);
      departure=null;
      tell("hello",type==="start" ? "出発準備、完了！" : "ここから再開！");
    } else if (type==="miss") {
      settle();
      clearTimeout(spark);
      play.classList.remove("pulse");
      if (voice?.motion!=="miss") silence();
      misses++;
      if (misses===2) tell("miss","ひと呼吸。",true);
      else if (misses===1) act(play,"miss");
    } else {
      if (misses || voice?.motion==="hint") silence();
      misses=0;
      beat(data);
      if (data.key==="K") {
        clearTimeout(spark);
        play.classList.remove("pulse");
        if (!reduced.matches) void play.offsetWidth;
        play.classList.add("pulse");
        spark=setTimeout(()=>play.classList.remove("pulse"),380);
      }
      if (data.up && data.od.full) tell("boost","フルパワー！",true);
      else if (data.combo && data.combo%10===0) tell("spin",data.total-data.count===4 ? "もう少し！" : data.combo+" 連続！",true);
      else if (data.total-data.count===4) tell("cheer","もう少し！");
    }
    hesitation=setTimeout(()=>{
      if (round?.since!=null && !round.finished && !round.playback && !document.hidden)
        tell("hint","一打ずつ、確実に");
    },3600);
  }
  function evolve(level) {
    unlock.hidden=!level;
    if (!level) { idle(unlock); unlock.replaceChildren(); return; }
    mount(unlock,level);
    act(unlock,"boost");
  }
  function win() { act(result,"win"); }
  function celebrate(label,stars) {
    mount(result,itemLevel("kiibo",stars));
    label.prepend(result);
    win();
  }
  return {mount,follow,land,board,launch,react,stop,advice,evolve,win,celebrate};
})();
