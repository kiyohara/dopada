// node tests/progress.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function exercise(ui,total,reduced) {
  const el=s=>document.querySelector(s);
  const bar=el("#progress"), meter=el("#gauge");
  const boss=total===200, steps=boss ? [0,8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144] : [0,2,4,7,9,12,14,16];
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
       bar.ariaValueText!==total+"打中"+n+"打正解、残り"+(total-n)+"打" || bar.innerText.trim())
      throw Error("進行バーの読み上げと表示 "+n);
    const fill=el("#progress i").getBoundingClientRect().width;
    const length=bar.getBoundingClientRect().width-2*bar.clientLeft;
    const left=el("#remaining"), box=left.getBoundingClientRect(), edge=bar.getBoundingClientRect();
    if(left.textContent!=="残り "+(total-n)+"打" || box.left<edge.right || box.right>innerWidth ||
       box.top>edge.bottom || box.bottom<edge.top || left.scrollWidth>left.clientWidth+1 ||
       box.bottom>el("#combo").getBoundingClientRect().top+1) throw Error("進行バーの残り表示 "+n);
    if(fill<width || length+box.width<innerWidth*.85 || length<innerWidth*.61 ||
       Math.abs(fill-length*n/total)>.1) throw Error("全体の進行 "+n);
    width=fill;
    const level=steps.filter(step=>n>=step).length;
    const label="Lv."+level+(level===steps.length?" MAX":"、あと"+(steps[level]-n)+"打でレベルアップ");
    const full=level===steps.length, k=full ? level-2 : level-1;
    const span=steps[k+1]-steps[k], charge=full ? span : n-steps[k];
    if(+document.body.dataset.od!==level || +meter.ariaValueMax!==span || +meter.ariaValueNow!==charge ||
       Math.abs(parseFloat(el("#gauge i").style.width)-100*charge/span)>.001 ||
       meter.ariaValueText!==label) throw Error("次の昇格 "+n);
  }
  check(0);
  for(let n=1;n<=total;n++) {
    if(steps.includes(n)) {
      ui.press(ui.nextKey()==="v"?"z":"v");
      check(n-1);
    }
    ui.press(ui.nextKey());
    check(n);
    if(steps.includes(n)) {
      const flash=getComputedStyle(meter,"::after");
      const strike=el("#strikes .strike:last-child");
      if(strike.classList.contains("blast")!==(!reduced && n>=(boss?104:12)) ||
         strike.querySelectorAll("i").length!==(reduced || n<(boss?64:7) ? 0 : n===steps.at(-1) ? 18 : 8))
        throw Error("昇格した打鍵からキーの光を強化 "+n);
      if(!el("#levelUp.hit") || !el("#drive.hit") ||
        (reduced ? flash.content!=="none" || el("#drive").getAnimations({subtree:true}).length :
          flash.animationName!=="chargeFull" || parseFloat(flash.opacity)<.95))
        throw Error("満了と昇格の同時表示 "+n);
    }
    if(boss && [40,80,120,160].includes(n)) {
      if(el("dialog[open],#bossRest") || Number(el("#remaining").textContent.match(/\d+/)[0])!==total-n) throw Error("連続戦の進行");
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
  await run(()=>{
    for(const total of [100,200,216]) {
      const plan=bossDrive(total);
      if(plan.length!==20 || plan.at(-1).at!==Math.round(total*.72)) throw Error("戦いの長さ "+total);
      for(const [i,od] of plan.entries()) {
        if(od.level!==i+1 || od.span<1 || od.at!==(i?plan[i-1].at+plan[i-1].span:0) ||
           od.intensity!==i/19 || od.full!==(i===19)) throw Error("戦いのOD "+total+"/"+i);
      }
    }
  });
  seeds.splice(0,seeds.length,{name:"Test",world:1,records:records(20)});
  for(const [total,reduced] of [[24,false],[24,true],[200,false]]) {
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
    await load(true);
    await run(exercise,total,reduced);
    console.log(total+"打　全体の進み・読み上げ・昇格・再開 OK"+(reduced?"（動き低減）":""));
  }
});
