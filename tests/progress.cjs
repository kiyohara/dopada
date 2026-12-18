// node tests/progress.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function exercise(ui,total,reduced) {
  const el=s=>document.querySelector(s);
  const bar=el("#progress"), meter=el("#gauge");
  const boss=total===200, steps=boss ? [0,24,64,104,144] : [0,3,7,12,16];
  if(boss) {
    ui.click("#bossGate");
    ui.click("#bossModes button");
  } else {
    ui.click('[data-stage="0-0"]');
    ui.click("#start");
    ui.click("#modes button");
  }
  let width=0;
  function check(n) {
    if(bar.role!=="progressbar" || +bar.ariaValueNow!==n || +bar.ariaValueMax!==total ||
       bar.ariaValueText!==total+"打中"+n+"打正解" || bar.innerText.trim())
      throw Error("進行バーの読み上げと表示 "+n);
    const fill=el("#progress i").getBoundingClientRect().width;
    const length=bar.getBoundingClientRect().width-2*bar.clientLeft;
    if(fill<width || length<innerWidth*.85 ||
       Math.abs(fill-length*n/total)>.1) throw Error("全体の進行 "+n);
    width=fill;
    const level=steps.filter(step=>n>=step).length;
    const label="Lv."+level+(level===5?" MAX":"、あと"+(steps[level]-n)+"打でレベルアップ");
    if(meter.ariaValueText!==label) throw Error("次の昇格 "+n);
  }
  check(0);
  for(let n=1;n<=total;n++) {
    if(steps.includes(n)) {
      ui.press("v");
      check(n-1);
    }
    ui.press(ui.nextKey());
    check(n);
    if(steps.includes(n)) {
      const flash=getComputedStyle(meter,"::after");
      const strike=el("#strikes .strike:last-child");
      if(strike.classList.contains("blast")!==(!reduced && n>=steps[3]) ||
         strike.querySelectorAll("i").length!==(reduced ? 0 : [0,0,8,8,18][steps.indexOf(n)]))
        throw Error("昇格した打鍵からキーの光を強化 "+n);
      if(!el("#levelUp.hit") || !el("#drive.hit") ||
        (reduced ? flash.content!=="none" || el("#drive").getAnimations({subtree:true}).length :
          flash.animationName!=="chargeFull" || parseFloat(flash.opacity)<.95))
        throw Error("満了と昇格の同時表示 "+n);
    }
    if(boss && [40,80,120,160].includes(n)) {
      if(el("dialog[open],#bossRest") || +el("#bossHP").textContent!==total-n) throw Error("連続戦の進行");
      ui.click("#back");
      if(!el("#bossBreak:modal")) throw Error("中断");
      ui.click("#bossResume");
      check(n);
    }
    if(!boss && n===11) {
      ui.click("#back");
      ui.click("#start");
      ui.click("#continue");
      check(n);
    }
  }
  if(!el(boss?"#bossResult:modal":"#finish:modal")) throw Error("即時完走");
}
checkInChrome(async({seeds,load,run,send})=>{
  seeds.splice(0,seeds.length,{name:"Test",world:1,records:records(20)});
  for(const [total,reduced] of [[24,false],[24,true],[200,false]]) {
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
    await load(true);
    await run(exercise,total,reduced);
    console.log(total+"打　全体の進み・読み上げ・昇格・再開 OK"+(reduced?"（動き低減）":""));
  }
});
