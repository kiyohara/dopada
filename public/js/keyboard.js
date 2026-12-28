"use strict";

// 400-SKB073 の正面図を基準にした座標。1マスは横95、縦97、キーの面は81。
// 左上の文字、右下のかな、Shift 時の文字を分けて、表示とガイドの基準点を共有する。
function buildSanwa(board) {
  const caps = new Map();
  const width = 1500, height = 610;
  function cap(label, x, y, w = 81, h = 81, kana = "", shift = "") {
    const el = document.createElement("span");
    el.className = "key";
    el.dataset.key = label;
    el.style.cssText = 'left:'+100*x/width+'%;top:'+100*y/height+'%;width:'+100*w/width+'%;height:'+100*h/height+'%';
    el.style.setProperty("--hue", Math.round(x*.21+y*.08)+"deg");
    const legend = document.createElement("b");
    if (/^[A-Z]$/.test(label)) setGlyph(legend,label.toLowerCase());
    else legend.textContent = label;
    el.append(legend);
    if (label.length > 1 || h < 80) el.classList.add("special");
    if (label === "F" || label === "J") el.classList.add("home");
    if (shift) {
      const upper = document.createElement("sup");
      upper.textContent = shift;
      el.append(upper);
    }
    if (kana) {
      const small = document.createElement("small");
      small.textContent = kana;
      el.append(small);
    }
    board.append(el);
    caps.set(label, el);
    return el;
  }
  function row(x, y, letters, kana, shift = "") {
    [...letters].forEach((l,i) => cap(l,x+i*95,y,81,81,kana[i],shift[i]?.trim()));
  }
  ["Esc", ...Array.from({length:12}, (_,i) => "F"+(i+1)), "PrtSc","ScrLk","Pause","Delete"]
    .forEach((name,i) => cap(name,21+86*i,18,77,50));
  cap("半/全",25,84);
  row(120,84,"1234567890-^¥","ぬふあうえおやゆよわほへー",'!"#$%&\'() =~|');
  cap("BackSpace",1355,84,121);
  cap("Tab",25,180,121);
  row(161,180,"QWERTYUIOP@[","たていすかんなにらせ゛゜","          `{");
  cap("Enter",1301,180,175,179).classList.add("enter");
  cap("CapsLock\n英数",25,278,142);
  row(182,278,"ASDFGHJKL;:]","ちとしはきくまのりれけむ","         +*}");
  cap("Shift",25,376,191).dataset.side="ShiftLeft";
  row(230,376,"ZXCVBNM,./\\","つさそひこみもねるめろ","       <>?_");
  cap("▲\nPg Up",1275,376);
  cap("Shift",1370,376,106).dataset.side="ShiftRight";
  cap("Ctrl",25,473,96);
  ["Fn","⊞\nCmd","Alt\nOption","無変換\n英数"].forEach((s,i) => cap(s,135+95*i,473));
  cap("Space",515,473,271);
  ["変換\nかな","カナ/かな","▤","Ctrl","◀\nHome","▼\nPg Dn","▶\nEnd"]
    .forEach((s,i) => cap(s,800+95*i,473,i===6 ? 106 : 81));
  return caps;
}

function setGlyph(legend,letter) {
  legend.textContent = letter;
  legend.dataset.glyph = letter;
}

// code は物理位置を表す。JIS の刻印と異なるキーも、入力文字から位置を推測しない。
const jisCaps = new Map([
  ["Space","Space"], ["Minus","-"], ["Equal","^"], ["IntlYen","¥"],
  ["BracketLeft","@"], ["BracketRight","["], ["Semicolon",";"], ["Quote",":"],
  ["Backslash","]"], ["Comma",","], ["Period","."], ["Slash","/"], ["IntlRo","\\"],
]);
// 数字段の練習ではテンキーや Shift 記号を正答にしない。
function rowDigit(event) {
  if (event.shiftKey || event.location===KeyboardEvent.DOM_KEY_LOCATION_NUMPAD) return;
  if (/^Digit[0-9]$/.test(event.code)) return event.code.slice(-1);
}

function pressedCap(caps,{code,key,location} = {}) {
  if (location === KeyboardEvent.DOM_KEY_LOCATION_NUMPAD) return;
  if (/^Key[A-Z]$/.test(code)) return caps.get(code.slice(3));
  if (/^Digit[0-9]$/.test(code)) return caps.get(code.slice(5));
  if (code && code !== "Unidentified") return caps.get(jisCaps.get(code));
  // code がない場合だけ、画面にある通常・Shift の刻印を使う。
  if (key === " ") return caps.get("Space");
  if (key?.length !== 1) return;
  for (const cap of caps.values()) {
    if (cap.dataset?.us?.includes(key)) return cap;
  }
  const exact = caps.get(key.toUpperCase());
  if (exact && exact.dataset?.us==null) return exact;
  for (const cap of caps.values()) {
    if (cap.dataset?.us==null && cap.querySelector("sup")?.textContent === key) return cap;
  }
}

function keyboardFeedback(board,caps) {
  const letters = board.querySelectorAll(".key b[data-glyph]");
  const held = new Set();
  let marked, timer;
  function updateCase() {
    const shifted = held.size > 0;
    if (board.classList.contains("shifted") === shifted) return;
    board.classList.toggle("shifted",shifted);
    for (const legend of letters) {
      const name = legend.parentElement.dataset.key;
      setGlyph(legend,shifted ? name : name.toLowerCase());
    }
  }
  function shift(event,down) {
    const knownSide = event.code === "ShiftLeft" || event.code === "ShiftRight";
    if (!knownSide && event.key !== "Shift") return false;
    const side = knownSide ? event.code :
      event.location === KeyboardEvent.DOM_KEY_LOCATION_RIGHT ? "ShiftRight" : "ShiftLeft";
    if (down) held.add(side);
    else held.delete(side);
    updateCase();
    window.shiftGuide?.held(held);
    return true;
  }
  function clearMiss() {
    if (!marked) return;
    clearTimeout(timer);
    marked.classList.remove("mistyped");
    marked = null;
  }
  function miss(event) {
    const cap = pressedCap(caps,event);
    const repeat = cap && cap === marked;
    clearMiss();
    if (!cap) return;
    if (repeat) void cap.offsetWidth;
    marked = cap;
    cap.classList.add("mistyped");
    timer = setTimeout(clearMiss,720);
  }
  function reset() {
    clearMiss();
    held.clear();
    updateCase();
    window.shiftGuide?.held(held);
  }
  window.addEventListener("keyup", event => shift(event,false));
  window.addEventListener("blur",reset);
  window.addEventListener("pagehide",reset);
  return {shift,miss,clearMiss,reset,holding:side=>held.has(side)};
}
