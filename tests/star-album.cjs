// node tests/star-album.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");
const assert=require("node:assert/strict");

checkInChrome(async({send,read,run,seeds,load,key,tap,delay})=>{
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const motion=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const open=async stars=>{
    const records=Object.fromEntries(ids.slice(0,Math.ceil(stars/3)).map((id,i)=>[id,Math.min(3,stars-i*3)]));
    seeds.splice(0,seeds.length,{name:"Test",records,course:2});
    await load(true);
    await tap("#prizes");
    await tap("#starBook");
  };
  // 第40島がまだ地図にない段階でも、114スターで解放する。
  await size(320,568);
  await open(113);
  await tap(".folioTab:last-of-type");
  await run(ui=>{
    const card=$(".folioCard[data-item=arena]");
    if(!card.matches("div") || ui.text(".folioNext",true)!=="次は星蝕の天球儀あと★1" ||
       card.scrollWidth>card.clientWidth+1 || !$("#orreryGate").hidden) throw Error("総合戦の予告");
  });
  await open(114);
  await run(ui=>{
    if(!$(".folioCard[data-item=arena]").matches("button") ||
       ui.text(".folioCard .folioInfo b",true)!=="星蝕の天球儀") throw Error("総合戦の解放");
  });
  // 再演は同じ姿でも今の編成を反映する。進化前を現役として予告しない。
  for(const [stars,normal,arena] of [[15,6,14],[26,5,10],[38,4,8],[42,4,8]]) {
    await open(stars);
    await run((ui,n,a,rank)=>{
      $('.folioCard[data-item=whale][data-rank="'+rank+'"]').click();
      const trigger=ui.text(".folioFact");
      if(!trigger.includes("通常練習Lv."+n+"アリーナLv."+a) ||
        ui.text("#showcase [data-effect=whale] .trigger")!=="ODで出番が来ると") throw Error("クジラの交代 "+trigger);
    },normal,arena,stars===42?2:1);
  }
  for (const [width,height] of [[1194,834],[834,1194],[390,844],[568,320],[320,568]]) {
    await size(width,height);
    await open(138);
    const before=await read("JSON.stringify(ui.data())");
    await run(async ui=>{
      ui.focus(".folioTab");
      const cards=$$(".folioCard");
      if (cards.length!==55 || !cards.every(c=>c.matches("button")) ||
          +cards[0].querySelector("small").textContent.match(/\d+/)[0]!==138) throw Error("全段階の再演");
      for (const el of [$("#collection"),$("#starAlbum"),$(".folioList"),...cards]) {
        if (el.scrollWidth>el.clientWidth+1) throw Error("横幅超過 "+el.className);
      }
      const entries=albumEntries(138).reverse();
      for(const [i,card] of cards.entries()) {
        const {id,rank,name,at}=entries[i];
        const label=id+" Lv."+rank+" "+innerWidth;
        const info=card.querySelector(".folioInfo");
        const [stars,title,stage,state]=info.children;
        const former=["dragon","whale","manta","lion","kiibo"].includes(id) && rank<4;
        const single=["arena","triumph","diadem","nova","aurora"].includes(id);
        if(stars.textContent!==(at ? at : "はじめから")+"▷ 再演" ||
           !!stars.querySelector('.starSymbol[aria-label="スター"]')!==!!at ||
           title.textContent!==(id==="lion" ? "天輪の獅子" : name) ||
           stage.textContent!==(single ? "1段階のみ" : "Lv."+rank) ||
           (former ? state?.textContent!=="進化前" : !!state) ||
           info.children.length!==(former ? 4 : 3)) throw Error("解放の記録 "+label);
        if(card.scrollHeight>card.clientHeight+1 ||
           stage.getBoundingClientRect().top<title.getBoundingClientRect().bottom-1)
          throw Error("一覧の段階・状態の見切れ "+label);
      }
      const range=document.createRange();
      range.selectNodeContents($(".folioTab"));
      if (range.getClientRects().length!==1) throw Error("タブ改行");
      if ($$(".kbo-diadem").length<1) throw Error("星冠");
      await Promise.all($$(".folioCard img").map(img=>img.decode()));
      const waves=$$('.folioCard[data-item="pulse"] img');
      if (new Set(waves.map(img=>img.src)).size!==8 ||
          $("#showcase [data-effect=pulse] img").src!==keyPulse.art(8)) throw Error("波紋の段階とコレクション");
      for (const id of ["dragon","whale","manta"]) {
        const card=$('.folioCard[data-item="'+id+'"][data-rank="4"]');
        if (!card.querySelector("img").src.endsWith("/"+id+"-iv.svg")) throw Error("第4形態");
      }
      for(const card of cards) {
        card.click();
        const panel=$("#albumReplay[open] .folioCutin"), {item,rank}=card.dataset;
        const [when,what]=panel.querySelectorAll(".folioFact");
        const trigger=when.innerText.replace(/\s/g,""), effect=what.innerText.replace(/\s/g,"");
        const label=item+" Lv."+rank+" "+innerWidth;
        const odCount=(trigger.match(/オーバードライブ|Lv\./g)||[]).length;
        if(panel.querySelectorAll(".odMark").length!==odCount ||
           when.querySelectorAll('.odMark[aria-hidden="true"]').length!==odCount)
          throw Error("図鑑の段階と発生条件の印 "+label);
        if(!/^発生条件.+/.test(trigger) || !/^効果.+/.test(effect) || /undefined|NaN/.test(panel.textContent))
          throw Error("再演の条件と効果 "+label);
        for(const node of [panel,when,what]) {
          const r=node.getBoundingClientRect();
          if(node.scrollWidth>node.clientWidth+1 || node.scrollHeight>node.clientHeight+1 ||
             r.top<0 || r.bottom>innerHeight+1) throw Error("再演の表示範囲 "+label);
        }
        if(!panel.querySelector(".folioArt").offsetHeight || when.getBoundingClientRect().bottom>what.getBoundingClientRect().top+1)
          throw Error("絵と説明の位置 "+label);
        if(item==="arena" && (ui.text(".folioLabel")!=="解放の再演★114" ||
          panel.querySelector("strong").textContent!==battles.orrery.detail ||
          trigger!=="発生条件アリーナで「ボス」を選択" ||
          effect!=="効果ボス戦「星蝕の天球儀」に挑戦できる" ||
          panel.innerText.split(battles.orrery.name).length!==2))
          throw Error("総合戦の再演・入口・名称 "+label);
        if(item==="lion") {
          const file="/assets/lion-"+["","i","ii","iii","iv"][rank]+".svg";
          if(!card.querySelector("img").src.endsWith(file) || !panel.querySelector("img").src.endsWith(file))
            throw Error("獅子の図鑑と再演 "+label);
        }
        if(item==="pulse" && (trigger!=="発生条件正解するたびに" ||
            rank==="2" && !effect.includes("同じ段の隣のキー"))) throw Error("波紋のきっかけと範囲 "+label);
        if(["dragon","whale","lion","manta","kiibo"].includes(item) &&
            (trigger.includes("進化前")!==(rank!=="4") || rank!=="4" && trigger.includes("オーバードライブ")))
          throw Error("過去の姿 "+label);
        if(item==="dragon" && rank==="4" && trigger!=="発生条件オーバードライブ通常練習・アリーナLv.2から")
          throw Error("共通の登場条件");
        if(item==="fireworks" && (!trigger.endsWith("通常練習Lv.8アリーナLv.20正解時") || !effect.includes(rank*2+"発")))
          throw Error("花火の打ち上げ "+label);
        if(["confetti","sticks"].includes(item) && !trigger.endsWith("通常練習・アリーナLv.2から（正解時）"))
          throw Error("ODと正解の両条件 "+label);
        const caps={confetti:[32,64,112,176,256,384],sticks:[4,8,16,30,48],disco:[1,2,3,4,6]};
        if(caps[item] && !effect.includes("最大"+caps[item][rank-1])) throw Error("演出の上限 "+label);
        if(["aurora","nova"].includes(item) && !trigger.includes("オーバードライブがMAX"))
          throw Error("最大時の演出 "+label);
        if(item==="ensemble" && (!trigger.includes("交代") || !effect.includes(rank+"体")))
          throw Error("共演の人数 "+label);
        panel.click();
      }
      $(".folioTab").focus();
    });
    await key("ArrowDown");
    await key("Enter",true);
    await run(()=>{if (!$("#albumReplay[open]")) throw Error("再演開始");});
    await key("Escape");
    await delay(60);
    await run(ui=>ui.focus(".folioCard"));
    for (const id of ["kiibo","dragon","whale","manta","lion","pulse","arena"]) {
      await run((ui,id)=>{
        const rank=id==="pulse" || id==="arena" ? 1 : 4;
        $('.folioCard[data-item="'+id+'"][data-rank="'+rank+'"]').click();
      },id);
      await run(async()=>{
        if ($(".folioCutin[data-effect=lion]")) {
          const img=$(".folioCutin img");
          await img.decode();
          if(!img.src.endsWith("/assets/lion-iv.svg") || img.src!==$('.folioCard[data-item=lion][data-rank="4"] img').src)
            throw Error("獅子の再演");
        }
        if ($(".folioCutin[data-effect=pulse]")) {
          const img=$(".folioCutin img");
          await img.decode();
          const art=img.getBoundingClientRect();
          if(img.src!==keyPulse.art(1) || img.src!==$('.folioCard[data-item=pulse][data-rank="1"] img').src ||
             art.width<1 || art.height<1 || art.left<0 || art.right>innerWidth+1 ||
             art.top<$(".folioLabel").getBoundingClientRect().bottom-1 ||
             art.bottom>$(".folioCutin strong").getBoundingClientRect().top+1) throw Error("波紋の再演");
        }
        const box=$(".folioReturn").getBoundingClientRect();
        if (box.bottom>innerHeight || $(".folioLabel").getBoundingClientRect().top<0 ||
            !$(".folioCutin .folioArt").offsetHeight) throw Error("再演の見切れ");
      });
      await key("Enter");
      await delay(40);
    }
    await key("Escape");
    await delay(50);
    await run(ui=>ui.focus("#starBook"));
    assert.equal(await read("JSON.stringify(ui.data())"),before);
    await tap("#theater");
    await run(()=>{if (!$("#showPicker[open]")) throw Error("3Dショー");});
  }
  // 最新の取得分にのみ、次の段階と合計からの不足を表示する。
  for(const [w,h,total] of [[1194,834,67],[834,1194,20],[320,568,1],[568,320,120],[390,844,43]]) {
    await size(w,h);
    await open(total);
    await run((ui,total)=>{
      const goals=new Map();
      for(const [item,steps] of Object.entries(itemSteps)) {
        const level=steps.filter(n=>n<=total).length;
        if(level && steps[level]) goals.set(item,[level,steps[level]-total]);
      }
      for(const card of $$(".folioCard")) {
        const {item,rank}=card.dataset, goal=card.querySelector(".folioGoal");
        const [level,left]=goals.get(item) || [];
        if(+rank===level) {
          if(goal?.textContent.replace(/\s/g,"")!=="Lv."+(level+1)+"まであと"+left ||
             !goal.querySelector('.starSymbol[aria-label="スター"]')) throw Error("次の目標 "+item);
          goals.delete(item);
        } else if(goal) throw Error("不要な目標 "+item+" "+rank);
        if(card.scrollHeight>card.clientHeight+1 || card.scrollWidth>card.clientWidth+1)
          throw Error("目標の見切れ "+item+" "+innerWidth);
      }
      if(goals.size) throw Error("目標の不足 "+[...goals.keys()]);
      $(".folioGoal").click();
      if(!$("#albumReplay[open]")) throw Error("目標からの再演");
    },total);
  }
  await size(834,1194);
  await open(32);
  await run(()=>{
    if ($('.folioCard[data-item="manta"][data-rank="2"]'))
      throw Error("旧記録のマンタ");
  });
  await open(0);
  await run(()=>{
    if ($$(".folioCard").length!==3 || $(".folioNext .starSymbol")?.parentElement.textContent!=="2") throw Error("初期状態");
  });
  await key("ArrowRight");
  await key("Enter");
  await run(()=>{
    if ($$(".folioCard").length!==52 || $(".folioGoal,.folioCard button,button.folioCard,.folioList img,.folioList svg") ||
        !$(".folioCard").textContent.includes("虹色")) throw Error("未解放の絵と再演を隠す");
    const [next,...rest]=$$(".folioInfo");
    if(next.querySelector(".folioStage").textContent!=="Lv.1" || !next.textContent.includes("次の解放") ||
       rest.some(info=>info.querySelector("b").textContent!=="未発見" || info.querySelector(".folioStage")) ||
       [next,...rest].some(info=>info.querySelectorAll('small .starSymbol[aria-label="スター"]').length!==2))
      throw Error("次の段階・未発見と必要スター");
    $("#starAlbum").close();
  });
  await delay(60);
  // 過去に取得した段階が合計より先でも、未解放扱いや負の不足数にしない。
  await size(320,568);
  await run(ui=>{
    const levels=activeLevels;
    try {
      activeLevels=(effect,n,rank)=>effect==="dragon" ? 2 : rank;
      window.starAlbum({total:24,entries:albumEntries(24)});
    } finally {activeLevels=levels;}
    const card=$(".folioCard");
    if(card.querySelector(".folioState").textContent!=="旧版で取得済み" ||
       card.querySelector(".folioStage").textContent!=="Lv.2" ||
       ui.text(".folioCard .folioGoal")!=="Lv.3まであと★36" ||
       $('.folioCard[data-item=dragon][data-rank="1"] .folioGoal') ||
       card.scrollHeight>card.clientHeight+1) throw Error("旧版で取得済み");
    card.click();
    if(!$("#albumReplay[open]")) throw Error("旧版の再演");
  });
  await key("Escape");await delay(50);
  await run(ui=>ui.focus(".folioCard"));
  await size(834,1194);
  await open(132);
  await run(()=>{
    if (!$('.folioCard[data-item="diadem"] .kbo-regalia') || $('.folioCard[data-item="kiibo"] .kbo-regalia'))
      throw Error("特別な冠の段階");
  });
  await motion("reduce");
  await tap(".folioCard");
  await run(()=>{if ($("#albumReplay").getAnimations({subtree:true}).length) throw Error("低減時の再演");});
  // 2スターから一つ増やして、初回解放の絵と図鑑の共通部品を照合。
  seeds.splice(0,seeds.length,{name:"Test",records:{"0-0":2},course:2,lastIsland:"0-0"});
  await size(320,568);
  await load(true);
  await run(async ui=>{
    ui.click("#start");ui.click("#modes button:nth-child(3)");
    for(let i=0;i<24;i++) ui.press(ui.nextKey());
    const img=$("#unlockArt");
    if(!$("#finish.cutin #unlockCutin[data-effect=pulse]") || img.src!==keyPulse.art(1))
      throw Error("波紋の初回解放");
    await img.decode();
    const svg=new DOMParser().parseFromString(decodeURIComponent(img.src.slice(img.src.indexOf(",")+1)),"image/svg+xml");
    const rings=[...svg.querySelectorAll("ellipse[stroke]")];
    const width=svg.documentElement.viewBox.baseVal.width;
    if (rings.filter(r=>r.rx.baseVal.value*2>width/2).length<2) throw Error("Lv.1のキーを囲む大きな波紋");
    if(!img.offsetWidth || $("#unlockCutin").getAnimations({subtree:true}).length)
      throw Error("波紋の動き低減");
  });
  await size(834,1194);
  await open(0);
  await motion("no-preference");
  await load(true);
  await run(ui=>{
    ui.click("#start");
    ui.click("#modes button");
    document.body.classList.remove("lightFX");
    $("#quality").value="2";
    const caps=$$("#keyboard .key");
    const anim=()=>$("#keyboard").getAnimations({subtree:true}).filter(a=>a.id==="keyPulse");
    const size=$("#keyboard").childElementCount;
    ui.press(ui.nextKey());
    if (anim().length!==1) throw Error("初期装備の正打");
    ui.press("z");
    if (anim().length || !$("#keyboard .mistyped")) throw Error("誤打で中止");
    ui.press(ui.nextKey());
    if ($("#keyboard .mistyped") || anim().length!==1) throw Error("訂正");
    const counts=Array.from({length:9},(_,i)=>{keyPulse("F",i);return anim().length;});
    if (counts[0]!==1 || counts[1]!==1 || counts[2]!==3 || counts[3]<=3 || counts[4]<=counts[3] ||
        counts[5]!==counts[4] || counts[6]<=counts[5] || counts[7]<=counts[6] || counts[8]!==caps.length)
      throw Error("波紋の到達範囲 "+counts);
    const colors=new Set();
    for (const skin of ["default","aurora","bolt","frost","plasma","nebula","quasar"]) {
      document.body.dataset.keyboard=skin;
      keyPulse("F",8);
      const a=anim().find(a=>a.effect.target.dataset.key==="F");
      a.currentTime=1;
      colors.add(getComputedStyle(a.effect.target).outlineColor);
    }
    if (colors.size!==7) throw Error("外観の色 "+[...colors]);
    for (let n=0;n<64;n++) keyPulse(n%2?"F":"J",8);
    if (anim().length>caps.length || size!==$("#keyboard").childElementCount) throw Error("連打で蓄積");
    keyPulse();
    if (anim().length) throw Error("停止時");
    document.body.classList.add("lightFX");
    keyPulse("F",8);
    if (anim().length!==counts[4]) throw Error("軽量時");
    document.body.classList.remove("lightFX");
  });
  await motion("reduce");
  await run(()=>{
    keyPulse("F",8);
    const a=$("#keyboard").getAnimations({subtree:true}).filter(a=>a.id==="keyPulse");
    if (a.length!==1 || a[0].effect.getTiming().delay) throw Error("低減時の波紋");
  });
  await motion("no-preference");
  await load(true);
  await run(ui=>{
    ui.click("#start");
    ui.click("#modes button");
    for (let i=0;i<40 && !$("#finish").open;i++) ui.press(ui.nextKey());
    if (!$("#finish").open) throw Error("結果へ");
    if ($("#finish.cutin")) ui.click("#unlockCutin");
    ui.click("#resultMore");ui.click("#prizeResult");
    ui.click("#starBook");
    ui.click(".folioCard");
  });
  for (let i=0;i<3;i++) {
    await key("Escape");
    await delay(60);
  }
  await run(()=>{if (!$("#finish[open]") || !$("#resultDetails[open]") || $("#collection[open]")) throw Error("結果に戻る");});
  console.log("成長図鑑・再演・星冠・波紋 OK");
});
