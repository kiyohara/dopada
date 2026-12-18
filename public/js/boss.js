"use strict";

// 同じ相手でも構成を変えた版とは自己ベストを分ける。
const bossKey = "eclipse1";
const bossLength = 200;
const deckSize = 40; // 旧記録と同じ出題配分。演出や進行は200打の通算。
// 200打の配置を基準に、短い戦いでも同じ順で昇格し終盤は頂点を保つ。
function bossDrive(total) {
  const steps=[0,8,16,24,32,40,48,56,64,72,80,88,96,104,110,116,122,128,136,144];
  return drivePlan(steps.map(n=>Math.round(n*total/200)),[1,4,9,14,20],[14,16,18,19,20]);
}
const bossDriveSteps = bossDrive(bossLength).filter((step,i,plan)=>!i || step.power!==plan[i-1].power).map(step=>step.at);
// 解放済みの仲間だけでつなぐ。交代がなければ進入方向や軌道も変えない。
function bossCompanion(count,stars) {
  const manta = stars >= itemSteps.manta[0], whale = stars >= itemSteps.whale[0];
  if (manta && ((count>=7 && count<28) || (count>=87 && count<115))) return "manta";
  if (whale && ((count>=56 && count<115) || (count>=142 && count<171))) return "whale";
  if (count<12 || stars<itemSteps.dragon[0]) return "";
  return stars>=itemSteps.dragon[1] ? "crown" : "dragon";
}
function bossQuestions() {
  const home = "ASDFGHJKL;", upper = "QWERTYUIOP";
  function shuffle(keys) {
    const deck = [...keys];
    for (let i=deck.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [deck[i],deck[j]] = [deck[j],deck[i]];
    }
    return deck;
  }
  function hands(stride) {
    const left = shuffle("ASDFGQWERT".repeat(2)), right = shuffle("HJKL;YUIOP".repeat(2));
    return Array.from({length:deckSize},(_,i) => (Math.floor(i/stride)%2 ? right : left).pop());
  }
  return [...shuffle(home.repeat(4)),...shuffle(upper.repeat(4)),...hands(1),...hands(2),
    ...shuffle((home+upper).repeat(2))];
}
function bossScore(mistakes,ms) {
  const accuracy = bossLength/(bossLength+mistakes);
  const speed = Math.min(1,500*bossLength/ms);
  return Math.round(10000*accuracy**2*(.7+.3*speed));
}
function bossRecords(data) {
  const entries = {};
  for (const mode of ["always","delay","none"]) {
    const value = data?.[bossKey]?.[mode];
    if (Number.isInteger(value) && value >= 0 && value <= 10000) entries[mode] = value;
  }
  return Object.keys(entries).length ? {[bossKey]:entries} : undefined;
}
function bossReady() {
  return worlds.slice(0,2).every((w,n) => w.stages.every((_,i) => records[id(i,n)]));
}

