"use strict";

// 地形と航路は島の座標に固定。窓のそばの天体と浮遊物だけに視差を付ける。
(() => {
  const map=document.querySelector("#map"), journey=document.querySelector("#journey");
  const islands=document.querySelector("#islands"), roads=document.querySelector("#roads");
  if(!map || !journey || !islands || !roads) return;
  const layer=document.createElement("div");
  layer.id="horizon";
  layer.setAttribute("aria-hidden","true");
  journey.insertBefore(layer,roads);

  // 目印は遠景用の小さなベクター。全景サイズの描画面を作らない。
  const marks=[
    // 湖を見下ろす岩棚と航路灯
    `<path fill="#213d61" d="M0 213l71-57 53 29 35-21 40 24 45 5-57 63H0Z"/>
     <path fill="#507084" d="M71 156l53 29 35-21 40 24 45 5-61 9-37-14-33 13z"/>
     <path fill="#2a3552" d="M130 186l12-100h24l10 100zM134 85v-7h40v7z"/>
     <path fill="#d49d78" d="M156 87h10l10 99h-19z"/>
     <path fill="#ffedbe" d="M142 86h24l1 13h-27zm-4 39h32l2 15h-36zM143 55h22v21h-22z"/>
     <path fill="#26375c" d="M135 55l17-14 2-18 2 18 17 14zm5 21V55h4v21zm23 0V55h4v21z"/>
     <path fill="#fff5bd" opacity=".38" d="M148 68L0 45v40zM154 69l144-9v29z"/>
     <path stroke="#fbffc6" stroke-width="3" d="M138 68h34"/>`,
    // 成層圏に浮かぶ、欠けた天文環
    `<g fill="none" stroke="#ffdda4" transform="rotate(-32 150 130)">
       <circle cx="150" cy="130" r="106" stroke-dasharray="337 32 191 106" stroke-width="9"/>
       <circle cx="150" cy="130" r="95" stroke-width="5" stroke-dasharray="2 8"/>
       <ellipse cx="150" cy="130" rx="130" ry="48" stroke-width="2"/>
       <path d="M24 130h252M150 4v252" opacity=".6"/>
     </g>
     <path d="M116 149l7-51 9-3 3 33h9l6-83 7 83h8l6-49 8 4 6 66-35 66z" fill="#28305a"/>
     <path d="M116 149l34 17 35-17-35 66zM150 45l7 83-7 16z" fill="#8e6e96"/>
     <path d="M95 145l55-9 56 9-56 18zM150 101l8 29-8 17-8-17z" fill="#ffdc90"/>
     <path d="M100 162l9 14-8 8-6-15zm80 45l7-33 13-3-9 23z" fill="#deb6b6"/>`,
    // 環状の氷と衛星
    `<g transform="rotate(-23 150 130)">
       <circle cx="150" cy="130" r="79" fill="url(#hzIce)"/>
       <path fill="#c3faff" opacity=".28" d="M81 92q70 25 140 4-69 37-140-4M73 123q80 29 154-2-56 46-154 2"/>
       <path d="M74 115C-124 116 162 196 283 138Q314 116 226 115" fill="none" stroke="#94ffff" stroke-width="7"/>
       <path d="M77 110C-123 109 132 208 286 140Q320 110 224 110" fill="none" stroke="#e1ffff" stroke-width="2"/>
       <circle cx="49" cy="47" r="14" fill="url(#hzIce)"/>
     </g>`,
    // 翡翠色の軌道ステーション
    `<g transform="rotate(18 150 130)">
       <path d="M150 0v260" stroke="#77ffee" stroke-width="2"/>
       <path d="M142 53h16l8 110-16 69-16-69z" fill="#142759" stroke="#8affeb" stroke-width="3"/>
       <path fill="#59dfb5" d="M143 60h6v143l-11-42zm-90 55h194l-35 24H88z"/>
       <g fill="none" stroke="#0e2450" stroke-width="12">
         <ellipse cx="150" cy="128" rx="124" ry="30"/><ellipse cx="150" cy="83" rx="60" ry="15"/>
       </g>
       <g fill="none" stroke="#9bffda" stroke-width="4">
         <ellipse cx="150" cy="126" rx="124" ry="30"/><ellipse cx="150" cy="81" rx="60" ry="15"/>
         <ellipse cx="150" cy="134" rx="124" ry="30" stroke-dasharray="8 8"/>
       </g>
       <path fill="#ffeb93" d="M150 81l14 34-14 20-14-20zM13 124l12-17 11 17-11 15zM264 124l11-17 12 17-12 15z"/>
     </g>`,
    // 光の円盤と重力レンズ
    `<g transform="rotate(-21 150 130)">
       <circle cx="150" cy="130" r="123" fill="url(#hzFlare)"/>
       <circle cx="150" cy="130" r="68" fill="#070321" stroke="#ffd6a0" stroke-width="4"/>
       <path fill="#ff984f" d="M1 133Q71 127 83 97A74 74 0 0 1 217 97Q229 128 299 133Q212 140 205 109A62 62 0 0 0 95 109Q86 140 1 133"/>
       <path fill="#ffddae" d="M0 133q150-15 300 0Q132 172 0 133"/>
       <path stroke="#ff8297" stroke-width="2" fill="none" d="M22 144q144 37 256 0M6 141q135 26 286-2M56 107a96 96 0 0 1 184-12"/>
       <path stroke="white" stroke-width="4" d="M15 133h270"/>
     </g>`
  ];
  const defs=`<svg width="0" height="0"><defs>
    <radialGradient id="hzIce" cx="73%" cy="22%" r="78%">
      <stop stop-color="#ccfaff"/><stop offset=".49" stop-color="#68aefe"/>
      <stop offset=".75" stop-color="#474bba"/><stop offset="1" stop-color="#241757"/>
    </radialGradient>
    <radialGradient id="hzFlare">
      <stop offset=".46" stop-color="#ff8c48"/><stop offset=".63" stop-color="#ff593c" stop-opacity=".7"/>
      <stop offset="1" stop-color="#b00096" stop-opacity="0"/>
    </radialGradient>
  </defs></svg>`;

  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const quality=document.querySelector("#quality");
  // 下から順に並ぶ等間隔の段。再挑戦だけの島は上側にあり、この配列に含めない。
  const planes=[];
  let height=0, stride=0, bottom=0, previous=0, first=-1;
  let slow=0, lastTime=0, timer=0;

  function place(index,offset) {
    const plane=planes[index];
    if(!plane || plane.offset===offset) return;
    plane.offset=offset;
    if(plane.far) plane.far.style.transform=offset ? "translateY("+(-offset)+"px)" : "";
    if(plane.near) plane.near.style.transform=offset ?
      "translateY("+Math.round(offset*.65)+"px) rotate("+(offset/height*70).toFixed(1)+"deg)" : "";
  }
  function reset() {
    if(first>=0) {
      place(first,0);
      place(first+1,0);
      first=-1;
    }
  }
  function paint(top) {
    if(!stride || document.hidden || layer.classList.contains("hzStill")) return;
    const row=(bottom-top)/stride;
    const i=Math.max(0,Math.floor(row));
    if(first!==i) {
      if(first>=0) {
        if(first<i || first>i+1) place(first,0);
        if(first+1<i || first+1>i+1) place(first+1,0);
      }
      first=i;
    }
    // 中央で島と同じ高度を通り、隣の段まで離れると元の座標に戻る。
    for(let n=i;n<=i+1;n++) {
      const d=row-n;
      place(n,Math.abs(d)<1 ? Math.round(Math.sin(d*Math.PI)*height*.105) : 0);
    }
  }
  function scroll() {
    if(!stride || document.hidden || layer.classList.contains("hzStill")) return;
    const top=map.scrollTop, delta=Math.abs(top-previous);
    previous=top;
    const now=performance.now();
    slow=now-lastTime>32 && now-lastTime<100 ? slow+1 : 0;
    lastTime=now;
    // フリックや処理落ちが続く間は地図のスクロールを優先。停止後に一度だけ合わせる。
    if(timer || delta>height*.21 || slow>=2) {
      clearTimeout(timer);
      timer=setTimeout(()=>{
        timer=0;
        slow=0;
        paint(previous);
      },100);
      return;
    }
    paint(top);
  }
  function refresh() {
    clearTimeout(timer);
    timer=lastTime=slow=0;
    const still=reduced.matches || quality?.value==="0";
    layer.classList.toggle("hzStill",still);
    if(document.hidden) return;
    height=map.clientHeight-document.getElementById("mapActions").offsetHeight;
    bottom=journey.offsetHeight-height;
    stride=planes.length>1 ? journey.offsetHeight*(planes[0].y-planes[1].y)/100 : 0;
    previous=map.scrollTop;
    if(still || !height || !stride) reset();
    else paint(previous);
  }
  function rebuild() {
    const lookup=new Map(ascentBands(worlds).flat().map(({key,w})=>[key,w]));
    const rows=new Map();
    for(const node of islands.children) {
      if(!node.matches("button.island[data-stage]:not(.replayOnly)")) continue;
      const w=lookup.get(node.dataset.stage);
      if(w===undefined || rows.has(node.dataset.band)) continue;
      rows.set(node.dataset.band,{w,y:parseFloat(node.style.top)});
    }
    planes.length=0;
    first=-1;
    layer.replaceChildren();
    if(!rows.size) return;
    const edge=parseFloat(journey.style.getPropertyValue("--replay-edge")) || 0;
    layer.style.top=edge+"%";
    layer.insertAdjacentHTML("beforeend",defs);
    let last=-1,step=0;
    for(const {w,y} of rows.values()) {
      const first=last!==w;
      if(first) step=0;
      const band=document.createElement("div");
      band.className="hzBand";
      band.dataset.hz=w;
      band.style.top=(y-edge)/(100-edge)*100+"%";
      if(step%2) band.classList.add("hzEast");
      if(step) band.classList.add("hzHigh");
      const far=document.createElement("div"), near=document.createElement("div");
      far.className="hzFar";
      near.className="hzNear";
      if(step % (w===4 ? 4 : 3) === 0) {
        far.innerHTML='<svg viewBox="0 0 300 260">'+(w===7 ? "" : marks[Math.min(w,marks.length-1)])+'</svg>';
      } else if(w) {
        const moon=document.createElement("i");
        moon.className="hzMoon";
        far.append(moon);
      }
      planes.push({y,offset:0,far:w ? far.firstElementChild : null,near:w ? near : null});
      band.append(far,near);
      if(first) {
        const gate=document.createElement("div");
        gate.className="hzGate";
        const label=document.createElement("b");
        label.textContent="WORLD "+String(w+1).padStart(2,"0")+"　"+worlds[w].name;
        gate.append(label);
        band.append(gate);
      }
      layer.append(band);
      last=w;
      step++;
    }
    refresh();
  }
  const sizes=new ResizeObserver(refresh);
  sizes.observe(map);
  sizes.observe(journey);
  map.addEventListener("scroll",scroll,{passive:true});
  document.addEventListener("visibilitychange",refresh);
  new MutationObserver(rebuild).observe(islands,{childList:true});
  reduced.addEventListener("change",refresh);
  quality?.addEventListener("change",refresh);
  refresh();
  if(islands.childElementCount) rebuild();
})();
