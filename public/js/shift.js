"use strict";

// 配列を替えても入力の意味は変えない。物理キーの識別子は本編のJIS鍵盤と共通。
window.shiftGuide=(()=>{
  const usPairs=new Map([
    ["半/全","`~"],["-","-_"],["^","=+"],["¥",""],["@","[{"],["[","]}"],
    [";",";:"],[":","'\""],["]","\\|"],["\\",""],
    ...Array.from("1234567890",(key,i)=>[key,key+"!@#$%^&*()"[i]])
  ]);
  const symbols=new Map();
  const toggle=document.createElement("button");
  toggle.id="shiftLayout";
  toggle.type="button";
  let us=false, active=false, goal, shifts;

  function input(event) {
    if (event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
        event.location===KeyboardEvent.DOM_KEY_LOCATION_NUMPAD || /^Numpad/.test(event.code) ||
        event.key?.length!==1) return null;
    if (/^[0-9]$/.test(event.key)) return rowDigit(event) ?? null;
    // Caps Lockだけの大文字は誤打。小文字の問題でも正解にしない。
    return !event.shiftKey && /^[A-Z]$/.test(event.key) ? "" : event.key;
  }
  function cap(letter) {
    if (letter===" ") return "Space";
    return symbols.get(letter)?.name ?? letter.toUpperCase();
  }
  function layout() {
    symbols.clear();
    toggle.textContent=us ? "US" : "JIS";
    toggle.setAttribute("aria-label","記号の案内　"+toggle.textContent+"配列。"+(us?"JIS":"US")+"に切り替え");
    for (const [name,node] of keys) {
      if (name.length!==1 && name!=="半/全" || /^[A-Z]$/.test(name)) continue;
      const pair=us && usPairs.has(name) ? usPairs.get(name) :
        name==="半/全" ? "" : name+(node.querySelector("sup")?.textContent || "");
      if (us && usPairs.has(name)) node.dataset.us=pair;
      else delete node.dataset.us;
      for (const [i,letter] of [...pair].entries()) symbols.set(letter,{name,plain:pair[0],shift:!!i});
    }
  }
  toggle.addEventListener("click",()=>{
    if (!active || !(round?.twin || round?.mixed) || round.finished) return;
    us=!us;
    layout();
    drawHint();
  });

  function held(sides) {
    if (!active) return;
    for (const key of shifts) key.classList.toggle("heldShift",sides.has(key.dataset.side));
    if (goal) instruction();
  }
  function instruction() {
    const {side,plain,modifier}=goal;
    const any=keyboard.classList.contains("shifted");
    if (plain===" ") {
      $("#message").textContent="␣ はスペースを1回";
      return;
    }
    $("#message").textContent=modifier ?
      feedback.holding(modifier) ? "そのまま「"+plain+"」を打つ" :
      any ? "「"+plain+"」は"+(side==="左" ? "右" : "左")+" Shift がおすすめ" :
        (side==="左" ? "右" : "左")+"の小指で Shift を押しながら「"+plain+"」" :
      (any ? "Shift を離して" : "Shift を押さずに")+"「"+plain+"」";
  }
  function prepare() {
    if (!active) {
      active=true;
      shifts=keyboard.querySelectorAll("[data-side]");
      keyboard.classList.add("twinKeys");
      $("#controlBar").append(toggle);
      layout();
      for (const key of shifts) key.classList.toggle("heldShift",feedback.holding(key.dataset.side));
    }
    goal=null;
    for (const key of shifts) key.classList.remove("needShift");
    $("#finger").classList.remove("twinHint");
  }
  function draw(letter,visible) {
    if (!active) prepare();
    const to=cap(letter);
    const from=origin[to] || (home.includes(to) ? to : ({",":"K",".":"L","半/全":"A"}[to] || ";"));
    const i=home.indexOf(from), left=i<4, side=left?"左":"右";
    const symbol=symbols.get(letter);
    const need=symbol?.shift ?? /^[A-Z]$/.test(letter);
    const modifier=need && (left?"ShiftRight":"ShiftLeft");
    goal=visible ? {side,plain:symbol?.plain ?? letter.toLowerCase(),modifier} : null;
    $("#recallHint").hidden=$("#repeatCue").hidden=true;
    $("#finger").hidden=false;
    $("#finger").classList.add("twinHint");
    kiibo.advice(false);
    for (const [name,node] of keys) {
      node.classList.toggle("active",visible && name===to);
      node.classList.toggle("base",visible && to!=="Space" && name===from && from!==to);
    }
    for (const key of shifts) key.classList.toggle("needShift",visible && key.dataset.side===modifier);
    if (!visible) {
      $("#finger").textContent=round.hint==="delay" ? "ヒント待機中" : "ヒントなし";
      $("#message").textContent="お題と同じ文字を入力";
      return renderMotion("A");
    }
    if (to==="Space") {
      $("#finger").textContent="親指";
      instruction();
      // 親指はホーム段の8本に含まれない。小指で代用しない。
      return renderMotion("A");
    }
    $("#finger").textContent=side+"の"+fingers[left?i:7-i]+(need ? "\n＋"+(left?"右":"左")+"の小指" : "");
    instruction();
    renderMotion("D",from,to,modifier ? {from:left?";":"A",to:modifier} : undefined);
  }
  function reset() {
    if (!active) return;
    active=false;
    goal=null;
    toggle.remove();
    $("#finger").classList.remove("twinHint");
    keyboard.classList.remove("twinKeys");
    for (const key of shifts) key.classList.remove("heldShift","needShift");
    for (const node of keys.values()) {
      delete node.dataset.us;
      node.classList.remove("active","base");
    }
    renderMotion("A");
  }
  return {input,cap,prepare,draw,reset,held};
})();
