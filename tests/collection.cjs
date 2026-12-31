// node tests/collection.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const ids=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5).concat(
  "extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge",
  "romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith");

async function preview(ui) {
  ui.focus("#allWatch");
  const images=[...document.querySelectorAll("#allWatch img")];
  await Promise.all(images.map(img=>img.decode()));
  const row=document.querySelector("#allWatch span").getBoundingClientRect();
  let right=row.left;
  const heights=images.map(img=>{
    const box=img.getBoundingClientRect();
    const scale=Math.min(box.width/img.naturalWidth,box.height/img.naturalHeight);
    const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    const x=box.left+(box.width-w)/2,y=box.top+(box.height-h)/2;
    if(x<right-.5 || x+w>row.right+.5 || y<row.top-.5 || y+h>row.bottom+.5)
      throw Error("集合の見切れ・重なり "+innerWidth+" "+img.getAttribute("src"));
    right=x+w;
    return h;
  });
  if(!images.length || Math.min(...heights)<Math.max(...heights)*.7 || (images.length===1 && heights[0]<50))
    throw Error("集合の大きさ "+heights);
}

checkInChrome(async({send,run,seeds,load,delay,key,tap})=>{
  await load(true);
  await run(ui=>{
    const effects={
      kiibo:["いつも一緒","打鍵に合わせて応援"],
      pulse:["正解のたびに",["押したキー","同じ段","上下","約3キー先","二重","左右","後を追う","鍵盤全体"]],
      confetti:["OD上昇後に正解すると","紙吹雪が舞う"], sticks:["OD上昇後に正解すると","左右の光が揺れる"],
      rainbow:["ODが上がると","鍵盤とゲージが虹色に"], disco:["ODが上がると","光の球"],
      fireworks:["ODが最大のときに正解すると","花火が開く"],
      dragon:["ODで出番が来ると","炎"], whale:["ODで出番が来ると","ひれ"],
      manta:["ODで出番が来ると","滑空"], lion:["ODで出番が来ると",["衝撃波","発光装甲","光の航跡","日食咆哮"]],
      ensemble:["仲間が交代すると",["前の仲間が最大1体、星環に残る","前の仲間が最大2体、星環に残る"]],
      nova:["ODが最大になると","左右に花の形の光が開く"],
      diadem:["星冠のキーボが同行すると","冠に金色の光羽が加わる"],
      aurora:["ODが最大になると","背景に極光が広がる"]
    };
    for(let n=0;n<=138;n++) {
      drawCollection(n);
      // 総合戦と終幕は図鑑だけの記録。進化前後は同じ種類のカードにまとめる。
      const entries=albumEntries(n).filter(p=>p.id!=="arena" && p.id!=="triumph");
      const cards=$$("#showcase > div");
      const kinds=[...new Set(entries.map(p=>p.id))].sort().join();
      if(kinds!==Object.keys(itemSteps).sort().join() || kinds!==cards.map(c=>c.dataset.effect).sort().join())
        throw Error("図鑑との種類の差・重複 "+n);
      for(const card of cards) {
        const effect=card.dataset.effect, steps=itemSteps[effect];
        const rank=steps.filter(at=>at<=n).length, next=steps[rank];
        const entry=entries.findLast(p=>p.id===effect && p.earned) || entries.find(p=>p.id===effect);
        if(entry.earned!==!!rank || entry.rank!==(rank||1) || entry.name!==card.querySelector("b").textContent)
          throw Error("図鑑との段階・名称の差 "+effect+" "+n);
        const single=["nova","diadem","aurora"].includes(effect);
        if(single || effect==="ensemble") {
          const art="assets/"+(single ? effect : "ensemble-"+rank)+".svg";
          if(rank ? entry.art!==art || card.querySelector("img")?.getAttribute("src")!==art :
            card.querySelector("img") || !card.querySelector(".rewardArt svg"))
            throw Error("特別演出の絵 "+effect+" "+n);
        }
        const row='#showcase > [data-effect="'+effect+'"]';
        const current=!rank ? "未解放" : single ? "解放済み" : "Lv."+rank+(next?"":"（MAX）");
        if(ui.text(row+" .progress")!==current || card.querySelector(".starSymbol") ||
           card.classList.contains("sealed")!==!rank || /で解放|合計|undefined/.test(card.textContent))
          throw Error("現在の段階 "+effect+" "+n);
        const [when,what]=effects[effect], [trigger,result]=card.querySelector(".effect").children;
        if(trigger.textContent!==when || !result.textContent.includes(Array.isArray(what) ? what[(rank||1)-1] : what) ||
           /OD|正解|Lv\./.test(result.textContent) || !!trigger.querySelector('.odMark[aria-hidden=true]')!==when.includes("OD"))
          throw Error("条件と効果 "+effect+" "+n);
      }
    }
    const levels=activeLevels;
    try {
      activeLevels=(effect,n,rank)=>effect==="dragon" ? 2 : rank;
      drawCollection(24);
      drawShows(24);
      const row='#showcase > [data-effect="dragon"]';
      if(ui.text(row+" .progress")!=="Lv.2" || $(row).textContent.includes("旧版")) throw Error("旧版の取得済み段階");
      if($$("#showChoices button").map(b=>b.id).join()!=="allWatch,dragonWatch,crownWatch,whaleWatch" ||
         !$("#dragonWatch em") || $("#crownWatch em")) throw Error("旧版の飛龍の鑑賞順");
    } finally {activeLevels=levels;}
  });
  // 種別ごとの解放順を固定し、獅子の同名4形態も区別する。
  await run(()=>{
    const forms=[
      [[8,"天空の飛龍"],[28,"天冠の飛龍"],[60,"日輪の飛龍"],[100,"星核の飛龍"]],
      [[15,"天空のクジラ"],[42,"星海のクジラ"],[75,"極光のクジラ"],[105,"銀河のクジラ"]],
      [[26,"蒼穹のマンタ"],[50,"星環のマンタ"],[85,"天球のマンタ"],[110,"双極のマンタ"]],
      [38,65,95,117].map(n=>[n,"天輪の獅子"])
    ];
    for(let n=0;n<=138;n++) {
      drawShows(n);
      const groups=forms.map(group=>group.filter(([at])=>at<=n).map(([,name],i)=>name+" Lv."+(i+1)))
        .filter(group=>group.length);
      const expected=groups.length ? ["集合ショー",
        ...groups.flatMap(g=>g.map((name,i)=>i===g.length-1 ? name : name+" 進化前"))] : [];
      const lions=$$('#showChoices [id^="lion"] img').map(img=>img.getAttribute("src"));
      const art=["i","ii","iii","iv"].slice(0,groups[3]?.length || 0).map(s=>"assets/lion-"+s+".svg");
      if(lions.join()!==art.join() || $('#allWatch img[src*="/lion-"]')?.getAttribute("src")!==art.at(-1))
        throw Error("獅子の鑑賞順と集合時の姿 "+n);
      const buttons=$$("#showChoices button");
      if(buttons.length!==expected.length || new Set(buttons.map(b=>b.id)).size!==buttons.length ||
        buttons.some((b,i)=>b.textContent!==expected[i])) throw Error("鑑賞順と形態名 "+n);
    }
  });
  seeds[1].records={};
  seeds[0].course=2;
  for(const [width,height,total] of [[1194,834,33],[834,1194,17],[834,1194,28],[320,568,138],[568,320,138],[390,844,24],[568,320,32],[568,320,50],[390,844,42],[320,568,10],[320,568,38],[768,1024,60],[1194,834,105],[834,1194,110],
    [960,640,65],[390,844,25],[390,844,26],[568,320,37],[568,320,38],[1194,834,120],[834,1194,138],[1194,834,138]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const order=total>60 ? await run(()=>worlds.flatMap(w=>w.stages.map(s=>s.id))) : ids;
    seeds[0].records=Object.fromEntries(order.slice(0,Math.ceil(total/3)).map((id,i)=>[id,Math.min(total-i*3,3)]));
    await load(true);
    const before=await run(ui=>JSON.stringify(ui.data()));
    await tap("#prizes");
    await run(async(ui,total)=>{
      const el=s=>document.querySelector(s), list=el("#showcase");
      await Promise.all([...list.querySelectorAll("img")].map(img=>img.decode()));
      if(el("#challenge").hidden!==(total%3===0)) throw Error("スター集めの対象有無 "+total);
      if(el("#collection").scrollWidth>el("#collection").clientWidth || list.scrollWidth>list.clientWidth ||
        el("#starGoal").getBoundingClientRect().bottom>list.getBoundingClientRect().top ||
        (innerWidth>=768 && list.scrollHeight>list.clientHeight)) throw Error("一覧の表示範囲");
      const timing={confetti:[2,2],sticks:[2,2],rainbow:[2,4],disco:[6,14],dragon:[2,2],
        fireworks:[8,20],whale:total>=38?[4,8]:total>=26?[5,10]:[6,14],manta:total>=38?[6,14]:[8,19],lion:[8,19]};
      if(list.children.length!==15 || list.querySelector("button")) throw Error("アイテムと操作の分離");
      const artwork={
        dragon:"dragon.svg",crown:total>=100?"dragon-iv.svg":total>=60?"dragon-iii.svg":"dragon-crown.svg",
        whale:total>=105?"whale-iv.svg":total>=75?"whale-iii.svg":total>=42?"whale-crown.svg":"whale.svg",
        manta:total>=110?"manta-iv.svg":total>=85?"manta-iii.svg":total>=50?"manta.svg":"manta-azure.svg",
        lion:total>=117?"lion-iv.svg":total>=95?"lion-iii.svg":total>=65?"lion-ii.svg":"lion-i.svg"
      };
      for(const panel of list.querySelectorAll(".companion.available canvas")) {
        const expected=document.createElement("div").style;
        const url=new URL("assets/"+artwork[panel.dataset.effect],location.href);
        expected.backgroundImage='url("'+url.href+'")';
        if(!panel.classList.contains(panel.dataset.effect+"Still") ||
          !expected.backgroundImage.includes("url(") || getComputedStyle(panel).backgroundImage!==expected.backgroundImage)
          throw Error("WebGLなしの形態別の静止画 "+panel.dataset.effect);
      }
      const partner=list.querySelector('[data-effect="kiibo"]');
      const rank=total>=70?4:total>=20?3:total>=6?2:1;
      if(!partner.querySelector(".kiiboArt") || !partner.textContent.includes("Lv."+rank)) throw Error("相棒の進化");
      const entries=albumEntries(total);
      for(const [effect,[normal,arena]] of Object.entries(timing)) {
        const item=entries.findLast(p=>p.id===effect && p.earned) || entries.find(p=>p.id===effect);
        const trigger=normal===arena ? "通常練習・アリーナ\nLv."+normal+"から"+(effect==="dragon" ? "" : "（正解時）") :
          "通常練習 Lv."+normal+"\nアリーナ Lv."+arena;
        if(item.trigger!=="オーバードライブ\n"+trigger) throw Error("図鑑の出番 "+effect+" "+total);
      }
      const mark=el("#starRule .odMark");
      if(!mark || mark.ariaHidden!=="true" || !ui.text("#starRule").includes("ODはオーバードライブ") ||
        !getComputedStyle(mark).backgroundImage.includes("od-mark.svg")) throw Error("ODの凡例");
      for(const card of list.children) {
        card.scrollIntoView({block:"nearest"});
        const r=card.getBoundingClientRect(), box=list.getBoundingClientRect();
        const [when,what]=card.querySelector(".effect").children;
        if(r.top<box.top-1 || r.bottom>box.bottom+1 || card.scrollWidth>card.clientWidth+1 ||
           card.scrollHeight>card.clientHeight+1 || when.getBoundingClientRect().bottom>what.getBoundingClientRect().top+1 ||
           [...card.querySelectorAll(".effect > span,.progress")].some(node=>!node.offsetHeight || node.scrollWidth>node.clientWidth+1) ||
           (when.querySelector(".odMark") && getComputedStyle(when.querySelector(".odMark")).backgroundImage!==getComputedStyle(mark).backgroundImage))
          throw Error("条件と効果の配置 "+card.dataset.effect+" "+innerWidth+"×"+innerHeight);
      }
      if(list.scrollHeight-list.clientHeight-list.scrollTop>1) throw Error("一覧の末尾に到達できない");
      el("#dragonWatch").click();
      if(el("#dragonStill").open) throw Error("選択前に鑑賞");
    },total);
    if(total>=120) {
      await tap("#starBook");
      await run(()=>{if(!$(".starVolume[open]")) throw Error("成長図鑑を開けない");});
      await key("Escape");
      await delay(45);
      await run(ui=>{
        ui.focus("#starBook");
        const list=$("#showcase");
        if(list.scrollHeight-list.clientHeight-list.scrollTop>1) throw Error("図鑑から一覧末尾への復帰");
      });
    }
    // 見出しを拡大して長い目標を折り返しても、閉じる操作を専用の列に残す。
    await run(()=>{
      const el=s=>document.querySelector(s), dialog=el("#collection");
      dialog.style.fontSize=parseFloat(getComputedStyle(dialog).fontSize)*1.3+"px";
      const goal=el("#starGoal"), original=[...goal.childNodes];
      goal.replaceChildren("合計 ",starValue(11),"　／　星空の大花火 Lv.1 まで あと",starValue(1));
      const close=el("#collection .close"), r=close.getBoundingClientRect();
      if(r.width<44 || r.height<44 || r.right>innerWidth || r.top<0 ||
        [goal,el("#collectionTitle")].some(n=>n.getBoundingClientRect().right>r.left ||
          n.scrollWidth>n.clientWidth+1 || n.getBoundingClientRect().bottom>el("#showcase").getBoundingClientRect().top))
        throw Error("閉じる領域 "+innerWidth);
      goal.replaceChildren(...original);
    });
    await tap("#collection .close");
    await run(ui=>{ui.focus("#prizes"); document.querySelector("#collection").style.removeProperty("font-size");});
    await tap("#prizes");
    await tap("#theater");
    await run(preview);
    await key("Enter");
    await run((ui,total)=>{
      const names=Array.from(document.querySelectorAll("#crewStill[open] img"),im=>im.src.split("/").pop());
      const team=[total>=100?"dragon-iv.svg":total>=60?"dragon-iii.svg":total>=28?"dragon-crown.svg":"dragon.svg"];
      if(total>=15) team.push(total>=105?"whale-iv.svg":total>=75?"whale-iii.svg":total>=42?"whale-crown.svg":"whale.svg");
      if(total>=26) team.push(total>=110?"manta-iv.svg":total>=85?"manta-iii.svg":total>=50?"manta.svg":"manta-azure.svg");
      if(total>=38) team.push(total>=117?"lion-iv.svg":total>=95?"lion-iii.svg":total>=65?"lion-ii.svg":"lion-i.svg");
      const preview=$$("#allWatch img").map(im=>im.src.split("/").pop());
      const current=$$("#showChoices button:not(#allWatch):not(:has(em)) img").map(im=>im.src.split("/").pop());
      if([names,preview,current].some(list=>list.join()!==team.join())) throw Error("集合と現役の並び "+names);
    },total);
    async function back(selector) {
      await key("Escape"); await delay(45);
      await run((ui,s)=>ui.focus(s),selector);
    }
    await back("#allWatch");
    const watchIds=await run((ui,total)=>{
      if($("#endingChoices").hidden!==(total<138)) throw Error("終幕表示");
      const picker=$("#showPicker"), buttons=$$("#showChoices button:not(#allWatch)");
      if(picker.scrollWidth>picker.clientWidth+1) throw Error("選択欄の横幅");
      for(const button of buttons) {
        if(button.scrollWidth>button.clientWidth+1 || !button.innerText.includes("Lv.") ||
          button.innerText.replace(/\s/g,"")!==button.textContent.replace(/\s/g,""))
          throw Error("形態の表示 "+button.id+" "+innerWidth);
      }
      return buttons.map(b=>b.id);
    },total);
    // 集合から逆向きには終幕（解放時）と閉じるボタンを経て末尾へ。
    for(let i=0;i<(total===138?4:2);i++) await key("ArrowUp");
    await run((ui,last)=>ui.focus("#"+last),watchIds.at(-1));
    if(total===138) {
      await key("Enter");
      await run(ui=>{
        ui.focus("#lionStill .close");
        if($("#lionStill img").src!==$("#lionWatch img").src ||
           ui.text("#lionStill h2")!=="天輪の獅子Lv.4" || ui.text("#lionStill .eyebrow").includes("進化前"))
          throw Error("獅子の現在の姿の鑑賞");
      });
      await back("#lionWatch");
      for(let i=0;i<3;i++) await key("ArrowUp");
      await run(ui=>ui.focus("#lionFirstWatch"));
      await key("Enter");
      await run(ui=>{
        ui.focus("#lionStill .close");
        if($("#lionStill img").src!==$("#lionFirstWatch img").src ||
           ui.text("#lionStill h2")!=="天輪の獅子Lv.1" || !ui.text("#lionStill .eyebrow").includes("進化前"))
          throw Error("獅子の進化前の鑑賞");
      });
      await back("#lionFirstWatch");
      for(let i=0;i<3;i++) await key("ArrowDown");
    }
    for(let i=0;i<(total===138?4:2);i++) await key("ArrowDown");
    await run(ui=>ui.focus("#allWatch"));
    for(const id of watchIds) {
      await key("ArrowDown");
      await run((ui,id)=>ui.focus("#"+id),id);
      if(id==="dragonWatch") break;
    }
    await run(ui=>ui.focus("#dragonWatch"));
    await key("Enter");
    await run(ui=>ui.focus("#dragonStill .close"));
    await back("#dragonWatch");
    await back("#theater");
    await back("#prizes");
    await run((ui,before)=>{
      if(JSON.stringify(ui.data())!==before) throw Error("鑑賞で記録変更");
      const old=document.querySelector("#dragonWatch");
      ui.player(1); ui.click("#prizes");
      old.click(); document.querySelector("#theater").click();
      if(document.querySelector("#showChoices button,#showPicker[open],.skyStill[open],#showcase canvas") ||
        !document.querySelector("#theater").hidden || !document.querySelector("#challenge").hidden)
        throw Error("別プレイヤーに鑑賞やスター集めが残留");
    },before);
    console.log(width+"×"+height+" ★"+total+" カード・集合・個別・戻り先・プレイヤー切替 OK");
  }
  // 全島クリア後も、スター1の島を2の島より優先。長い島名で目的・レベル・操作を確認。
  const stages=await run(()=>worlds.flatMap(w=>w.stages.map(({id,name})=>({id,name}))));
  const target=stages.slice().sort((a,b)=>b.name.length-a.name.length)[0];
  for(const [width,height,best] of [[320,568,1],[568,320,2]]) {
    const records=Object.fromEntries(stages.map(s=>[s.id,s.id===target.id ? best : 3]));
    if(best===1) records[stages.at(-1).id]=2;
    seeds[0].records=records;
    seeds[0].lastIsland=stages.at(-1).id;
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#prizes");
    const label="スター集め"+target.name+"で"+(best===1?"ハード":"マスター")+"に挑戦";
    const {nodes}=await send("Accessibility.getFullAXTree");
    if(!nodes.some(n=>n.role.value==="button" && n.name?.value.replace(/\s/g,"").startsWith(label)))
      throw Error("スター集めの読み上げ "+label);
    await run((ui,rank)=>{
      const button=$("#challenge"), star=button.querySelector(".starSymbol");
      if(star.ariaHidden!=="true" || getComputedStyle(star).backgroundImage!==getComputedStyle($("#starRoute .starSymbol")).backgroundImage ||
         +button.querySelector(".levelName").dataset.rank!==rank ||
         button.scrollWidth>button.clientWidth+1 || button.getBoundingClientRect().bottom>innerHeight ||
         $("#collection").scrollHeight>$("#collection").clientHeight+1) throw Error("スター集めの表示 "+innerWidth);
    },best+1);
    if(best===1) await tap("#challenge > span");
    else {
      await key("ArrowLeft");
      await run(ui=>ui.focus("#challenge"));
      await key("Enter",true);
    }
    await run((ui,island,rank)=>{
      if(!difficulty.open || id()!==island || +document.activeElement.dataset.level!==rank)
        throw Error("スター集めの島とおすすめ");
    },target.id,best+1);
    await key("Escape");
    await delay(45);
    await run((ui,island)=>{
      if($("dialog[open]") || $(".island[aria-pressed=true]").dataset.stage!==island) throw Error("地図への復帰");
    },target.id);
  }
});
