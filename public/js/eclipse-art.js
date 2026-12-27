// 星蝕の天球儀。進行の唯一の基準は通算正解数。休憩や再生からの復帰も同じ絵になる。
(() => {
  "use strict";
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const palette=["#93fff6","#ff96d7","#ffe48c","#5cedff","#cc9eff","#ffa361"];
  const stars=["assets/dragon-iii.svg","assets/whale-iii.svg","assets/manta-iii.svg","assets/lion/lion.webp"];

  window.mountTriumph=stage=>{
    if(!stage || stage.querySelector(".triumphWing")) return;
    const wing=document.createElement("div");
    wing.className="triumphWing";
    wing.setAttribute("aria-hidden","true");
    for(const art of stars) {
      const ship=document.createElement("img");
      ship.alt="";
      ship.src=art;
      wing.append(ship);
    }
    stage.querySelector(".finalePartner").before(wing);
  };

  function build() {
    const scene=document.createElement("div"), rack=document.createElement("div");
    scene.className="orrerySky";
    rack.className="bossStars orrerySeals";
    for(const node of [scene,rack]) node.setAttribute("aria-hidden","true");
    document.getElementById("show3d").before(scene);
    const rings=palette.map((color,i)=>{
      const r=178+i*28;
      return `<g stroke="${color}" fill="none" transform="rotate(${i*27} 500 335)">
        <circle cx="500" cy="335" r="${r}" stroke-width="10" opacity=".17"/>
        <circle cx="500" cy="335" r="${r}" stroke-width="2"/>
        <circle cx="500" cy="335" r="${r+7}" stroke-width="5" pathLength="360" stroke-dasharray="31 4 1 4 1 4"/>
        <path fill="#171035" stroke-width="3" d="M${500+r} 304l15 31-15 31-15-31zM${500-r} 304l15 31-15 31-15-31z"/>
        <path fill="white" d="M${500+r} 321l5 14-5 14-5-14zM${500-r} 321l5 14-5 14-5-14z"/>
      </g>`;
    }).reverse().join("");
    scene.innerHTML=`<svg viewBox="0 0 1000 670" focusable="false">
      <defs>
        <radialGradient id="orreryCore">
          <stop stop-color="#0b0322"/><stop offset=".51" stop-color="#130834"/>
          <stop offset=".56" stop-color="#fff9de"/><stop offset=".58" stop-color="#ff7375"/>
          <stop offset=".77" stop-color="#8d1458" stop-opacity=".62"/>
          <stop offset="1" stop-color="#9920ef" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="orreryHalo">
          <stop stop-color="#538ac6"/><stop offset=".35" stop-color="#54fff5"/>
          <stop offset=".54" stop-color="white"/><stop offset="1" stop-color="#ff906d"/>
        </linearGradient>
      </defs>
      <circle cx="500" cy="335" r="288" fill="url(#orreryCore)"/>
      <g transform="rotate(-14 500 335)" fill="none" stroke="url(#orreryHalo)">
        <ellipse cx="500" cy="335" rx="481" ry="124" stroke-width="3"/>
        <ellipse cx="500" cy="335" rx="473" ry="110" stroke-width="6" stroke-dasharray="16 4 2 4"/>
        <path d="M131 266Q325 367 535 262T879 345" opacity=".24" stroke-width="20"/>
      </g>
      <path fill="#fca37b" d="M359 335 470 308 500 242 530 308 641 335 530 362 500 428 470 362Z"/>
      <path fill="#280e38" d="M392 335 500 306 605 335 500 364Z"/>
      <path fill="white" d="M475 335 500 285 525 335 500 385Z"/>
      <g class="orreryRings">${rings}</g>
    </svg>`;
    rack.innerHTML=palette.map((color,i)=>`<svg style="--seal:${color}" viewBox="0 0 48 36" focusable="false">
      <circle cx="24" cy="18" r="12" stroke="currentColor" fill="none" stroke-width="2"/>
      <ellipse cx="24" cy="18" rx="21" ry="6" transform="rotate(${i*10-25} 24 18)" fill="none" stroke="currentColor"/>
      <path d="M24 8 27 15 33 18 27 21 24 28 21 21 15 18 21 15Z"/>
    </svg>`).join("");
    return {scene,rack,orbits:Array.from(scene.querySelector(".orreryRings").children),
      seals:Array.from(rack.children),previous:-1};
  }

  let active,pulse;
  function cancel() {
    pulse?.cancel();
    pulse=null;
  }
  reduced.addEventListener("change",cancel);
  document.addEventListener("visibilitychange",cancel);
  window.eclipseArt=(type,{count=0,playback=false}={})=>{
    if(type==="miss") return;
    if(type==="stop") {
      cancel();
      active?.scene.remove();
      active?.rack.remove();
      active=null;
      return;
    }
    if(!["start","hit","resume","pause","finish"].includes(type)) return;
    active ??= build();
    const {scene,rack,seals,orbits,previous}=active;
    const finish=type==="finish", pause=type==="pause";
    const host=document.getElementById(finish?"bossResult":pause?"bossBreak":"board");
    if(host!==rack.parentNode) host.insertBefore(rack,host.querySelector(":scope > h2"));
    scene.hidden=pause || finish;
    const won=finish?6:Math.min(6,Math.max(0,Math.floor(count/24)));
    const simple=reduced.matches || document.hidden || document.body.classList.contains("lightFX") ||
      document.getElementById("quality")?.value==="0";
    scene.classList.toggle("quiet",simple);
    if(type!=="hit" || simple) cancel();
    if(won===previous && !finish) return;
    for(let i=0;i<6;i++) {
      orbits[i].style.visibility=i<won?"hidden":"visible";
      seals[i].classList.toggle("found",i<won);
    }
    scene.style.setProperty("--released",won/6);
    active.previous=won;
    if(!simple && !playback && won>previous && won && (finish || type==="hit")) {
      cancel();
      pulse=(finish?rack:seals[won-1]).animate?.([
        {transform:"scale(.72)"},{transform:"scale(1.12)",offset:.48},{transform:"scale(1)"}
      ],{duration:finish?610:420,easing:"ease-out"});
    }
  };
})();
