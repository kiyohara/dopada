"use strict";

// 大小と記号も出題の一部。空白は画面のまとまりを分けるだけ。
const twinStages=[
  ["光を束ねる門","Shiftと中段","FFJJ DD KK SSLL AA GG HH FK DJ SL AJ",
    "英数入力でCaps Lockはオフ。反対の小指でShiftを押しながら英字を打とう。左右どちらのShiftでも正解。"],
  ["双子の光塔","大小の切り替え","fFjJ dDkK sSlL aAgG hHjJ FjJf DkKd",
    "大文字でShiftを押し、小文字で離そう。空白は打ちません。"],
  ["流光の郵便局","語頭を大文字に","Sky Moon Star Blue Sun Mars Nova Orbit",
    "単語の先頭だけShiftを押しながら打とう。"],
  ["響きの水門","記号と英字","aA! J? k. l, Go! Sky? Sun. Air, Hi!",
    "「!」「?」ではShiftを一緒に。「.」「,」では離そう。"],
  ["二重星の信号塔","配列で変わる記号",'@2 2@ (8) (9) "A" "B" 7+B (Go) @1!',
    "JISとUSで位置が違う記号。練習中に案内の配列を切り替えても、入力する文字は同じです。"],
  ["星間通信基地","英数と記号",'Sky7! A1-B2 Go(3) "OK" Sun9? V2.0 End!',
    "大小・数字・記号を見分けて、星間通信を完成させよう。空白や確定は不要。"]
].map(([name,practice,line,tip],i)=>{
  const groups=line.split(" "), number=35+i;
  return {id:"twin-"+number,number,twin:true,name,practice,tip,groups,example:groups.slice(0,2).join("　")};
});
