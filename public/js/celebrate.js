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

  function increase(selector,amount,unit,mark) {
    const value=$(selector);
    value.setAttribute("role","img");
    value.setAttribute("aria-label",unit+"の増加 "+amount);
    value.replaceChildren(mark,"+"+amount);
  }
  function balance(selector,total,gain) {
    const delta=document.createElement("small");
    delta.textContent="（+"+gain+"）";
    $(selector).replaceChildren(total.toLocaleString("ja-JP"),delta);
  }
  function verdict(r,info,challenge,rate,average) {
    const {score,gain,coins,credited}=info;
    const met=score===challenge;
    $("#resultMode").replaceChildren(levelName(score),"クリア");
    $("#finish .seal").hidden=!met;
    $("#rewardWarning").hidden=credited;
    increase("#earned",gain,"スター",starSymbol(false,true));
    const coin=document.createElement("span");
    coin.className="coinSymbol";
    coin.setAttribute("aria-hidden","true");
    increase("#coins",coins,"ドパ",coin);
    const reason=$("#resultScore .reason");
    reason.hidden=met;
    const label=reason.querySelector("b"), list=reason.querySelector(":scope > span");
    label.replaceChildren();
    list.replaceChildren();
    if (met) return;
    label.append(levelName(challenge),"に届かなかった理由");
    const lines=[];
    const need=Math.ceil(r.count*.6);
    if (challenge===3) {
      const goals=masterGoals(r);
      if (goals.includes("accuracy")) lines.push("正確さ "+rate+"%（必要90%以上）");
      if (goals.includes("time")) lines.push("平均1打 "+average+"秒（2秒以内）");
    }
    if ((challenge===2 || r.focus) && r.unaided<need)
      lines.push((challenge===2?"ヒント前の":"")+"一発正解 "+r.unaided+"打（必要"+need+"打以上）");
    if (r.focus && missingFocus(r)) lines.push("一発正解 "+[...missingFocus(r)].map(k=>
      "「"+focusLabel(k)+"」"+(r.firsts[k] || 0)+"回").join("・")+"（各2回以上）");
    for (const line of lines) {
      if (list.childNodes.length) list.append(document.createElement("br"));
      for (const part of line.split(/(\d+(?:\.\d+)?(?:%|秒|打|回))/)) {
        if (/^\d/.test(part)) {
          const mark=document.createElement("mark");
          mark.textContent=part;
          list.append(mark);
        } else list.append(part);
      }
    }
  }
  function details(r,info,challenge,rate,average) {
    const {score,best,previous,tip,total,gain,coins,balance:wallet,credited}=info;
    const normal=challenge===1;
    $("#resultDetails .outcome strong").replaceChildren(levelName(score),"クリア");
    const asked=$("#resultDetails .outcome small");
    asked.hidden=score===challenge;
    asked.replaceChildren();
    if (!asked.hidden) asked.append("（チャレンジ：",levelName(challenge),"）");
    const stats=[
      ["正確さ",rate+"%","celebrateAccuracy"],
      ["最高コンボ",r.bestCombo,"celebrateCombo"],
      ["ミス",r.mistakes+"回","","resultMiss"],
      ["平均1打",average+"秒"],
      ["プレイ時間",(Math.ceil(r.time/100)/10).toFixed(1)+"秒","","playTime"],
      ["一発正解",normal?"集計外":r.unaided+" / "+r.count+"打"]
    ];
    $("#record").replaceChildren(...stats.map(([title,value,cls,id])=>{
      const item=document.createElement("div");
      if (cls) item.className=cls;
      if (id) item.id=id;
      const label=document.createElement("span"), number=document.createElement("b");
      label.textContent=title;
      number.textContent=value;
      item.append(label,number);
      return item;
    }));
    $("#driveSummary").textContent="規定 "+r.count+"打　OD "+driveLabel(r.od);
    const focus=$("#resultDetails .focusReport");
    focus.hidden=!r.focus;
    focus.textContent=focus.hidden ? "" : normal ? "重点記号　"+focusLabel(r.focus) : "重点記号の一発正解（各2回以上）　"+[...r.focus].map(k=>
      "「"+focusLabel(k)+"」"+(r.firsts[k] || 0)+"回").join("　");
    $("#resultDetails .firstRule").replaceChildren(...levelParts(normal ?
      "ノーマルは「一発正解」を集計しません。" : challenge===2 ?
      "「一発正解」とは、ヒントが出る前に、最初の入力で正解することです。" :
      "マスターはヒントなし。時間にかかわらず、最初の入力で正解すると「一発正解」です。"));
    $("#resultBest").replaceChildren(levelName(best),
      !credited ? "（未保存）" : previous && best>previous ? "　更新！" : "");
    const complete=total===maxStars && score===3 && credited;
    $("#resultDetails .next h3").textContent=complete ? "スター全獲得" : "次の目標";
    $("#goal").replaceChildren(...levelParts(tip));
    $("#walletTitle").textContent=credited ? "報酬　現在の合計（今回増えた分）" : "未保存　スターは画面上のみ・ドパの加算なし";
    balance("#resultStars",total,gain);
    balance("#resultDopa",wallet,coins);
    const scale=$("#resultDetails .scale");
    scale.replaceChildren("各島の自己最高レベルに応じて、更新した分だけスターが増えます。");
    for (const i of [1,2,3]) scale.append("　",levelName(i),starValue(i));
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
    const {best,score:earned,choices,gardenChoice,travel}=info;
    const level=Object.keys(modes).indexOf(r.hint)+1;
    const rate=Math.floor(100*r.count/(r.count+r.mistakes));
    const average=(Math.ceil(r.time/r.count/10)/100).toFixed(2);
    const islandNumber="第"+numberOf(stage())+"島";
    $("#resultTitle").textContent=islandNumber+"　"+stage().name;
    verdict(r,info,level,rate,average);
    kiibo.celebrate($("#rank"),starCount());
    summary(info,earned===level);
    routeHeading(r,info);
    details(r,info,level,rate,average);
    const routes=$("#routes");
    routes.dataset.count=choices.length;
    routes.replaceChildren(...choices.map(c=>{
      const b=routeButton(c,gardenChoice);
      b.onclick=event=>travel(event,c);
      return b;
    }));
    // おすすめと再挑戦が同じレベルなら、操作とフォーカスを一つにする。
    $("#again").hidden=best===3 || best+1===level;
    $("#again").replaceChildren();
    if (!$("#again").hidden) $("#again").append(islandNumber+"で ",levelName(best+1)," に挑戦");
    $("#repeatIsland").replaceChildren(levelName(level),"に再挑戦");
    $("#endingAgain").hidden=!journeyComplete();
    score.querySelector(".celebrateOrbit")?.remove();
    score.append(orbit());
    dialog.classList.add("celebrating","islandResult");
  };
})();
