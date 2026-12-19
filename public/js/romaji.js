"use strict";

// 1かなを1組として、既存の2文字入力と同じ順番で出題する。
function createRomaji() {
  const spellings = {
    か:"KA", こ:"KO", く:"KU", な:"NA", ね:"NE", ま:"MA",
    み:"MI", も:"MO", は:"HA", ぎ:"GI", ご:"GO", せ:"SE",
  };
  const words = ["ねこ","はな","くも","かぎ","ごま","みせ"];
  const steps = list => list.flatMap(word => Array.from(word,c => spellings[c]));
  const trio = ["こねこ","はなみ","なかま","もなか"];
  const recallTip = "かなを見て英字を打とう。2秒後・ミス・ヒントボタンで今の1打を表示。マスターはヒントなし。";
  const lastDraw = new WeakMap();
  const lessons = {
    16:{id:"romaji-kana", romaji:16, name:"星を描く島", practice:"ひらがな", example:"か ka　ね ne　ぎ gi",
      tip:"英字2つで、ひらがな1文字。左から順に入力し、指は元のキーに置くだけ。", readings:Object.keys(spellings), steps:Object.values(spellings)},
    17:{id:"romaji-word", romaji:17, name:"ことばの星都", practice:"ひらがな2文字", example:"ねこ neko　はな hana",
      tip:"かな2文字で1語。下線のかなを英字で打とう。スペースや Enter は不要。", readings:words, steps:steps(words)},
    18:{id:"romaji-trio", romaji:18, name:"星結びの庭", practice:"ひらがな3文字", example:"こねこ koneko　はなみ hanami",
      tip:"3文字のことばを4つ。下線のかなを1文字ずつ、英字で打とう。", readings:trio, steps:steps(trio)},
    19:{id:"romaji-recall", romaji:19, name:"記憶の星図", practice:"ローマ字を思い出そう", example:"12語から6問",
      tip:recallTip, pool:[...words,"かみ","こま","はこ","かご","はね","せみ"], draw:6},
    20:{id:"romaji-zenith", romaji:20, name:"星環の頂", practice:"3文字のことばを思い出そう", example:"6語から4問",
      tip:recallTip, pool:[...trio,"なまこ","せなか"], draw:4},
  };
  // 既習の12かなだけで組み立てる。各語は必ず3かな・6打。
  const vocabulary = [...lessons[20].pool,"こねぎ","みなみ","なかみ","はかま","まねく","かくご",
    "みなも","こまく","なごみ","こはく","こくご","みこみ"];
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
    const list = lessons[lesson].pool || lessons[lesson].readings;
    for (const word of list) {
      if (pictures.has(word)) continue;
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
    reading.hidden = $("#romajiHelp").hidden = gallery.hidden = true;
    reading.replaceChildren();
    gallery.replaceChildren();
    finish.classList.remove("romajiResult");
  }
  function draw({romaji,count,sequence,readings},hit) {
    // 子音だけを打った時点では、直前に完成したかなの光を再生し直さない。
    if (hit && count%2) return;
    const size = sequence.length/readings.length;
    const index = Math.floor(Math.min(count,sequence.length-1)/size);
    const word = readings[index];
    reading.hidden = $("#romajiHelp").hidden = false;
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
      clearReward();
      reward.querySelector("img").replaceWith(pictures.get(previous));
      reward.querySelector("span").textContent = previous;
      reward.hidden = false;
      rewardTimer = setTimeout(clearReward,1100);
    }
  }
  function result(r) {
    clearReward();
    finish.classList.add("romajiResult");
    if (r.romaji < 17) return;
    gallery.hidden = false;
    for (const word of r.readings) {
      const figure = document.createElement("figure");
      const img = document.createElement("img"), caption = document.createElement("figcaption");
      img.alt = "";
      img.src = art(word);
      caption.textContent = word;
      figure.append(img,caption);
      gallery.append(figure);
    }
  }
  return {lessons,wordBattle,recall,preload,draw,clearReward,reset,result};
}
