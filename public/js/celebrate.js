"use strict";

// 通常の結果を開いた直後、フォーカスを移す前に呼ぶ。採点・記録・進路はゲーム側。
window.celebrateResult = (() => {
  const dialog=document.getElementById("finish");
  const score=document.getElementById("resultScore");

  function metric(label,value) {
    const cell=document.createElement("span"), number=document.createElement("b");
    number.textContent=value;
    cell.append(label+" ",number);
    return cell;
  }

  function orbit() {
    // 飛行の両脇に、奥と手前で大きさ・落下速度が異なる短い箔を散らす。
    const layer=document.createElement("span");
    layer.className="celebrateOrbit";
    layer.setAttribute("aria-hidden","true");
    for(let i=0;i<28;i++) {
      const chip=document.createElement("i");
      const side=i%2 ? 1 : -1;
      chip.style.setProperty("--spread",side*(30+i*17%20)+"cqw");
      chip.style.setProperty("--rise",-(5+i*i*11%41)+"cqh");
      chip.style.setProperty("--twist",side*(220+i*43%350)+"deg");
      chip.style.setProperty("--wait",190+i*107%340+"ms");
      layer.append(chip);
    }
    return layer;
  }

  function worldVista(round) {
    const summary=document.getElementById("summary");
    delete summary.dataset.zone;
    if (!round.advance || summary.hidden) return;
    // 最初の世界は入口の初クリア。以降は前世界の終点を初めて越えたとき。
    // 旧記録に次世界の島があっても、本線に合流したことを条件にする。
    const zone=world===0 && selected===0 ? 0 : world+1;
    if (!worlds[zone] || (zone && selected!==worlds[world].stages.length-1) || !onRoute(0,zone)) return;
    const vista=document.createElement("span");
    vista.className="worldVista";
    vista.setAttribute("aria-hidden","true");
    const art=document.createElement("span");
    art.className="isleArt";
    art.dataset.isle=id(0,zone);
    vista.append(art);
    summary.dataset.zone=zone;
    summary.prepend(vista);
  }

  function compactReward() {
    // 直近の解放と合計を残す。次の目標はコレクションで確認できる。
    const button=document.getElementById("prizeResult");
    const note=button.querySelector("span");
    if(!note) return;
    const split=note.querySelector("br");
    if(split) {
      const future=document.createElement("span");
      future.hidden=true;
      while(split.nextSibling) future.append(split.nextSibling);
      split.replaceWith(future);
    } else if(!button.classList.contains("discovered") && !note.textContent.includes("挑戦完了")) {
      note.hidden=true;
      const link=document.createElement("span");
      link.textContent="コレクション";
      note.after(link);
    }
  }

  dialog.addEventListener("close",()=>{
    // 閉じた直後に次の結果が開いた場合、古い close で新しい演出を消さない。
    if(dialog.open) return;
    dialog.classList.remove("celebrating");
    const summary=document.getElementById("summary");
    summary.querySelector(".worldVista")?.remove();
    delete summary.dataset.zone;
    score.querySelector(".celebrateOrbit")?.remove();
    score.querySelector(".celebrateAccuracy")?.remove();
  });

  return function celebrateResult(round) {
    if(!dialog.open || !round?.count || round.boss || round.trial || round.playback) return;
    // 完走ごとにゲームが #driveSummary を書き直す。同じ結果への再通知は無視。
    const drive=document.getElementById("driveSummary");
    if(drive.querySelector(".celebrateCombo")) return;
    const rate=Math.floor(100*round.count/(round.count+round.mistakes))+"%";
    const accuracy=metric("正確さ",rate);
    accuracy.className="celebrateAccuracy";
    score.querySelector(".celebrateAccuracy")?.remove();
    drive.before(accuracy);
    const combo=metric("最高",round.bestCombo+" COMBO");
    combo.className="celebrateCombo";
    drive.replaceChildren(metric("OD",driveLabel(round.od)),combo);
    // マスターの正確さは上の数値欄へ。難易度・平均秒数と元の文字列は保持。
    const record=document.getElementById("record");
    const detail="正確さ "+rate;
    const parts=record.textContent.split(detail);
    if(parts.length===2) {
      const duplicate=document.createElement("span");
      duplicate.hidden=true;
      duplicate.textContent=detail;
      record.replaceChildren(parts[0],duplicate,parts[1]);
    }
    if(round.hint==="none") {
      const goals=masterGoals(round);
      if(goals.length) {
        const next=document.createElement("span");
        next.className="masterGoal";
        next.textContent="★3まで　"+goals.join("・");
        record.append(next);
      }
    }
    worldVista(round);
    compactReward();
    score.querySelector(".celebrateOrbit")?.remove();
    score.append(orbit());
    dialog.classList.add("celebrating");
  };
})();
