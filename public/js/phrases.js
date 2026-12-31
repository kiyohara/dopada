"use strict";

// 空白は文節の区切り。出題キーには含めない。既存の2打かなだけを使う島の定義。
const phrases = (() => {
  const bridge = {
    id:"romaji-phrase", number:22, name:"ことばの星路",
    practice:"短い文", example:"こねこも なかま",
    tip:"下線のかなを左から順に打つと、次の文節に進みます。空白や Enter は不要です。",
    readings:["ここは みせ","はこは ここ","なかみは こねこ",
      "こねこも なかま","かごは ここ","なかみは こま"],
  };

  // 文・文節・読みの終端は、その時点の累積正解数。読みごとに1〜3打。
  // 同じ配列を中断・復帰時にも使い、ゲームの保存データには位置表を含めない。
  const courses=new WeakMap();
  function compile(readings,spellings,literals="") {
    const steps=[], ends=[], positions=[];
    let width=0,slots=2;
    const sentences=readings.map(text=>{
      const units=text.split(" ").map(word=>{
        if (!word || word.length>12) throw Error("文節は1〜12文字");
        width=Math.max(width,word.length);
        const start=positions.length, letters=[];
        for (let i=0;i<word.length;) {
          const pair=word.slice(i,i+2);
          const kana=pair.length===2 && spellings[pair] ? pair : word[i];
          const literal=literals.includes(kana);
          const keys=literal ? kana : kana==="っ" ? spellings[word[i+1]]?.[0] : spellings[kana];
          if (!keys || (!literal && !/^[A-Z]{1,3}$/.test(keys)) || (kana==="っ" && /[AIUEON]/.test(keys)))
            throw Error("未対応の読み "+kana);
          const token={kana,keys,start:positions.length,end:positions.length+keys.length};
          for(let j=0;j<keys.length;j++) positions.push(token);
          // 別綴りで3打になる音と、その直前の「っ」の席も最初から確保。
          const longest=/^[しちつ]$/.test(kana) ? 3 : keys.length;
          slots=Math.max(slots,longest+Number(letters.at(-1)?.kana==="っ"));
          letters.push(token);
          steps.push(keys);
          i+=kana.length;
        }
        const end=positions.length;
        ends.push(end);
        return {word,start,end,letters};
      });
      if(units.length>2) throw Error("1画面は2文節まで");
      return {text,units,end:ends.at(-1)};
    });
    if (!sentences.length) throw Error("空の文章");
    const course={sentences,steps,ends,positions,width,slots,threeSlots:slots>=3};
    courses.set(readings,course);
    return course;
  }
  function course(r) {
    return courses.get(r.readings);
  }
  // 読みの先頭から末尾まで同じ位置に表示し、現在の打鍵だけを進める。
  function target(r) {
    const {positions}=course(r);
    const at=Math.min(r.count,positions.length-1);
    const {start,end}=positions[at];
    if (r.spell) {
      const {keys,index}=r.spell.view();
      return {start:start-Number(positions[start-1]?.kana==="っ"),size:keys.length,strike:index};
    }
    return {start,size:end-start,strike:at-start};
  }
  function beat(r) {
    const {positions,ends}=course(r);
    return {kana:positions[r.count-1]?.end===r.count,word:ends.includes(r.count)};
  }

  // 文章中心の表示は専用CSSに任せる。切替時も入力やヒントは再初期化しない。
  function ensureStyle() {
    if (document.getElementById("phraseStyle")) return;
    const style=document.createElement("style");
    style.id="phraseStyle";
    style.textContent=`
      .playing:not(.reading) #romajiReading[data-phrase] {
        width:100%; flex-direction:column; gap:.18em;
        font-size:calc(var(--wing) / var(--phrase-columns));
      }
      .playing:not(.reading) #romajiReading[data-phrase] .phraseUnit {
        display:flex; line-height:1.1; min-height:1.1em;
      }
    `;
    document.head.append(style);
  }
  function draw(node,course,count) {
    const sentence=course.sentences.find(s=>count<s.end) || course.sentences.at(-1);
    if (node.getAttribute("aria-label")!==sentence.text || !node.hasAttribute("data-phrase")) {
      ensureStyle();
      node.dataset.phrase="";
      node.setAttribute("aria-label",sentence.text);
      node.style.setProperty("--phrase-columns",Math.max(4.6,course.width+.3));
      node.replaceChildren(...sentence.units.map(({word})=>{
        const unit=document.createElement("b");
        unit.className="phraseUnit";
        for (const kana of word) {
          const letter=document.createElement("span");
          letter.textContent=kana;
          unit.append(letter);
        }
        return unit;
      }));
    }
    sentence.units.forEach(({start,end,letters},i)=>{
      const unit=node.children[i];
      unit.classList.toggle("active",start<=count && count<end);
      let col=0;
      for (const token of letters) {
        let state=count>=token.end ? "done" : count>=token.start ? "current" : "";
        if (count===token.start-1 && course.positions[count]?.kana==="っ") state="linked";
        for(let j=0;j<token.kana.length;j++) {
          const letter=unit.children[col++];
          if(letter.className!==state) letter.className=state;
        }
      }
    });
  }
  function reset(node) {
    delete node.dataset.phrase;
    node.removeAttribute("aria-label");
    node.style.removeProperty("--phrase-columns");
  }
  return {bridge,compile,course,draw,reset,target,beat};
})();
