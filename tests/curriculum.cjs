// node tests/curriculum.cjs [Chrome実行ファイル]　ゲームの出題配列を読まずに最初の15島の表示と入力を検査。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

// 往復の組と、それに続く単打のキー集合。単打の順序は問わない。
const lessons=[
  ["0-0","","fj",24], ["0-1","","dk",24], ["0-2","","sl",24], ["0-3","","a;",24],
  ["0-4","gfhj".repeat(2),"asdfghjkl;",32],
  ["1-0","rfujtfyj".repeat(2),"ruty",24], ["1-1","edik".repeat(4),"ei",24],
  ["1-2","wsol".repeat(4),"wo",24], ["1-3","qap;".repeat(4),"qp",24],
  ["1-4","","qwertyuiop",30],
  ["extra-lower","vfmjbfnj".repeat(2),"vmbn",24],
  ["extra-lower-all","cdxszavfmjbfnj","zxcvbnm",28],
  ["extra-pair","fj dk ki so te ff ru sl hi we ja gg","",24],
  ["extra-lower-pair","vm ne mo na ku vv za bi xe co ny mj","",24],
  ["extra-twin-bridge","gf hj fg jh gh hg ru ik so ne vm za","",24]
];

function inspect(ui,[id,groups,keys,n]) {
  const el=s=>document.querySelector(s), pairs=groups.replaceAll(" ",""), mixed=!!pairs && !!keys;
  const from={g:"f",h:"j",q:"a",w:"s",e:"d",r:"f",t:"f",y:"j",u:"j",i:"k",o:"l",p:";",
    z:"a",x:"s",c:"d",v:"f",b:"f",n:"j",m:"j"};
  const fingers=["左手の小指","左手の薬指","左手の中指","左手の人さし指",
    "右手の人さし指","右手の中指","右手の薬指","右手の小指"];
  const select='#islands [data-stage="'+id+'"]';
  if(el(select).getAttribute("aria-pressed")!=="true") ui.click(select);
  ui.click("#start");
  if(mixed) {
    const tip=ui.text("#missionTip");
    if(!tip.includes("最初の"+pairs.length/2+"組は元のキーも同じ指で打ちます。") ||
       !tip.includes("1文字表示に変わったら、指を戻すだけです。")) throw Error(id+" 難易度の案内");
  }
  ui.click("#modes button:first-child");
  const target=el("#target"), count=()=>+ui.text("#count");
  const check=(ok,msg)=>{if(!ok) throw Error(id+" "+count()+"打後 "+msg);};
  check(+el("#progress").getAttribute("aria-valuemax")===n,"打数");
  let seen="";
  for(let i=0;i<n;i++) {
    const two=i<pairs.length, side=two?i%2:0;
    const k=ui.text("#target .current"), group=two?pairs.slice(i-side,i-side+2):k;
    const base=from[k]||k;
    function prompt(){
      check(!el("dialog[open]") && count()===i && target.matches(".pair")===two &&
        target.textContent===group && group[side]===ui.text("#target .current") &&
        (two || (k.length===1 && keys.includes(k))),"お題 "+group);
      if(two) check(ui.text(side?"#target .done":"#target .upcoming")===group[1-side],"組の順序");
      if(mixed) {
        check(!el("#strokeGuide"),"補助キーの残留");
        const start=i===pairs.length;
        check(!!el("#message.singleStart")===start &&
          ui.text("#message").includes("ここからは1文字だけ。打ったら指を戻すだけ")===start,
          "切替の1問だけを強調");
        const glyphs=[...target.querySelectorAll(".glyph")];
        check(glyphs.length===(two?2:1),"表示文字数");
        const bounds=glyphs.map(b=>b.getBoundingClientRect());
        check(glyphs.every((b,n)=>b.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
          getComputedStyle(b).opacity==="1" && bounds[n].width>0 && bounds[n].height>0 &&
          bounds[n].left>=0 && bounds[n].right<=innerWidth && bounds[n].top>=0 && bounds[n].bottom<=innerHeight) &&
          (!two || bounds[0].right<=bounds[1].left),"文字の可視性と左右の間隔");
        if(!two) {
          const message=ui.text("#message");
          if(!start && k!==base && k!==seen.at(-1))
            check(message.includes(k+"を打ったら"+base+"に指を置くだけ"),"戻り先は押さない "+k);
        }
        const guide=el("#returnGuide"), r=guide.getBoundingClientRect();
        check(target.dataset.phase===(two?"return":"single") &&
          ui.text("#returnGuide")===(two?"2打同じ指で打つ":"1打指を戻す") &&
          guide.checkVisibility() && r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight &&
          r.left>=0 && r.right<=innerWidth,"戻り方の表示");
      } else check(!el("#returnGuide")?.checkVisibility() && !target.dataset.phase,"案内の持ち越し");
      check(ui.text("#keyboard .active b")===k && ui.text("#finger")===fingers["asdfjkl;".indexOf(base)] &&
        (el("#keyboard .base b")?.textContent||"")===(base===k?"":base),"キーと指 "+k);
    }
    prompt();
    if(mixed && (i===pairs.length-1 || i===pairs.length)) {
      // 往復の2打目で伸ばしたキーをもう一度押す。単打では戻り先を余分に押す。
      const wrong=two?group[0]:base===k?(k==="f"?"j":"f"):base;
      ui.press(wrong);
      check(ui.text("#keyboard .mistyped b")===wrong,"誤打の位置");
      prompt();
      ui.press("Escape");
      ui.map(15,id);
      ui.click("#start"); ui.click("#continue");
      check(!el("#keyboard .mistyped,.strikeSlot,#target.hit"),"再開時の残像");
      prompt();
    }
    ui.press(k);
    check(count()===i+1 && target.dataset.strike===String(side) &&
      el("#finish").open===(i===n-1),"打鍵と終了タイミング");
    seen+=k;
  }
  const solo=seen.slice(pairs.length);
  for(const k of keys) {
    const times=[...solo].filter(c=>c===k).length;
    check(id==="0-4"?times>0:times===solo.length/keys.length,"単打の回数 "+k);
  }
  check(ui.detailText("#record").includes("ミス"+(mixed?2:0)+"回") && ui.text("#resultMode")==="ノーマルクリア","採点");
  ui.click("#return"); ui.map(15,id);
  return seen;
}

