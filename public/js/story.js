"use strict";

// 小さい「ゃゅょ」と手前のかなをまとめて1音として扱う。
const story=(()=>{
  const spellings={...voyage.spellings};
  for(const kana of "きしちにひみりぎじびぴ") {
    const prefix=spellings[kana][0]+"Y";
    Array.from("ゃゅょ").forEach((small,i)=>spellings[kana+small]=prefix+"AUO"[i]);
  }
  const lessons=[
    {number:28,id:"story-spray",name:"くじらの噴水",practice:"小さいゃ・ゅ・ょ",
      example:"きゃ kya　しゅ syu　ちょ tyo",
      tip:"小さい「ゃ・ゅ・ょ」は前のかなと合わせて3打です。「きょ」は k・y・o の順に打ちます。",
      readings:["きょだいな くじらだ","きゅうに くしゃみ","しぶきが きらり",
        "ちゅうを まうのは","きゃくせんと ちいさな","せんちょうの こねこだ"]},
    {number:29,id:"story-chart",name:"逆さの海図",practice:"長い文",
      example:"こねこの　せんちょうが",
      tip:"文は2文節ずつ進みます。下線のかなを順に入力します。空白は打ちません。",
      readings:["くじらのせなかに ちゃくちした","こねこの せんちょうが",
        "ひみつのちずを ひろげた","どのしまも さかさまだ",
        "あいぼうが くるりとまわる","つられてぼくも さかだちした",
        "ちずのすみで みっつのすずが","いっせいに なりだした"]},
    {number:30,id:"story-bells",name:"星鈴の門",practice:"物語の想起",recall:true,
      example:"みっつのすずが　ほしになる",
      tip:"物語の続きはローマ字で。「ん」は nn、か行の前などでは n も使えます。「っ」は次の子音を重ねます。",
      readings:["みっつのすずが ほしになる","ところが そらのむこうから",
        "くろいかげが のびてきた","ほしをぱくりと のみこんだ",
        "しずまりかえる ほしのうみ","あいぼうが みみをすます",
        "かすかなすずの おとがする","かげのなかで まだなっている",
        "こねこが かじをきった","ぼくらは かげにとびこんだ"]},
  ];

  // 3つの鈴を探す順だけを変える。同じ文章量で記録を比べられ、
  // 録画内の出題列だけで当時の航路を復元できる。既存の文は変更しない。
  const opening=["まっくらな かげのなかに","みっつのとびらが うかんでいた",
    "すずをならして ほしをよぼう"];
  const paths=[
    ["あおいとびらの むこうはうみだ","くじらが おおきくはねる",
      "しおのはしらで あおいすずがなる"],
    ["あかいとびらは ひのやまだ","りゅうが ほのおをふいた",
      "とけたこおりから あかいすずがなる"],
    ["しろいとびらは くものうえ","あいぼうの くしゃみで",
      "くもがちぎれて しろいすずがなる"],
  ];
  const closing=["みっつのおとが かさなった","きょだいなかげが ぐらりとゆれる",
    "かげのしょうたいは ねぼすけのつきだ","つきがあくびを ひとつすると",
    "ほしがいっきに とびだした","ぼくらのふねに ほしのあめがふる"];
  const routes=["012","021","102","120","201","210"].map(order=>{
    const readings=Object.freeze([...opening,...Array.from(order,i=>paths[i]).flat(),...closing]);
    const {steps}=phrases.compile(readings,spellings);
    return {readings,steps:Object.freeze(steps),questions:steps.join("")};
  });
  const name="星を隠す夜の影", total=routes[0].questions.length;
  let previous;
  function battle(saved) {
    let route;
    if(saved===undefined) {
      const choices=routes.filter(r=>r!==previous);
      route=choices[Math.floor(Math.random()*choices.length)];
      previous=route;
    } else {
      route=routes.find(r=>r.questions===saved);
      if(!route) return null;
    }
    return {name,total,romaji:"phrase",recall:true,readings:route.readings,steps:route.steps};
  }
  // 共有リンクの航路番号。既存の6通りは並べ替えない。
  const replayRoutes=Object.freeze(routes.map(route=>route.questions));
  return {lessons,spellings,name,total,battle,replayRoutes};
})();
