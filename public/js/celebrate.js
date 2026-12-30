"use strict";

// 通常の結果を開いた直後、フォーカスを移す前に呼ぶ。採点・記録・進路はゲーム側。
window.celebrateResult = (() => {
  const dialog=document.getElementById("finish");
  const score=document.getElementById("resultScore");

  function orbit() {
    // 飛行の両脇に、奥と手前で大きさ・落下速度が異なる短い箔を散らす。
    const layer=document.createElement("span");
    layer.className="celebrateOrbit";
    layer.setAttribute("aria-hidden","true");
    for(let i=0;i<28;i++) {
      const chip=document.createElement("i");
      const side=i%2 ? 1 : -1;
      chip.style.setProperty("--spread",side*(30+i*17%20)+"cqw");
      chip.style.setProperty("--rise",-(5+i*i*11%41)+"cqh");
      chip.style.setProperty("--twist",side*(220+i*43%350)+"deg");
      chip.style.setProperty("--wait",190+i*107%340+"ms");
      layer.append(chip);
    }
    return layer;
  }

  // 一覧の絵と同じ島IDを使う。番号は現在の並びから取り、保存には使わない。
  const numberOf = s => worlds.flatMap(w=>w.stages).indexOf(s)+1;
  const labels = {always:"NORMAL",delay:"HARD",none:"MASTER"};
  function topic(s,i,w,{gardenChoice,completed}) {
    if (gardenChoice && s.id===gardenPaths[0]) return "おすすめ・長い語";
    if (!worlds[w].linear && branches.includes(i)) {
      const letters=s.keys || [...new Set(s.steps.map(pair=>pair[0]))].join("");
      const finger=["","中指","薬指","小指"][i];
      return finger+(completed ? "の練習" : "")+"　"+[...letters.toLowerCase()].join("　");
    }
    return ({"0-0":"人さし指の練習　f　j","0-4":"中段10キー　g　h","1-0":"上段4キー　r　u　t　y","1-4":"上段10キー",
      "extra-lower":"下段4キー　v　m　b　n","extra-lower-all":"下段7キー　z　x　c",
      "extra-twin-bridge":"3段の総復習"})[s.id] || s.practice || s.example;
  }

  function routeButton({i,w},gardenChoice) {
    const s=worlds[w].stages[i], b=document.createElement("button");
    b.className="primary choice";
    b.innerHTML='<span class="isleArt" aria-hidden="true"></span>'+
      '<span class="dest"><small></small><strong></strong><span class="routeKeys"></span></span>'+icon("go");
    b.querySelector(".isleArt").dataset.isle=s.id;
    b.querySelector("small").textContent="第"+numberOf(s)+"島";
    b.querySelector("strong").textContent=s.name;
    const skill=b.querySelector(".routeKeys");
    const [description,...keys]=topic(s,i,w,{gardenChoice}).split("　");
    if (worlds[w].linear || !branches.includes(i)) {
      skill.textContent=[description,...keys].join(" ");
      return b;
    }
    skill.textContent=description;
    for (const key of keys) {
      const cap=document.createElement("kbd");
      cap.textContent=key;
      skill.append(" ",cap);
    }
    return b;
  }

  function details(r,score,best,rate,elapsed,amount,tip) {
    const n=r.count, need=Math.ceil(n*.6);
    const average=(Math.ceil(r.time/n/10)/100).toFixed(2);
    const first=r.hint==="always" ? "" : "　ヒント前に一発正解 "+r.unaided+" / "+n+" 打";
    $("#record").replaceChildren(modes[r.hint].title+"　今回 ",starValue(score),"　正確さ "+rate+"%　"+
      n+" 打　ミス "+r.mistakes+" 回　"+elapsed+"　平均 "+average+"秒"+first);
    $("#driveSummary").textContent="OD "+driveLabel(r.od)+"　最高 "+r.bestCombo+" COMBO　"+amount;
    const rules=[
      "NORMAL など、どの難易度でも完走で獲得",
      "HARD（2秒のヒント前）か MASTER で一発正解 "+need+" / "+n+" 打以上（6割）",
      "MASTER で正確さ90%以上・平均2秒以内"
    ];
    const ladder=$("#resultDetails .ladder");
    ladder.replaceChildren();
    rules.forEach((rule,i)=>{
      const row=document.createElement("div"), reached=i+1===best;
      row.className="grade"+(reached?" reached":"");
      row.innerHTML="<b></b><strong></strong><span></span>";
      row.querySelector("b").append(starValue(i+1));
      row.querySelector("strong").textContent=reached?"自己最高":"";
      row.querySelector(":scope > span").textContent=rule;
      ladder.append(row);
    });
    const focus=$("#resultDetails .focusReport");
    focus.hidden=!r.focus;
    focus.textContent=r.focus ? "ハード・マスターは全体の一発正解6割以上と、重点ごとにヒント前の一発正解が各2回必要です。"+
      (r.hint==="always" ? "重点　"+focusLabel(r.focus) : "今回　"+[...r.focus].map(k=>
        focusLabel(k)+" "+(r.firsts[k] || 0)+"回").join("　")) : "";
    $("#goal").textContent=tip;
  }

  function summary({alphabetComplete,allComplete},met) {
    const practice=topic(stage(),selected,world,{completed:true});
    $("#resultChange .isleArt").dataset.isle=id();
    $("#summary strong").textContent=stage().name+(met ? "をクリア" : "を完走");
    const milestone=allComplete ? "全"+islandCount+"島クリア！" : alphabetComplete ? "英字26キー達成！" : "";
    $("#summary span").textContent=milestone ? practice+"　"+milestone : practice;
    $("#bossPreview").hidden=id()!=="1-4" || bossReady("keys");
  }

  // 再訪時の行き先は別の世界にある場合もある。カードと同じ未クリアの島から案内を作る。
  function routeHeading(r,{choices,opened,gardenChoice,arenaNews}) {
    const next=choices[0], count=choices.length;
    let title=count>1 ? "次の島を選ぶ" : count ? "次の島へ" : "次の行動";
    const notes=[];
    if (next) {
      const region=worlds[next.w];
      if (gardenChoice) {
        notes.push("順番は自由。両方を完走すると第25島へ。");
      } else if (gardenPaths.includes(next.key)) {
        title="第25島まで あと1島";
      } else if (!region.linear && branches.includes(next.i)) {
        const goal=region.stages.at(-1).name;
        if (count===branches.length) notes.push("順番は自由。3島を完走すると"+goal+"へ。");
        else {
          title=goal+"まで あと"+count+"島";
          if (count>1) notes.push("順番は自由。");
        }
      } else if (r.advance && opened.includes(next.key)) {
        title=region.stages[next.i].name+"への道が開いた";
        if (next.i===0 && next.w!==world) notes.push("新しい世界「"+region.name+"」へ");
      }
    }
    $("#routeTitle").textContent=title;
    const note=$("#routeNote");
    note.replaceChildren(...notes.concat(arenaNews).flatMap((part,i)=>i ? ["　",part] : [part]));
    note.hidden=!note.textContent;
  }

  dialog.addEventListener("close",()=>{
    if(dialog.open) return;
    dialog.classList.remove("celebrating","islandResult");
    score.querySelector(".celebrateOrbit")?.remove();
  });

  return function celebrateResult(r,info) {
    if(!dialog.open || !r?.count || r.boss || r.trial || r.playback || !info) return;
    const {best,previous,score:earned,choices,gardenChoice,travel,tip,amount}=info;
    const level=Object.keys(labels).indexOf(r.hint)+1;
    const rate=Math.floor(100*r.count/(r.count+r.mistakes));
    const elapsed="プレイ時間 "+(Math.ceil(r.time/100)/10).toFixed(1)+"秒";
    const islandNumber="第"+numberOf(stage())+"島";
    $("#resultTitle").textContent=islandNumber+"　"+stage().name;
    $("#resultMode").textContent=labels[r.hint]+(earned===level ? " CLEAR" : " 挑戦・"+Object.values(modes)[earned-1].title+"クリア");
    $(".celebrateAccuracy strong").textContent=rate;
    $(".celebrateCombo b").textContent=r.bestCombo;
    $(".celebrateCombo").setAttribute("aria-label","最高コンボ "+r.bestCombo);
    $("#resultMiss b").textContent=r.mistakes;
    $("#earned").replaceChildren(...Array.from({length:earned},()=>starSymbol(false,true)));
    $("#earned").setAttribute("role","img");
    $("#earned").setAttribute("aria-label","今回のスター "+earned+"個");
    $("#playTime").textContent=elapsed;
    $("#resultBest").replaceChildren(!info.credited ? "未保存・画面上の最高" : previous && best>previous ? "自己最高更新！" : "この島の自己最高"," ",starValue(best));
    kiibo.celebrate($("#rank"),starCount());
    summary(info,earned===level);
    routeHeading(r,info);
    details(r,earned,best,rate,elapsed,amount,tip);
    const routes=$("#routes");
    routes.dataset.count=choices.length;
    routes.replaceChildren(...choices.map(c=>{
      const b=routeButton(c,gardenChoice);
      b.onclick=event=>travel(event,c);
      return b;
    }));
    $("#again").hidden=best===3;
    $("#again").textContent=best===3?"":islandNumber+"で "+(best===1?"HARD":"MASTER")+" に挑戦";
    $("#endingAgain").hidden=!journeyComplete();
    score.querySelector(".celebrateOrbit")?.remove();
    score.append(orbit());
    dialog.classList.add("celebrating","islandResult");
  };
})();
