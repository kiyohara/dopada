// node tests/result-motion.cjs [Chrome実行ファイル]
// 最後の打鍵と結果の登場を同じ時刻で比較する。実時間の待機や FPS の閾値は使わない。
"use strict";
const {runChrome} = require("./press.cjs");

function exercise(reduce) {
  const el = s => document.querySelector(s);
  const dialog = el("#finish"), target = el("#target");
  const cut = el("#unlockCutin"), panel = el("#resultPanel");
  const effects = node => node.getAnimations({subtree:true});
  const alpha = pseudo => Number(getComputedStyle(dialog,pseudo).opacity);
  const storage = "dopada.profiles.v4";
  const write = Storage.prototype.setItem;
  let writes=0, peak=0, step="起動";
  Storage.prototype.setItem = function(key,value) {
    if (key===storage) writes++;
    return write.call(this,key,value);
  };
  function check(ok,message) {
    if (!ok) throw Error(step+" "+message);
  }
  function key(value,repeat=false,timeStamp) {
    const code = value.length>1 ? value : value===";" ? "Semicolon" : "Key"+value.toUpperCase();
    const event = new KeyboardEvent("keydown",{key:value,code,repeat,bubbles:true,cancelable:true});
    if (timeStamp!=null) Object.defineProperty(event,"timeStamp",{value:timeStamp});
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  }
  function sampleLastHit(pair) {
    const face = target.children[pair ? 1 : 0];
    const hit = effects(target), opening = effects(dialog);
    peak = Math.max(peak,opening.length);
    check(dialog.matches(":modal") && face.checkVisibility({opacityProperty:true,visibilityProperty:true}),
      "最終打の表示とモーダル");
    check(opening.every(a=>Number.isFinite(a.effect.getComputedTiming().endTime)),"終わらない演出");
    if (reduce) {
      check(!opening.length && alpha()===1 && alpha("::backdrop")===1,"低減時の待ち・動き");
      check(hit.some(a=>a.animationName==="keyFlash" && a.effect.target===face),"最後の光");
      return;
    }
    const press = hit.find(a=>a.animationName==="keyPress" && a.effect.target===face);
    check(press,"最後のキーが押されない");
    const seek = ms => {
      for (const a of [...hit,...opening]) a.currentTime=ms;
      return face.getBoundingClientRect().top;
    };
    const rest = seek(0);
    check(alpha()<.05 && alpha("::backdrop")<.05,"開始時に結果が重なる");
    const down = seek(press.effect.getTiming().duration*.28);
    check(down>rest+1 && alpha()<.05 && alpha("::backdrop")<.05,"沈み込みが見えない");
    seek(100);
    check(alpha()<.1 && alpha("::backdrop")<.1,"最終打の途中で隠れる");
    if (pair) {
      // 単打は登場中に操作し、2文字では装飾が続いていても結果が読めるかを検査。
      seek(500);
      check(alpha()>.95 && alpha("::backdrop")>.95,"結果の登場が遅い");
    }
  }
  function settle() {
    for (const a of effects(dialog)) a.finish();
    check(alpha()===1 && alpha("::backdrop")===1,"結果が透明なまま");
  }
  function result(retry) {
    check(dialog.open && cut.hidden && !panel.hidden && !dialog.classList.contains("cutin"),
      "結果が飛ばされた");
    check(!cut.dataset.effect && !effects(cut).length && !el("#unlockArt").hasAttribute("src"),
      "解放演出の残留");
    check(document.activeElement===el(retry?(el("#again").hidden?"#repeatIsland":"#again"):"#routes button"),"結果のフォーカス");
  }

  check(matchMedia("(prefers-reduced-motion: reduce)").matches===reduce,"視差設定");
  if (el("#sound").getAttribute("aria-pressed")==="true") el("#sound").click();
  // 通常の分岐で★1→2、別の旧記録で2文字を更新して★3→5。各ステージをすぐ再挑戦し、同点時に再演しないことも確認。
  for (const pair of [false,true]) {
    if(pair) {
      el("#player").click();
      el("#profiles .profileRow:nth-child(2) [aria-pressed]").click();
    }
    const b=el(pair?'[data-stage="extra-pair"]':'[data-stage="0-1"]');
    if(b.getAttribute("aria-pressed")!=="true") b.click();
    el("#start").click();
    for (const retry of [false,true]) {
      step = (pair ? "2文字" : "単打")+(retry ? " 再挑戦" : " 初回");
      if(!retry) el(pair ? "#modes button:last-child" : "#modes button:first-child").click();
      check(!dialog.open && !effects(dialog).length && !effects(target).length,"開始時の残留");
      const before = writes;
      for (let i=0;i<24;i++) key(el("#target .current").textContent);
      check(writes===before+1 && dialog.open && el("#count").textContent==="24","即時保存・終了");
      sampleLastHit(pair);
      if (!retry) {
        // 単打は登場中に操作。2文字では演出終了だけで自動送りされないことを確認。
        if (pair) settle();
        check(dialog.classList.contains("cutin") && !cut.hidden && panel.hidden &&
          cut.dataset.effect===(pair ? "disco" : "rainbow") && document.activeElement===cut,"解放表示");
        const pending = effects(dialog);
        for (let i=0;i<6;i++) key("f");
        check(!cut.hidden && effects(dialog).every(a=>pending.includes(a)),"連打で解放を再始動");
        if (pair) {
          const button = reduce ? "Escape" : "Enter";
          const ready=round.resultReady;
          check(Number.isFinite(ready) && key(button,false,ready-1) && !cut.hidden,"猶予中の決定");
          check(key(button,false,ready) && key(button,true,ready+1),"長押しが次の操作に伝播");
        } else {
          const tap = node => node.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,detail:1}));
          tap(el("#unlockArt"));
          tap(el("#again"));
        }
      }
      result(retry || pair);
      settle();
      for (let i=0;i<6;i++) key("j");
      result(retry || pair);
      check(writes===before+1 && el("#count").textContent==="24","終了後の重複処理");
      el(retry ? "#return" : "#repeatIsland").click();
      check(!dialog.open && !effects(dialog).length,"閉じた結果の演出が継続");
    }
  }
  return "4回完走 保存"+writes+"回 結果の同時演出 最大"+peak+"件";
}

const seed = {current:0,profiles:[
  {name:"Test",style:"A",records:{"0-0":1}},
  {name:"Old",style:"A",records:{"0-0":2,"extra-pair":1}}
]};
runChrome(exercise,'localStorage.setItem("dopada.profiles.v4",'+JSON.stringify(JSON.stringify(seed))+');');
