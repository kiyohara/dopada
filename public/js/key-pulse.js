"use strict";

// 画面の大きさに依存しない鍵盤内の座標。レイアウトを読み戻さずに波面を求める。
window.keyPulse=(()=>{
  const board=document.getElementById("keyboard");
  const quiet=matchMedia("(prefers-reduced-motion: reduce)");
  const animations=[];
  const pictures=new Map();
  let caps=[];
  function readKeys() {
    caps=Array.from(board.querySelectorAll(".key[data-key]"),node=>({
      node, key:node.dataset.key,
      x:(parseFloat(node.style.left)+parseFloat(node.style.width)/2)*15/95,
      y:(parseFloat(node.style.top)+parseFloat(node.style.height)/2)*6.1/97
    }));
  }
  function clear() {
    for (const anim of animations) anim.cancel();
    animations.length=0;
  }
  function pulse(key,level=0) {
    clear();
    if (!key || !board || document.hidden || !document.body.classList.contains("playing")) return;
    if (!caps[0]?.node.isConnected) readKeys();
    const origin=caps.find(c=>c.key===key);
    if (!origin || origin.node.classList.contains("mistyped")) return;
    const lite=document.body.classList.contains("lightFX") || document.getElementById("quality")?.value==="0";
    const rank=quiet.matches ? 0 : Math.min(lite ? 4 : 8,Math.max(0,Math.trunc(level)||0));
    const radius=[0,0,1.1,1.66,3.18,3.18,6,8,Infinity][rank];
    const off={outlineColor:"transparent"};
    const front={outlineColor:"var(--pulseFront)"};
    const echo={outlineColor:"var(--pulseEcho)",outlineOffset:".22rem"};
    for (const cap of caps) {
      const source=cap===origin;
      const dy=Math.abs(cap.y-origin.y);
      const distance=Math.hypot(cap.x-origin.x,dy);
      if (!source && (distance>radius || rank===2 && dy>.4 ||
          rank===6 && distance>3.18 && dy>1.6 || cap.node.classList.contains("mistyped"))) continue;
      // 既存の光や押下とは別の外周だけを描く。次の正解で遅延中の波も取り消す。
      const frames=quiet.matches ? [front,front] : [
        ...(source ? [] : [off]),front,...(rank===5 || rank>=7 ? [off,echo] : rank ? [echo] : []),off
      ];
      animations.push(cap.node.animate(frames,{
        duration:quiet.matches ? 130 : rank>=5 ? 315 : 215,
        delay:Math.round(distance*(rank>=7 ? 22 : 37)),id:"keyPulse"
      }));
    }
  }
  // 一覧と解放の絵は標準色。購入した外観は実際の打鍵時にだけ使用する。
  pulse.art=level=>{
    const rank=Math.min(8,Math.max(0,Math.trunc(level)||0));
    if (!pictures.has(rank)) {
      let rings="";
      for (let i=0;i<rank;i++) {
        const r=64+15*i;
        rings+='<ellipse rx="'+r+'" ry="'+r*.55+'" stroke="'+(i%2?"#af9aff":"#75ffed")+
          '" stroke-width="4" fill="none" stroke-dasharray="'+(i%2?"15 7":"none")+'"/>';
      }
      pictures.set(rank,"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-190 -130 380 260">
        <defs><linearGradient id="face" x2=".3" y2="1"><stop stop-color="#dfffff"/><stop offset=".33" stop-color="#5bcbff"/><stop offset="1" stop-color="#301a9e"/></linearGradient>
        <radialGradient id="rim"><stop stop-color="#95ffff"/><stop offset="1" stop-color="#076def" stop-opacity="0"/></radialGradient></defs>
        <g transform="rotate(-14)"><ellipse rx="190" ry="103" fill="url(#rim)"/>${rings}
        <path fill="#131255" stroke="#d4ffff" stroke-width="3" d="M-55-26 0-53 55-26V16L0 48 -55 16Z"/>
        <path fill="url(#face)" stroke="#d4ffff" stroke-width="3" d="M-55-26 0-53 55-26 0 3Z"/>
        <path fill="url(#face)" d="M0 4V43L51 14V-21Z"/>
        <path fill="#fff" d="M0-49 6-29 32-25 6-21 0-2 -6-21 -32-25 -6-29Z"/></g></svg>`));
    }
    return pictures.get(rank);
  };
  quiet.addEventListener("change",clear);
  document.addEventListener("visibilitychange",clear);
  return pulse;
})();
