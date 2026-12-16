"use strict";

// 1かなを1組として、既存の2文字入力と同じ順番で出題する。
function createRomaji() {
  const spellings = {
    か:"KA", こ:"KO", く:"KU", な:"NA", ね:"NE", ま:"MA",
    み:"MI", も:"MO", は:"HA", ぎ:"GI", ご:"GO", せ:"SE",
  };
  const words = ["ねこ","はな","くも","かぎ","ごま","みせ"];
  const steps = list => list.flatMap(word => Array.from(word,c => spellings[c]));
  const lessons = {
    16:{id:"romaji-kana", romaji:16, name:"星を描く島", practice:"ひらがな", example:"か ka　ね ne　ぎ gi",
      tip:"英字2つで、ひらがな1文字。左から順に入力し、指は元のキーに置くだけ。", readings:Object.keys(spellings), steps:Object.values(spellings)},
    17:{id:"romaji-word", romaji:17, name:"ことばの星都", practice:"ひらがな2文字", example:"ねこ neko　はな hana",
      tip:"かな2文字で1語。下線のかなを英字で打とう。スペースや Enter は不要。", readings:words, steps:steps(words)},
  };
  const art = word => "assets/romaji-"+steps([word]).join("").toLowerCase()+".svg";
  const reading = $("#romajiReading"), reward = $("#romajiReward"), gallery = $("#romajiGallery");
  const pictures = new Map();
  let rewardTimer;

  // ことばの島に入ってから先読み。通信中に前の語の絵を残さない。
  function preload() {
    if (pictures.size) return;
    for (const word of words) {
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
  function draw({romaji,count,sequence},hit) {
    // 子音だけを打った時点では、直前に完成したかなの光を再生し直さない。
    if (hit && count%2) return;
    const size = romaji === 16 ? 2 : 4;
    const index = Math.floor(Math.min(count,sequence.length-1)/size);
    const word = lessons[romaji].readings[index];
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
    if (romaji === 17 && hit && count%size === 0 && count < sequence.length) {
      const previous = words[index-1];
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
    if (r.romaji !== 17) return;
    gallery.hidden = false;
    for (const word of words) {
      const figure = document.createElement("figure");
      const img = document.createElement("img"), caption = document.createElement("figcaption");
      img.alt = "";
      img.src = art(word);
      caption.textContent = word;
      figure.append(img,caption);
      gallery.append(figure);
    }
  }
  return {lessons,preload,draw,clearReward,reset,result};
}
