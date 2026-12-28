"use strict";

// 出題と採点は規定綴りを使用。入力時の別綴りは spelling.js で判定する。
const voyage = (() => {
  const rows=[
    ["あいうえお",""],["かきくけこ","K"],["さしすせそ","S"],["たちつてと","T"],
    ["なにぬねの","N"],["はひふへほ","H"],["まみむめも","M"],["らりるれろ","R"],
    ["がぎぐげご","G"],["ざじずぜぞ","Z"],["だぢづでど","D"],["ばびぶべぼ","B"],["ぱぴぷぺぽ","P"],
  ];
  const spellings={や:"YA",ゆ:"YU",よ:"YO",わ:"WA",を:"WO",ん:"NN"};
  for (const [row,prefix] of rows) {
    Array.from(row).forEach((kana,i)=>spellings[kana]=prefix+"AIUEO"[i]);
  }
  // 1画面につき2文節。前の島で触れた語を次の島の文で使う。
  const lessons=[
    {number:21,id:"voyage-vowels",name:"青の入り江",practice:"母音と短いことば",example:"あいうえお　あおい うみ",
      tip:"「あ・い・う・え・お」は a・i・u・e・o の1打ずつ。「うみ」は u の次に mi と打ちます。",
      readings:["あ い","う え","お あお","いえ うみ","あかい はな","あおい うみ",
        "こねこ うみねこ","うみねこも ねこかな"]},
    {number:23,id:"voyage-words",name:"潮風の浜",practice:"長めのことば",example:"うみねこ　ほしあかり",
      tip:"「し」は si / shi、「ち」は ti / chi、「つ」は tu / tsu、「ふ」は hu / fu のどちらでも入力できます。",
      readings:["うみ しおさい","うみねこ さかな","しろい かい","ほしあかり ほしのうみ",
        "たからもの ふなのり","あさひ ゆうひ"]},
    {number:24,id:"voyage-particles",name:"風を結ぶ港",practice:"助詞",example:"そらを　しまへ",
      tip:"「は・へ・を」は、書くとおりに ha・he・wo と打ちます。空白は入力しません。",
      readings:["ふねは はやい","うみは あおい","ほしを みる","そらを わたる","なみに のる","しまへ むかう"]},
    {number:25,id:"voyage-sail",name:"星明かりの帆",practice:"短い文",example:"ほしを　たよりに",
      tip:"上から順に、下線のかなを入力。次の文へは自動で進みます。",
      readings:["ひかりを みつけた","うみねこも みつけた","しろい はねは","そらを まう","ほしを たよりに","ふねを すすめよう"]},
    {number:26,id:"voyage-signal",name:"光の信号塔",practice:"濁音と半濁音",example:"あいぼう　ぴかぴか",
      tip:"濁点や半濁点は最初の英字で区別。じは zi / ji、ぱ行は p で始めます。",
      readings:["あいぼうが ぴかぴか","みぎの そらに","おなじ ひかりだ","ぴたりと とまる","あれは だれだ","ぼくらも てをふる"]},
    {number:27,id:"voyage-echo",name:"こだまの岬",practice:"ん・小さいっ",example:"しんごう　ひかった",
      tip:"「ん」は nn。か行の前などでは n も使えます。「っ」は次の子音を重ねます。例「ひかった」→ hikatta",
      readings:["しんごうが ひかった","ぐんぐん ちかづく","おおきな かげが","すっと とまった","あいぼうが わらった","ぐっと てをにぎる"]},
  ];
  return {lessons,spellings};
})();
