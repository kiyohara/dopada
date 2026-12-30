"use strict";

// 島を選び直さずに同じ戦いの入口へ。戻るときは閲覧中の高度を復元する。
function openArena(focus="training") {
  const arena=$("#arena");
  if (round || arena.open || !$("#skipTrip").hidden) return;
  // 挑戦できる戦いは常に表示。予告は第10島のクリア後と第40島の地図出現後だけ。
  const entries=Object.entries(battles).filter(([key])=>
    bossReady(key) || (key==="keys" && records["1-4"]) || (key==="orrery" && !$("#orreryGate").hidden)
  ).map(([key,info])=>{
    const button=document.createElement("button");
    button.dataset.battle=key;
    button.disabled=!bossReady(key);
    const remaining=key==="orrery" ? info.min-starCount() : 0;
    const pending=attempts().get(key);
    button.classList.toggle("pending",!!pending);
    const player=profiles[current], replay=player[info.slot], training=key==="training";
    const status=button.disabled ? (remaining>0 ? "合計"+starHTML(info.min)+"で解放　あと"+starHTML(remaining) : info.lock) : pending ?
      "再開 "+(training ? "" : levelName(Object.keys(modes).indexOf(pending.hint)+1).outerHTML+" ")+pending.count+" / "+info.total :
      replay ? "挑戦・リプレイ" : "挑戦する";
    button.innerHTML='<strong>'+info.name+'</strong><span>'+info.detail+'　'+info.total+'打</span><b>'+status+'</b>';
    if (!button.disabled) {
      const scores=document.createElement("small");
      scores.className="arenaScores";
      for (const mode of training ? ["always"] : Object.keys(modes)) {
        const entry=document.createElement("span");
        const best=player.bossBest?.[key]?.[mode];
        const active=pending && (training || pending.hint===mode);
        const played=replay && (training || replay.mode===mode);
        const label=training ? "自己ベスト" : modes[mode].title;
        const value=best!=null ? best.toLocaleString("ja-JP")+"点" :
          active ? "中断中" : played ? "未記録" : "未挑戦";
        entry.append(...levelParts(label)," ");
        const score=document.createElement("strong");
        score.textContent=value;
        if (best!=null) score.className="recorded";
        entry.append(score);
        scores.append(entry);
      }
      button.append(scores);
    }
    button.onclick=()=>{
      if (!arena.open || !bossReady(key)) return;
      arena.close();
      battle.showMenu(key,{top:$("#map").scrollTop});
    };
    return button;
  });
  // 旧戦は過去の記録を探す人向けに一覧と分ける。
  arena.querySelector("[data-battle=eclipse1]")?.remove();
  const archive=entries.find(b=>b.dataset.battle==="eclipse1");
  if (archive) {
    const scores=archive.querySelector(".arenaScores");
    scores.hidden=true;
    archive.className="slate";
    archive.replaceChildren("旧戦の記録",scores);
    archive.setAttribute("aria-haspopup","dialog");
    archive.style.cssText="font:inherit;padding:.45em .9em;margin-left:.6em";
    arena.querySelector("p").append(archive);
  }
  $("#arenaList").replaceChildren(...entries.filter(b=>b!==archive));
  $("#arenaList").prepend(endless.entry());
  if (calculation.ready()) $("#arenaList").append(calculation.entry());
  arena.showModal();
  (focus==="endless" ? $("#endlessEntry") : entries.find(b=>b.dataset.battle===focus) || entries[0]).focus();
}
