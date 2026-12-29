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
  function topic(s,i,w,gardenChoice) {
    if (gardenChoice && s.id===gardenPaths[0]) return "おすすめ・長い語";
    if (!worlds[w].linear && branches.includes(i)) {
      const letters=s.keys || [...new Set(s.steps.map(pair=>pair[0]))].join("");
      return ["","中指","薬指","小指"][i]+"　"+[...letters.toLowerCase()].join("　");
    }
    return ({"0-4":"中段10キー　g　h","1-0":"上段へ　r　u　t　y","1-4":"上段10キー",
      "extra-lower":"下段へ　v　m　b　n","extra-lower-all":"下段7キー　z　x　c",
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
    const [description,...keys]=topic(s,i,w,gardenChoice).split("　");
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
    $("#record").textContent=modes[r.hint].title+"　今回 ★"+score+"　正確さ "+rate+"%　"+
      n+" 打　ミス "+r.mistakes+" 回　"+elapsed+"　平均 "+average+"秒"+first;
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
      row.querySelector("b").textContent="★"+(i+1);
      row.querySelector("strong").textContent=reached?"自己最高":"";
      row.querySelector("span").textContent=rule;
      ladder.append(row);
    });
    const focus=$("#resultDetails .focusReport");
    focus.hidden=!r.focus;
    focus.textContent=r.focus ? "★2・3は全体の一発正解6割以上と、重点ごとにヒント前の一発正解が各2回必要です。"+
      (r.hint==="always" ? "重点　"+focusLabel(r.focus) : "今回　"+[...r.focus].map(k=>
        focusLabel(k)+" "+(r.firsts[k] || 0)+"回").join("　")) : "";
    $("#goal").textContent=tip;
  }

  function summary(r,{changes,choices,previous,best,score}) {
    const change=$("#resultChange");
    const next=world+1;
    const newWorld=r.advance && worlds[next] && selected===worlds[world].stages.length-1 && onRoute(0,next);
    const zone=newWorld ? next : world;
    if (newWorld) change.dataset.zone=zone;
    else delete change.dataset.zone;
    const forkWorld=choices.length===3 || choices.length===2 && choices.every(c=>gardenPaths.includes(c.key))
      ? choices[0].w : null;
    const art=newWorld ? id(0,zone) : forkWorld!=null ? id(worlds[forkWorld].stages.length-1,forkWorld) : id();
    change.querySelector(".isleArt").dataset.isle=art;
    const [title,...notes]=changes;
    const headline=title || (previous && score<best ? "自己最高はそのまま" :
      r.mistakes ? "アンコールで復習" : "ノーミス完走！");
    const note=notes.join("　") || (score<best ? "今回の★"+score+"で、自己最高の★"+best+"は減りません。" :
      r.mistakes ? "今回のミスを約15打で練習できます。" :
      choices.length ? "次の島へ進めます。" : "地図からほかの島にも挑戦できます。");
    $("#summary strong").textContent=headline;
    $("#summary span").textContent=note;
    $("#bossPreview").hidden=id()!=="1-4" || bossReady("keys");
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
    $("#resultTitle").textContent="第"+numberOf(stage())+"島　"+stage().name;
    $("#resultMode").textContent=labels[r.hint]+(earned===level ? " CLEAR" : " 完走・★"+level+"未達");
    $(".celebrateAccuracy strong").textContent=rate;
    $(".celebrateCombo b").textContent=r.bestCombo;
    $(".celebrateCombo").setAttribute("aria-label","最高コンボ "+r.bestCombo);
    $("#resultMiss b").textContent=r.mistakes;
    $("#earned").textContent="★".repeat(earned);
    $("#earned").setAttribute("aria-label","今回の星 "+earned+"個");
    $("#playTime").textContent=elapsed;
    $("#resultBest").textContent=(!info.credited ? "未保存・画面上の最高" : previous && best>previous ? "自己最高更新！" : "この島の自己最高")+" ★"+best;
    kiibo.celebrate($("#rank"),starCount());
    summary(r,info);
    details(r,earned,best,rate,elapsed,amount,tip);
    const routes=$("#routes");
    routes.dataset.count=choices.length;
    routes.replaceChildren(...choices.map(c=>{
      const b=routeButton(c,gardenChoice);
      b.onclick=event=>travel(event,c);
      return b;
    }));
    $("#routeTitle").textContent=choices.length>1?"次の島を選ぶ":choices.length?"次の島へ":"次の行動";
    $("#again").hidden=best===3;
    $("#again").textContent=best===3?"":"この島で "+(best===1?"HARD":"MASTER")+" に挑戦";
    $("#endingAgain").hidden=!journeyComplete();
    score.querySelector(".celebrateOrbit")?.remove();
    score.append(orbit());
    dialog.classList.add("celebrating","islandResult");
  };
})();
