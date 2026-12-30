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
    });
    await key("ArrowDown");
    await key("Enter",true);
    await run(()=>{if (!$("#albumReplay[open]")) throw Error("再演開始");});
    await key("Escape");
    await delay(60);
    await run(ui=>ui.focus(".folioCard"));
    for (const id of ["kiibo","dragon","whale","manta","lion","pulse"]) {
      await run((ui,id)=>{
        const rank=id==="pulse"?1:4;
        $('.folioCard[data-item="'+id+'"][data-rank="'+rank+'"]').click();
      },id);
      await run(async()=>{
        if ($(".folioCutin[data-effect=lion]")) {
          const img=$(".folioCutin img");
          await img.decode();
          if(!img.src.endsWith("/assets/lion.svg") || img.src!==$('.folioCard[data-item=lion][data-rank="4"] img').src)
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
    if ($$(".folioCard").length!==52 || $(".folioCard button,button.folioCard,.folioList img,.folioList svg") ||
        !$(".folioCard").textContent.includes("虹色")) throw Error("未解放の絵と再演を隠す");
    $("#starAlbum").close();
  });
  await delay(60);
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
