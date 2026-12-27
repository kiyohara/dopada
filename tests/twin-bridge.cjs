// node tests/twin-bridge.cjs [Chrome実行ファイル]  旧版の架空記録から双子星の橋と指ガイドを検査する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

const bridge="extra-twin-bridge";
const previous=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair");
const pairs="gf hj fg jh gh hg ru ik so ne vm za".split(" ");

// WebGL が使えない場合も、出発点と押すキーが見え、ヒントなしでは両方消える。
function typePairs(ui,pairs,start,end,guide) {
  const el=s=>document.querySelector(s);
  const sequence=pairs.join("");
  const origin={g:"f",h:"j",r:"f",u:"j",i:"k",o:"l",n:"j",e:"d",v:"f",m:"j",z:"a"};
  const fingers={f:"左手の人さし指",j:"右手の人さし指",k:"右手の中指",l:"右手の薬指",
    s:"左手の薬指",d:"左手の中指",a:"左手の小指"};
  for(let i=start;i<end;i++) {
    const pair=pairs[Math.floor(i/2)], k=pair[i%2], base=origin[k]||k;
    const check=(ok,reason)=>{if(!ok) throw Error((i+1)+"打目 "+reason);};
    check(+ui.text("#count")===i && ui.text("#target.pair")===pair &&
      ui.text("#target .current")===k && ui.text(i%2?"#target .done":"#target .upcoming")===pair[1-i%2],"2文字の進行");
    check(document.body.classList.contains("hologram") && el("#timing").hidden,"通常の指ガイド");
    if(guide) {
      check(ui.text("#finger")===fingers[base] &&
        ui.text("#keyboard .active b")===k,"指とキー");
      check((k===base ? !el("#keyboard .base") : ui.text("#keyboard .base b")===base) &&
        ui.text("#motion")===(k===base?"":base+("nvmz".includes(k)?k:"")),"元の位置");
      check(!el("#compat").hidden && el("#motion #movingFinger").checkVisibility() && el("#glass").hidden,"平面の手");
      check(el("#repeatCue").hidden===(i===0 || sequence[i-1]!==k),"組をまたぐ連打");
    } else {
      check(ui.text("#finger")==="ヒントなし" && !el("#keyboard .active,#keyboard .base") &&
        !el("#motion").checkVisibility() && el("#glass").hidden && el("#repeatCue").hidden &&
        !/もう1回|指|[a-z]/i.test(ui.text("#message")),"ヒントの漏れ");
    }
    ui.press(k);
    check(+ui.text("#count")===i+1 && el("#target.hit").dataset.strike===String(i%2) &&
      el("#finish").open===(i===23),"押下と確定");
  }
}

async function bridgeArt(ui,summary) {
  const node=document.querySelector(summary?"#summary":'.isleArt[data-isle="extra-twin-bridge"]');
  const style=getComputedStyle(node,summary?"::before":null);
  const url=new URL("assets/twin-bridge.svg",location.href).href;
  if(!node.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
    style.backgroundImage!=='url("'+url+'")' || style.display==="none" ||
    !(parseFloat(style.width)>0 && parseFloat(style.height)>0) ||
    (summary && ["none","normal"].includes(style.content))) throw Error("橋の絵の表示");
  const image=new Image();
  image.src=url;
  await image.decode();
  if(!image.naturalWidth || !image.naturalHeight) throw Error("橋の絵の読み込み");
}

