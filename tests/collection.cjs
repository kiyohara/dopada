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
    // 獅子の透明余白を除いた外接範囲。ほかは画像全域に翼や尾が届く。
    const lion=img.src.endsWith("/lion.webp");
    const [l,t,r,b]=lion ? [.06,.18,.77,.79] : [0,0,1,1];
    if(x+w*l<right-.5 || x+w*r>row.right+.5 || y+h*t<row.top-.5 || y+h*b>row.bottom+.5)
      throw Error("集合の見切れ・重なり "+innerWidth+" "+img.getAttribute("src"));
    right=x+w*r;
    return h*(b-t);
  });
  if(!images.length || Math.min(...heights)<Math.max(...heights)*.7 || (images.length===1 && heights[0]<50))
    throw Error("集合の大きさ "+heights);
}

checkInChrome(async({send,run,seeds,load,delay,key,tap})=>{
  seeds[1].records={};
  for(const [width,height,total] of [[1194,834,33],[834,1194,17],[390,844,24],[568,320,32],[568,320,50],[390,844,42],[320,568,10],[320,568,38],[768,1024,60],[1194,834,105],[834,1194,110]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const order=total>60 ? await run(()=>worlds.flatMap(w=>w.stages.map(s=>s.id))) : ids;
    seeds[0].records=Object.fromEntries(order.slice(0,Math.ceil(total/3)).map((id,i)=>[id,Math.min(total-i*3,3)]));
    await load(true);
    const before=await run(ui=>JSON.stringify(ui.data()));
    await tap("#prizes");
    await run((ui,total)=>{
      const el=s=>document.querySelector(s), list=el("#showcase");
      if(el("#collection").scrollWidth>el("#collection").clientWidth || list.scrollWidth>list.clientWidth ||
        el("#starGoal").getBoundingClientRect().bottom>list.getBoundingClientRect().top ||
        (innerWidth>=768 && list.scrollHeight>list.clientHeight)) throw Error("一覧の表示範囲");
      const timing={confetti:[2,2],sticks:[2,2],rainbow:[2,4],disco:[6,14],dragon:[2,2],
        fireworks:[8,20],whale:total>=38?[4,8]:total>=26?[5,10]:[6,14],manta:total>=38?[6,14]:[8,19],lion:[8,19]};
      if(list.children.length!==11 || list.querySelector("button")) throw Error("アイテムと操作の分離");
      const artwork={
        dragon:"dragon.svg",crown:total>=100?"dragon-iv.svg":total>=60?"dragon-iii.svg":"dragon-crown.svg",
        whale:total>=105?"whale-iv.svg":total>=75?"whale-iii.svg":total>=42?"whale-crown.svg":"whale.svg",
        manta:total>=110?"manta-iv.svg":total>=85?"manta-iii.svg":total>=50?"manta.svg":"manta-azure.svg",
        lion:"lion/lion.webp"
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
      if(!partner.querySelector(".kiiboArt") || !partner.textContent.includes("Lv."+rank) ||
         !ui.text('#showcase [data-effect="kiibo"]').includes(rank===1?"はじめから":"★"+(rank===2?6:rank===3?20:70)+"で進化")) throw Error("相棒の進化条件");
      for(const [effect,[normal,arena]] of Object.entries(timing)) {
        const card=list.querySelector('[data-effect="'+effect+'"]');
        card.scrollIntoView({block:"nearest"});
        const r=card.getBoundingClientRect(), box=list.getBoundingClientRect();
        if(r.top<box.top-1 || r.bottom>box.bottom+1 || card.scrollWidth>card.clientWidth ||
          card.querySelector(".rewardTiming").textContent!=="通常練習 OD Lv."+normal+"　アリーナ OD Lv."+arena) throw Error("項目と発動 "+effect);
      }
      el("#dragonWatch").click();
      if(el("#dragonStill").open) throw Error("選択前に鑑賞");
    },total);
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
      const team=total>=28 ? ["whale.svg","dragon-crown.svg"] : total>=15 ? ["dragon.svg","whale.svg"] : ["dragon.svg"];
      if(total>=26) team.push(total>=50?"manta.svg":"manta-azure.svg");
      if(total>=42) team[0]="whale-crown.svg";
      if(total>=60) team[1]="dragon-iii.svg";
      if(total>=38) team.push("lion.webp");
      if(total>=75) team[0]=total>=105?"whale-iv.svg":"whale-iii.svg";
      if(total>=85) team[2]=total>=110?"manta-iv.svg":"manta-iii.svg";
      if(total>=100) team[1]="dragon-iv.svg";
      if(names.join()!==team.join()) throw Error("集合の代替 "+names);
    },total);
    async function back(selector) {
      await key("Escape"); await delay(45);
      await run((ui,s)=>ui.focus(s),selector);
    }
    await back("#allWatch");
    await run(()=>{if(!$("#endingChoices").hidden) throw Error("途中の終幕表示");});
    await key(total>=28?"ArrowUp":"ArrowDown");
    // 進化前は末尾。先頭から戻ると閉じるボタンを経由する。
    if(total>=28) await key("ArrowUp");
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
        !document.querySelector("#theater").hidden) throw Error("別プレイヤーに鑑賞が残留");
    },before);
    console.log(width+"×"+height+" ★"+total+" カード・集合・個別・戻り先・プレイヤー切替 OK");
  }
});
