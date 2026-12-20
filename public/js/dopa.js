"use strict";

// ★は消費しない。ドパの入出金はプレイヤーの記録と一緒に保存する。
const dopa = (() => {
  const goods = {
    keyboard:[["default","標準",0],["aurora","オーロラ",60],["bolt","稲妻",160]],
    partner:[["default","標準",0],["sun","太陽風",90],["lilac","紫星雲",200]],
  };
  const dialog=document.getElementById("customize");
  const balance=document.getElementById("balance");
  function wallet(src) {
    const data={balance:Number.isSafeInteger(src?.balance) && src.balance>=0 ? src.balance : 0, owned:[]};
    for (const [group,items] of Object.entries(goods)) {
      data[group]="default";
      for (const [id,,cost] of items) {
        if (!cost || !Array.isArray(src?.owned) || !src.owned.includes(id)) continue;
        data.owned.push(id);
        if (src[group]===id) data[group]=id;
      }
    }
    return data;
  }
  function reward(r) {
    if (r.trial || r.playback || !r.finished || r.count!==r.sequence.length) return 0;
    return Math.round(r.count*(1+r.count/(r.count+r.mistakes))+r.bestCombo);
  }
  function credit(player,amount) {
    const next=wallet(player.dopa);
    next.balance=Math.min(Number.MAX_SAFE_INTEGER,next.balance+amount);
    return next;
  }
  function sync() {
    const w=wallet(profiles[current].dopa);
    document.body.dataset.keyboard=w.keyboard;
    document.body.dataset.partner=w.partner;
    balance.textContent=w.balance.toLocaleString("ja-JP")+" ドパ";
    for (const b of dialog.querySelectorAll("[data-item]")) {
      const selected=w[b.dataset.group]===b.dataset.item;
      const cost=w.owned.includes(b.dataset.item) ? 0 : Number(b.dataset.cost);
      b.setAttribute("aria-pressed",String(selected));
      b.lastChild.textContent=selected ? "使用中" : cost ? cost+" ドパ" : "選択";
      b.disabled=cost>w.balance;
    }
  }
  for (const [group,items] of Object.entries(goods)) {
    for (const [id,name,price] of items) {
      const b=document.createElement("button");
      Object.assign(b.dataset,{group,item:id,cost:price});
      b.innerHTML="<i aria-hidden='true'></i>"+name+"<small></small>";
      dialog.querySelector(group==="partner" ? ".partnerSkins" : ".keyboard").append(b);
      b.onclick=()=>{
        if (!dialog.open || b.disabled || b.getAttribute("aria-pressed")==="true") return;
        const player=profiles[current], next=wallet(player.dopa);
        const cost=next.owned.includes(id) ? 0 : price;
        if (cost>next.balance) return;
        if (cost) next.owned.push(id);
        next.balance-=cost;
        next[group]=id;
        const updated=profiles.slice();
        updated[current]={...player,dopa:next};
        const status=document.getElementById("shopStatus");
        try {
          if (!writeProfiles(updated)) {status.textContent=conflictNotice;return;}
        } catch {
          status.textContent="保存できません。ドパは消費していません。";
          return;
        }
        player.dopa=next;
        sync();
        status.textContent=name+"を装備"+(cost ? "　−"+cost+" ドパ" : "");
      };
    }
  }
  document.getElementById("shop").onclick=()=>{
    sync();
    document.getElementById("shopStatus").textContent="購入済みの外観は無料で切り替え可能。★の進化はそのまま。";
    dialog.showModal();
  };
  return {wallet,reward,credit,sync};
})();
