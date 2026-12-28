"use strict";

// 1かなを1組として、既存の2文字入力と同じ順番で出題する。
function createRomaji() {
  const spellings = {
    か:"KA", こ:"KO", く:"KU", な:"NA", ね:"NE", ま:"MA",
    み:"MI", も:"MO", は:"HA", ぎ:"GI", ご:"GO", せ:"SE",
  };
  const words = ["ねこ","はな","くも","かぎ","ごま","みせ","かみ","こま","はこ","かご","はね","せみ"];
  const trio = ["こねこ","はなみ","なかま","もなか","なまこ","せなか",
    "こねぎ","みなみ","なかみ","はかま","こはく","こくご"];
  const illustrated = new Set([...words,...trio.slice(0,6)]);
  const steps = list => list.flatMap(word => Array.from(word,c => spellings[c]));
  const recallTip = "下線のかなをローマ字で入力します。ヒントは2秒後かミスしたときに表示。ボタンでも確認できます。マスターはヒントなしです。";
  const lastDraw = new WeakMap();
  const lessons = {
    16:{id:"romaji-kana", romaji:16, name:"星を描く島", practice:"ひらがな", example:"か ka　ね ne　ぎ gi",
      tip:"英字2つでひらがな1文字になります。左から順に打ち、元のキーには指を置くだけです。", readings:Object.keys(spellings), steps:Object.values(spellings)},
    17:{id:"romaji-word", romaji:17, name:"ことばの星都", practice:"ひらがな2文字", example:"ねこ neko　はな hana",
      tip:"2文字のことばを12語。下線のかなを英字で入力。空白や Enter は不要です。", readings:words, steps:steps(words)},
    18:{id:"romaji-trio", romaji:18, name:"星結びの庭", practice:"ひらがな3文字", example:"こねこ koneko　はなみ hanami",
      tip:"3文字のことばを12語。下線のかなを1文字ずつ、英字で入力。", readings:trio, steps:steps(trio)},
    19:{id:"romaji-recall", romaji:19, name:"記憶の星図", practice:"かなからローマ字へ", example:"2文字の12語をランダムに",
      tip:recallTip, pool:words, draw:12},
    20:{id:"romaji-zenith", romaji:20, name:"星環の頂", practice:"かな3文字をローマ字で入力", example:"3文字の12語をランダムに",
      tip:recallTip, pool:trio, draw:12},
  };
  // 文の並びを中断中のラウンドと共有し、再開時に抽選や再分割をしない。
  function addPhraseLesson(definition,extra={}) {
    const {number,readings}=definition;
    const course=phrases.compile(readings,{...spellings,...extra});
    return lessons[number]={...definition,romaji:"phrase",steps:course.steps};
  }
  if (typeof phrases!=="undefined") addPhraseLesson(phrases.bridge);
  if (typeof voyage!=="undefined") {
    for(const lesson of voyage.lessons) addPhraseLesson(lesson,voyage.spellings);
  }
  if (typeof story!=="undefined") {
    for(const lesson of story.lessons) addPhraseLesson(lesson,story.spellings);
  }

  // アリーナの旧録画はこの18語を各2巡。島の語彙とは独立させる。
  const vocabulary = ["こねこ","はなみ","なかま","もなか","なまこ","せなか",
    "こねぎ","みなみ","なかみ","はかま","まねく","かくご","みなも","こまく","なごみ","こはく","こくご","みこみ"];
  const byKeys = new Map(vocabulary.map(word=>[steps([word]).join(""),word]));
  function wordBattle(saved) {
    const size=vocabulary.length;
    const readings=[];
    if (saved != null) {
      if (saved.length!==size*2*6) return null;
      for (let i=0;i<saved.length;i+=6) {
        const word=byKeys.get(saved.slice(i,i+6));
        if (!word || word===readings.at(-1)) return null;
        readings.push(word);
      }
      if (new Set(readings.slice(0,size)).size!==size ||
          new Set(readings.slice(size)).size!==size) return null;
    } else {
      for (let pass=0;pass<2;pass++) {
        const deck=[...vocabulary];
        for (let i=size-1;i>0;i--) {
          const j=Math.floor(Math.random()*(i+1));
          [deck[i],deck[j]]=[deck[j],deck[i]];
        }
        // 18問の境目でも同じ語を続けない。
        if (deck[0]===readings.at(-1)) [deck[0],deck[1]]=[deck[1],deck[0]];
        readings.push(...deck);
      }
    }
    // 演出とレイアウト用の識別値。島の一覧や保存用の島IDには加えない。
    return {romaji:21,readings,steps:steps(readings)};
  }
  // 抽選は新しい挑戦のときだけ。中断中の問題はプレイヤー別の練習に保持する。
  function recall(player,lesson) {
    const deck = [...lesson.pool];
    for (let i=0; i<lesson.draw; i++) {
      const j = i + Math.floor(Math.random()*(deck.length-i));
      [deck[i],deck[j]] = [deck[j],deck[i]];
    }
    const readings = deck.slice(0,lesson.draw);
    const history = lastDraw.get(player) || {};
    if (readings.every((word,i) => word === history[lesson.id]?.[i])) {
      [readings[0],readings[1]] = [readings[1],readings[0]];
    }
    history[lesson.id] = readings;
    lastDraw.set(player,history);
    return {...lesson,readings,steps:steps(readings)};
  }
  const art = word => "assets/romaji-"+steps([word]).join("").toLowerCase()+".svg";
  const reading = $("#romajiReading"), reward = $("#romajiReward"), gallery = $("#romajiGallery");
  const pictures = new Map();
  let rewardTimer;

  // ことばの島に入ってから先読み。通信中に前の語の絵を残さない。
  function preload(lesson) {
    if (!lessons[lesson] || lessons[lesson].romaji==="phrase") return;
    const list = lessons[lesson].pool || lessons[lesson].readings;
    for (const word of list) {
      if (!illustrated.has(word) || pictures.has(word)) continue;
      const img = new Image();
      img.alt = "";
      img.src = art(word);
      pictures.set(word,img);
    }
  }
  function clearReward() {
    clearTimeout(rewardTimer);
    reward.hidden = true;
  }
  function reset() {
    clearReward();
    $("#target").classList.remove("fourSlots");
    reading.hidden = $("#romajiHelp").hidden = gallery.hidden = true;
    if (reading.hasAttribute("data-phrase")) phrases.reset(reading);
    reading.replaceChildren();
    gallery.replaceChildren();
    gallery.style.removeProperty("grid-template-columns");
    finish.classList.remove("romajiResult");
  }
  // 通常の単語と短文の境界を、昇格・音・光で共有する。
  function ends(r) {
    if (r.romaji==="phrase") return phrases.course(r).ends;
    let n=0;
    return r.readings.map(word=>n+=word.length*2);
  }
  function beat(r) {
    if(r.lastHit) return {kana:r.lastHit.kana,word:r.romaji!==16 && r.lastHit.word};
    if (r.romaji==="phrase") return phrases.beat(r);
    const kana=!!r.romaji && r.count>0 && r.count%2===0;
    const word=kana && r.romaji!==16 && r.count%(r.readings[0].length*2)===0;
    return {kana,word};
  }
  function target(r) { return phrases.target(r); }
  function drawTarget(r,strike) {
    if (r.romaji!=="phrase") return false;
    draw(r,strike!=null);
    const panel=$("#target"), view=r.spell?.view();
    const guide=view?.keys;
    const index=view?.index;
    const {start,size}=guide ? {start:0,size:guide.length} : target(r);
    const count=index ?? r.count;
    $("#returnGuide").hidden=true;
    delete panel.dataset.phase;
    const slots=phrases.course(r).slots;
    panel.classList.toggle("threeSlots",slots>=3);
    panel.classList.toggle("fourSlots",slots===4);
    panel.classList.add("pair");
    panel.replaceChildren();
    for(let i=start;i<start+size;i++) {
      const glyph=document.createElement("span");
      const masked=r.recall && i>=count;
      glyph.className="glyph "+(i<count ? "done" : i===count ? "current" : "upcoming");
      glyph.classList.toggle("masked",masked);
      setGlyph(glyph,masked ? "?" : (guide || r.sequence)[i].toLowerCase());
      if (i!==count) glyph.setAttribute("aria-hidden","true");
      panel.append(glyph);
    }
    if (strike!=null && strike>=size) {
      // 短い読みへ切り替わっても、光の参照する子要素の番号を揃える。
      while(panel.children.length<strike) {
        const gap=document.createElement("span");
        gap.hidden=true;
        panel.append(gap);
      }
      const slot=document.createElement("span");
      slot.className="strikeSlot";
      if (panel.classList.contains("threeSlots")) slot.style.gridColumn=String(strike+1);
      slot.setAttribute("aria-hidden","true");
      panel.append(slot);
    }
    return true;
  }
  function draw(r,hit) {
    const {romaji,count,sequence,readings}=r;
    if (romaji==="phrase") {
      reading.hidden = $("#romajiHelp").hidden = false;
      phrases.draw(reading,phrases.course(r),count);
      return;
    }
    // 子音だけを打った時点では、直前に完成したかなの光を再生し直さない。
    if (hit) clearReward();
    if (hit && count%2) return;
    reading.hidden = $("#romajiHelp").hidden = false;
    const size = sequence.length/readings.length;
    const index = Math.floor(Math.min(count,sequence.length-1)/size);
    const word = readings[index];
    const currentKana = Math.floor((count-index*size)/2);
    reading.replaceChildren(...Array.from(word,(letter,i) => {
      const span = document.createElement("span");
      span.textContent = letter;
      if (i < currentKana) span.className = "done";
      else if (i === currentKana) span.className = "current";
      return span;
    }));
    // 直前の語は余白に残す。次の出題・入力・時計には待ち時間を設けない。
    if (romaji >= 17 && romaji !== 21 && hit && count%size === 0 && count < sequence.length) {
      const previous = readings[index-1];
      reward.querySelector("img")?.remove();
      if (pictures.has(previous)) reward.prepend(pictures.get(previous));
      reward.querySelector("span").textContent = previous;
      reward.hidden = false;
      rewardTimer = setTimeout(clearReward,600);
    }
  }
  function result(r) {
    clearReward();
    finish.classList.add("romajiResult");
    if (r.romaji==="phrase" || r.romaji<17) return;
    gallery.hidden = false;
    gallery.style.gridTemplateColumns="repeat(3,minmax(0,1fr))";
    for (const word of r.readings) {
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      if (illustrated.has(word)) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = art(word);
        img.style.height="min(8dvh,10vw)";
        figure.append(img);
      } else {
        figure.style.alignContent="center";
      }
      caption.textContent = word;
      figure.append(caption);
      gallery.append(figure);
    }
  }
  // 共有リンクの語番号は上の18語の順に固定する。
  const replayWords=Object.freeze([...byKeys.keys()]);
  return {replayWords,lessons,addPhraseLesson,ends,beat,target,drawTarget,wordBattle,recall,preload,draw,clearReward,reset,result};
}
