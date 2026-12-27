"use strict";

// 表示は正解通知と購入結果を受け取るだけ。入力・所持品・残高には触れない。
window.KeyArt = (() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const themes = new Map();
  const board = document.getElementById("keyboard");
  const target = document.getElementById("target");
  const shop = document.getElementById("customize");
  const caps = new Map();
  let boardLight, promptLight, display, strikeTimer, shopTimer;

  // 各パスは原点に置いた一辺100のキーの外側から始まる。周囲の刻印の間を走らせる。
  function register(id,paths,halo=paths) {
    themes.set(id,{paths,halo});
  }
  register("bolt",[
    "M-47-43L-84-72 -78-52 -146-69 -136-53 -236-76M-139-58L-161-30 -175-37 -192-12",
    "M48 40L85 65 78 43 134 64 126 43 234 78M131 59L164 38 176 46 197 17",
    "M-32 51L-56 90 -42 86 -74 154M31-50L57-80 42-80 75-151",
    "M50-30L102-65 91-40 163-64M-50 32L-97 65 -86 39 -164 69"
  ],[
    "M-49-26L-60-40 -54-40 -62-57 -34-49M49 26L60 40 54 40 62 57 34 49",
    "M-26 49L-40 58 -40 53 -60 63 -51 34M26-49L40-58 40-53 60-63 51-34"
  ]);
  register("aurora",[
    "M-47-40C-95-117-119 36-243-51M47 40C95 117 119-36 243 51",
    "M-46-51C-120-132-132 42-239-83M46 51C120 132 132-42 239 83",
    "M-52 32Q-91 90-158 41T-257 44M52-32Q91-90 158-41T257-44",
    "M-43 43Q-91 117-171 57T-270 61M43-43Q91-117 171-57T270-61"
  ],[
    "M-50 22Q-74-67 7-51M50-22Q74 67-7 51",
    "M-50 9Q-63 74 30 51M50-9Q63-74-30-51"
  ]);
  function span(className) {
    const el=document.createElement("span");
    el.className=className;
    el.setAttribute("aria-hidden","true");
    return el;
  }
  function simple() {
    return document.body.classList.contains("lightFX") || document.getElementById("quality")?.value==="0";
  }
  function pulse(id,location) {
    const el=span("keyFlare "+location);
    el.dataset.skin=id;
    const theme=themes.get(id);
    const paths=location==="keyHalo" ? theme?.halo : theme?.paths;
    if (!paths || reduced.matches) return el;
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox",location==="keySample" ? "-125 -100 250 200" : "-50 -50 100 100");
    svg.setAttribute("preserveAspectRatio","none");
    const lite=simple();
    el.classList.toggle("light",lite);
    for (const d of lite ? paths.slice(0,2) : paths) {
      const path=document.createElementNS(svg.namespaceURI,"path");
      path.setAttribute("d",d);
      path.setAttribute("pathLength","1");
      svg.append(path);
    }
    el.append(svg);
    return el;
  }
  function clearStrike() {
    clearTimeout(strikeTimer);
    boardLight?.remove();
    promptLight?.remove();
    boardLight=promptLight=null;
  }
  function cue(type,data={}) {
    if (!["hit","finish","start","resume","stop","miss","pause"].includes(type)) return;
    clearStrike();
    if (type!=="hit" && type!=="finish") return;
    const id=document.body.dataset.keyboard;
    if (!themes.has(id) || document.hidden || !document.body.classList.contains("playing")) return;
    // 再描画で古い要素が切り離された場合も、実際に打ったキーだけを探す。
    if (!caps.get(data.key)?.isConnected) {
      caps.clear();
      for (const key of board.querySelectorAll(".key[data-key]")) caps.set(key.dataset.key,key);
    }
    const cap=caps.get(data.key);
    if (cap && !cap.classList.contains("mistyped")) {
      boardLight=pulse(id,"keyOrigin");
      for (const name of ["left","top","width","height"]) boardLight.style[name]=cap.style[name];
      board.append(boardLight);
    }
    const face=target.children[Number(target.dataset.strike)];
    if (face?.matches(".glyph,.strikeSlot")) {
      promptLight=pulse(id,"keyHalo");
      face.append(promptLight);
    }
    strikeTimer=setTimeout(clearStrike,reduced.matches ? 155 : 410);
  }

  function clearShop() {
    clearTimeout(shopTimer);
    if (display?.open) display.close();
    display?.remove();
    display=null;
  }
  function companion(level,motion) {
    const model=window.KiiboArt?.create(level);
    if (model) model.dataset.motion=motion;
    return model;
  }
  // 試着中の入力はこのダイアログで完結。打った一文字だけを見本に映す。
  function fit(panel,item,id,group,name,play) {
    panel.classList.add("fitting");
    panel.setAttribute("aria-label",name+"の無料試用");
    const tip=document.createElement("p");
    tip.textContent="英字・数字を打つか、下のキーをタップ";
    const actions=document.createElement("div");
    actions.className="tryKeys";
    let beat=0;
    function strike(key) {
      if (!panel.open || document.hidden) return;
      if (group==="keyboard") item.replaceChildren(key,pulse(id,"keySample"));
      const model=panel.querySelector(".kiiboArt");
      if (model) {
        model.dataset.motion="idle";
        void model.offsetWidth;
        model.dataset.motion=["cheer","spin","boost"][beat++%3];
      }
      panel.classList.remove("struck");
      void panel.offsetWidth;
      panel.classList.add("struck");
      play();
    }
    for (const key of ["f","j","k","7"]) {
      const b=document.createElement("button");
      b.textContent=key;
      b.onclick=()=>strike(key);
      actions.append(b);
    }
    const back=document.createElement("button");
    back.className="tryBack";
    back.textContent="一覧に戻る";
    back.autofocus=true;
    actions.append(back);
    panel.append(tip,actions);
    panel.onkeydown=e=>{
      e.stopPropagation();
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat) { e.preventDefault(); return; }
      const cap=/^(?:Key([A-Z])|(?:Digit|Numpad)([0-9]))$/.exec(e.code);
      if (!cap) return;
      e.preventDefault();
      strike(cap[2] || (e.shiftKey ? cap[1] : cap[1].toLowerCase()));
    };
    panel.oncancel=e=>{e.preventDefault();clearShop();};
    panel.onclick=e=>{
      if (e.target===back || !actions.contains(e.target)) clearShop();
    };
    panel.showModal();
  }
  function show({group,id,name,level=1,trySound},won) {
    if (!shop?.open || document.hidden || !id || !name) return false;
    clearShop();
    const interactive=!won && typeof trySound==="function";
    const panel=interactive ? document.createElement("dialog") : span("itemReveal");
    panel.className="itemReveal";
    panel.dataset.skin=id;
    panel.dataset.group=group;
    panel.classList.toggle("acquired",won);
    const stage=span("itemStage");
    const item=span("itemModel");
    if (group==="keyboard") {
      item.textContent=interactive ? "k" : "K";
      item.append(pulse(id,"keySample"));
    } else if (group==="partner") {
      const model=companion(level,won ? "win" : "hello");
      if (model) item.append(model);
    } else {
      // 音色の購入時は振動板を表示。発音はゲーム側で制御する。
      item.append(span("itemSpeaker"));
    }
    stage.append(item);
    if (won && group!=="partner") {
      const friend=companion(level,"win");
      if (friend) stage.append(friend);
    }
    const label=span("itemCaption");
    label.textContent=(won ? "手に入れた！" : "無料おためし")+"　"+name;
    panel.onclick=clearShop;
    panel.append(stage,label);
    shop.append(panel);
    display=panel;
    if (interactive) fit(panel,item,id,group,name,trySound);
    else shopTimer=setTimeout(clearShop,won ? 1750 : 2300);
    return true;
  }
  function clear() { clearStrike(); clearShop(); }
  shop?.addEventListener("close",clearShop);
  shop?.addEventListener("pointerdown",event=>{if(!display?.contains(event.target)) clearShop();});
  shop?.addEventListener("keydown",clearShop);
  document.addEventListener("visibilitychange",clear);
  reduced.addEventListener("change",clear);
  window.dopadaKeyArt=cue;
  return {register,clear,preview:options=>show(options || {},false),
    acquired:options=>options?.saved===true && show(options,true)};
})();