async function exercise({send,run,load,seeds,delay}) {
  seeds.splice(0,seeds.length,{name:"Test0",records:{}});
  for(const [width,height,mode] of [[1194,834,1],[834,1194,1],[375,667,1],[390,844,2],[844,390,3]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run((ui,mode)=>{
      const el=s=>document.querySelector(s);
      const lit=()=>[...document.querySelectorAll("#keyboard .home")].filter(cap=>
        getComputedStyle(cap,"::after").boxShadow!=="none").length;
      const check=(ok,msg)=>{if(!ok) throw Error(innerWidth+" "+msg);};
      if(innerWidth===834) ui.press("f");
      else {
        ui.click("#start");
        check(ui.text("#missionTip").includes("突起"),"開始前の手がかり");
        ui.click("#modes button:nth-child("+mode+")");
      }
      check(!el("#strokeGuide") && [...document.querySelectorAll("#keyboard .home b")].map(b=>b.textContent).join("")==="fj","実鍵盤だけの突起");
      if(mode!==1){
        check(!lit() && !el("#keyboard .active"),"初打のヒント制限");
        ui.press("a");
        check(lit()===(mode===3?0:2),"ミス後のヒント制限");
        return;
      }
      for(let i=innerWidth===834?1:0;i<3;i++){
        const k="fjf"[i];
        check(lit()===2 && ui.text("#target")===k && ui.text("#keyboard .active b")===k &&
          ui.text("#message").includes(["fとjの突起","次は右の突起のj","両手の位置"][i]),"初打の位置と案内");
        if(!i){
          ui.press("a");
          check(ui.text("#count")==="0" && !ui.text("#message").includes("正解"),"ミスで進まない");
        }
        ui.press(ui.nextKey());
      }
      check(!lit() && ui.text("#count")==="3" && ui.text("#max")==="/24","ガイド終了・打数");
    },mode);
  }
  const records=Object.fromEntries(lessons.map(([id])=>[id,1]));
  seeds.splice(0,seeds.length,{name:"Test0",world:0,style:"A",records});
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await load(true);
  let seen="";
  for(const lesson of lessons) seen+=await run(inspect,lesson);
  assert.equal([...new Set(seen.replaceAll(";",""))].sort().join(""),"abcdefghijklmnopqrstuvwxyz");
  assert.deepEqual((await run(ui=>ui.data())).profiles[0].records,records);
  console.log("15島の打数・26キー・往復から単打への切替・誤打と中断再開 OK");

  await send("Emulation.setDeviceMetricsOverride",{width:834,height:1194,deviceScaleFactor:1,mobile:true});
  await run(ui=>{
    ui.click('[data-stage="1-0"]'); ui.click("#start"); ui.click("#modes button:nth-child(2)");
    for(const k of "rfujtfyjrfujtfy") ui.press(k);
  });
  function hidden(ui,mode){
    if(ui.text("#finger")!==mode || document.querySelector("#keyboard .active,#keyboard .base,#glass:not([hidden])") ||
      document.querySelector("#motion").checkVisibility() || !document.querySelector("#repeatCue").hidden ||
      /[a-z]|左|右|小指|中指|薬指|人さし指/i.test(ui.text("#message")+ui.text("#returnGuide")))
      throw Error("指ヒントの漏れ "+ui.text("#count"));
  }
  await run(hidden,"ヒント待機中");
  await delay(2150);
  await run(ui=>{
    if(ui.text("#keyboard .active b")!=="j" || ui.text("#target .done")!=="y") throw Error("戻りの遅延ヒント");
    ui.press("j");
  });
  await run(hidden,"ヒント待機中");
  await run(ui=>{
    ui.press("f");
    if(!document.querySelector("#message.singleStart") || !ui.text("#message").includes("1文字だけ"))
      throw Error("誤打後も切替案内を維持");
    if(ui.text("#keyboard .active b")!=="r" || ui.text("#keyboard .base b")!=="f") throw Error("単打の誤打ヒント");
    for(const k of "rutyryut") ui.press(k);
    if(!ui.detailText("#record").includes("22/24") || ui.text("#resultMode")!=="ハードクリア") throw Error("2秒後の採点");
    ui.click("#again"); ui.click("#modes button:last-child");
  });
  // 最後の y を重ねて誤打し、Shift を押したまま j で単打へ進む。続く f も誤打。
  async function type(k,shift=false){
    await run(hidden,"ヒントなし");
    const params={code:"Key"+k.toUpperCase(),key:shift?k.toUpperCase():k,modifiers:shift?8:0};
    await send("Input.dispatchKeyEvent",{type:"rawKeyDown",...params});
    await send("Input.dispatchKeyEvent",{type:"keyUp",...params});
  }
  for(const k of "rfujtfyjrfujtfyy") await type(k);
  const shift={key:"Shift",code:"ShiftLeft",location:1};
  await send("Input.dispatchKeyEvent",{type:"rawKeyDown",...shift,modifiers:8});
  await type("j",true);
  await run(ui=>{
    if(ui.text("#target")!=="r" || !document.querySelector("#keyboard.shifted") ||
      ui.text("#returnGuide")!=="1打指を戻す" || !document.querySelector("#message.singleStart")) throw Error("Shift中の切替");
  });
  await send("Input.dispatchKeyEvent",{type:"keyUp",...shift,modifiers:0});
  for(const k of "frutyryut") await type(k);
  await run(ui=>{
    if(!ui.detailText("#record").includes("正確さ92%") || ui.text("#resultMode")!=="マスタークリア") throw Error("ヒントなしの採点");
    ui.click("#return"); ui.map(17,"1-0");
  });
  await load();
  assert.deepEqual((await run(ui=>ui.data())).profiles[0].records,{...records,"1-0":3});
  console.log("切替前後の2秒ヒント・ヒントなし・3難度の自己ベストと再読込 OK");
}

checkInChrome(exercise);
