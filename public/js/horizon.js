"use strict";

// 道と島は地図自身の中景。遠くの目印と手前の地形だけをスクロール量で動かす。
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
  let planes=[],frame=0, h=0, height=0, center=0;
  function rebuild() {
    const lookup=new Map(ascentBands(worlds).flat().map(({key,w})=>[key,w]));
    const rows=new Map();
    for(const node of islands.children) {
      if(!node.matches("button.island[data-stage]:not(.replayOnly)")) continue;
      const w=lookup.get(node.dataset.stage);
      if(w===undefined || rows.has(node.dataset.band)) continue;
      rows.set(node.dataset.band,{w,y:parseFloat(node.style.top)});
    }
    planes=[];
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
        far.innerHTML='<svg viewBox="0 0 300 260">'+marks[Math.min(w,marks.length-1)]+'</svg>';
      }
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
      // 岩棚・航路灯・森は同じ地面に固定。広い星空や光彩もスクロールに任せる。
      if(w || step) planes.push({at:y/100,mark:far.firstElementChild,near});
      last=w;
      step++;
    }
    refresh();
  }
  function paint() {
    frame=0;
    if(document.hidden || !h) return;
    // 前景の半径は最大 .4 画面。逆方向の古い移動量が残っても窓に入る前に更新する。
    const reach=h*1.1;
    for(const {at,mark,near} of planes) {
      const distance=at*height-center;
      if(distance > reach) continue;
      if(distance < -reach) break; // 下から上へ格納
      if(mark) mark.style.transform="translateY("+Math.round(-distance*.28)+"px)";
      near.style.transform="translateY("+Math.round(distance*.16)+"px)";
    }
  }
  function schedule() {
    if(!h || document.hidden || layer.classList.contains("hzStill")) return;
    // 高度計などの書き換え後にレイアウトを読み直さず、最後の位置でまとめて描く。
    center=map.scrollTop+h/2;
    if(!frame) frame=requestAnimationFrame(paint);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    frame=0;
    // 縦から横に回したとき、遠くの段に以前の大きな移動量を残さない。
    const next=map.clientHeight;
    if(next && next!==h) {
      for(const {mark,near} of planes) {
        if(mark) mark.style.transform="";
        near.style.transform="";
      }
    }
    h=next;
    height=journey.offsetHeight;
    layer.classList.toggle("hzStill",reduced.matches || quality?.value==="0");
    schedule();
  }
  new MutationObserver(rebuild).observe(islands,{childList:true});
  const sizes=new ResizeObserver(refresh);
  sizes.observe(map);
  sizes.observe(journey);
  map.addEventListener("scroll",schedule,{passive:true});
  document.addEventListener("visibilitychange",refresh);
  reduced.addEventListener("change",refresh);
  quality?.addEventListener("change",refresh);
  if(islands.childElementCount) rebuild();
})();
