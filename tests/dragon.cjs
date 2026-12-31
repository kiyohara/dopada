// node tests/dragon.cjs [Chrome実行ファイル]  架空の旧セーブと一時コピーで検査する。
"use strict";
const {browser,watchInChrome}=require("./whale.cjs");
const chrome = process.argv[2] || process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const totals = [0,5,7,8,11,12,14,15,23,24,28];
// ★24 は未接続の旧記録の最高★も合算して到達する。
const profiles = totals.map((total,i)=>{
  const records = {};
  if(total===24) {
    records["extra-lower-all"]=3;
    total-=3;
  }
  for(let n=0;total>0;n++,total-=3) records[Math.floor(n/5)+"-"+n%5]=Math.min(3,total);
  return {name:"Test"+i,world:0,style:"A",records,...(totals[i]===23?{growth:{v:1,floor:{}}}:{})};
});

async function exercise(gl,reduce) {
  const sky=window.skyTest, get=s=>document.querySelector(s);
  const rewards=[
    [2,"rainbow",2,"虹色キーボード"],[5,"disco",4,"ミラーボール"],
    [8,"dragon",4,"天空の飛龍","dragon"],[12,"fireworks",5,"星空の大花火"],
    [15,"whale",5,"天空のクジラ","whale"],[28,"crown",4,"天冠の飛龍","dragon-crown"],
    [26,"manta",3,"蒼穹のマンタ","manta-azure"]
  ];
  const visible=node=>!!node?.checkVisibility({visibilityProperty:true,opacityProperty:true});
  const has=name=>document.body.classList.contains(name);
  const saved=()=>JSON.parse(localStorage.getItem("dopada.profiles.v4"));
  const stars=()=>Number(get("#starTotal").textContent.replace(/\D/g,""));
  let step="起動";
  function check(ok,label) { if(!ok) throw Error(step+" "+label); }
  function click(s) {
    const b=get(s);
    check(b && !b.disabled && b.getClientRects().length,"操作不可 "+s);
    b.click();
  }
  function player(index,total) {
    step="旧記録 ★"+total;
    click("#brand"); click("#openingPlayer"); click("#profiles .profileRow:nth-child("+(index+1)+") [aria-pressed]"); click("#openingStart");
    check(saved().current===index && stars()===total && !get("dialog[open]"),"プレイヤーと合計");
    check(!has("dragon") && !has("whale") && !has("crown") && !has("manta") && !visible(get("#flight")),"前の仲間が残留");
  }
  function typeTo(n) {
    while(Number(get("#count").textContent)<n) {
      const before=Number(get("#count").textContent), key=get("#target .current").textContent;
      const code=key===";"?"Semicolon":"Key"+key.toUpperCase();
      window.dispatchEvent(new KeyboardEvent("keydown",{key,code,bubbles:true}));
      check(Number(get("#count").textContent)===before+1,"入力 "+before);
    }
  }
  function practice(total,level) {
    step="★"+total+" Lv."+level;
    typeTo(({3:11,4:12,5:16})[level]);
    check(Number(document.body.dataset.lv)===level && stars()===total,"開始時の合計");
    const lead=total<8 ? "" : total>=26 ? (level===5 ? "manta" : "whale") : total>=15 && level>=4 ? "whale" : "dragon";
    for(const [need,effect,lv,,file] of rewards)
      check(has(effect)===(file ? effect===lead : total>=need && level>=lv),effect+" 発動条件");
    const dragon=has("dragon"), whale=has("whale"), crown=has("crown");
    if(!dragon) check(!get("#flight").classList.contains("hit") && !visible(get("#flight")),"未解放の飛龍");
    if(gl && !get("#show3d").hidden) {
      // 練習では解放済みの主役が交代する。鑑賞の全員表示とは別に照合。
      const expected=has("manta") ? "manta" : whale ? "whale" : crown ? "crown" : dragon ? "dragon" : "";
      sky.enter();
      check(sky.cast===expected,"3D 主役 "+sky.cast+" / "+expected);
      check(dragon || !sky.trails.includes("dragon"),"未解放の航跡");
      check(crown || !sky.trails.includes("crown"),"上位の航跡");
      check(!visible(get("#flight")) && !visible(get("#whaleSky")) && !visible(get("#crownSky")),"SVGの二重表示");
    } else {
      check(!gl || !(dragon || crown),"3D が開始されない");
      if(dragon && level===4 && !reduce)
        check(get("#flight img")?.src.endsWith("/assets/dragon.svg"),"飛龍の代替表示");
      for(const [id,enabled] of [["whaleSky",whale],["crownSky",crown],["mantaSky",has("manta")]])
        check(!!get("#"+id)?.getClientRects().length===enabled,id+" 代替表示");
    }
  }
  async function close(id) {
    // 3Dキャンバスだけは close イベント内で元の親に戻される。
    if(id!=="#cinema") { click(id+" .close"); return; }
    const dialog=get(id);
    const closed=new Promise(resolve=>dialog.addEventListener("close",resolve,{once:true}));
    click(id+" .close");
    // close通知までの間に画面が回転しても、次の鑑賞を壊さない。
    window.dispatchEvent(new Event("resize"));
    await closed;
  }
  async function collection(total,fromResult=false) {
    step="一覧 ★"+total;
    const before=localStorage.getItem("dopada.profiles.v4");
    if(fromResult) click("#resultMore");
    click(fromResult?"#prizeResult":"#prizes");
    const cards=[...document.querySelectorAll("#showcase > *")];
    check(cards.map(c=>c.dataset.effect).join(" ")==="kiibo confetti sticks pulse rainbow disco dragon fireworks whale manta lion" &&
      !get("#showcase button"),"項目の重複・順番と鑑賞の分離");
    if(total>=8) click("#theater");
    for(const [need,effect,lv,name,file] of rewards) {
      const card=get('#showcase > [data-effect="'+(effect==="crown"?"dragon":effect)+'"]'), unlocked=total>=need;
      const text=card.textContent.replace(/\s+/g,"");
      const current=effect==="dragon" ? total<28 : effect!=="crown" || unlocked;
      if(current) {
        const field=card.querySelector(unlocked?".rewardRank":".rewardGoal");
        const at=effect==="disco" && total>=18 ? 18 : need;
        check(text.includes(name) && field.querySelector(".starSymbol") && (unlocked ?
          field.textContent.includes(at+"で解放") : text.includes("合計"+need+"あと"+(need-total))) &&
          card.classList.contains(unlocked?"available":"sealed"),"解放 "+effect);
        if(!unlocked) check(!card.querySelector("canvas,img"),"未解放の画像 "+effect);
      }
      if(!file) continue;
      const watch="#"+effect+"Watch", canvas=card.querySelector("canvas");
      check(!!get("#showChoices "+watch)===unlocked && !!get(watch)===unlocked,"鑑賞ボタン "+effect);
      if(!unlocked) continue;
      if(current) {
        const label="オーバードライブ通常練習"+(effect==="dragon" || effect==="crown" ?
          "・アリーナLv.2から" : "Lv."+(effect==="whale" ? total>=26?5:6 : 8));
        check(canvas?.dataset.effect===effect && text.includes(label),"発動時点 "+effect+" "+text);
        if(!gl) check(canvas.classList.contains(effect+"Still") &&
          getComputedStyle(canvas).backgroundImage.includes(file+".svg"),"代替カード "+effect);
      } else check(get(watch).textContent.includes("進化前"),"進化前の表示");
      click(watch);
      const viewer=gl?"#cinema":"#"+effect+"Still";
      check(get(viewer)?.open,"個別鑑賞 "+effect);
      if(gl) {
        check(get("#showLabel").textContent.includes(name) && sky.cast===effect,"単体 "+effect);
        sky.tick(250);
        check(sky.cast===effect && !sky.particles,"他の仲間や花火の混入 "+effect);
        click("#flyAgain");
        check(sky.cast===effect,"再生 "+effect);
      } else {
        const img=get(viewer+" img");
        await img.decode();
        check(img?.src.endsWith("/assets/"+file+".svg") && img.naturalWidth>0,"鑑賞画像 "+effect);
      }
      await close(viewer);
      check(!get(viewer).open && get("#collection").open && !get("#show3d").closest("dialog"),"一覧復帰 "+effect);
    }
    const show=get("#theater");
    if(total<8) {
      check(!visible(show),"未解放のショー");
      show.click();
      check(!get("#cinema").open && !get("#showPicker").open,"未解放でショー開始");
    } else if(gl) {
      click("#allWatch");
      const team=rewards.filter(([need,id,,,file])=>file && total>=need && (id!=="dragon" || total<28)).map(([,effect])=>effect);
      check(get("#cinema").open && sky.cast===team.join(" "),"ショーの全員表示 "+sky.cast);
      check((sky.particles>0)===(total>=12),"ショーの花火条件");
      await close("#cinema");
    }
    if(total>=8) click("#showPicker .close");
    check(before===localStorage.getItem("dopada.profiles.v4"),"鑑賞で記録変更");
    const retry=get("#challenge");
    if(fromResult) check(!retry.getClientRects().length,"結果の一覧では再挑戦を隠す");
    if(!fromResult && total===8) {
      // 旧記録の3島目だけが★2。鑑賞後に地図から最適な島を選び直せる。
      const r=retry.getBoundingClientRect();
      check(r.width && r.height && retry.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
        "一覧の再挑戦にタップが届かない");
      click("#challenge");
      check(!get("#collection").open && get("#difficulty").open &&
        get("#mission").textContent.includes("紅蓮の塔") && get("#modes button:nth-child(3).recommended"),
        "再挑戦の対象島と難易度");
      await close("#difficulty");
      const after=saved(), expected=JSON.parse(before);
      check(after.profiles[expected.current].lastIsland==="0-2","再挑戦の位置");
      delete after.profiles[expected.current].lastIsland;
      delete expected.profiles[expected.current].lastIsland;
      check(JSON.stringify(after)===JSON.stringify(expected),"再挑戦で位置以外の記録変更");
    } else {
      await close("#collection");
      if(fromResult) click("#resultDetails .close");
      check(before===localStorage.getItem("dopada.profiles.v4"),"一覧を閉じて記録変更");
    }
    check(get("#finish").open===fromResult && get("#unlockCutin").hidden,"一覧の戻り先");
  }
  check(matchMedia("(prefers-reduced-motion: reduce)").matches===reduce,"視差設定");
  if(get("#sound").getAttribute("aria-pressed")==="true") click("#sound");
  get("#quality").value="1";
  get("#quality").dispatchEvent(new Event("change"));
  // 旧記録をそのまま読み込み、新規解放を出さずに一覧と練習へ。
  const old=saved().profiles.map(p=>p.records);
  const totals=old.map(records=>Object.values(records).reduce((sum,n)=>sum+n,0));
  for(const [index,total] of totals.entries()) {
    player(index,total);
    await collection(total);
    if(get('[data-stage="0-0"]').getAttribute("aria-pressed")!=="true") click('[data-stage="0-0"]');
    click("#start");click("#modes button");
    for(const lv of [3,4,5]) practice(total,lv);
    if(gl && total>=24) {
      for(const [n,lead] of [[18,total>=26?"manta":"whale"],[20,total>=26?"manta":"whale"]]) {
        typeTo(n);
        sky.tick(100);
        sky.tick(100);
        sky.enter();
        check(sky.cast===lead,"体験 "+n+"打の主役 "+sky.cast);
      }
    }
    click("#back");
    const scores=saved().profiles[index].records;
    check(Object.keys(scores).length===Object.keys(old[index]).length &&
      Object.entries(old[index]).every(([id,n])=>scores[id]===n),"旧記録の変更");
  }
  // 高い記録から低い記録に切り替え、解放した次の練習で初めて登場。
  for(const [total,score,effect] of [[7,1,"dragon"],[23,1,"confetti"]]) {
    player(totals.indexOf(total),total);
    const entry=total===7?"0-3":"1-3";
    const selector='#islands [data-stage="'+entry+'"]';
    if(get(selector).getAttribute("aria-pressed")!=="true") click(selector);
    click("#start");
    for(const retry of [false,true]) {
      if(!retry) click("#modes button:nth-child("+score+")");
      const start=retry?total+score:total;
      practice(start,4); practice(start,5); typeTo(24);
      check(stars()===total+score && get("#finish").open,"最高のみ加算");
      const cut=get("#unlockCutin");
      if(!retry) {
        check(!cut.hidden && cut.dataset.effect===effect,"新規解放 "+effect);
        click("#unlockCutin");
        await collection(total+score,true);
        click("#repeatIsland");
      } else {
        check(cut.hidden && !get("#resultPanel").hidden && !get("#prizeResult").classList.contains("discovered"),"同点で再解放");
        click("#return");
      }
    }
  }
}

for(const reduce of [false,true]) {
  browser(chrome,false,exercise,profiles,reduce);
  console.log(reduce?"SVG・視差低減":"SVG","旧記録・段階解放・合流・鑑賞・再挑戦 OK");
}

watchInChrome(exercise,profiles,[[1194,834]]);
