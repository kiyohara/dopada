"use strict";

// 通信戦は空白を含む固定の送信文。録画では問題文を送らず、同じ順に復元する。
const signalGroups=[
  "Go! ","A1, ","B2. ","OK? ","Yes!"," 01.",
  "Run ","(A) ","(B) ","(C) ","(D) ","End.",
  'Say ','"Hi"',' to ','"Yo"',' OK?',' Go!',
  "1+2=","3, A","+B=C",". 4+","5=9."," OK!",
  "Sky@","7:00"," Go!"," Sun","@8:3","0 OK",
  " A1 ","(B2)"," 3+4","=7. ",'"OK"'," Go!",
];
const signalSequence=signalGroups.join("");

// 同じ相手でも構成を変えた版とは自己ベストを分ける。
const battles = {
  training:{name:"指ガイド練習",total:100,slot:"trainingReplay",min:0,
    detail:"上段10キーを往復 × 5",guide:"上段のキーを打ち、ホームには指を戻すだけです。Tab でメニューを開くと、ヒントを切り替えられます。"},
  keys:{name:"星をのむ巨影",total:200,slot:"keysReplay",min:12,
    detail:"3段の英字とセミコロン",lock:"七星の階段までの12島をクリア",guide:"3段の英字26キーと ; を打ちます。OD が上がると星座が戻ります。"},
  words:{name:"星詠みの幻影",total:216,slot:"wordsReplay",min:20,
    detail:"ひらがな3文字 × 36問",lock:"星環の頂までの20島をクリア",
    guide:"3文字のことばが36問。下線のかなをローマ字で打ちます。スペースや Enter は不要です。"},
  story:{name:"星を隠す夜の影",total:431,slot:"storyReplay",min:30,
    detail:"長文の物語を読み解く",lock:"星鈴の門までの30島をクリア",
    guide:"下線のかなをローマ字で打つと物語が進みます。最後の一打で夜の影を退けます。"},
  orrery:{name:"星蝕の天球儀",total:144,slot:"orreryReplay",min:114,music:"orrery",
    detail:"六輪の総合戦",lock:"合計114スターで解放",
    guide:"中段・上段・下段・左右・ことば・数字の順に各24打。輪を越えても OD は続きます。数字は上の数字列で打ちます。"},
  signal:{name:"星雲の通信塔",total:144,slot:"signalReplay",min:46,music:"signal",
    twin:true,groups:signalGroups,steps:signalGroups,detail:"英字・記号・空白の通信戦",lock:"第46島をクリア",
    guide:"通信文を英数で入力します。大文字は Shift と一緒に打ちます。記号の位置は配列によって変わります。␣ はスペースです。"},
  eclipse1:{name:"星をのむ巨影・旧戦",total:200,slot:"bossReplay",min:10,
    detail:"中段と上段の総合戦",lock:"星の観測所までの10島をクリア",guide:"中段と上段を1文字ずつ。"},
};
const mapBattle="keys";
const bossGates={keys:"#bossGate",words:"#wordGate",story:"#storyGate",orrery:"#orreryGate"};
const keyDeck="ABCDEFGHIJKLMNOPQRSTUVWXYZ;";
function trainingKeys() {
  const row="RTYUEIWOQP";
  return (row+[...row].reverse().join("")).repeat(5);
}
const bossLength = 200;
const deckSize = 40; // 旧記録と同じ出題配分。演出や進行は200打の通算。
// 200打の配置を基準に、短い戦いでも同じ順で昇格し終盤は頂点を保つ。
function bossDrive(total) {
  const steps=[0,8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144];
  return drivePlan(steps.map(n=>Math.round(n*total/200)),[1,4,9,14,20],[14,16,18,19,20]);
}
function bossQuestions(key="eclipse1") {
  if (key==="signal") return [...signalSequence];
  if (key==="orrery") return [...orrery.sequence];
  if (key==="training") return [...trainingKeys()];
  const home = "ASDFGHJKL;", upper = "QWERTYUIOP";
  function shuffle(keys) {
    const deck = [...keys];
    for (let i=deck.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [deck[i],deck[j]] = [deck[j],deck[i]];
    }
    return deck;
  }
  if (key==="keys") {
    // 全キーを7回ずつ。余りの11打も重複なしで選んでから全体を混ぜる。
    return shuffle([...keyDeck.repeat(7),...shuffle(keyDeck).slice(0,11)]);
  }
  function hands(stride) {
    const left = shuffle("ASDFGQWERT".repeat(2)), right = shuffle("HJKL;YUIOP".repeat(2));
    return Array.from({length:deckSize},(_,i) => (Math.floor(i/stride)%2 ? right : left).pop());
  }
  return [...shuffle(home.repeat(4)),...shuffle(upper.repeat(4)),...hands(1),...hands(2),
    ...shuffle((home+upper).repeat(2))];
}
function bossScore(mistakes,ms,total=bossLength) {
  const accuracy = total/(total+mistakes);
  const speed = Math.min(1,500*total/ms);
  return Math.round(10000*accuracy**2*(.7+.3*speed));
}
function bossRecords(data) {
  const scores={};
  for (const key of Object.keys(battles)) {
    for (const mode of key==="training" ? ["always"] : ["always","delay","none"]) {
      const value=data?.[key]?.[mode];
      if (Number.isInteger(value) && value>=0 && value<=10000) (scores[key]??={})[mode]=value;
    }
  }
  return Object.keys(scores).length ? scores : undefined;
}
function clearedThrough(n,scores=records) {
  return bridgeKeys.slice(0,n).every(key=>scores[key]);
}
function bossReady(key=mapBattle) {
  if (key==="training") return true;
  if (key==="signal") return !!records["symbol-46"];
  if (key==="orrery") return starCount()>=battles.orrery.min;
  if (key==="keys") return clearedThrough(12);
  if (key==="story") return bossReady("words") && chapters.length===10 && chapters.every(s=>records[s.id]);
  if (key==="words") return bridgeReady(records) && orbit.every(s=>records[s.id]);
  return key==="eclipse1" && !profiles[current].newRoute && clearedThrough(10);
}

