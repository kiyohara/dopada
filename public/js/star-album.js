"use strict";

// 図鑑を開いた時点の一覧だけを使う。結果画面の解放処理は呼ばない。
window.starAlbum = (() => {
  const book=document.getElementById("starBook");
  const collection=document.getElementById("collection");
  const changes={
    pulse:["押したキーを光の輪が囲む","同じ段の隣のキーまで光が広がる","上下の段にも光が広がる",
      "約3キー先まで光が広がる","光の輪が二重に広がる","左右にさらに広く光が届く",
      "広がる光をもう一つの輪が追う","鍵盤全体に光が広がる"],
    kiibo:["白いキーボが旅に加わる","青白い翼と装甲が付く","ガラスの体に星が輝く","星の冠と金の輪が輝く"],
    dragon:["白金の角を持つ飛龍が加わる","冠のような角と副翼が付く","背に日輪が輝く","日輪の中心に星核が輝く"],
    whale:["長い胸びれのクジラが加わる","透き通るひれに星が並ぶ","極光のような光の帆が立つ","傾いた銀河が回る"],
    manta:["青く縁取られたマンタが加わる","金の星環が輝く","副翼が天球を囲む","両翼の磁極が逆向きに回る"],
    lion:["金のたてがみの獅子が加わる","発光装甲が輝く","飛んだ後に光の航跡が残る","日食咆哮の衝撃波が大きくなる"],
  };
  let album, scene, list, pages, total, entries;

  function el(tag,cls,...parts) {
    const node=document.createElement(tag);
    node.className=cls;
    node.append(...parts);
    return node;
  }
  function modal(id,label) {
    const dialog=el("dialog","starVolume");
    dialog.id=id;
    dialog.setAttribute("aria-label",label);
    dialog.addEventListener("keydown",event=>{
      event.stopPropagation();
      if (event.key==="Escape") {
        event.preventDefault();
        if (!event.repeat) dialog.close();
      } else if (event.repeat && ["Enter"," "].includes(event.key)) event.preventDefault();
    });
    document.body.append(dialog);
    return dialog;
  }
  // 総合戦の六輪を、戦闘を起動せずに縮小表示する。
  function orrery() {
    const rings=["#93fff6","#ff96d7","#ffe48c","#5cedff","#cc9eff","#ffa361"].map((color,i)=>{
      const r=79+i*12;
      return `<g fill="none" stroke="${color}" transform="rotate(${i*27})">
        <circle r="${r}" stroke-width="2"/>
        <circle r="${r-3}" stroke-width="3" stroke-dasharray="17 6 1 6"/>
        <path fill="#271039" stroke-width="2" d="M${r} -13l7 13-7 13-7-13Z"/>
      </g>`;
    });
    return "data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-194 -150 388 300">
      <defs><radialGradient id="core"><stop stop-color="#0d0821"/><stop offset=".47" stop-color="#130833"/>
        <stop offset=".53" stop-color="#fff6da"/><stop offset=".57" stop-color="#ff7d74"/>
        <stop offset="1" stop-color="#9b22ef" stop-opacity="0"/></radialGradient></defs>
      <circle r="145" fill="url(#core)"/>${rings.join("")}
      <ellipse rx="188" ry="50" transform="rotate(-14)" fill="none" stroke="#fff5cc" stroke-width="3"/>
      <path fill="#ffb381" d="M-62 0L-14 -13 0 -42 14 -13 62 0 14 13 0 42 -14 13Z"/>
      <path d="M-53 0L0 -13 53 0 0 13Z" fill="#300e38"/><path fill="white" d="M-10 0L0 -24 10 0 0 24Z"/>
    </svg>`);
  }
  function art(p) {
    const box=el("span","folioArt");
    box.setAttribute("aria-hidden","true");
    if (!p.earned) {
      box.classList.add("unseen");
      box.append("？");
    } else if (p.id==="kiibo" || p.id==="diadem") {
      const friend=p.id==="diadem" ? KiiboArt.create(4,true) : KiiboArt.create(p.rank);
      friend.dataset.motion="still";
      box.append(friend);
    } else {
      const image=new Image();
      image.alt="";
      image.src=p.art || (p.id==="pulse" ? keyPulse.art(p.rank) :
        p.id==="arena" ? orrery() : p.id==="triumph" ? "assets/star-medal.svg" : festivalEmblem(p.id));
      box.append(image);
    }
    return box;
  }
  function stage(p) {
    return itemSteps[p.id]?.length>1 || p.id==="rainbow" ? "Lv."+p.rank : "";
  }
  function facts(p) {
    const {id,rank,trigger}=p;
    if (changes[id]) return [id==="pulse" ? "正解するたびに" : trigger,changes[id][rank-1]];
    switch (id) {
      case "rainbow": return [trigger,"鍵盤が虹色に輝く"];
      case "disco": return [trigger,"回転するミラーボールは最大"+mirrorCount(rank,practiceDrive.at(-1))+"球"];
      case "fireworks": return [trigger+"\n正解時","同時に最大"+(rank*2)+"発の花火が開く"];
      case "confetti": return [trigger,"紙吹雪が最大"+drawFestival.limit(id,rank)+"枚舞う"];
      case "sticks": return [trigger,"左右で最大"+drawFestival.limit(id,rank)+"本の光が揺れる"];
      case "ensemble": return ["仲間が交代したとき","前の仲間が最大"+rank+"体、星環に残る"];
      case "nova": return ["オーバードライブがMAXのとき","左右に花の形の光が開く"];
      case "aurora": return ["オーバードライブがMAXのとき","背景に極光が広がる"];
      case "diadem": return ["星冠のキーボが同行するとき","冠に金色の光羽が加わる"];
      case "arena": return ["アリーナで「ボス」を選択","ボス戦「"+p.name+"」\nに挑戦できる"];
      case "triumph": return ["全46島でマスターをクリア","特別な終幕を鑑賞できる"];
    }
  }
  function fact(label,value) {
    const line=el("span","folioFact",el("b","",label));
    const text=el("span","");
    const od=value.startsWith("オーバードライブ");
    for (const part of value.split("\n")) text.append(el("span","",...(od ? odParts(part) : levelParts(part))));
    line.append(text);
    return line;
  }
  function replay(p) {
    if (!album.open || scene.open || !p.earned || !entries.includes(p)) return;
    const panel=el("button","folioCutin");
    const model=art(p);
    const friend=model.querySelector(".kiiboArt");
    if (friend) friend.dataset.motion="win";
    panel.dataset.effect=p.id;
    // 戦いの正式名は効果に一度だけ出し、見出しにはアリーナと同じ種目を使う。
    const name=el("strong","",p.id==="arena" ? battles.orrery.detail : p.name);
    if (stage(p)) name.append(el("span","folioRank"," "+stage(p)));
    const [when,what]=facts(p);
    panel.append(el("span","folioLabel","解放の再演　",condition(p)),model,
      name,el("span","folioFacts",fact("発生条件",when),fact("効果",what)),
      el("span","folioReturn","図鑑へ戻る"));
    panel.onclick=()=>scene.close();
    scene.replaceChildren(panel);
    scene.showModal();
    panel.focus({preventScroll:true});
  }
  function condition(p) {
    return p.at ? starValue(p.at) : "はじめから";
  }
  function show(owned) {
    const visible=entries.filter(p=>p.earned===owned);
    // 解放順の末尾が各種の現在の段階。旧版で先に取得した分も含める。
    const latest=new Map(visible.map(p=>[p.id,p]));
    if (owned) visible.reverse();
    const cards=visible.map((p,i)=>{
      const card=el(owned ? "button" : "div","folioCard");
      card.dataset.item=p.id;
      card.dataset.rank=p.rank;
      const info=el("span","folioInfo");
      const action=owned ? el("span","","▷ 再演") : el("span","","あと ",starValue(p.at-total));
      info.append(el("small","",condition(p),action),el("b","",owned || !i ? p.name : "未発見"));
      if (owned || !i) info.append(el("span","folioStage",stage(p) || "1段階のみ"));
      if (!owned && !i) info.append(el("span","folioState","次の解放"));
      if (p.former) info.append(el("span","folioState","進化前"));
      if (p.carried) info.append(el("span","folioState","旧版で取得済み"));
      if (owned && !p.former && latest.get(p.id)===p) {
        const next=itemSteps[p.id]?.[p.rank];
        if (next>total) info.append(el("span","folioGoal","Lv."+(p.rank+1)+"まで あと ",starValue(next-total)));
      }
      card.append(art(p),info);
      if (owned) {
        card.setAttribute("aria-haspopup","dialog");
        card.onclick=()=>{
          card.focus({preventScroll:true});
          replay(p);
        };
      }
      return card;
    });
    list.replaceChildren(...cards);
    list.scrollTop=0;
    list.tabIndex=owned ? -1 : 0;
    list.setAttribute("aria-label",owned ? "解放済みの演出をもう一度見る" : "これからの目標");
    for (const [i,page] of pages.entries()) {
      const count=i ? entries.filter(p=>!p.earned).length : entries.filter(p=>p.earned).length;
      page.textContent=(i ? "この先" : "取得済み")+"　"+count;
      page.setAttribute("aria-pressed",String((i===0)===owned));
      page.disabled=!count;
    }
  }
  function setup() {
    album=modal("starAlbum","星の成長図鑑");
    scene=modal("albumReplay","解放の再演");
    const bar=el("div","folioBar");
    const close=el("button","folioClose","×");
    close.setAttribute("aria-label","図鑑を閉じる");
    close.onclick=()=>album.close();
    bar.append(el("h2","","星の成長図鑑"),el("b","folioTotal"),close);
    const nav=el("div","folioNav");
    pages=[true,false].map(owned=>{
      const page=el("button","folioTab");
      page.onclick=()=>show(owned);
      return page;
    });
    nav.append(...pages);
    list=el("div","folioList");
    album.append(bar,nav,list);
    scene.onclose=()=>{ if (!scene.open) scene.replaceChildren(); };
    album.onclose=()=>{
      if (album.open) return;
      scene.close();
      list.replaceChildren();
      if (collection.open) {
        book.focus({preventScroll:true});
        previewPrizes(total);
      }
    };
    collection.addEventListener("close",()=>{
      if (!collection.open) { scene.close(); album.close(); }
    });
    // 連続したダイアログをブラウザが同じ操作で閉じても、背後の成績を残す。
    collection.addEventListener("keydown",event=>{
      if (event.key==="Escape" && !album.open && !scene.open) {
        event.preventDefault();
        if (!event.repeat) collection.close();
      }
    });
    // 左右でタブを選び、カードは画面の列数に合わせて移動。予定欄は標準スクロール。
    album.addEventListener("keydown",event=>{
      const key=event.key;
      if (!key.startsWith("Arrow") || event.target===list) return;
      const card=event.target.closest(".folioCard");
      const controls=[close,...pages.filter(b=>!b.disabled)];
      const index=controls.indexOf(event.target);
      let dest;
      if (card) {
        const columns=getComputedStyle(list).gridTemplateColumns.split(" ").length;
        const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[key];
        const to=Array.prototype.indexOf.call(list.children,card)+delta;
        dest=to<0 ? pages[0] : list.children[to];
      } else if (key==="ArrowDown") dest=index===0 ? pages[0] : list.querySelector("button") || list;
      else if (key==="ArrowUp") dest=close;
      else dest=controls[(index+(key==="ArrowRight" ? 1 : -1)+controls.length)%controls.length];
      event.preventDefault();
      dest?.focus();
    });
  }
  return data=>{
    if (!book || !collection.open || album?.open) return;
    total=data.total;
    entries=[...data.entries].sort((a,b)=>a.at-b.at);
    if (!album) setup();
    album.querySelector(".folioTotal").replaceChildren(starValue(total));
    const next=entries.find(p=>!p.earned);
    const nav=album.querySelector(".folioNav");
    nav.querySelector(".folioNext")?.remove();
    const goal=next ? ["次は "+next.name+(stage(next) ? " "+stage(next) : "")+"　あと ",starValue(next.at-total)] : ["すべて解放！"];
    nav.append(el("span","folioNext",...goal));
    show(true);
    album.showModal();
    pages[0].focus({preventScroll:true});
  };
})();
