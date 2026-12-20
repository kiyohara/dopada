"use strict";

// 空白は文節の区切り。出題キーには含めない。既存の2打かなだけを使う島の定義。
const phrases = (() => {
  const bridge = {
    id:"romaji-phrase", number:21, name:"ことばの星路",
    practice:"短い文", example:"こねこも なかま",
    tip:"下線のかなを左から順に入力。文節ごとに進みます。空白や Enter は不要です。",
    readings:["ここは みせ","はこは ここ","なかみは こねこ",
      "こねこも なかま","かごは ここ","なかみは こま"],
  };

  // 文・文節・かなを打鍵位置に対応付ける。終端はすべて「そこまでの正解数」。
  // 長い文でも文節の境界だけをODに渡し、表示には文全体を残す。
  function compile(readings,spellings) {
    const steps=[], ends=[];
    const sentences=readings.map(text=>{
      const units=text.split(" ").map(word=>{
        if (!word) throw Error("空の文節");
        const start=steps.length*2;
        for (const kana of word) {
          const pair=spellings[kana];
          if (!/^[A-Z]{2}$/.test(pair)) throw Error("未定義のかな "+kana);
          steps.push(pair);
        }
        const end=steps.length*2;
        ends.push(end);
        return {word,start,end};
      });
      return {text,units,end:ends.at(-1)};
    });
    if (!sentences.length) throw Error("空の文章");
    return {sentences,steps,ends};
  }

  // 現在の文のかなを固定したまま、下線と完了状態だけを移す。
  function draw(node,course,count) {
    const sentence=course.sentences.find(s=>count<s.end) || course.sentences.at(-1);
    if (node.getAttribute("aria-label")!==sentence.text || !node.hasAttribute("data-phrase")) {
      node.dataset.phrase="";
      node.setAttribute("aria-label",sentence.text);
      node.style.width="var(--phrase-width, 100%)";
      node.style.flexDirection="var(--phrase-flow, column)";
      node.style.fontSize="var(--phrase-size, calc(var(--wing) / 4.6))";
      node.style.gap="var(--phrase-gap, .22em)";
      node.replaceChildren(...sentence.units.map(({word})=>{
        const unit=document.createElement("b");
        unit.className="phraseUnit";
        unit.style.display="flex";
        for (const kana of word) {
          const letter=document.createElement("span");
          letter.textContent=kana;
          unit.append(letter);
        }
        return unit;
      }));
    }
    sentence.units.forEach(({start,end},i)=>{
      const unit=node.children[i];
      unit.classList.toggle("active",start<=count && count<end);
      const current=Math.floor((count-start)/2);
      for (let j=0;j<unit.children.length;j++) {
        const letter=unit.children[j];
        const state=j<current ? "done" : j===current ? "current" : "";
        if (letter.className!==state) letter.className=state;
      }
    });
  }
  function reset(node) {
    if (!node.hasAttribute("data-phrase")) return;
    delete node.dataset.phrase;
    node.removeAttribute("aria-label");
    for (const key of ["width","flex-direction","font-size","gap"]) node.style.removeProperty(key);
  }
  return {bridge,compile,draw,reset};
})();
