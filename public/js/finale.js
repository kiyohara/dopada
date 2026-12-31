// 各世界の光が集まり、航路の夜明け、または三重の星の冠へ。
(() => {
  "use strict";
  const tau=Math.PI*2, duration=6.4;
  const clamp=n=>Math.max(0,Math.min(1,n)), ease=n=>.5-.5*Math.cos(Math.PI*clamp(n));
  const colors=["#69ffb7","#ff7643","#ffe768","#47dbff","#cf8eff","#ffb637"];
  function painter(canvas,partner,gold,islands) {
    const lights=[...colors,"#82ffe4","#fff1a3"];
    const c=canvas.getContext("2d"), paths=new Map();

    function shape(d,fill,stroke,width=1){
      if(!paths.has(d)) paths.set(d,new Path2D(d));
      const path=paths.get(d);
      if(fill){c.fillStyle=fill;c.fill(path)}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(path)}
    }
    function glow(x,y,r,color){
      const grad=c.createRadialGradient(x,y,0,x,y,r);
      grad.addColorStop(0,color);grad.addColorStop(1,color.slice(0,7)+"00");
      c.fillStyle=grad;c.fillRect(x-r,y-r,2*r,2*r);
    }
    function star(x,y,r,color){
      c.save();c.translate(x,y);c.scale(r,r);
      shape("M0 -1 L.17 -.18 1 0 .17 .18 0 1 -.17 .18 -1 0 -.17 -.18Z",color);c.restore();
    }
    function loop(x,y,rx,ry,a,color,width=1){
      c.beginPath();c.ellipse(x,y,rx,ry,a,0,tau);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function horizon(t){
      const rise=ease((t-.6)/4), sun=102-142*rise;
      glow(0,95,360,"#0d98ffff");
      glow(0,sun,180,"#ff995eaa");
      glow(0,sun,80,"#fffca7f0");
      loop(0,sun,29,29,0,"#ffedd3",5);
      star(0,sun,49,"#fffdeb");
      // 地平線から姿を現す島。結晶の斜面と内側の光。
      for(let i=0;i<9;i++){
        c.save();
        const distance=1+(i%3)*.45;
        c.translate((i%2?1:-1)*(120+55*i)*(.72+rise*.28),70-28*(i%4)+Math.sin(t+i)*4);
        c.scale(.54/distance,.54/distance);
        shape("M-90 0 L-43 -16 16 -19 78 -6 94 8 29 56 7 85 -42 51Z","#0a1745","#74ddff",2);
        shape("M-90 0 L-37 11 7 85 -42 51Z M0 10 L54 1 29 56 7 85Z","#15407c");
        shape("M-90 0 L-45 -36 -25 -32 -2 -86 48 -11 82 -9 94 8 -38 14Z","#3077a0");
        shape("M-90 0 L-45 -36 -32 -22 -47 -26 -38 14Z M-2 -86 L14 -1 48 -11Z","#84f9ff");
        shape("M-84 1 L-38 14 94 8 10 22Z","#fffac8");
        star(-2,-86,10,"#ffee9b");c.restore();
      }
      const planet=c.createLinearGradient(0,90,0,330);
      planet.addColorStop(0,"#a1f7ff");planet.addColorStop(.07,"#116baf");
      planet.addColorStop(.28,"#052460");planet.addColorStop(1,"#030921");
      shape("M-1500 430 Q0 -250 1500 430 L1500 3000 -1500 3000Z",planet,"#b2fcff",3);
      // 航路は雲の奥から手前へ伸びる。
      c.beginPath();
      for(let i=0;i<islands;i++){
        const r=i/(islands-1),x=Math.sin(i*.34)*r*256,y=97+154*r*r;
        c.lineTo(x,y);
      }
      c.lineWidth=1.5;c.strokeStyle="#84eeff77";c.stroke();
      for(let i=0;i<islands;i++){
        const r=i/(islands-1),x=Math.sin(i*.34)*r*256,y=97+154*r*r,k=ease((t-.065*i)/.6);
        glow(x,y,8+r*7,"#5fe6ff88");star(x,y,(4+8*r)*k,"#fff8cc");
      }
      for(let i=0;i<3;i++){
        loop(0,sun,62+i*36,62+i*36,0,"rgba(255,234,176,"+(.62*rise/(i+1))+")");
      }
      c.save();c.translate(0,92);c.scale(1+rise*.2,1+rise*.2);
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        shape("M25 0 L49 -58 46 -140 8 -208 65 -163 86 -72 63 -6Z","#0b224d","#acdfff",1.5);
        shape("M8 -208 L65 -163 86 -72 56 -143Z","#80eaf2");
        shape("M25 0 L49 -58 46 -140 59 -92 58 -35Z","#ffdf8a");
        shape("M48 -9 L70 -70 63 -110 78 -70Z","#34c3e8");
        star(8,-208,9,"#ffefa8");c.restore();
      }
      c.restore();
    }
    function coronation(t){
      const power=ease((t-1.7)/2.7),turn=t*.52;
      glow(0,0,315,"#7540eea0");
      for(let i=0;i<3;i++){
        loop(0,0,248-i*14,93+power*76,turn+i*tau/3,"#ffdb895d",1.7);
      }
      for(let i=0;i<islands*3;i++){
        const close=ease((t-i%islands*.045)/2.4),angle=tau*(i%islands)/islands+turn*(1-close)+i%3*.04;
        const r=(1-close)*495+142+i%3*16;
        const x=Math.cos(angle)*r,y=Math.sin(angle)*r;
        star(x,y,4+3*(i%3),["#9effff","#ffe077","#fff2c7"][i%3]);
      }
      c.save();c.scale(.12+.88*power,.12+.88*power);
      glow(0,0,175,"#ffbf5877");
      loop(0,0,127,127,0,"#ffdc88",2);loop(0,0,121,121,0,"#ffeac744",5);
      for(let i=0;i<12;i++){
        c.rotate(tau/12);shape("M-3 -126 L0 -148 3 -126Z","#ffe08b");
      }
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        shape("M0 -104 L45 -17 99 -65 70 60 0 87Z","#663188","#ffe894",3);
        shape("M0 -104 L45 -17 0 31Z","#ffd16a");
        shape("M0 -104 L12 -43 0 31Z","#fff6af");
        shape("M99 -65 L40 25 70 60Z","#ffb340");
        shape("M99 -65 L69 5 45 17Z","#fffeca");
        shape("M0 56 L80 22 71 58 0 85Z","#a75c2e");
        shape("M0 56 L80 22 73 38 0 72Z","#ffe08a");
        star(99,-65,17,"#fff9cc");c.restore();
      }
      glow(0,12,54,"#fffddb");star(0,10,51,"#fff8bf");star(0,-104,31,"#fffbd7");
      c.restore();
    }
    function constellations(t) {
      const open=ease((t-2.85)/1.55);
      lights.forEach((color,i)=>{
        const turn=tau*i/lights.length-Math.PI/2;
        function point(time) {
          const gather=ease((time-i*.17)/2.15);
          const angle=turn+gather*2.5+open*(tau-2.5);
          const radius=235*(1-gather)+open*(gold?204:171);
          return [radius*Math.cos(angle),radius*Math.sin(angle)-open*(gold?0:37)];
        }
        const [x,y]=point(t);
        c.save();
        if(t<4.4) {
          c.beginPath();
          for(let j=24;j>=0;j--) c.lineTo(...point(t-j*.023));
          c.lineWidth=3;c.strokeStyle=color+"aa";c.stroke();
        }
        glow(x,y,46,color+"b8");
        loop(x,y,12,12,0,color,1.5);
        star(x,y,26,color);star(x,y,12,"#fff");
        c.restore();
      });
    }

    return function draw(t) {
      if(!c) return;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w || !h) return;
      const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(1900000/(w*h)));
      const width=Math.round(w*ratio), height=Math.round(h*ratio);
      if(canvas.width!==width || canvas.height!==height) {
        canvas.width=width;canvas.height=height;
        c.setTransform(width/w,0,0,height/h,0,0);
      }
      const sky=c.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,gold?"#11072c":"#021333");
      sky.addColorStop(.52,gold?"#381758":"#093974");
      sky.addColorStop(1,"#03091c");
      c.fillStyle=sky;c.fillRect(0,0,w,h);
      const scale=Math.min(w/680,h/560);
      const reveal=ease((t-2.1)/1.45);
      c.save();c.translate(w/2,h*.5);
      // 薄い星雲の帯と、奥から浮かび上がる星。
      c.save();c.rotate(-.4);c.scale(Math.hypot(w,h)/540,h/760);
      glow(-187,-153,236,gold?"#aa63ed54":"#456aff68");
      glow(182,-102,222,gold?"#ff5d7436":"#32ebe549");
      for(let i=0;i<100;i++) {
        const x=(i*37.95)%540-270;
        const y=Math.sin(i*13.3)*Math.sin(i*.26)*96-145;
        c.fillStyle=i%5?"#d6faff77":"#ffedaa99";
        c.fillRect(x,y,.8,1.2);
      }
      c.restore();
      for(let i=0;i<210;i++) {
        const a=i*5.513,r=((i*139.133+t*9)%720)/720;
        star(Math.sin(a)*w*r,Math.cos(a)*h*r,1+i%3,i%7?"#d9eaff88":"#fff9b9");
      }
      c.scale(scale,scale);
      c.save();
      c.globalAlpha=reveal;
      c.scale(.72+.28*reveal,.72+.28*reveal);
      const age=Math.max(0,(t-2)*1.12);
      if(gold) coronation(age);else horizon(age);
      c.restore();
      glow(0,0,200,"#6ee8ff"+(Math.round((1-reveal)*150)).toString(16).padStart(2,"0"));
      constellations(t);
      c.restore();

      const launch=ease((t-1.76)/1.44);
      partner.style.width=(288-125*launch)*scale+"px";
      // 横長なら翼の右、縦長なら頭上を広めに使い、八つの光と重ねない。
      const x=launch*Math.min(300*scale,w/2-101*scale);
      const y=-launch*Math.min(218*scale,h/2-105*scale)+(28*(1-ease(t))-30*Math.sin(launch*Math.PI))*scale;
      partner.style.transform="translate(-50%,-50%) translate("+x+"px,"+y+"px) rotate("+(-12*launch)+"deg)";
    };
  }

  // 解放判定・記録・音は呼び出し元で管理。背後の結果や一覧は開いたままにする。
  window.playFinale=function(kind,options={}) {
    if(!["clear","perfect"].includes(kind) || !options || document.getElementById("finale")) return false;
    const islands=46, regions=8;
    const gold=kind==="perfect", {stars=gold?islands*3:islands,level}=options;
    if (gold && stars!==islands*3) return false;
    const rank=level ?? itemLevel("kiibo",stars);
    if(![1,2,3,4].includes(rank) || !window.KiiboArt) return false;
    const model=window.KiiboArt.create(rank,stars>=132);
    const dialog=document.createElement("dialog");
    dialog.id="finale";
    dialog.dataset.kind=kind;
    dialog.setAttribute("aria-label",gold?"すべての島でスターを三つずつ獲得":"全"+islands+"島クリア");
    dialog.innerHTML=`
      <div class="finaleStage" aria-hidden="true">
        <canvas></canvas><div class="finalePartner"></div>
        <img class="finaleSignal" src="assets/finale-signal.svg" alt="" hidden>
      </div>
      <div class="finaleCaption" aria-live="polite" aria-atomic="true"></div>
      <div class="finaleActions">
        <button type="button" data-action="skip">スキップ</button>
        <button type="button" data-action="close" hidden>戻る</button>
        <button type="button" data-action="replay" hidden>もう一度見る</button>
      </div>`;
    const find=s=>dialog.querySelector(s);
    const canvas=find("canvas"), partner=find(".finalePartner");
    const [skip,back,replay]=dialog.querySelectorAll("button");
    partner.append(model);
    if (gold) {
      try { window.mountTriumph?.(find(".finaleStage")); }
      catch { /* 集合絵がなくても終幕は最後まで再生する */ }
    }
    const draw=painter(canvas,partner,gold,islands);
    const captions=[
      [regions+"つの世界","キーボに光が集まる","符号の星雲の彼方で、ひとつの光がまたたく。"],
      gold?[[islands+"島 × ",starValue(3)],"天頂に集う星","三つずつ集めた星が、ひとつの冠に。"]:
           [islands+"の島","夜明けの航路","ひとつずつ結んだ光が、道になった。"],
      gold?[["完全達成　",starValue(islands*3)],"全"+islands+"島でマスター！","次はアリーナで、通信戦の自己ベストに挑戦。"]:
           ["全"+regions+"世界　踏破","全"+islands+"島クリア！","各島でマスターに再挑戦。すべてそろうと星の冠が輝く。"]
    ];
    const caption=find(".finaleCaption");
    const pages=captions.map(([stamp,title,note],part)=>{
      const page=document.createElement("div");
      page.innerHTML="<strong></strong><h2></h2><p></p>";
      page.querySelector("strong").append(...(Array.isArray(stamp) ? stamp : [stamp]));
      page.querySelector("h2").append(...levelParts(title));
      const text=page.querySelector("p");
      text.append(...levelParts(note));
      if(part===2) {
        const hint=document.createElement("span");
        hint.textContent="信号を受信！　アリーナ「星雲の通信塔」へ。";
        text.append(hint);
      }
      return page;
    });
    caption.append(...pages);
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    const events=new AbortController(), {signal}=events;
    let frame,started,hiddenAt,last,lock,scene,closed=false;
    function notify(name) {
      try { options[name]?.(kind); } catch { /* 音が使えなくても操作を継続 */ }
    }
    function render(t) {
      last=t;
      draw(t);
      const part=t===duration?2:t<2.7?0:1;
      if(part===scene) return;
      scene=part;
      model.dataset.motion=["boost","cheer","win"][part];
      // 先頭の字幕だけを表示し、読み上げる。
      caption.prepend(pages[part]);
      find(".finaleSignal").hidden=part!==2;
    }
    function stopAnimation(skipped) {
      cancelAnimationFrame(frame);
      render(duration);
      skip.hidden=true;back.hidden=replay.hidden=false;
      back.focus({preventScroll:true});
      lock=performance.now()+340;
      if(skipped) notify("onSkip");
    }
    function tick(now) {
      if(!dialog.open || document.hidden || scene===2) return;
      const t=(now-started)/1000;
      if(t>=duration) return stopAnimation(false);
      if(t-last>=1/30) render(t);
      frame=requestAnimationFrame(tick);
    }
    function start() {
      started=performance.now(); lock=started+340; hiddenAt=document.hidden?started:null;
      scene=-1;
      if(motion.matches) stopAnimation(false);
      else {
        skip.hidden=false;back.hidden=replay.hidden=true;
        skip.focus({preventScroll:true});
        render(0);
        frame=requestAnimationFrame(tick);
      }
      notify("onStart");
    }
    const resize=new ResizeObserver(()=>{ if(dialog.open) draw(last); });
    function close() {
      if(closed) return;
      closed=true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      events.abort();
      if(dialog.open) dialog.close();
      dialog.remove();
      notify("onClose");
    }
    function choose(action,event) {
      if(!dialog.open || performance.now()<lock) return;
      if(scene!==2) return stopAnimation(true);
      if(action==="replay") return start();
      // 閉じた直後の連打・長押しが下のボタンを決定するのを防ぐ。
      const guard=new AbortController();
      const absorb=e=>{
        if(e.type==="keydown" ? ["Enter","Escape"," "].includes(e.key) :
          event?.detail && Math.hypot(e.clientX-event.clientX,e.clientY-event.clientY)<44) {
          e.preventDefault();e.stopImmediatePropagation();
        }
      };
      for(const type of ["keydown","click"]) window.addEventListener(type,absorb,{capture:true,signal:guard.signal});
      setTimeout(()=>guard.abort(),340);
      close();
    }
    dialog.addEventListener("click",event=>{
      const action=event.target.dataset.action;
      if(action) choose(action,event);
    },{signal});
    dialog.addEventListener("cancel",event=>{event.preventDefault();choose("close");},{signal});
    dialog.addEventListener("close",close,{signal});
    document.body.append(dialog);
    try { dialog.showModal(); }
    catch { events.abort();dialog.remove();return false; }

    window.addEventListener("keydown",event=>{
      if(!dialog.open) return;
      event.stopImmediatePropagation();
      if(event.metaKey || event.altKey || event.ctrlKey || event.key==="Tab") return;
      event.preventDefault();
      if(event.repeat || event.isComposing) return;
      if(event.key==="Escape") choose("close");
      if(["Enter"," "].includes(event.key)) choose(document.activeElement?.dataset.action);
      if(scene===2 && ["ArrowRight","ArrowLeft"].includes(event.key))
        (event.key==="ArrowRight"?replay:back).focus({preventScroll:true});
    },{capture:true,signal});
    motion.addEventListener("change",()=>{if(motion.matches && scene!==2) stopAnimation(true);},{signal});
    document.addEventListener("visibilitychange",()=>{
      if(scene===2) return;
      if(document.hidden) { cancelAnimationFrame(frame); hiddenAt=performance.now(); }
      else if(hiddenAt!==null) {
        started+=performance.now()-hiddenAt;
        hiddenAt=null;
        frame=requestAnimationFrame(tick);
      }
    },{signal});
    resize.observe(canvas);
    start();
    return true;
  };
})();