async function exercise({send,run,load,key,tap,delay,seeds}) {
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  seeds.length=0;
  function add(style,values,world=2) {
    const records=Object.fromEntries(previous.map((id,i)=>[id,values(i)]).filter(([,n])=>n));
    seeds.push({name:"Test"+seeds.length,style,world,records});
  }
  add("A",()=>1,0); // 旧版で14島クリア後に地上へ戻った記録
  add("B",i=>i<11?2:1);
  add("C",()=>1);
  // ★が多くても、前提のどの1島が欠けても開かない。後ろの島だけに旧記録がある場合も含む。
  for(let gap=0;gap<previous.length;gap++) add("A",i=>i===gap?0:3);
  await load(true);
  await run((ui,id)=>{
    ui.map(14,id);
    ui.click("#worlds");
    if(ui.text('#atlas [data-region="2"] span')!=="★4/30") throw Error("星の航路の合計");
    ui.click("#closeAtlas");
    if(ui.text("#name")!=="双子星の橋" || !ui.text("#desc").includes("gfhj") ||
      document.querySelector("#styles,[data-style]")) throw Error("双子星の橋とガイド設定");
  },bridge);
  await run(bridgeArt,false);
  await tap("#start");
  await tap("#modes button:first-child");
  await run(typePairs,pairs,0,1,true);
  await run(ui=>{
    ui.press("h");
    if(ui.text("#keyboard .mistyped b")!=="h" || ui.text("#target .done")!=="g" ||
      ui.text("#target .current")!=="f" || ui.text("#count")!=="1") throw Error("誤打後も1打目を保持");
  });
  await key("Escape");
  await run((ui,id)=>{ ui.map(14,id); ui.player(1); ui.map(25,id); ui.click("#start");
    if(!document.querySelector("#continue").hidden) throw Error("他プレイヤーの中断");
  },bridge);
  await key("Escape");
  await run(ui=>ui.player(0));
  await tap("#start");
  await tap("#continue");
  await run(typePairs,pairs,1,24,true);
  async function celebrate(index,effect,score) {
    const saved=await run(ui=>ui.data());
    assert.deepEqual(saved.profiles[index].records,{...seeds[index].records,[bridge]:score});
    assert.equal(saved.profiles[index].style,"D");
    await run((ui,effect)=>{
      if(document.querySelector("#finish.cutin[open] #unlockCutin")?.dataset.effect!==effect)
        throw Error("最終打直後の解放 "+effect);
    },effect);
    await delay(450); // 結果直後の決定保護を過ぎてから解放を確認
    await key("Enter");
    await delay(450);
    await run(ui=>{
      ui.focus("#routes button");
      if(!document.querySelector("#finish.twinComplete[open] #summary")?.checkVisibility() ||
        !ui.text("#summary").includes("3段の総復習をクリア") || /全\d+島クリア/.test(ui.text("#summary")) ||
        ui.text("#routes")!=="星を描く島")
        throw Error("解放後に英字達成と次の島を表示");
    });
    await run(bridgeArt,true);
    assert.deepEqual(await run(ui=>ui.data()),saved);
    await key("Escape");
    await run((ui,id,total)=>{
      ui.map(total,id);
      if(document.querySelector("#finish.twinComplete")) throw Error("祝福の持ち越し");
    },bridge,Object.values(saved.profiles[index].records).reduce((a,b)=>a+b,0));
  }
  await celebrate(0,"whale",1);
  // 初回の★1を★3に更新したときも純増は2。英字達成をもう一度祝わない。
  await run((ui,id)=>{
    ui.play("#start",id,3);
    ui.result("#again");
    if(document.querySelector("#finish.twinComplete") || /全15島|英字26/.test(ui.text("#summary")))
      throw Error("記録更新時の誤祝い");
    ui.click("#return"); ui.map(17,id);
  },bridge);
  await load();
  await run(ui=>{
    ui.map(17,"extra-twin-bridge");
    ui.click('[data-stage="romaji-kana"]');
    ui.map(17,"romaji-kana");
  });
  assert.deepEqual((await run(ui=>ui.data())).profiles[0].records,{...seeds[0].records,[bridge]:3});
  await run(ui=>{ui.player(1);ui.click("#start");ui.click("#modes button:nth-child(3)");});
  await run(typePairs,pairs,0,24,false);
  await celebrate(1,"manta",3);
  await load();
  await run((ui,id)=>{
    ui.map(28,id);
    ui.play("#start",id,2);
    ui.result();
    if(document.querySelector("#finish.twinComplete") || /全15島|英字26/.test(ui.text("#summary")))
      throw Error("再挑戦時の誤祝い");
    ui.click("#return");ui.map(28,id);
  },bridge);
  console.log("横移動・24打・中断・個人別の初達成・★15と★26・28・再読込・3難易度 OK");

  await run(ui=>{
    ui.player(2);
    const saved=JSON.stringify(ui.data());
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
    const hint=document.querySelector("#timing #hint");
    if(!hint.checkVisibility() || !document.body.classList.contains("hologram") ||
      ui.text("#keyboard .active b")!=="r") throw Error("旧設定から体験開始");
    for(const mode of ["none","delay","always"]) {
      hint.value=mode;
      hint.dispatchEvent(new Event("change"));
      if(hint.value!==mode || document.querySelector("#motion").checkVisibility()!==(mode==="always") ||
        ui.text("#finger")!==({none:"ヒントなし",delay:"ヒント待機中",always:"左手の人さし指"})[mode])
        throw Error("体験ヒント "+mode);
    }
    const keys="rtyueiwoqp";
    for(const k of (keys+[...keys].reverse().join("")).repeat(5)) ui.press(k);
    if(!document.querySelector("#bossResult[open]") || document.querySelector("#finish.twinComplete") ||
      /比較|切り替え|数字キー/.test(ui.text("#resultPanel")) || JSON.stringify(ui.data().profiles[2].records)!==JSON.stringify(JSON.parse(saved).profiles[2].records))
      throw Error("体験結果と保存内容");
    ui.click("#bossReturn");
    ui.map(14,"extra-twin-bridge");
  });
  for(const [i,id] of previous.entries()) {
    await run((ui,i,id)=>{
      ui.player(i+3);
      ui.map(39);
      if(document.querySelector('[data-stage="extra-twin-bridge"],[data-isle="extra-twin-bridge"],[data-stage^="romaji-"],[data-isle^="romaji-"]') ||
        document.querySelector("#world").innerText.includes("双子星の橋")) throw Error("未到達の表示 "+id);
    },i,id);
  }
  const profiles=await run(ui=>ui.data().profiles);
  for(let i=2;i<profiles.length;i++) {
    assert.deepEqual(profiles[i].records,seeds[i].records);
    assert.equal(profiles[i].style,"D");
  }
  console.log("旧ガイド設定・体験のヒント3種と記録除外・旧14島各1島不足での非表示 OK");
}
checkInChrome(exercise);
