"use strict";

// 400-SKB073 の正面図を基準にした座標。1マスは横95、縦97、キーの面は81。
// 左上の文字、右下のかな、Shift 時の文字を分けて、表示とガイドの基準点を共有する。
function buildSanwa(board) {
  const caps = new Map();
  const width = 1500, height = 610;
  function cap(label, x, y, w = 81, h = 81, kana = "", shift = "") {
    const el = document.createElement("span");
    el.className = "key";
    el.style.cssText = 'left:'+100*x/width+'%;top:'+100*y/height+'%;width:'+100*w/width+'%;height:'+100*h/height+'%';
    el.style.setProperty("--hue", Math.round(x*.21+y*.08)+"deg");
    const legend = document.createElement("b");
    legend.textContent = label;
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
  cap("Shift",25,376,191);
  row(230,376,"ZXCVBNM,./\\","つさそひこみもねるめろ","       <>?_");
  cap("▲\nPg Up",1275,376);
  cap("Shift",1370,376,106);
  cap("Ctrl",25,473,96);
  ["Fn","⊞\nCmd","Alt\nOption","無変換\n英数"].forEach((s,i) => cap(s,135+95*i,473));
  cap("Space",515,473,271);
  ["変換\nかな","カナ/かな","▤","Ctrl","◀\nHome","▼\nPg Dn","▶\nEnd"]
    .forEach((s,i) => cap(s,800+95*i,473,i===6 ? 106 : 81));
  return caps;
}