function createBossBattle() {
  let bossKey=mapBattle, origin=null;
  const gates = Object.fromEntries(Object.entries(bossGates).map(([key,selector])=>[key,$(selector)]));
  const menu = $("#bossMenu");
  const intermission = $("#bossBreak"), result = $("#bossResult");
  const number = n => n.toLocaleString("ja-JP");
  const best = mode => profiles[current].bossBest?.[bossKey]?.[bossKey==="training" ? "always" : mode];
  const record = mode => best(mode) == null ? "未記録" : "最高 "+number(best(mode))+" 点";

  function placeGate() {
    replay.clear();
    const player=profiles[current];
    for (const [key,gate] of Object.entries(gates)) {
      const stage = key==="orrery" ? "twin-40" : key==="story" ? "story-bells" :
        key==="words" ? "romaji-zenith" : "extra-lower-all";
      const island = $('.island[data-stage="'+stage+'"]'), ready = bossReady(key);
      // 総合戦は島を表示したら、★が足りなくても必要数を読めるようにする。
      gate.hidden = !island || (!ready && key!=="orrery");
      gate.querySelector(".bossMark")?.remove();
      gate.removeAttribute("aria-label");
      if (gate.hidden) continue;
      gate.style.top = island.style.top;
      gate.setAttribute("aria-disabled",String(!ready));
      const label=gate.querySelector("small");
      if (!ready) label.replaceChildren("あと",starValue(battles[key].min-starCount()));
      else label.textContent=attempts().has(key) ? "つづきあり" : key==="orrery" ? "総合戦" : "ボス戦";
      if (ready && (player.bossBest?.[key] || player.bossClears?.includes(key))) {
        gate.append($("#bossMark").content.cloneNode(true));
        gate.setAttribute("aria-label",battles[key].name+"　完走済み　"+label.textContent);
      }
    }
    // プレイヤー切替・リセット後に前の人の点数や「つづき」を残さない。
    $("#bossModes").replaceChildren();
    $("#bossContinue").hidden = true;
    for (const node of $$("#bossContinue,#bossScore,#bossBest,#bossStats,#bossTip,#bossReason,#breakInfo")) {
      node.replaceChildren();
    }
    result.classList.remove("reference");
  }
  function selectBattle(key) {
    bossKey=key;
  }
  function showMenu(key=mapBattle,source=null) {
    if (!bossReady(key) || menu.open || round || !$("#skipTrip").hidden) return;
    selectBattle(key);
    origin=source;
    const {name,total,guide}=battles[key], training=key==="training";
    menu.classList.toggle("training",training);
    for (const dialog of [menu,result]) dialog.classList.toggle("signalBattle",key==="signal");
    layoutControl("#layoutStory",key==="story" ? "phrase" : key==="words" ? 21 : null);
    menu.classList.toggle("wordBattle",key==="words" || key==="story");
    $("#bossTitle").textContent=name;
    $("#bossClear").textContent=key==="signal" ? "通信成功！ 星雲の向こうに信号が届いた。" : key==="orrery" ? "六輪を制し、星蝕を晴らした！" : "5つの星座を取り戻した！";
    $("#bossBreak .eyebrow").textContent=name;
    $("#bossResult .eyebrow").textContent=name+"　/　"+total+"打";
    $("#bossMenu .eyebrow").textContent=(training ? "TRAINING" : "BOSS")+"　/　"+total+"打";
    $("#bossMenu p").textContent=guide+" 時間制限はなく、島のスターは変わりません。";
    $("#bossMenu p:last-of-type").textContent="正確さと速さで最大10,000点。中断するか、ヘルプや別の画面を開くと参考点になります。";
    const pending = attempts().get(bossKey);
    const resume = $("#bossContinue");
    resume.hidden = !pending;
    resume.replaceChildren();
    if (pending) resume.append("つづきから　",...levelParts(modes[pending.hint].title),"　"+pending.count+" / "+total+(pending.reason ? "　参考点" : ""));
    const labels = {always:"常に指ガイド",delay:"2秒後かミスでヒント",none:"ヒントなし"};
    if (key==="words" || key==="story") labels.always="必要なときにヒント";
    $("#bossModes").replaceChildren(...Object.entries(modes).slice(0,training?1:3).map(([mode,m])=>{
      const button = document.createElement("button");
      button.dataset.mode = mode;
      button.innerHTML = "<strong>"+m.title+"</strong><span>"+labels[mode]+"</span><small>"+record(mode)+"</small>";
      if (!training) button.querySelector("strong").replaceChildren(...levelParts(m.title));
      else button.innerHTML="<strong>最初から</strong><span>ヒントは変更可能</span><small>"+record(mode)+"</small>";
      button.onclick = () => confirmRestart(key,mode,menu,()=>enter(mode,false));
      return button;
    }));
    replay.refresh(menu);
    menu.showModal();
    (pending ? resume : $("#bossModes button")).focus();
  }
  function enter(mode,resume) {
    if (!menu.open || !bossReady(bossKey) || document.hidden) return;
    menu.close();
    if (!resume && bossKey!=="training") return startWithCountdown(mode,true);
    startStage(bossKey==="training",mode,resume,true);
  }
  for (const [key,gate] of Object.entries(gates)) gate.onclick = () => showMenu(key);
  function backToList() {
    menu.close();
    if (origin) openArena(bossKey);
  }
  menu.oncancel = e=>{e.preventDefault();backToList();};
  menu.querySelector(".close").onclick=backToList;
  $("#bossFromResult").onclick = () => {
    const key=$("#bossFromResult").dataset.encounter;
    if (!finish.open || !cutin.hidden || !bossReady(key)) return;
    returnToMap();
    showMenu(key);
  };
  $("#bossContinue").onclick = () => {
    const pending = attempts().get(bossKey);
    if (pending) enter(pending.hint,true);
  };


  function pause(reason) {
    if (!round?.boss || round.finished || intermission.open) return;
    // 出題前は戦闘も録画も始まっていない。中断扱いにせず、以前の続きも保つ。
    if (round.pendingStart) {
      clearStartCue();
      if (!document.hidden && !guide.open) leave();
      return;
    }
    round.reason ||= reason;
    const running = round.since != null;
    pauseClock();
    if (!running) emitCue("pause");
    if (running) recordBeat(breakMark);
    $("#target").replaceChildren();
    if (round.romaji) $("#romajiReading").hidden = $("#recallHint").hidden = true;
    $("#message").textContent = $("#finger").textContent = "";
    $("#repeatCue").hidden = true;
    for (const cap of keys.values()) cap.classList.remove("active","base");
    document.body.classList.remove("dragon","whale","manta","crown","lion");
    $("#flight").classList.remove("hit");
    renderMotion("A");
    skyShow.stop();
    setSky(0,false);
    if (round.playback || guide.open) return;
    $("#breakTitle").textContent = "一時停止";
    $("#breakInfo").textContent = round.count+" / "+round.sequence.length+"打　タイムの計測を止めています。"+
      round.reason+"ため、今回は参考点です。";
    intermission.showModal();
    $("#bossResume").focus();
  }
  function resume() {
    if (!round?.boss || round.finished || document.hidden || guide.open || round.since != null) return;
    if (round.pendingStart) return countIn();
    intermission.close();
    updateMeter(true);
    drawTarget();
    resumeClock();
  }
  function leave() {
    intermission.close();
    result.close();
    showMap(selected);
    if(origin) {
      $("#map").scrollTop=origin.top;
      anchorAscent();
      $("#lab").focus({preventScroll:true});
      return;
    }
    const gate=gates[bossKey];
    if (!gate || gate.hidden) { $("#lab").focus({preventScroll:true}); return; }
    gate.focus({preventScroll:true});
    gate.scrollIntoView({block:"nearest"});
    anchorAscent();
  }
  $("#bossLeave").onclick = leave;
  $("#bossResume").onclick = resume;
  intermission.oncancel = e => { e.preventDefault(); leave(); };
  $("#bossReturn").onclick = leave;
  result.oncancel = e => { e.preventDefault(); leave(); };
  $("#bossAgain").onclick = () => { leave(); showMenu(bossKey,origin); };

  function complete() {
    attempts().delete(bossKey);
    const {time,mistakes,hint,reason,bestCombo} = round;
    const {total,slot}=battles[bossKey];
    const training=bossKey==="training";
    const points = bossScore(mistakes,time,total);
    const previous = best(hint);
    const improved = !reason && (previous == null || previous < points);
    // リプレイも同じプレイヤーに含め、リセット・別タブの競合判定を共有する。
    const player=profiles[current];
    const recording=readBattleReplay({v:4,outfit:dopa.outfit(player),dayStage:round.dayStage ?? 0,
      mode:hint,stars:round.stars,levels:round.levels,
      questions:round.sequence.join(""),events:round.log,...(round.spell ? {typed:round.spell.typed} : {})},starCount(),bossKey);
    const amount=dopa.reward(round);
    const updated=profiles.slice();
    const bossBest=improved ? {...player.bossBest,[bossKey]:{...player.bossBest?.[bossKey],[training?"always":hint]:points}} : player.bossBest;
    // 録画を外して再試行するときも、同じ完走で日数を再計算しない。
    const days=window.practiceDays?.award(player,round) ?? player.days;
    // 参考点だけでも完走は残す。録画が残せない場合も得点と同じ保存単位で扱う。
    const firstClear=gates[bossKey] && !bossBest?.[bossKey] && !player.bossClears?.includes(bossKey);
    const saveResult=improved || firstClear || amount || days!==player.days;
    let failure="", warning=recording ? "" : "今回のリプレイは記録できませんでした。";
    function commit(data) {
      updated[current]={...player,bossBest,days,[slot]:data};
      if (firstClear) updated[current].bossClears=[...player.bossClears || [],bossKey];
      if (amount) updated[current].dopa=dopa.credit(player,amount);
      if (!writeProfiles(updated)) { failure=conflictNotice; return; }
      Object.assign(player,updated[current]);
    }
    try {
      if (recording || saveResult) commit(recording || player[slot]);
    } catch {
      // 容量不足でも、新しい自己ベストだけなら残せることがある。
      warning="今回のリプレイを保存できませんでした。";
      if (saveResult) {
        try { commit(player[slot]); }
        catch { failure="保存できませんでした。前の記録はそのままです。"; }
      }
    }
    round.log=null;
    if (warning && player[slot]) warning+=" 前回分を再生できます。";
    replay.refresh(result,failure || warning);
    const accuracy = total/(total+mistakes);
    const seconds = time/1000;
    const bonus = Math.min(1,total/2/seconds);
    $("#bossScore").textContent = number(points)+" 点";
    $("#bossBest").replaceChildren(...levelParts(training?"指ガイド練習":modes[hint].title),"　"+record(hint)+
      (improved && !failure ? (previous == null ? "　初記録！" : "　自己ベスト更新！") : ""));
    if (amount && !failure) $("#bossBest").append("　+"+amount+" ドパ");
    const stats = [["正確さ",(accuracy*100).toFixed(1)+"%"],["ミス",mistakes+" 回"],
      ["タイム",seconds.toFixed(1)+" 秒"],["最高コンボ",bestCombo]];
    $("#bossStats").innerHTML = stats.map(([label,value])=>"<span>"+label+"<b>"+value+"</b></span>").join("");
    const note = $("#bossReason");
    result.classList.toggle("reference",!!reason);
    note.hidden = !reason && !failure;
    note.textContent = failure || (reason ? "参考点　"+reason+"ため、自己ベストには反映されません。" : "");
    const gain = mistakes ? bossScore(mistakes-1,time,total)-points : 0;
    const tip = gain ? "同じ速さでミスを1回減らすと ＋"+gain+"点！" :
      mistakes ? "次の目標はミスを1回減らすことです。" : bonus<1 ? "ミスなし！ 正確さは満点です。" : "速さも正確さも満点！";
    $("#bossTip").replaceChildren(tip,document.createElement("br"),
      "目標タイム　"+total/2+"秒以内で速さの評価が満点になります。");
    emitCue("finish");
    document.body.classList.remove("bossBattle");
    function showResult() {
      kiibo.celebrate($("#bossResult .eyebrow"),starCount());
      result.showModal();
      $("#bossReturn").focus();
    }
    if (training) showResult();
    else playIslandFinish(showResult);
  }
  return {useRecording(key){if(receivingReplay) selectBattle(key);},get key(){return bossKey;},get origin(){return origin;},placeGate,showMenu,pause,resume,complete};
}
