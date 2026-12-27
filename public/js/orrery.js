"use strict";

// 総合戦の録画と共有リンクで使う第1航路。順序と綴りは固定し、変更時は別の版にする。
const orrery=(()=>{
  const words=["ねこ","はな","くも","かぎ","ごま","みせ"];
  const names=["中段","上段","下段","左右","ことば","数字"];
  const rings=[
    "FJDKSLA;GHJFKDLS;AHGFGHJ",
    "TOQWERTYUIOPPOIUYTREWQYU",
    "VMZMXNCBVMNZBCXVMNCZXBNM",
    "GHFJDKSLA;TYRUEIWOQPVMCH",
    "NEKOHANAKUMOKAGIGOMAMISE",
    "501928374656475812349067"
  ];
  const sequence=rings.join("");
  function label(count) {
    const i=Math.min(count,sequence.length-1);
    const ring=Math.floor(i/24);
    const name=ring===4 ? words[Math.floor((i%24)/4)] : names[ring];
    const title="第"+(ring+1)+"輪　"+name;
    const location=document.getElementById("location");
    if(location.textContent!==title) location.textContent=title;
  }
  return {sequence,label};
})();
