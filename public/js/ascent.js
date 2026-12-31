"use strict";

// 地図を組み直した直後に呼ぶ。島の順番や、到着後に開く画面はゲーム側が決める。
(() => {
  let moving=false, altitude;
  const clamp=(x,max=1)=>Math.max(0,Math.min(max,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const island=(map,key)=>Array.from(map.querySelectorAll("#islands > .island[data-stage]"))
    .find(node=>node.dataset.stage===key);

  // ボタンの中心をスクロール内容の座標に直す。窓の枠や地図の余白も含めて測る。
  function point(node,map,rect) {
    const box=node.getBoundingClientRect();
    return {
      x:box.left+box.width/2-rect.left-map.clientLeft+map.scrollLeft,
      y:box.top+box.height/2-rect.top-map.clientTop+map.scrollTop,
      size:Math.max(box.width,box.height)
    };
  }
  function viewport(map) {
    // 背景が透けるメニューを除いた窓の中央に島を合わせる。
    const w=map.clientWidth, inset=document.getElementById("mapActions")?.offsetHeight || 0;
    const h=map.clientHeight-inset;
    return {w,h,center:inset+h/2,maxX:map.scrollWidth-w,maxY:map.scrollHeight-map.clientHeight};
  }
  function place(map,view,x,y) {
    const left=clamp(x-view.w/2,view.maxX), top=clamp(y-view.center,view.maxY);
    if (left===view.left && top===view.top) return;
    map.scrollTo({left,top,behavior:"instant"});
    altitude?.paint(top);
    view.left=left;
    view.top=top;
  }
  window.centerAscent=function centerAscent(key) {
    const map=document.getElementById("map");
    const node=map && island(map,key);
    if (moving || !node || !map.clientHeight) return false;
    const p=point(node,map,map.getBoundingClientRect());
    place(map,viewport(map),p.x,p.y);
    altitude?.anchor();
    return true;
  };

  // 自動移動や復帰時の位置を基準にする。遅れて届く scroll も手動操作と混同しない。
  window.anchorAscent=()=>altitude?.anchor();
  window.settleAscent=()=>altitude?.settle();
  window.syncAltitude=function syncAltitude(selectCenter) {
    altitude?.dispose();
    altitude=null;
    const rail=document.getElementById("altitudeRail");
    const map=document.getElementById("map"), journey=document.getElementById("journey");
    if (!rail || !map || !journey) return;
    const events=new AbortController();
    const {signal}=events;
    rail.setAttribute("role","scrollbar");
    rail.setAttribute("aria-label","縮尺地図　上下で移動、Enter でレベルを選択");
    rail.setAttribute("aria-controls","map");
    rail.setAttribute("aria-orientation","vertical");
    rail.setAttribute("aria-valuemin","0");
    rail.innerHTML='<span class="altitudeScale" aria-hidden="true"><i></i></span>'+
      '<span class="altitudeThumb" aria-hidden="true"></span>';
    const surface=document.getElementById("mapSurface");
    const scale=rail.firstElementChild, fill=scale.firstElementChild, thumb=rail.lastElementChild;
    let limit=0, track=0, height=0, pointer=null, origin=0, lastTop=-1, replayEnd=0;
    let timer, touching=false, anchored=map.scrollTop;
    function anchor() {
      clearTimeout(timer);
      anchored=map.scrollTop;
    }
    function settle() {
      if (moving || anchored===map.scrollTop || !map.clientHeight) return false;
      if (document.querySelector("dialog[open]")) return false;
      anchor();
      return selectCenter?.();
    }
    function schedule(top=map.scrollTop) {
      clearTimeout(timer);
      if (!touching && !moving && pointer===null && anchored!==top) timer=setTimeout(settle,140);
    }
    let regions=[], surfaceTop=0;
    function paint(top) {
      const value=Math.round(clamp(top,limit));
      if (value===lastTop) return;
      lastTop=value;
      // 航路の前景だけをメニューの下で切る。背景はネイティブスクロールに任せる。
      if (surface) surface.style.clipPath="inset("+Math.max(0,value-surfaceTop)+"px 0 0)";
      const ratio=limit ? value/limit : 1;
      thumb.style.transform="translate3d(-50%,"+track*ratio+"px,0)";
      fill.style.transform="scaleY("+(1-ratio)+")";
      rail.setAttribute("aria-valuenow",value);
      const replay=value<replayEnd;
      thumb.classList.toggle("replayOnly",replay);
      const position=limit ? "開いた範囲の下から "+Math.round((1-ratio)*100)+"%" : "スクロール不要";
      const zone=regions.find(r=>ratio<=r.end);
      const text=(zone?.name ? zone.name+"　" : "")+position+(replay ? "　再挑戦の島" : "");
      if (rail.getAttribute("aria-valuetext")!==text) rail.setAttribute("aria-valuetext",text);
    }
    function release() {
      if (pointer!==null && rail.hasPointerCapture(pointer)) rail.releasePointerCapture(pointer);
      pointer=null;
    }
    function lock() {
      const disabled=moving || !limit;
      if (disabled) release();
      rail.setAttribute("aria-disabled",String(disabled));
      rail.tabIndex=disabled ? -1 : 0;
    }
    function measure() {
      const nodes=journey.querySelectorAll("#islands > .island[data-stage]");
      const view=viewport(map), nextTrack=scale.getBoundingClientRect().height;
      if (view.h!==height || nextTrack!==track) release();
      height=view.h;
      surfaceTop=journey.offsetTop-(map.clientHeight-height);
      track=nextTrack;
      limit=height && track && nodes.length>1 ? Math.max(0,view.maxY) : 0;
      rail.setAttribute("aria-valuemax",limit);
      lock();
      // 同じ高さの分岐は一つの目盛りにまとめる。島の位置はスクロール中に再計測しない。
      const marks=[fill];
      replayEnd=0;
      regions=[];
      if (height && nodes.length) {
        const rect=map.getBoundingClientRect();
        const positions=Array.from(nodes,node=>({
          top:clamp(point(node,map,rect).y-view.center,limit),
          zone:node.dataset.zone,
          band:node.dataset.band,
          replay:node.classList.contains("replayOnly")
        })).sort((a,b)=>a.top-b.top).filter(({top,band},i,all)=>
          !i || (band===undefined ? top-all[i-1].top>1 : band!==all[i-1].band));
        // 閲覧位置に最も近い段で再挑戦を示す。飛び地は本線の上に並ぶ。
        const first=positions.findIndex(p=>!p.replay);
        if (first>0) replayEnd=(positions[first-1].top+positions[first].top)/2;
        // 解放済みの段の中点を境界にする。飛び地には新しい地域の情報を載せない。
        for (const pos of positions) {
          const zone=pos.replay ? "replay" : pos.zone;
          const ratio=limit ? pos.top/limit : 1;
          const last=regions.at(-1);
          if (!last || last.zone!==zone) {
            const start=last ? (last.last+ratio)/2 : 0;
            if(last) last.end=start;
            const name=pos.zone!=null ? worlds[pos.zone].name : "";
            regions.push({zone,start,end:1,name});
          }
          regions.at(-1).last=ratio;
        }
        for(const {zone,start,end} of regions) {
          const strip=document.createElement("span");
          strip.className="atlasStrip";
          strip.dataset.zone=zone ?? "0";
          if(end===1) strip.dataset.last="";
          strip.style.top=start*100+"%";
          strip.style.bottom=(1-end)*100+"%";
          marks.push(strip);
        }
        // 低い画面でも段を間引かず、目盛りのほうを小さくする。
        let previous=-Infinity, spacing=Infinity;
        for (const {top,replay} of positions) {
          if (!limit) break;
          const y=top/limit*track;
          spacing=Math.min(spacing,y-previous);
          const mark=document.createElement("span");
          mark.className=replay ? "altitudeMark replayOnly" : "altitudeMark";
          mark.style.top=y+"px";
          marks.push(mark);
          previous=y;
        }
        scale.style.setProperty("--mark-scale",Math.min(1,spacing/15));
      }
      scale.replaceChildren(...marks);
      lastTop=-1;
      paint(map.scrollTop);
    }
    function scroll(top) {
      if (moving || !limit) return;
      top=clamp(top,limit);
      map.scrollTo({top,behavior:"instant"});
      paint(top);
    }
    function seek(y) {
      scroll((y-origin)/track*limit);
    }
    rail.addEventListener("pointerdown",event=>{
      if (moving || !limit || pointer!==null || event.button!==0 || !event.isPrimary) return;
      event.preventDefault();
      rail.focus({preventScroll:true});
      pointer=event.pointerId;
      rail.setPointerCapture(pointer);
      const box=thumb.getBoundingClientRect();
      const grab=event.clientY>=box.top && event.clientY<=box.bottom ? event.clientY-box.top-box.height/2 : 0;
      origin=scale.getBoundingClientRect().top+grab;
      seek(event.clientY);
    },{signal});
    rail.addEventListener("pointermove",event=>{
      if (event.pointerId===pointer) seek(event.clientY);
    },{signal});
    for (const name of ["pointerup","pointercancel","lostpointercapture"]) {
      rail.addEventListener(name,event=>{if (event.pointerId===pointer) { release(); schedule(); }},{signal});
    }
    rail.addEventListener("wheel",event=>{
      if (moving || !limit || event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      const unit=event.deltaMode===2 ? height : event.deltaMode===1 ? 18 : 1;
      scroll(map.scrollTop+event.deltaY*unit);
    },{passive:false,signal});
    rail.addEventListener("keydown",event=>{
      if (moving || event.ctrlKey || event.metaKey || event.altKey) return;
      event.stopPropagation();
      if (event.key==="Enter") {
        event.preventDefault();
        if (!event.repeat && !touching && pointer===null && !document.querySelector("dialog[open]")) {
          settle();
          document.getElementById("start")?.click();
        }
        return;
      }
      const line=height*.8, page=height*.85;
      const delta={ArrowDown:line,ArrowUp:-line,ArrowRight:line,ArrowLeft:-line,
        PageDown:page,PageUp:-page,Home:-limit,End:limit," ":event.shiftKey ? -page : page}[event.key];
      if (typeof delta!=="number") return;
      event.preventDefault();
      scroll(map.scrollTop+delta);
    },{signal});
    // Tab で画面外のボタンへ移るとブラウザが自動でスクロールする。
    // その位置を基準にし、選んだ入口からフォーカスを奪わない。
    let tabbing=false;
    document.addEventListener("keydown",event=>{ tabbing=event.key==="Tab"; },{capture:true,signal});
    document.addEventListener("keyup",()=>{ tabbing=false; },{signal});
    map.addEventListener("focusin",event=>{
      if (tabbing && event.target.matches("button")) anchor();
    },{signal});
    // 指を置いたまま止めたり逆方向に戻す途中では選択を動かさない。
    // ネイティブのパン・慣性はブラウザに任せ、離した後の scroll でも待ち直す。
    for (const type of ["touchstart","touchend","touchcancel"]) {
      map.addEventListener(type,event=>{
        touching=Array.from(event.touches).some(t=>map.contains(t.target));
        schedule();
      },{passive:true,signal});
    }
    map.addEventListener("scroll",()=>{
      const top=map.scrollTop;
      paint(top);
      schedule(top);
    },{passive:true,signal});
    // スクロール直後にヘルプなどを開いた場合は地図に戻ってから判定する。
    document.addEventListener("close",()=>schedule(),{capture:true,signal});
    const observer=new ResizeObserver(measure);
    for (const node of [map,journey,rail]) observer.observe(node);
    altitude={paint,measure,lock,anchor,settle,dispose(){
      clearTimeout(timer);
      release();
      observer.disconnect();
      events.abort();
    }};
    measure();
  };

  // 地図の上を走る光。全景サイズの描画バッファを作らず、小さな要素だけを動かす。
  function beacon(journey) {
    const layer=document.createElement("div");
    layer.className="ascentBeacon";
    layer.setAttribute("aria-hidden","true");
    layer.style.cssText="position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:4";
    function add(css) {
      const el=document.createElement("span");
      el.style.cssText="position:absolute;left:0;top:0;will-change:transform,opacity;"+css;
      layer.append(el);
      return el.style;
    }
    const ring=add("box-sizing:border-box;width:96px;height:96px;border-radius:50%;border:2px solid #fff8be;"+
      "box-shadow:0 0 12px #4effff,inset 0 0 14px #4effff");
    const tail=add("width:128px;height:10px;transform-origin:100% 50%;border-radius:100%;"+
      "background:linear-gradient(90deg,transparent,#48faffaa 54%,#fff9b3);box-shadow:0 0 12px #51efff77");
    const star=add("width:48px;height:48px;background:radial-gradient(circle,#fff 12%,#fff8a6 23%,#55ffff77 43%,transparent 70%)");
    const rays=add("width:32px;height:32px;background:white;clip-path:polygon(50% 0,61% 38%,100% 50%,61% 62%,50% 100%,39% 62%,0 50%,39% 38%)");
    journey.append(layer);
    return {layer,ring,tail,star,rays};
  }

  // 二度目のタップが、同じ場所に現れた次のボタンに届くのを防ぐ。
  function guardTap(event) {
    if (!event.detail) return;
    function guard(next) {
      if (next.detail && Math.hypot(next.clientX-event.clientX,next.clientY-event.clientY)<36) {
        next.preventDefault();
        next.stopImmediatePropagation();
        clearTimeout(timer);
        timer=setTimeout(release,320);
      }
    }
    document.addEventListener("click",guard,true);
    let timer=setTimeout(release,320);
    function release() { document.removeEventListener("click",guard,true); }
  }

  // 最初のキーはゲーム側でスキップに使う。押し続けても次の画面を操作しない。
  function guardRepeat(event) {
    if (event.repeat || !["Escape","Enter"," "].includes(event.key)) return;
    const held=new AbortController();
    const options={signal:held.signal,capture:true};
    const stop=()=>held.abort();
    window.addEventListener("keydown",next=>{
      if (next.key!==event.key) return;
      if (!next.repeat) return stop();
      next.preventDefault();
      next.stopImmediatePropagation();
    },options);
    window.addEventListener("keyup",next=>{if (next.key===event.key) stop();},options);
    window.addEventListener("blur",stop,{signal:held.signal});
  }

  window.flyAscent=function flyAscent(fromKey,toKey,arrive) {
    if (moving) return false;
    const map=document.getElementById("map"), world=document.getElementById("world");
    const journey=map?.querySelector(":scope > #journey");
    const skip=document.getElementById("skipTrip"), header=document.querySelector("header");
    const from=journey && island(map,fromKey), to=journey && island(map,toKey);
    if (!world || !skip || !from || !to || from===to || !map.clientHeight) {
      window.centerAscent(toKey);
      arrive();
      return true;
    }

    moving=true;
    altitude?.lock();
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    const controls=[header,world].filter(Boolean).map(el=>[el,el.inert]);
    const previous=document.activeElement;
    const overflow=["overflow-x","overflow-y"].map(name=>
      [name,map.style.getPropertyValue(name),map.style.getPropertyPriority(name)]);
    document.body.classList.add("travel");
    for (const [el] of controls) el.inert=true;
    for (const [name] of overflow) map.style.setProperty(name,"hidden","important");
    skip.hidden=false;
    const light=beacon(journey);
    const passenger=typeof kiibo==="undefined" ? null : kiibo.board(light.layer);
    let start,end,view,offset,dx,dy,bend,lead,distance;
    let raf,last=null,time=0,dirty=true,done=false;
    function measure() {
      const rect=map.getBoundingClientRect();
      view=viewport(map);
      start=point(from,map,rect);
      end=point(to,map,rect);
      const layer=light.layer.getBoundingClientRect();
      offset={x:layer.left-rect.left-map.clientLeft+map.scrollLeft,
        y:layer.top-rect.top-map.clientTop+map.scrollTop};
      dx=end.x-start.x;
      dy=end.y-start.y;
      distance=Math.hypot(dx,dy);
      // 横移動は少し上に弧を描き、縦移動は窓の中央側にふくらませる。
      const arc=Math.min(76,Math.min(view.w,view.h)*.13,distance*.24);
      bend=Math.abs(dx)>Math.abs(dy) ? {x:0,y:start.y-offset.y<arc+24 ? arc : -arc} :
        {x:start.x<view.w/2 ? arc : -arc,y:0};
      lead=Math.min(.1,view.h*.10/Math.max(1,distance));
      dirty=false;
    }
    measure();
    const duration=560+Math.min(660,distance/Math.max(1,view.h)*390);
    const delay=160, hold=260;
    function draw() {
      if (dirty) measure();
      const still=motion.matches;
      const p=still ? 1 : clamp((time-delay)/duration);
      const t=p*p*(3-2*p);
      const wave=Math.sin(t*Math.PI);
      const u=t+lead*wave;
      const arc=4*u*(1-u);
      const x=mix(start.x,end.x,u)+bend.x*arc-offset.x;
      const y=mix(start.y,end.y,u)+bend.y*arc-offset.y;
      place(map,view,mix(start.x,end.x,t),mix(start.y,end.y,t));
      const at="translate3d("+x+"px,"+y+"px,0) translate(-50%,-50%)";
      const turn=Math.atan2(dy+bend.y*(4-8*u),dx+bend.x*(4-8*u));
      const fade=still ? 0 : clamp((time-delay-duration)/hold);
      const pulse=still ? 0 : p<.5 ? clamp(time/delay) : fade;
      const size=mix(start.size,end.size,u);
      if (passenger) passenger.style.transform=at;
      light.ring.transform=at+" scale("+Math.min(2.7,size/80)*(1+pulse*.28)+")";
      light.ring.opacity=still ? .85 : (1-pulse)*Math.max(0,1-8*wave);
      light.star.transform=light.rays.transform=at+" rotate("+u*180+"deg)";
      light.star.opacity=light.rays.opacity=still ? 0 : 1-fade;
      const length=Math.min(wave,distance*u/128);
      light.tail.transform="translate3d("+(x-128)+"px,"+(y-5)+"px,0) rotate("+turn+"rad) scaleX("+length+")";
      light.tail.opacity=still ? 0 : wave;
    }

    function finish(event) {
      if (done) return;
      done=true;
      if (event) {
        event.preventDefault();
        event.stopPropagation();
        guardTap(event);
      }
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("resize",resize);
      motion.removeEventListener("change",finishMotion);
      skip.removeEventListener("click",finish);
      skip.removeEventListener("keydown",guardRepeat);
      if (passenger) kiibo.land(to);
      light.layer.remove();
      skip.hidden=true;
      document.body.classList.remove("travel");
      for (const [name,value,priority] of overflow) map.style.setProperty(name,value,priority);
      for (const [el,inert] of controls) el.inert=inert;
      moving=false;
      altitude?.measure();
      // 移動用の窓と通常時の窓は高さが違うことがある。通常の寸法で最後に合わせる。
      window.centerAscent(toKey);
      const target=island(map,toKey);
      (target && !target.disabled ? target : previous)?.focus({preventScroll:true});
      arrive();
    }
    function tick(now) {
      if (done || document.hidden) return;
      if (last!==null) time+=Math.max(0,now-last);
      last=now;
      if (time>=(motion.matches ? hold : delay+duration+hold)) return finish();
      draw();
      raf=requestAnimationFrame(tick);
    }
    function resize() { dirty=true; }
    function visibility() {
      cancelAnimationFrame(raf);
      last=null;
      dirty=true;
      if (!document.hidden) raf=requestAnimationFrame(tick);
    }
    function finishMotion() { finish(); }
    const observer=new ResizeObserver(resize);
    observer.observe(map);
    observer.observe(journey);
    window.addEventListener("resize",resize);
    document.addEventListener("visibilitychange",visibility);
    motion.addEventListener("change",finishMotion);
    skip.addEventListener("click",finish);
    skip.addEventListener("keydown",guardRepeat);
    draw();
    skip.focus({preventScroll:true});
    if (!done && !document.hidden) raf=requestAnimationFrame(tick);
    return true;
  };
})();
