"use strict";

// 同じ相手でも構成を変えた版とは自己ベストを分ける。
const bossKey = "eclipse1";
const bossLength = 200;
const actLength = 40;
const bossActs = ["中段","上段","左右交互","左左右右","総仕上げ"];
// 幕末の休憩と昇格を重ねず、第4幕の後半から最終幕まで頂点を保つ。
const bossDriveSteps = [0,24,64,104,144];
const bossMirrorSteps = [bossDriveSteps[3],120,bossDriveSteps[4],152,160];
function bossBeat(count) {
  return count ? (count-1)%actLength+1 : 0;
}
// 各幕の仲間だけを交代させる。来ていない仲間の代わりに別の仲間を先出ししない。
function bossCompanion(beat,stars) {
  if (beat < 7) return "";
  if (beat < 12) return stars >= itemSteps.manta[0] ? "manta" : "";
  if (stars >= itemSteps.whale[0] && ((beat >= 17 && beat < 20) || (beat >= 27 && beat < 33))) return "whale";
  return itemLevel("crown",stars) ? "crown" : "dragon";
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
    return Array.from({length:actLength},(_,i) => (Math.floor(i/stride)%2 ? right : left).pop());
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
  const gate = $("#bossGate"), menu = $("#bossMenu"), rest = $("#bossRest");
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
    const n = round.count, act = Math.min(4,Math.floor(n/actLength));
    $("#bossAct").textContent = "第"+(act+1)+"幕　"+bossActs[act];
    $("#bossStep").textContent = (n-act*actLength)+" / 40";
    rest.hidden = !!round.playback || act===bossActs.length-1;
    rest.setAttribute("aria-pressed",String(!!round.rest));
    rest.textContent = round.rest ? "休憩を取消" : (act+1)*actLength+"打で休む";
  }
  rest.onclick = () => {
    if (!round?.boss || round.since == null || rest.hidden) return;
    round.rest = !round.rest;
    progress();
    rest.blur();
  };

  // 次の問題を表示する前に予約休憩を取った場合だけ、記録の対象に残す。
  function pause(reason) {
    if (!round?.boss || round.finished || intermission.open) return;
    if (reason) round.reason ||= reason;
    else round.rest = false;
    const running = round.since != null;
    pauseClock();
    if (!running) emitCue("pause");
    if (running || !reason) recordBeat(reason ? breakMark : restMark);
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
    $("#breakTitle").textContent = reason ? "一時停止" : "星座を "+round.count/actLength+" つ取り戻した！";
    $("#breakInfo").textContent = round.count+" / 200　計時を止めています。"+
      (round.reason ? round.reason+"ため、今回は参考点です。" : "再開しても自己ベストに挑戦できます。");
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
