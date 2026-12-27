"use strict";

// 無限演習の装甲と全モードのコンボ。採点や保存には関与しない。
window.trainerArt=(()=>{
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const combo=document.getElementById("combo");
  const digits=combo.firstElementChild;
  const waves=document.createElement("i");
  waves.className="comboWave";
  waves.setAttribute("aria-hidden","true");
  const animations=new Map();
  let machine;

  function pulse(node,frames,duration) {
    animations.get(node)?.cancel();
    if (node.animate) animations.set(node,node.animate(frames,{duration,easing:"ease-out"}));
  }
  function rest() {
    for (const move of animations.values()) move.cancel();
    animations.clear();
  }
  reduced.addEventListener("change",rest);
  document.addEventListener("visibilitychange",rest);

  // 八枚の外装。縁の面取り、放熱孔、レールと発光体は全方向で同じ支点を使う。
  function build() {
    const shell=document.createElement("div");
    shell.id="trainer";
    shell.setAttribute("aria-hidden","true");
    const repeat=(n,shape)=>Array.from({length:n},(_,i)=>
      '<g transform="rotate('+360*i/n+')">'+shape+'</g>').join("");
    const plates=repeat(8,`<g class="trPlate">
      <path fill="#080f22" stroke="#050c1e" stroke-width="8" d="M-72-191-51-222H55L78-192 40-90 0-62-37-89Z"/>
      <path fill="url(#trMetal)" d="M-75-194-51-222H55L78-192 40-96 0-67-37-95Z"/>
      <path fill="#426697" d="M0-67-37-95-75-194-48-170-20-108Z"/>
      <path fill="#0a1737" d="M0-67 40-96 78-192 43-165 17-102Z"/>
      <path fill="#132642" stroke="#a5d9fd" d="M-50-207H44L58-190 24-112 0-91-25-115-59-189Z"/>
      <path fill="url(#trBevel)" d="M-38-204H37L50-187 20-120 0-96-21-125-51-187Z"/>
      <path stroke="#edfaff" stroke-width="2" d="M-67-194-49-215H48L64-196"/>
      <path fill="#08122e" d="M-30-193H29L19-162H-20Z"/>
      <path stroke="#3c5980" stroke-width="4" d="M-27-188H26M-24-179H23M-22-170H20"/>
      <path class="trLit" fill="currentColor" d="M-19-151 0-130 19-151 14-132 0-113-15-132Z"/>
      <path fill="#ffba6a" d="M-73-190-58-177-38-123-48-129ZM74-190 59-177 38-123 48-129Z"/>
      <path stroke="#8ceaff" stroke-width="3" d="M-46-217H-29M46-217H28"/>
    </g>`);
    shell.innerHTML=`<svg viewBox="-320 -320 640 640" focusable="false">
      <defs>
        <linearGradient id="trMetal" x2=".78" y2="1">
          <stop stop-color="#d2f5ff"/><stop offset=".15" stop-color="#577bae"/><stop offset=".46" stop-color="#152443"/>
          <stop offset=".53" stop-color="#42618c"/><stop offset=".88" stop-color="#0f2241"/><stop offset="1" stop-color="#64bbcf"/>
        </linearGradient>
        <linearGradient id="trBevel" x2=".86" y2=".53">
          <stop stop-color="#102344"/><stop offset=".44" stop-color="#405a87"/>
          <stop offset=".46" stop-color="#19325a"/><stop offset="1" stop-color="#09142d"/>
        </linearGradient>
        <radialGradient id="trPlasma">
          <stop stop-color="white"/><stop offset=".22" stop-color="#f5ffd1"/>
          <stop offset=".51" stop-color="#ffad28"/><stop offset=".7" stop-color="#ef5022"/>
          <stop offset="1" stop-color="#580c65"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor">
        <circle r="273" stroke-width="2" stroke-dasharray="136 32 25 41" opacity=".56"/>
        <circle r="264" stroke-width="6" stroke-dasharray="2 12" opacity=".6"/>
        <circle r="249" stroke-width="2" opacity=".65"/>
      </g>
      <circle r="186" fill="#080f27" stroke="url(#trMetal)" stroke-width="18"/>
      ${repeat(8,`<path stroke="#091833" fill="url(#trMetal)" stroke-width="4" d="M-30-244H30L18-116H-18Z"/>
        <path stroke="currentColor" stroke-width="6" d="M0-233V-148"/>
        <path fill="#93c9df" d="M-24-190H24V-173H-24Z"/>`)}
      <circle r="124" fill="#1b0f25" stroke="#30446e" stroke-width="9"/>
      <circle r="112" fill="none" stroke="currentColor" stroke-width="9" stroke-dasharray="18 4"/>
      <circle r="100" fill="url(#trPlasma)"/>
      <g fill="none" stroke="#ffefab">
        <circle r="86" stroke-width="3" stroke-dasharray="58 10"/>
        ${repeat(3,'<ellipse rx="39" ry="77" stroke-width="3"/>')}
      </g>
      <path fill="#fff" d="M0-61 13-14 64 0 13 14 0 61-13 14-64 0-13-14Z"/>
      ${plates}
    </svg><div class="trImpact"></div>`;
    document.getElementById("show3d").before(shell);
    return shell;
  }

  function milestone(n) {
    if (!n) return 0;
    if (n%1000===0) return 5;
    if (n%500===0) return 4;
    if (n%250===0) return 3;
    if (n%100===0) return 2;
    return [3,7,12,16,40].includes(n) || n%25===0 ? 1 : 0;
  }

  return (type,{endless=false,count=0,combo:n=0}={})=>{
    if (!["start","hit","miss","pause","resume","stop","finish"].includes(type)) return;
    const stop=type==="stop", paused=type==="pause", hit=type==="hit" || type==="finish";
    const quiet=reduced.matches || document.hidden;
    const lite=document.body.classList.contains("lightFX") || document.getElementById("quality")?.value==="0";
    if (!hit || quiet || lite) rest();
    if (stop || !endless || type==="finish") {
      machine?.remove();
      machine=null;
    }
    if (stop || paused) {
      if (machine) machine.hidden=true;
      waves.remove();
      if (stop) {
        delete combo.dataset.burst;
        digits.style.removeProperty("--digits");
      }
      return;
    }
    // 長い数字だけ枠に合わせ、読み上げる数と実際の表示は省略しない。
    if (n>=1000) digits.style.setProperty("--digits",String(n).length);
    else digits.style.removeProperty("--digits");
    const tier=milestone(n);
    combo.dataset.burst=tier;
    if (endless && type!=="finish") {
      machine ??= build();
      machine.hidden=false;
      machine.dataset.heat=n>=100?3:n>=40?2:n>=10?1:0;
      machine.dataset.open=Math.floor(count%100/20);
      machine.classList.toggle("trQuiet",quiet || lite);
      if (hit && !quiet && !lite) {
        pulse(machine.firstElementChild,[{transform:"scale(.95)"},{transform:"scale(1)"}],185);
        pulse(machine.lastElementChild,[{opacity:.82,transform:"scale(.25)"},{opacity:0,transform:"scale(1)"}],340);
      }
    }
    if (!hit || !n || quiet) return;
    const peak=lite ? 1.055 : tier ? 1.19 : 1.11;
    pulse(digits,[{transform:"scale(.94)"},{transform:"scale("+peak+")",offset:.33},
      {transform:"scale(1)"}],tier?290:180);
    if (tier && !lite) {
      if (!waves.isConnected) combo.append(waves);
      pulse(waves,[{opacity:1,transform:"scale(.82)"},{opacity:0,transform:"scale("+(1.12+tier*.07)+")"}],350+tier*65);
    }
  };
})();
