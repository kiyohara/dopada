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
  const labels=["人さし指の練習","中指","薬指","小指","中段10キー","上段4キー","中指","薬指","小指","上段10キー",
    "下段4キー","下段7キー","中段・上段の2文字","下段も使う2文字","3段の総復習","ひらがな","ひらがな2文字",
    "ひらがな3文字","かな2文字の想起","かな3文字の想起"];
  const mapKeys=["fj","dk","sl","a;","gh","ruty","ei","wo","qp","","vmbn","zxc"];
  const samples=["","dk","sl","a;","gh","ruty","ei","wo","qp","ruei","vmbn","zxc","fjki","vmne","gfru",
    "ka","neko","koneko","","","","","","","","","","kya","","","56","12","12345","star5",
    ["Shift",..."FFJJ"],"fFjJ","Sky","Go,","Up!","A-1","(9)",'"Hi,"',"4+4=8","@B","Up␣3","B-C/D"];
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
    const topic=labels[n-1] || s.practice;
    const button=$(".island[aria-pressed=true]"), label=button.querySelector(".mapTopic");
    const number=button.querySelector(".islandNo");
    check(number?.textContent===String(n) && number.ariaHidden==="true" &&
      button.ariaLabel.startsWith("第"+n+"島　"+s.name),"島番号と読み上げ");
    const badge=number.getBoundingClientRect();
    check(badge.width && badge.left>=0 && badge.bottom<=label.closest(".label").getBoundingClientRect().top &&
      badge.right<=$("#kiiboMap").getBoundingClientRect().left,"島番号の位置");
    check(label.innerText.startsWith(topic) && button.ariaLabel.includes(label.textContent),"練習内容と読み上げ");
    caps(".island[aria-pressed=true] .mapTopic",n===35 ? ["Shift"] : mapKeys[n-1] || "");
    const box=label.closest(".label").getBoundingClientRect();
    check(box.left>=0 && box.right<=$("#altitudeRail").getBoundingClientRect().left &&
      parseFloat(getComputedStyle(label).fontSize)>=12,"地図の練習表示");
    for(const peer of $$('.island[data-band="'+button.dataset.band+'"] .label')) {
      const r=peer.getBoundingClientRect();
      check(peer.contains(label) || r.right<box.left || box.right<r.left,"分岐の重なり");
    }
    for(const gate of $$(".hzGate b")) {
      const r=gate.getBoundingClientRect();
      check(r.right<=box.left || box.right<=r.left || box.bottom<=r.top || r.bottom<=box.top,"世界名との重なり");
    }
    caps("#desc",examples[n-1]);
    check($("#desc").textContent===(s.example ? (s.practice||"キー例")+"　"+s.example : s.intro),"説明文の保持");
    check($("#desc").getBoundingClientRect().bottom<=innerHeight+1,"地図の下端");
    pickMode();
    const summary=$("#missionTopic");
    check(summary.innerText.startsWith(topic) && summary.getBoundingClientRect().bottom<=$("#missionTip").getBoundingClientRect().top+1,
      "選択時の練習内容と案内");
    const dialog=difficulty.getBoundingClientRect();
    for(const e of [summary,document.activeElement]) {
      const r=e.getBoundingClientRect();
      check(r.top>=dialog.top-1 && r.bottom<=dialog.bottom+1,"初期位置での練習内容とレベルの表示");
    }
    caps("#missionTopic",samples[n-1]);
    if(s.romaji && n>=19 && n<=30) check(summary.textContent.includes(s.pool?.[0] || s.example.split("　")[0]),"かなの例");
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
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,records});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[430,320],[480,320],[520,375],[540,320],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(inspect);
  }
  console.log("全46島の地図・レベル選択のキー枠と文言、縦横・狭幅・低い横画面 OK");
});