function createBossBattle() {
  const gate = $("#bossGate"), menu = $("#bossMenu");
  const intermission = $("#bossBreak"), result = $("#bossResult");
  const number = n => n.toLocaleString("ja-JP");
  const best = mode => profiles[current].bossBest?.[bossKey]?.[mode];
  const record = mode => best(mode) == null ? "未記録" : "最高 "+number(best(mode))+" 点";

  function placeGate() {
    replay.clear();
    gate.hidden = !bossReady();
    // プレイヤー切替・リセット後に前の人の点数や「つづき」を残さない。
    $("#bossModes").replaceChildren();
    $("#bossContinue").hidden = true;
    for (const node of $$("#bossContinue,#bossScore,#bossBest,#bossStats,#bossTip,#bossReason,#breakInfo")) {
      node.replaceChildren();
    }
    result.classList.remove("reference");
    if (gate.hidden) return;
    gate.style.top = $('.island[data-stage="1-4"]').style.top;
    gate.querySelector("small").textContent = attempts().has(bossKey) ? "つづきあり" : "ボス戦";
  }
  function showMenu() {
    if (!bossReady() || menu.open || round || !$("#skipTrip").hidden) return;
    const pending = attempts().get(bossKey);
    const resume = $("#bossContinue");
    resume.hidden = !pending;
    resume.textContent = pending ? "つづきから　"+modes[pending.hint].title+"　"+pending.count+" / 200"+(pending.reason ? "　参考点" : "") : "";
    const labels = {always:"いつも指ガイド",delay:"2秒後かミスでヒント",none:"ヒントなし"};
    $("#bossModes").replaceChildren(...Object.entries(modes).map(([mode,m])=>{
      const button = document.createElement("button");
      button.dataset.mode = mode;
      button.innerHTML = "<strong>"+m.title+"</strong><span>"+labels[mode]+"</span><small>"+record(mode)+"</small>";
      button.onclick = () => enter(mode,false);
      return button;
    }));
    replay.refresh(menu);
    menu.showModal();
    (pending ? resume : $("#bossModes button")).focus();
  }
  function enter(mode,resume) {
    if (!menu.open || !bossReady() || document.hidden) return;
    menu.close();
    startStage(false,mode,resume,true);
  }
  gate.onclick = showMenu;
  $("#bossFromResult").onclick = () => {
    if (!finish.open || !cutin.hidden || !bossReady()) return;
    returnToMap();
    showMenu();
  };
  $("#bossContinue").onclick = () => {
    const pending = attempts().get(bossKey);
    if (pending) enter(pending.hint,true);
  };

  function progress() {
    $("#bossHP").textContent = bossLength-round.count;
    $("#bossHud").style.setProperty("--hp",(bossLength-round.count)*100/bossLength+"%");
  }

  function pause(reason) {
    if (!round?.boss || round.finished || intermission.open) return;
    round.reason ||= reason;
    const running = round.since != null;
    pauseClock();
    if (!running) emitCue("pause");
    if (running) recordBeat(breakMark);
    $("#target").replaceChildren();
    $("#message").textContent = $("#finger").textContent = "";
    $("#repeatCue").hidden = true;
    for (const cap of keys.values()) cap.classList.remove("active","base");
    document.body.classList.remove("dragon","whale","manta","crown");
    $("#flight").classList.remove("hit");
    renderMotion("A");
    skyShow.stop();
    setSky(0,false);
    if (round.playback || guide.open) return;
    $("#breakTitle").textContent = "一時停止";
    $("#breakInfo").textContent = round.count+" / 200　計時を止めています。"+
      round.reason+"ため、今回は参考点です。";
    intermission.showModal();
    $("#bossResume").focus();
  }
  function resume() {
    if (!round?.boss || round.finished || document.hidden || guide.open || round.since != null) return;
    intermission.close();
    updateMeter(true);
    drawTarget();
    resumeClock();
  }
  function leave() {
    intermission.close();
    result.close();
    showMap(selected);
    gate.focus({preventScroll:true});
    gate.scrollIntoView({block:"nearest"});
  }
  $("#bossLeave").onclick = leave;
  $("#bossResume").onclick = resume;
  intermission.oncancel = e => { e.preventDefault(); leave(); };
  $("#bossReturn").onclick = leave;
  result.oncancel = e => { e.preventDefault(); leave(); };
  $("#bossAgain").onclick = () => { leave(); showMenu(); };

  function complete() {
    attempts().delete(bossKey);
    const {time,mistakes,hint,reason,bestCombo} = round;
    const points = bossScore(mistakes,time);
    const previous = best(hint);
    const improved = !reason && (previous == null || previous < points);
    // リプレイも同じプレイヤーに含め、リセット・別タブの競合判定を共有する。
    const player=profiles[current];
    const recording=readBattleReplay({v:1,mode:hint,stars:round.stars,
      questions:round.sequence.join(""),events:round.log},starCount());
    const updated=profiles.slice();
    const bossBest=improved ? {[bossKey]:{...player.bossBest?.[bossKey],[hint]:points}} : player.bossBest;
    let failure="", warning=recording ? "" : "今回のリプレイは記録できませんでした。";
    function commit(data) {
      updated[current]={...player,bossBest,bossReplay:data};
      if (!writeProfiles(updated)) { failure=conflictNotice; return; }
      Object.assign(player,updated[current]);
    }
    try {
      if (recording || improved) commit(recording || player.bossReplay);
    } catch {
      // 容量不足でも、新しい自己ベストだけなら残せることがある。
      warning="今回のリプレイを保存できませんでした。";
      if (improved) {
        try { commit(player.bossReplay); }
        catch { failure="保存できませんでした。前の記録はそのままです。"; }
      }
    }
    round.log=null;
    if (warning && player.bossReplay) warning+=" 前回分を再生できます。";
    replay.refresh(result,failure || warning);
    const accuracy = bossLength/(bossLength+mistakes);
    const seconds = time/1000;
    const bonus = Math.min(1,100/seconds);
    $("#bossScore").textContent = number(points)+" 点";
    $("#bossBest").textContent = modes[hint].title+"　"+record(hint)+
      (improved && !failure ? (previous == null ? "　初記録！" : "　自己ベスト更新！") : "");
    const stats = [["正確さ",(accuracy*100).toFixed(1)+"%"],["ミス",mistakes+" 回"],
      ["タイム",seconds.toFixed(1)+" 秒"],["最高コンボ",bestCombo]];
    $("#bossStats").innerHTML = stats.map(([label,value])=>"<span>"+label+"<b>"+value+"</b></span>").join("");
    const note = $("#bossReason");
    result.classList.toggle("reference",!!reason);
    note.hidden = !reason && !failure;
    note.textContent = failure || (reason ? "参考点　"+reason+"ため、自己ベストには残りません。" : "");
    const gain = mistakes ? bossScore(mistakes-1,time)-points : 0;
    const tip = gain ? "同じ速さでミスを1回減らすと ＋"+gain+"点！" :
      mistakes ? "次はミスを減らそう。" : bonus<1 ? "ミスなし！ 次は少しだけ速く。" : "速さも正確さも満点！";
    $("#bossTip").replaceChildren(tip,document.createElement("br"),
      "（基本7,000＋速さ "+number(Math.round(3000*bonus))+"）× 正確さ × 正確さ。100秒以内で速さ満点。");
    emitCue("finish");
    document.body.classList.remove("bossBattle");
    $("#bossHud").hidden = true;
    result.showModal();
    $("#bossReturn").focus();
  }
  return {placeGate,showMenu,progress,pause,resume,complete};
}
