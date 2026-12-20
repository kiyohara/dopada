// node tests/combo.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function build(ui) {
  ui.click("#bossGate");
  ui.click("#bossModes button");
  const el=s=>document.querySelector(s);
  const digits=el("#combo span");
  let size=0, accent="";
  for(let n=0;n<=199;n++) {
    if(n) ui.press(ui.nextKey());
    if(ui.text("#combo")!==n+"COMBO") throw Error("連続正解 "+n);
    if(![0,3,7,12,16,40,100].includes(n)) continue;
    const next=parseFloat(getComputedStyle(digits).fontSize);
    const color=getComputedStyle(el("#combo")).color;
    if(next<=size || color===accent) throw Error("大きさと色 "+n);
    size=next;
    accent=color;
  }
}
function layout(ui) {
  const el=s=>document.querySelector(s);
  const box=s=>el(s).getBoundingClientRect();
  const combo=box("#combo"), digits=box("#combo span"), bar=box("#progress");
  const check=(ok,msg)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+msg);};
  check(combo.top>=bar.bottom && combo.top<innerHeight*.4 && combo.left>innerWidth/2 &&
    combo.right<=innerWidth+1 && digits.left>=combo.left && digits.right<=combo.right &&
    digits.top>=combo.top && digits.bottom<=combo.bottom,"コンボの位置");
  for(const s of ["#remaining","#target","#finger","#returnGuide","#message","#keyboard"]) {
    if(!el(s).checkVisibility()) continue;
    const b=box(s);
    check(s==="#remaining" ? bar.right<=b.left+.1 : bar.bottom<=b.top+.1,"進行バーと"+s);
    const slashes=2*parseFloat(getComputedStyle(el("#combo")).fontSize);
    check(combo.left-slashes>=b.right || combo.bottom<=b.top || combo.top>=b.bottom,"コンボと"+s);
  }
  if(ui.text("#combo")!=="199COMBO") throw Error("回転でコンボ消失");
}
checkInChrome(async({seeds,load,run,send,delay})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:1,records:records(20)});
  await load(true);
  await run(build);
  for(const [width,height] of [[1194,834],[834,1194],[768,1024],[1024,768],[390,844],[844,390],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(100);
    await run(layout);
  }
  await run(ui=>{
    ui.press(ui.nextKey()==="v"?"z":"v");
    if(ui.text("#combo")!=="0COMBO" || document.querySelector("#combo").dataset.rank!=="0" ||
       ui.text("#lv")!=="Lv.20MAX" || +document.querySelector("#progress").ariaValueNow!==199)
      throw Error("誤打でコンボだけリセット");
    ui.press(ui.nextKey());
    if(!document.querySelector("#bossResult:modal") || ui.text("#combo")!=="1COMBO") throw Error("最終打");
  });
  console.log("コンボの強調・3桁・縦横と狭幅・誤打 OK");
});
