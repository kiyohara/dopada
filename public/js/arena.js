"use strict";

// 島を選び直さずに同じ戦いの入口へ。戻るときは閲覧中の高度を復元する。
function openArena(focus) {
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
  const archive=entries.find(b=>b.dataset.battle==="eclipse1");
  if (archive) {
    const scores=archive.querySelector(".arenaScores");
    scores.hidden=true;
    archive.className="slate";
    archive.replaceChildren("旧戦の記録",scores);
    archive.setAttribute("aria-haspopup","dialog");
  }
  const tabs=$("#arenaTabs"), panel=$("#arenaPanel"), note=$("#arenaNote");
  const training=entries.find(b=>b.dataset.battle==="training");
  const bosses=entries.filter(b=>b!==training && b!==archive);
  const practice=endless.entry(), mixed=endless.entry(true);
  const bonus=calculation.ready() ? calculation.entry() : null;
  const groups=[
    {id:"arenaPractice",name:"練習",items:[practice,mixed,training].filter(Boolean),
      hint:"指ガイド練習では自己ベストと直近のリプレイを記録します。"},
  ];
  if (bosses.length || archive) groups.push({id:"arenaBoss",name:"ボス",items:bosses,archive,
    hint:bosses.some(b=>!b.disabled) || archive ? "戦いごとに自己ベストと直近のリプレイを記録します。" :
      "解放条件を満たすと挑戦できます。"});
  if (bonus) groups.push({id:"arenaBonus",name:"おまけ",items:[bonus],
    hint:"全12問のクリアでドパを獲得できます。"});

  // 一覧は表示する種目だけ差し替え、戻るときは元の入口を選ぶ。
  function select(group) {
    for (const tab of tabs.children) {
      const active=tab.id===group.id;
      tab.setAttribute("aria-selected",active);
      tab.tabIndex=active ? 0 : -1;
    }
    if (!tabs.hidden) panel.setAttribute("aria-labelledby",group.id);
    $("#arenaList").replaceChildren(...group.items);
    const stars=document.createElement("span");
    stars.className="phrase";
    stars.textContent="スターは変わりません。";
    const guide=document.createElement("span");
    guide.append(group.hint,stars);
    note.replaceChildren(guide);
    if (group.archive) note.append(group.archive);
    panel.tabIndex=panel.querySelector("button:enabled") ? -1 : 0;
    panel.scrollTop=0;
  }
  tabs.replaceChildren();
  tabs.hidden=groups.length===1;
  if (tabs.hidden) {
    panel.removeAttribute("role");
    panel.removeAttribute("aria-labelledby");
  } else {
    panel.setAttribute("role","tabpanel");
    for (const group of groups) {
      const tab=document.createElement("button");
      tab.id=group.id;
      tab.textContent=group.name;
      tab.setAttribute("role","tab");
      tab.setAttribute("aria-controls",panel.id);
      tab.onclick=()=>{select(group);tab.focus();};
      tabs.append(tab);
    }
  }
  const target=focus==="endless" ? practice : focus==="endlessMix" ? mixed : focus==="calcGate" ? bonus :
    entries.find(b=>b.dataset.battle===focus && !b.disabled);
  select(groups.find(g=>g.items.includes(target) || (target && g.archive===target)) || groups[0]);
  arena.showModal();
  (target || tabs.firstElementChild || training).focus();
}
