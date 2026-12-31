// 全島の成績から進路を選び、移動後の地図・難易度と突き合わせる。
"use strict";
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({run,send,seeds,load})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  seeds.splice(0,seeds.length,{name:"Test",course:2,records:{}});
  await load(true);
  const bands=[[1],[2,3,4],[5],[6],[7,8,9],[10]];
  for(let i=11;i<=46;i++) if(i!==24) bands.push(i===23?[23,24]:[i]);
  await run(ui=>ui.click("#start"));
  for(const [b,band] of bands.entries()) for(const [index,no] of band.entries()) {
    const choices=index+1<band.length ? band.slice(index+1) : bands[b+1] || [];
    await run((ui,no,choices)=>{
      const check=(ok,message)=>{if(!ok) throw Error("第"+no+"島 "+message);};
      const islands=worlds.flatMap(w=>w.stages);
      const current=islands[no-1];
      const caps=(node,n)=>{
        const keys=["fj","dk","sl","a;","gh","ruty","ei","wo","qp","","vmbn","zxc"];
        const expected=n===35 ? ["Shift"] : [...(keys[n-1] || "")];
        const actual=[...node.querySelectorAll("kbd")].map(k=>k.innerText);
        check(JSON.stringify(actual)===JSON.stringify(expected),"第"+n+"島のキー枠 "+actual);
      };
      const art=node=>{
        const style=getComputedStyle(node);
        check(style.backgroundImage!=="none","島絵がない");
        return [node.dataset.isle,style.backgroundImage,style.backgroundPosition,style.backgroundSize].join("|");
      };
      const mapArt=s=>art(document.querySelector('#islands [data-stage="'+s.id+'"] .isleArt'));
      const text=s=>{
        const node=document.querySelector(s);
        check(node.checkVisibility() && node.innerText.trim(),s+" 非表示");
        return node.innerText.replace(/\s+/g,"");
      };
      check(id()===current.id && difficulty.open && text("#mission").startsWith(current.name),"到着後の難易度");
      const before=mapArt(current);
      ui.click("#modes button");
      for(let i=0;i<300 && !round.finished;i++) answer(round.spell?.view().next ?? round.sequence[round.count]);
      if(!cutin.hidden) ui.click("#unlockCutin");
      document.querySelector("#finale[open]")?.close();
      check(finish.open && round.finished && !round.mistakes,"完走");
      check(art($("#resultChange .isleArt"))===before && text("#summary strong")===current.name+"をクリア","左の島");
      check(text("#resultTitle").startsWith("第"+no+"島") && text(".local em")==="この島" &&
        text(".local #repeatIsland + #again")==="ハードに挑戦","上位難易度の対象");
      const skills=["人さし指の練習fj","中指の練習dk","薬指の練習sl","小指の練習a;","中段10キーgh",
        "上段4キーruty","中指の練習ei","薬指の練習wo","小指の練習qp","上段10キー","下段4キーvmbn","下段7キーzxc"];
      const practice=skills[no-1] || (no===15?"3段の総復習":current.practice);
      check(text("#summary span").startsWith(practice.replace(/\s+/g,"")),"練習内容");
      caps($("#summary"),no);
      check(!/次の|への道|新しい世界|順番|あと\d島/.test(text("#summary")),"左に進路");
      const cards=$$("#routes button");
      check(cards.length===choices.length,"選択肢数");
      check($("#starRoute").hidden===!!choices.length,"初回のスター集めは全島完走時のみ");
      const title=choices.length ? text("#routeTitle") : "", note=$("#routeNote").hidden ? "" : text("#routeNote");
      const next=islands[choices[0]-1];
      if (choices.length===1 && ![3,8,23].includes(no)) check(title===next.name+"への道が開いた",title);
      if (choices.length>1) check(note.includes("順番は自由"),"分岐順");
      if ([2,3,7,8,23].includes(no)) check(title.includes("あと"+choices.length+"島"),"残り");
      const zone=worlds.find(w=>w.stages[0]===next);
      check(zone ? note.includes(zone.name) : !note.includes("新しい世界"),"次の世界");
      if(no===12) check(text("#summary").includes("英字26キー達成") && note.includes("星をのむ巨影"),"英字とボス");
      if(!next) {
        check(text("#starRoute")==="スター集め第1島"+islands[0].name,"全島完走後のスター集め");
        check($("#routeTitle").hidden && text("#summary").includes("全46島クリア") &&
          !$("#endingAgain").hidden && note.includes("通信塔"),"終点");
        ui.click("#return");
        return;
      }
      const pictures=cards.map((card,i)=>{
        const s=islands[choices[i]-1];
        caps(card,choices[i]);
        check(card.querySelector("strong").innerText===s.name && card.querySelector("small").innerText==="第"+choices[i]+"島","右の島名");
        return art(card.querySelector(".isleArt"));
      });
      ui.click("#routes button");
      if(!$("#skipTrip").hidden) ui.click("#skipTrip");
      check(id()===next.id && difficulty.open,"移動先");
      choices.forEach((n,i)=>check(pictures[i]===mapArt(islands[n-1]),"右の絵 第"+n+"島"));
    },no,choices);
  }
  console.log("全46島の今回の絵・内容、分岐・合流、新世界、カード全件と地図、移動と終点 OK");
});
