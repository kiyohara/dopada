"use strict";

// 大小と記号も出題の一部。組の区切りと実際に押す空白を区別する。
const twinStages=[
  ["光を束ねる門","Shiftと中段","FFJJ DD KK SSLL AA GG HH FK DJ SL AJ",
    "英数入力で Caps Lock はオフ。反対の手の小指で Shift を押しながら英字を打ちます。左右どちらの Shift でも正解です。"],
  ["双子の光塔","大小の切り替え","fFjJ dDkK sSlL aAgG hHjJ FjJf DkKd",
    "大文字では Shift を押し、小文字では離します。空白は打ちません。"],
  ["流光の郵便局","語頭を大文字に","Sky Moon Star Blue Sun Mars Nova Orbit",
    "単語の最初の文字だけ、Shift を押しながら打ちます。"],
].map(([name,practice,line,tip],i)=>{
  const groups=line.split(" "), number=35+i;
  return {id:"twin-"+number,number,twin:true,name,practice,tip,groups,example:groups.slice(0,2).join("　")};
});

// 単打を2周したあと、組と短い通信で同じ記号を使う。␣は入力時に半角空白へ戻す。
function symbolStage(number,name,practice,focus,line,tip) {
  const examples=line.split(" ");
  const groups=[...focus,...focus,...examples.map(g=>g.replaceAll("␣"," "))];
  const id=(number<=40?"twin-":"symbol-")+number;
  return {id,number,name,practice,focus,groups,twin:true,tip,example:examples.slice(-2).join("　")};
}
twinStages.push(
  symbolStage(38,"星粒の岬","点とコンマ",".,","a. b, 1. 2, Hi, No. Go, Sky.",
    "点は右の薬指、コンマは右の中指で打ちます。どちらも Shift は不要です。"),
  symbolStage(39,"こだまの星門","感嘆符と疑問符","!?","a! b? Go! OK? Hi! Why? Up! Fly?",
    "! と ? はどちらも半角です。Shift を押しながら打ちます。"),
  symbolStage(40,"光路の分岐点","区切りの記号","-/","A- B/ 3-2 12/25 7-5 4/8 A-1 B/2",
    "ハイフン（-）とスラッシュ（/）で番号や日付を区切ります。")
);
const symbolStages=[
  symbolStage(41,"月弧の入り江","丸かっこ","()","() (2) Q1(2) (A) (9) Q2(3)",
    "Shift を押しながら、JIS は 8 と 9、US は 9 と 0 で丸かっこを打ちます。"),
  symbolStage(42,"光を囲む塔","二重引用符",'"','"" "A" "OK!" "Go" "Hi," "No."',
    "左右とも同じ半角の引用符です。Shift を押しながら、JIS は 2、US は引用符のキーを打ちます。"),
  symbolStage(43,"等光の天秤","足し算の式","+=","1+ 2= 2+3=5 1+6=7 4+4=8 5+4=9",
    "式をそのまま入力します。+ と = の位置は JIS と US で違います。"),
  symbolStage(44,"時を送る港","宛先と時刻","@:","@A 1: @team 12:30 @sky 9:05 @B 8:10",
    "宛先は @ で始めます。時と分の間にはコロン（:）を入れます。"),
  symbolStage(45,"静寂の回廊","半角スペース"," ","A␣ ␣B Go␣1 Hi␣Q No.␣2 Up␣3 A␣+␣B",
    "␣ が出たら、親指でスペースを1回押します。組と組の間は何も押しません。"),
  symbolStage(46,"星雲の中継局","通信の総仕上げ","@: ",'@A 1: ␣B @Q␣2 3:00 "?" (A) B-C/D 3+2=5',
    ["大文字・数字・記号を","組み合わせた","通信文です。","␣ は","半角スペースです。"])
];
