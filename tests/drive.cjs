// node tests/drive.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

function exercise(ui,id,total) {
  const el=s=>document.querySelector(s);
  const check=(ok,what)=>{if(!ok) throw Error(id+" "+what);};
  const events=[];
  const original=window.dopadaLight;
  window.dopadaLight=(type,data)=>{
    events.push({type,...data});
    original?.(type,data);
  };
  const before=JSON.stringify(ui.data());
  if(id==="lab") ui.click("#lab");
  else {
    const island='#islands [data-stage="'+id+'"]';
    if(el(island).ariaPressed!=="true") ui.click(island);
    ui.click("#start");
    ui.click("#modes button");
  }
  let count=0,combo=0,best=0;
  function state(type) {
    const cue=events.at(-1);
    const steps=[0,2,4,7,9,12,14,16], od=steps.filter(x=>count>=x).length;
    const strength=1+[2,7,12,16].filter(x=>count>=x).length;
    check(cue.type===type && cue.count===count && cue.drive===count && cue.level===strength &&
      cue.od.level===od && cue.od.intensity===(od-1)/7 &&
      cue.od.mirrors===(count>=16 ? 5 : count>=14 ? 3 : count>=12 ? 1 : 0) &&
      cue.od.fireworks===(count>=16 ? 3 : 0) && cue.total===total && cue.combo===combo && cue.bestCombo===best && cue.stars===51,"演出通知 "+type+" "+count);
    if(type==="stop") {
      check(!document.body.dataset.od && !document.body.dataset.lv && el("#run").hidden,"中断中に演出が残存");
      return;
    }
    check(+document.body.dataset.lv===strength && +el("#drive").dataset.count===count &&
      ui.text("#lv")==="Lv."+od+(od===8?"MAX":"") &&
      ui.text("#combo")===combo+"COMBO","表示 "+count);
    const span=[2,2,3,2,3,2,2,2][od-1], charge=od===8?2:count-steps[od-1];
    check(+el("#gauge").getAttribute("aria-valuenow")===charge &&
      +el("#gauge").getAttribute("aria-valuemax")===span &&
      Math.abs(parseFloat(el("#gauge i").style.width)-100*charge/span)<.001,"ゲージ "+count);
    if(type==="hit") {
      if (count>=16) check(el("#gauge i").offsetWidth===el("#gauge").clientWidth,"最高潮で満タン "+count);
      const up=steps.includes(count);
      check(!!el("#drive.hit")===up && cue.up===up && +el("#target").dataset.power===strength,"強度 "+count);
      if(up) check(el("#levelUp.hit") && ui.text("#levelUp")==="LEVELUP!","昇格 "+count);
    }
  }
  function correct() {
    const n=events.length;
    ui.press(ui.text("#target .current"));
    count++;
    best=Math.max(best,++combo);
    check(events.length===n+1,"最終打を含め1打1通知");
    state(count===total?"finish":"hit");
  }
  function miss() {
    const key=ui.text("#target .current");
    ui.press(key==="q"?"x":"q");
    combo=0;
    state("miss");
    check(ui.text("#target .current")===key,"誤打で進行");
  }
  state("start");
  while(count<total) {
    if(count===7 || count===total-2) {miss();miss();}
    correct();
    if(count===12 && id!=="lab") {
      ui.click("#back");
      state("stop");
      ui.click("#start");
      ui.click("#continue");
      state("resume");
      check(!el("#levelUp.hit"),"再開で再昇格");
    }
  }
  check(el("#finish:modal") && ui.text("#driveSummary")==="ODLv.8MAX最高"+best+"COMBO","最終結果");
  const n=events.length;
  ui.press("a");
  check(events.length===n,"完了後に再発火");
  check(JSON.stringify(ui.data())===before || id!=="lab","体験の保存");
  ui.click("#return");
  window.dopadaLight=original;
}

checkInChrome(async({seeds,load,run,delay,key})=>{
  const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
    .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge","romaji-kana","romaji-word");
  seeds.splice(0,seeds.length,{name:"Test",world:2,records:Object.fromEntries(ids.map(id=>[id,3]))});
  await load(true);
  for(const [id,total] of [["lab",20],["extra-lower",24],["extra-lower-all",28],["1-4",30],["0-4",32]]) {
    await run(exercise,id,total);
    console.log(total+"打　段階別Lv・連続誤打・最高コンボ・満タン維持 OK");
  }
  await run(ui=>{
    ui.click("#lab");
    for(let i=0;i<4;i++) ui.press(ui.text("#target .current"));
    ui.click("#help");
  });
  await delay(2100);
  await key("Escape");
  await run(ui=>{
    ui.press(ui.text("#target .current"));
    if(ui.text("#combo")!=="5COMBO") throw Error("ヘルプでコンボ消失");
  });
  await delay(2100);
  await run(ui=>{
    ui.press(ui.text("#target .current"));
    if(ui.text("#combo")!=="6COMBO") throw Error("時間経過でコンボ消失");
    ui.click("#back");
    ui.click("#lab");
    if(ui.text("#combo")!=="0COMBO" || ui.text("#lv")!=="Lv.1") throw Error("次の練習へ持越し");
  });
  console.log("経過時間・ヘルプ・次の練習への切替 OK");
});
