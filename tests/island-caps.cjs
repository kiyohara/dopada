// 地図とレベル選択で入力例・キー名だけを枠に入れる。実際の成績と進路は result-sides で検査。
"use strict";
const {checkInChrome}=require("./results.cjs");

function inspect(ui) {
  const examples=[
    "fj","dk","sl","a;","gh","rutyfj","eidk","wosl","qpa;","",
    "vfmjbfnj","cdxszavfmjbfnj","fjdkkisote","vmnemonaku","gfhjghruneza",
    "kanegi","nekohana","konekohanami","","",
    "","","","","","","","kyasyutyo","","",
    "5647","129038","1234509876","star5m2n3",["Shift",..."FFJJDD"],"fFjJdDkK","SkyMoon",
    "Go,Sky.","Up!Fly?","A-1B/2","(9)Q2(3)",'"Hi,""No."',"4+4=85+4=9","@B8:10","Up␣3A␣+␣B","B-C/D3+2=5"
  ];
  const tips={
    1:"fj",15:"gh",17:["Enter"],21:"aiueoumi",22:["Enter"],23:"sishitichitutsuhufu",24:"hahewo",
    26:"zijip",27:"nnnhikatta",28:"kyo",30:"nnn",31:"4567fj",32:"0",34:["スペース","Enter"],
    35:["Caps Lock","Shift","Shift"],36:["Shift"],37:["Shift"],38:["Shift",".",","],39:["!","?","Shift","!","?"],
    40:"-/-/",41:["Shift",..."8990()"],42:["Shift","2",'"'],43:"+=+=",44:"@:@:",45:["␣","スペース","␣"],46:"␣@:␣"
  };
  let n=0;
  const check=(ok,msg)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" 第"+n+"島 "+msg);};
  function caps(selector,keys) {
    const parent=$(selector), box=parent.getBoundingClientRect();
    const nodes=[...parent.querySelectorAll("kbd")];
    const actual=nodes.map(k=>k.textContent);
    check(JSON.stringify(actual)===JSON.stringify([...keys]),selector+" キー枠 "+actual);
    check(box.width && parent.scrollWidth<=parent.clientWidth+1,selector+" 表示幅");
    for (const k of nodes) {
      const r=k.getBoundingClientRect();
      check(r.width && r.left>=box.left-1 && r.right<=box.right+1 &&
        r.top>=box.top-1 && r.bottom<=box.bottom+1 && parseFloat(getComputedStyle(k).borderTopWidth)>0,
        selector+" 枠の欠け "+k.textContent);
      if(k.textContent==="␣") check(k.getAttribute("aria-label")==="半角スペース","空白の読み上げ");
    }
  }
  for(const [w,zone] of worlds.entries()) for(const [i,s] of zone.stages.entries()) {
    n++;
    choose(i,w,false);
    check(id()===s.id,"選択");
    caps("#desc",examples[n-1]);
    check($("#desc").textContent===(s.example ? (s.practice||"キー例")+"　"+s.example : s.intro),"説明文の保持");
    check($("#desc").getBoundingClientRect().bottom<=innerHeight+1,"地図の下端");
    pickMode();
    caps("#missionTip",tips[n] || "");
    if(n===19 || n===20) check($("#missionTip .levelName")?.textContent==="マスター","レベル紋章");
    difficulty.close();
    if(n===24) {
      const previous=records[gardenPaths[0]];
      delete records[gardenPaths[0]];
      pickMode();
      caps("#missionTip","hahewohufusishi");
      difficulty.close();
      records[gardenPaths[0]]=previous;
    }
  }
  check(n===46,"島数");
}
checkInChrome(async({read,run,send,load,seeds})=>{
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,1])))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,records});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(inspect);
  }
  console.log("全46島の地図・レベル選択のキー枠と文言、縦横・狭幅・低い横画面 OK");
});
