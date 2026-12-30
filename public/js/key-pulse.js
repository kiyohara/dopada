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
      // 一輪目からキーを囲む余韻を残し、段階に応じて波面を増やす。
      const count=rank && Math.max(3,rank);
      const rings=Array.from({length:count},(_,i)=>{
        const r=106+70*i/(count-1);
        const echo=rank<3 && (i===0 || rank===1 && i===2);
        const violet=rank<3 ? i===2 : i%2===1;
        return `<ellipse rx="${r}" ry="${r*.58}" stroke="${violet?"#d5baff":"#8afff4"}"
          stroke-width="${echo?4:rank<5?6:3.5}" opacity="${echo ? .62 : 1}"
          stroke-dasharray="${violet && !echo?"18 7":"none"}"/>`;
      });
      pictures.set(rank,"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-190 -130 380 260">
        <defs>
          <radialGradient id="rim"><stop stop-color="#81ffff"/><stop offset=".56" stop-color="#1b49c8" stop-opacity=".8"/>
            <stop offset="1" stop-color="#0b196e" stop-opacity="0"/></radialGradient>
          <linearGradient id="face" x2=".3" y2="1"><stop stop-color="white"/><stop offset=".55" stop-color="#bcffff"/>
            <stop offset="1" stop-color="#54c7ff"/></linearGradient>
          <linearGradient id="wall" x2="0" y2="1"><stop stop-color="#348dff"/><stop offset=".7" stop-color="#2633ac"/>
            <stop offset="1" stop-color="#101348"/></linearGradient>
        </defs>
        <g transform="rotate(-8)">
          <ellipse cy="10" rx="189" ry="111" fill="url(#rim)"/>
          <g transform="translate(0 10)" fill="none">
            ${rings.join("")}
          </g>
          <path fill="url(#wall)" stroke="#a2faff" stroke-width="3"
            d="M-49-68H49Q56-68 60-55L79 42Q82 63 61 63H-61Q-82 63-79 42L-60-55Q-56-68-49-68Z"/>
          <path fill="#121d68" d="M-58-53L-77 43Q-78 55-67 58L-52 18ZM58-53L77 43Q78 55 67 58L52 18Z"/>
          <path fill="none" stroke="#65fff4" stroke-width="4" d="M-75 43Q-73 54-60 54H60Q73 54 75 43"/>
          <path fill="url(#face)" stroke="#fff" stroke-width="4"
            d="M-42-74H42Q54-74 55-62L60 9Q61 24 46 24H-46Q-61 24-60 9L-55-62Q-54-74-42-74Z"/>
          <path fill="#fff" opacity=".6" d="M-50-58Q-50-69-40-69H39L-54-16Z"/>
          <path fill="#081e57" d="M-21-59H24V-46H-6V-34H19V-21H-6V1H-21Z"/>
          <path fill="none" stroke="#1171ab" stroke-width="5" stroke-linecap="round" d="M-14 14H14"/>
          <path fill="none" stroke="#efffff" stroke-width="3" stroke-linecap="round" d="M-14 12H14"/>
        </g></svg>`));
    }
    return pictures.get(rank);
  };
  quiet.addEventListener("change",clear);
  document.addEventListener("visibilitychange",clear);
  return pulse;
})();
