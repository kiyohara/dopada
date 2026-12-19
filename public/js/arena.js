"use strict";

// 島を選び直さずに同じ戦いの入口へ。戻るときは閲覧中の高度を復元する。
function openArena(focus="training") {
  const arena=$("#arena");
  if (round || arena.open || !$("#skipTrip").hidden) return;
  const entries=Object.entries(battles).filter(([k])=>k!=="eclipse1" || bossReady(k)).map(([key,info])=>{
    const button=document.createElement("button");
    button.dataset.battle=key;
    button.disabled=!bossReady(key);
    const pending=attempts().get(key);
    const status=button.disabled ? info.lock : pending ? "つづき "+pending.count+" / "+info.total :
      profiles[current][info.slot] ? "挑戦・再生" : "挑戦する";
    button.innerHTML='<strong>'+info.name+'</strong><span>'+info.detail+'　'+info.total+'打</span><b>'+status+'</b>';
    button.onclick=()=>{
      if (!arena.open || !bossReady(key)) return;
      arena.close();
      battle.showMenu(key,{top:$("#map").scrollTop});
    };
    return button;
  });
  $("#arenaList").replaceChildren(...entries);
  arena.showModal();
  (entries.find(b=>b.dataset.battle===focus) || entries[0]).focus();
}
