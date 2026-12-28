"use strict";

// ★は消費しない。ドパの入出金はプレイヤーの記録と一緒に保存する。
const dopa = (() => {
  const defaultTone="wood";
  const goods = {
    tone:[[defaultTone,"木の粒",0],["mechanical","メカニカル",0],["classic","クラシック",0],["pulse","パルス",60],["blade","光剣",120],["cat","猫",90]],
    keyboard:[["default","標準",0],["aurora","オーロラ",60],["bolt","稲妻",160],
      ["frost","氷晶",480],["plasma","プラズマ",3500],["nebula","星雲",15000]],
    partner:[["default","標準",0],["sun","太陽風",90],["lilac","紫星雲",200],
      ["ember","紅蓮",1200],["prism","虹水晶",3500],["orbit","星の軌道",8000]],
    set:[["quasar","双星のクエーサー",30000]],
  };
  const dialog=document.getElementById("customize");
  const balance=document.getElementById("balance");
  function wallet(src) {
    const data={balance:Number.isSafeInteger(src?.balance) && src.balance>=0 ? src.balance : 0, owned:[]};
    for (const [group,items] of Object.entries(goods)) {
      if(group==="keyboard" || group==="partner") data[group]="default";
      for (const [id,,cost] of items) {
        if (cost) {
          if (!Array.isArray(src?.owned) || !src.owned.includes(id)) continue;
          data.owned.push(id);
        } else if (group!=="tone" || id===defaultTone) continue;
        if (group==="set") {
          for (const slot of ["keyboard","partner"]) if (src[slot]===id) data[slot]=id;
        } else if (src?.[group]===id) data[group]=id;
      }
    }
    return data;
  }
  function reward(r) {
    if (r.trial || r.playback || !r.finished || r.count!==r.sequence.length) return 0;
    return Math.round(r.count*(1+r.count/(r.count+r.mistakes))+(r.ratedBest ?? r.bestCombo));
  }
  // 購入品は手放せないので、初めて有料品に届くのは未購入の間だけ。
  // 保存後に採用された財布でだけ通知し、次の地図までの追加獲得にも引き継ぐ。
  const firstOffer=new WeakSet();
  const minimum=Math.min(...Object.values(goods).flat().map(item=>item[2]).filter(Boolean));
  function credit(player,amount) {
    const next=wallet(player.dopa);
    const crossed=!next.owned.length && next.balance<minimum && next.balance+amount>=minimum;
    if (crossed || firstOffer.has(player.dopa)) firstOffer.add(next);
    next.balance=Math.min(Number.MAX_SAFE_INTEGER,next.balance+amount);
    return next;
  }
  let playbackTone;
  function tone() { return playbackTone ?? profiles[current].dopa?.tone ?? defaultTone; }
  function outfit(player) {
    const {keyboard,partner,tone=defaultTone}=wallet(player.dopa);
    return {keyboard,partner,tone};
  }
  function describe({keyboard,partner,tone}) {
    const title=(group,id)=>[...goods[group],...goods.set].find(row=>row[0]===id)[1];
    return ["鍵盤 "+title("keyboard",keyboard),"キーボ "+title("partner",partner),"打鍵音 "+title("tone",tone)];
  }
  // 視聴者の財布や店の選択を更新せず、再生中の表示と音だけを切り替える。
  // 装備を記録していなかった録画は当時の標準を使う。
  function wearRecording(look={keyboard:"default",partner:"default",tone:"mechanical"}) {
    const skin=document.body.dataset;
    const {keyboard,partner}=skin;
    skin.keyboard=look.keyboard;
    skin.partner=look.partner;
    playbackTone=look.tone;
    return ()=>{
      playbackTone=undefined;
      if(keyboard===undefined) delete skin.keyboard; else skin.keyboard=keyboard;
      if(partner===undefined) delete skin.partner; else skin.partner=partner;
    };
  }
  const switcher=document.getElementById("shopSound");
  function soundState(enabled) {
    switcher.setAttribute("aria-pressed",enabled);
    switcher.textContent=enabled ? "音 ON" : "音 OFF";
  }
  switcher.onclick=()=>{
    toggleSound();
    document.getElementById("shopStatus").textContent=switcher.textContent;
  };
  dialog.onkeydown=event=>{
    if(event.repeat && ["Enter"," ","Escape"].includes(event.key)) event.preventDefault();
  };
  function confirmPurchase(event,name,cost,remaining,apply) {
    const prompt=document.createElement("dialog");
    prompt.id="purchase";
    prompt.setAttribute("aria-labelledby","purchaseTitle");
    prompt.setAttribute("aria-describedby","purchasePrice");
    prompt.style.cssText="width:min(92vw,26em);font-size:clamp(16px,2.4vmin,22px);padding:1.4em";
    prompt.innerHTML='<h2 id="purchaseTitle">購入して装備しますか？</h2><p id="purchasePrice"></p>'+
      '<div class="options"><button class="slate" autofocus>キャンセル</button><button class="primary" id="purchaseConfirm">購入する</button></div>';
    const cancel=prompt.querySelector(".slate"), buy=prompt.querySelector("#purchaseConfirm");
    prompt.querySelector("p").textContent=name+"　"+cost.toLocaleString("ja-JP")+" ドパ　／　購入後の残高 "+remaining.toLocaleString("ja-JP")+" ドパ";
    for (const button of [cancel,buy]) button.style.cssText="min-height:48px;padding:.6em;font-size:.95em;flex:1";
    const close=()=>{prompt.close();prompt.remove();};
    cancel.onclick=close;
    prompt.oncancel=event=>{event.preventDefault();close();};
    prompt.onkeydown=event=>{
      if (event.repeat && ["Enter"," ","Escape"].includes(event.key)) event.preventDefault();
      if (["ArrowLeft","ArrowRight"].includes(event.key)) {
        event.preventDefault();
        (event.key==="ArrowLeft" ? cancel : buy).focus();
      }
    };
    buy.onclick=()=>{
      if (!prompt.open) return;
      close();
      apply();
    };
    document.body.append(prompt);
    if (event) guardRepeat(event,buy);
    prompt.showModal();
    cancel.focus();
  }
  function sync(onMap=false) {
    const w=wallet(profiles[current].dopa);
    document.body.dataset.keyboard=w.keyboard;
    document.body.dataset.partner=w.partner;
    balance.textContent=w.balance.toLocaleString("ja-JP")+" ドパ";
    document.getElementById("dopaTotal").textContent=w.balance<100000 ? w.balance.toLocaleString("ja-JP") :
      w.balance.toLocaleString("ja-JP",{notation:"compact",maximumFractionDigits:1});
    const entry=document.getElementById("wallet");
    const offer=onMap && firstOffer.delete(profiles[current].dopa);
    entry.dataset.offer=String(offer);
    entry.querySelector("span").textContent=offer ? "購入できます" : "カスタマイズ";
    entry.setAttribute("aria-label","カスタマイズ　残高 "+balance.textContent+(offer ? "　購入できる商品があります" : ""));
    for (const b of dialog.querySelectorAll("[data-item]")) {
      const selected=b.dataset.group==="set" ? w.keyboard===b.dataset.item && w.partner===b.dataset.item :
        (b.dataset.group==="tone" ? tone() : w[b.dataset.group])===b.dataset.item;
      const cost=w.owned.includes(b.dataset.item) ? 0 : Number(b.dataset.cost);
      b.disabled=cost>w.balance;
      b.setAttribute("aria-pressed",String(selected));
      const state=selected ? "装備中" : cost ? "未所持" : Number(b.dataset.cost) ? "購入済み" : "無料";
      b.dataset.state=state;
      b.lastChild.textContent=selected ? state : cost ? state+"・"+cost.toLocaleString("ja-JP")+" ドパ" : state+"・装備";
      if (b.dataset.group==="tone") {
        if (!window.dopadaTones?.includes(b.dataset.item)) {
          b.disabled=true;
          b.lastChild.textContent="音源なし";
        }
        b.setAttribute("aria-label",b.dataset.name+"　"+b.lastChild.textContent);
      }
    }
  }
  for (const [group,items] of Object.entries(goods)) {
    for (const [id,name,price] of items) {
      const b=document.createElement("button");
      Object.assign(b.dataset,{group,item:id,cost:price});
      b.innerHTML="<i aria-hidden='true'></i>"+name+"<small></small>";
      if(group==="tone") {
        const row=document.createElement("div"), listen=document.createElement("button");
        b.dataset.name=name;
        b.replaceChildren(document.createElement("small"));
        row.className="toneRow";
        const label=document.createElement("strong");
        label.textContent=name;
        listen.dataset.preview=id;
        listen.disabled=!window.dopadaTones?.includes(id);
        listen.textContent="▶ 試聴";
        listen.setAttribute("aria-label",name+"を試聴");
        // 選んだ音色だけを鳴らす。別商品の購入確認や試着には反応しない。
        listen.onkeydown=event=>{
          if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
              (event.key.length!==1 && event.key!=="Backspace") || event.key===" ") return;
          event.preventDefault();
          if (!event.repeat) preview(event.key==="Backspace");
        };
        listen.onclick=()=>{
          listen.focus({preventScroll:true});
          preview();
        };
        function preview(miss=false) {
          if (listen.disabled || !dialog.open || document.hidden) return;
          const status=document.getElementById("shopStatus");
          if (switcher.getAttribute("aria-pressed")!=="true") {
            status.textContent="試聴するには「音 OFF」を押して音をオンにします。";
            return;
          }
          soundOnly("preview",{tone:id,miss});
          const message=name+(miss ? "のミス音" : "")+"を試聴　残高と装備は変わりません。";
          if (status.textContent!==message) status.textContent=message;
        }
        row.append(label,listen,b);
        dialog.querySelector(".toneList").append(row);
      } else {
        const card=document.createElement("span"), trial=document.createElement("button");
        card.className="shopCard";
        trial.dataset.try=id;
        trial.textContent=group==="partner" ? "無料試着" : "無料で試す";
        trial.setAttribute("aria-label",name+"を無料で試す");
        trial.setAttribute("aria-haspopup","dialog");
        trial.onclick=()=>{
          trial.focus({preventScroll:true});
          window.CosmicArt?.preview({group,id,name,level:itemLevel("kiibo",starCount()),
            trySound() {
              if (switcher.getAttribute("aria-pressed")==="true") soundOnly("preview",{tone:tone()});
            }});
        };
        card.append(b,trial);
        dialog.querySelector(group==="set" ? ".sets" : group==="partner" ? ".partnerSkins" : ".keyboard").append(card);
      }
      function equip(confirmed,event) {
        if (!dialog.open || b.disabled || b.getAttribute("aria-pressed")==="true") return;
        window.CosmicArt?.clear();
        const player=profiles[current], next=wallet(player.dopa);
        const cost=next.owned.includes(id) ? 0 : price;
        if (cost>next.balance) return;
        if (cost && !confirmed) {
          b.focus();
          return confirmPurchase(event,name,cost,next.balance-cost,()=>{
            if (player===profiles[current]) equip(true);
          });
        }
        if (cost) next.owned.push(id);
        next.balance-=cost;
        if (group==="tone" && id===defaultTone) delete next.tone;
        else if (group==="set") next.keyboard=next.partner=id;
        else next[group]=id;
        const updated=profiles.slice();
        updated[current]={...player,dopa:next};
        const status=document.getElementById("shopStatus");
        try {
          if (!writeProfiles(updated)) {status.textContent=conflictNotice;return;}
        } catch {
          status.textContent="保存できませんでした。装備も残高も変わっていません。";
          return;
        }
        player.dopa=next;
        sync();
        if (cost) soundOnly("purchase");
        if (cost) window.CosmicArt?.acquired({group,id,name,level:itemLevel("kiibo",starCount()),saved:true});
        status.textContent=name+"を装備しました"+(cost ? "　−"+cost+" ドパ" : "");
      }
      b.onclick=event=>equip(false,event);
    }
  }
  document.getElementById("wallet").onclick=event=>{
    event.currentTarget.focus({preventScroll:true});
    sync();
    document.getElementById("shopStatus").textContent="お試しは無料です。購入済みのアイテムは何度でも装備できます。";
    dialog.showModal();
    dialog.querySelector(".close").focus({preventScroll:true});
  };
  return {wallet,reward,credit,sync,tone,soundState,outfit,describe,wearRecording};
})();
