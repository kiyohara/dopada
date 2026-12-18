"use strict";

// 1戦の出題と実働ミリ秒のみ。正解は0、誤打は鍵盤の番号（1は位置不明）。
// 時刻は戦闘内の相対値。休憩やマップで過ごした時間、キーイベントそのものは残さない。
const replayCaps = ["", "", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-^¥@[;:],./\\","Space"];
const restMark = -1, breakMark = -2;
const replayLimit = 4096;
function recordBeat(code,now) {
  if (!round.boss || round.playback || !round.log) return;
  const ms = Math.round(round.time+(round.since==null ? 0 : now-round.since));
  if (round.log.length >= replayLimit) round.log = null;
  else round.log.push([ms,code]);
}

function readBattleReplay(data,total) {
  if (!data || data.v!==1 || !["always","delay","none"].includes(data.mode) ||
      !Number.isInteger(data.stars) || data.stars<10 || data.stars>total ||
      typeof data.questions!=="string" || data.questions.length!==bossLength ||
      !Array.isArray(data.events) || data.events.length<bossLength || data.events.length>replayLimit) return;
  const {mode,stars,questions,events} = data;
  // 各幕の出題数、左右順、キーの範囲も照合してから描画に渡す。
  const middle="ASDFGHJKL;", upper="QWERTYUIOP";
  for (let act=0; act<5; act++) {
    const part=questions.slice(act*actLength,(act+1)*actLength);
    const keys=act===0 ? middle : act===1 ? upper : middle+upper;
    for (const key of keys) if (part.split(key).length-1!==actLength/keys.length) return;
    if (act===2 || act===3) {
      for (let i=0;i<actLength;i++) {
        if ("ASDFGQWERT".includes(part[i]) !== (Math.floor(i/(act-1))%2===0)) return;
      }
    }
  }
  let count=0, last=0, previous;
  for (const event of events) {
    if (!Array.isArray(event) || event.length!==2 || count===bossLength) return;
    const [ms,code]=event;
    if (!Number.isSafeInteger(ms) || ms<last || ms>86400000 ||
        !Number.isInteger(code) || code<breakMark || code>=replayCaps.length) return;
    if (code===restMark && (previous!==0 || count%actLength || ms!==last)) return;
    if (code>1 && replayCaps[code]===questions[count]) return;
    if (code===0) count++;
    last=ms;
    previous=code;
  }
  if (count===bossLength) return {v:1,mode,stars,questions,events};
}

function createBattleReplay() {
  const bar=$("#replayBar"), status=$("#replayStatus"), confirm=$("#eraseReplay");
  const menu=$("#bossMenu"), result=$("#bossResult");
  let session, deleting;
  function clear() {
    for (const box of $$(".replayActions")) {
      box.querySelector("small").textContent="";
      for (const button of box.querySelectorAll("button")) button.hidden=true;
    }
  }
  function refresh(dialog,notice="") {
    const box=dialog.querySelector(".replayActions");
    const stale=saveConflict || !sameSave(readRaw(saveKey),lastSave);
    const data=!stale && profiles[current].bossReplay;
    if (stale) notice=conflictNotice;
    box.querySelector(".watchReplay").hidden=box.querySelector(".eraseReplay").hidden=!data;
    box.querySelector("small").textContent=notice || (data ?
      modes[data.mode].title+"　"+(data.events.at(-1)[0]/1000).toFixed(1)+"秒　端末内の直近1戦" :
      dialog===menu ? "完走すると、この端末に直近1戦のリプレイを保存します。" : "リプレイはありません。");
  }
  function fresh(dialog) {
    if (!saveConflict && sameSave(readRaw(saveKey),lastSave)) return true;
    refresh(dialog,conflictNotice);
    return false;
  }
  for (const dialog of [menu,result]) {
    const box=$("#replayActions").content.firstElementChild.cloneNode(true);
    dialog.append(box);
    const play=box.querySelector(".watchReplay");
    play.onclick=()=>{
      if (!dialog.open || session || document.hidden || !fresh(dialog)) return;
      const data=readBattleReplay(profiles[current].bossReplay,starCount());
      if (!data) return;
      session={dialog,play,previous:round,data,index:0};
      dialog.close();
      bar.hidden=false;
      status.textContent="再生中";
      $("#replayTime").textContent="0.0 秒";
      document.body.classList.add("replaying");
      $("#stopReplay").focus({preventScroll:true});
      startStage(false,data.mode,false,true,data);
      session.zero=round.since;
      schedule();
    };
    box.querySelector(".eraseReplay").onclick=event=>{
      if (!dialog.open || !profiles[current].bossReplay || !fresh(dialog)) return;
      deleting={dialog,player:profiles[current]};
      $("#eraseNotice").textContent="このプレイヤーの直近1戦だけを消します。元には戻せません。自己ベストと★は残ります。";
      guardRepeat(event,$("#eraseConfirm"));
      confirm.showModal();
      $("#eraseCancel").focus();
    };
  }
  $("#eraseCancel").onclick=()=>confirm.close();
  confirm.onclose=()=>{ if (!confirm.open) deleting=null; };
  $("#eraseConfirm").onclick=()=>{
    if (!confirm.open || !deleting?.dialog.open || profiles[current]!==deleting.player) return;
    const {player,dialog}=deleting;
    const next=profiles.slice();
    next[current]={...player};
    delete next[current].bossReplay;
    try {
      if (!writeProfiles(next)) {
        $("#eraseNotice").textContent=conflictNotice;
        $("#eraseCancel").focus();
        return;
      }
    } catch {
      $("#eraseNotice").textContent="削除できませんでした。リプレイは残っています。";
      $("#eraseCancel").focus();
      return;
    }
    delete player.bossReplay;
    clear();
    confirm.close();
    refresh(dialog,"リプレイを削除しました。");
    dialog.querySelector(dialog===menu ? "#bossModes button" : "#bossReturn").focus();
  };

  // 前のイベントからの待ち時間を足し続けず、戦闘開始からの時刻に合わせる。
  // 描画が遅れたフレームでも順序を保ち、停止操作を受け付ける。
  function schedule() {
    const s=session, [ms]=s.data.events[s.index];
    s.timer=setTimeout(()=>{
      if (session!==s) return;
      if (document.hidden) return stop();
      const now=performance.now();
      if (now<s.zero+ms) return schedule();
      const [,code]=s.data.events[s.index++];
      $("#replayTime").textContent=(ms/1000).toFixed(1)+" 秒";
      round.playback.index=s.index;
      if (code<0) {
        status.textContent=code===restMark ? "幕間の休憩" : "中断";
        if (code===breakMark) battle.pause("中断");
        s.timer=setTimeout(()=>{
          if (s!==session) return;
          if (document.hidden) return stop();
          status.textContent="再生中";
          round.time=ms;
          battle.resume();
          s.zero=round.since-ms;
          schedule();
        },1100);
        return;
      }
      round.rest=s.data.events[s.index]?.[1]===restMark;
      const key=code===0 ? round.sequence[round.count] : replayCaps[code];
      answer(key,{key:key==="Space" ? " " : key},s.zero+ms);
      if (round.finished) {
        status.textContent="再生完了";
        s.timer=setTimeout(stop,850);
      } else schedule();
    },Math.max(0,s.zero+ms-performance.now()));
  }
  function stop() {
    if (!session) return;
    const {dialog,previous,play,timer}=session;
    session=null;
    clearTimeout(timer);
    bar.hidden=true;
    document.body.classList.remove("replaying","bossBattle","dragon","whale","manta","crown");
    $("#bossHud").hidden=$("#repeatCue").hidden=true;
    $("#flight").classList.remove("hit");
    skyShow.stop();
    setSky(0,false);
    renderMotion("A");
    pauseClock("stop");
    for (const cap of keys.values()) cap.classList.remove("active","base");
    $("#strikes").replaceChildren();
    $("#particles").replaceChildren();
    round=previous;
    if (dialog===menu) {
      showMap(selected);
      battle.showMenu();
    } else {
      drawDrive(round);
      drawTarget();
      $("#message").textContent=$("#finger").textContent="";
      // スコアと祝奏は再確定せず、元の結果に星座だけを戻す。
      window.bossArt?.("finish",{count:bossLength});
      result.showModal();
    }
    refresh(dialog);
    (play.hidden ? dialog.querySelector(dialog===menu ? "#bossModes button" : "#bossReturn") : play).focus({preventScroll:true});
  }
  $("#stopReplay").onclick=stop;
  window.addEventListener("pagehide",stop);
  window.addEventListener("storage",event=>{
    if (event.key && event.key!==saveKey) return;
    if (sameSave(readRaw(saveKey),lastSave)) return;
    stop();
    for (const dialog of [menu,result]) if (dialog.open) refresh(dialog);
  });
  return {clear,refresh,stop};
}
