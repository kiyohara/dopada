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

function battleReplays(profile,stars) {
  const valid={};
  for(const [key,{slot}] of Object.entries(battles)) {
    const data=readBattleReplay(profile?.[slot],stars,key);
    if(data) valid[slot]=data;
  }
  return valid;
}
function readBattleReplay(data,total,key="eclipse1") {
  const {min,total:length}=battles[key];
  if (!data || ![1,2,3,4].includes(data.v) || !["always","delay","none"].includes(data.mode) ||
      !Number.isInteger(data.stars) || data.stars<min || data.stars>Math.min(total,data.v<3?120:138) ||
      typeof data.questions!=="string" || data.questions.length!==length ||
      !Array.isArray(data.events) || data.events.length>replayLimit) return;
  if(data.v===4 ? replayLink.outfitCode(data)<0 : data.outfit!==undefined || data.dayStage!==undefined) return;
  const {mode,stars,questions,events,typed} = data;
  const plan=data.v>=2 ? growthPlan.code(stars,data.levels) : -1;
  if (data.v===1 ? data.levels!==undefined : data.v===2 ? plan<0 : plan!==0) return;
  const actual=typed===undefined ? questions : typed;
  if(typeof actual!=="string" || events.length<actual.length) return;
  let spell;
  if(typed!==undefined && key!=="words" && key!=="story") return;
  if(key==="signal") {
    if(data.v<3 || questions!==signalSequence) return;
  } else if(key==="training") {
    if(questions!==trainingKeys()) return;
  } else if(key==="orrery") {
    if(questions!==orrery.sequence) return;
  } else if(key==="keys") {
    for (const letter of keyDeck) {
      const n=questions.split(letter).length-1;
      if(n<7 || n>8) return;
    }
    if(/[^A-Z;]/.test(questions)) return;
  } else if(key==="story" || key==="words") {
    const lesson=key==="story" ? story.battle(questions) : romaji.wordBattle(questions);
    if(!lesson) return;
    if(typed!==undefined) spell=spelling.create(lesson.readings,lesson.steps);

  } else if(!validLegacyDeck(questions)) return;
  let count=0, last=0, previous;
  for (const event of events) {
    if (!Array.isArray(event) || event.length!==2 || count===actual.length) return;
    const [ms,code]=event;
    if (!Number.isSafeInteger(ms) || ms<last || ms>86400000 ||
        !Number.isInteger(code) || code<breakMark || code>=replayCaps.length) return;
    if (code===restMark && (key!=="eclipse1" || previous!==0 || count%deckSize || ms!==last)) return;
    if (code>1 && key!=="signal" && (spell ? spell.view().choices.includes(replayCaps[code]) : replayCaps[code]===questions[count])) return;
    if (code===0) {
      if(spell && !spell.hit(actual[count])) return;
      count++;
    }
    last=ms;
    previous=code;
  }
  if (count===actual.length && (!spell || (spell.view().done && spell.typed===typed)))
    return {v:data.v,mode,stars,questions,events,
      ...(data.v===4 ? {outfit:{...data.outfit},dayStage:data.dayStage} : {}),
      ...(data.v>=2 ? {levels:growthPlan.decode(stars,plan)} : {}),...(spell ? {typed} : {})};
}

function validLegacyDeck(questions) {
  // 出題グループ別の文字数、左右順、キーの範囲も照合してから描画に渡す。
  const middle="ASDFGHJKL;", upper="QWERTYUIOP";
  for (let act=0; act<5; act++) {
    const part=questions.slice(act*deckSize,(act+1)*deckSize);
    const keys=act===0 ? middle : act===1 ? upper : middle+upper;
    for (const key of keys) if (part.split(key).length-1!==deckSize/keys.length) return;
    if (act===2 || act===3) {
      for (let i=0;i<deckSize;i++) {
        if ("ASDFGQWERT".includes(part[i]) !== (Math.floor(i/(act-1))%2===0)) return;
      }
    }
  }
  return true;
}

function createBattleReplay() {
  const slot=()=>battles[battle.key].slot;
  const bar=$("#replayBar"), status=$("#replayStatus"), confirm=$("#eraseReplay");
  const menu=$("#bossMenu"), result=$("#bossResult");
  let session, deleting;
  const share=$("#replayShare"), field=$("#linkText"), copy=$("#copyLink"), make=$("#makeLink");
  const notice=$("#linkStatus"), viewer=$("#replayViewer"), viewPlay=$("#viewerPlay");
  const actions=$("#linkActions"), send=$("#shareLink"), showQR=$("#showLinkQR"), qr=$("#linkQR");
  const scope=share.querySelector(".replayLook"), call=$("#replayCall");
  const sky=$("#callSky"), emblem=$("#callEmblem");
  for(const [select,words] of [[call,replayLink.calls],[sky,replayLink.skies],[emblem,replayLink.emblems]]) {
    words.forEach((name,i)=>select.add(new Option(name,String(i))));
  }
  call.add(new Option("言葉を組み合わせる","pair"));
  function callNumber() {
    return call.value==="pair" ? replayLink.callCode(sky.selectedIndex,emblem.selectedIndex) : call.selectedIndex;
  }
  // プレイヤーごとに、最後にリンクにした候補番号だけを復元する。
  function restoreCall(code=0) {
    const pair=replayLink.callParts(code);
    call.value=pair ? "pair" : String(code);
    sky.selectedIndex=pair ? pair[0] : 0;
    emblem.selectedIndex=pair ? pair[1] : 0;
    resetLink();
  }
  function rememberCall(code) {
    const player=profiles[current];
    if ((player.replayCall ?? 0)===code) return true;
    const next=profiles.slice();
    next[current]={...player,replayCall:code || undefined};
    if (!writeProfiles(next,"call")) return false;
    player.replayCall=next[current].replayCall;
    return true;
  }
  // 選び直しただけでは保存せず、直前のリンクとQRを破棄する。
  for(const select of [call,sky,emblem]) select.onchange=()=>resetLink();
  $("#shuffleCall").onclick=()=>{
    const pick=select=>Math.floor(Math.random()*select.length);
    const a=pick(sky),b=pick(emblem);
    const same=callNumber()===replayLink.callCode(a,b);
    call.value="pair";
    sky.selectedIndex=a;
    emblem.selectedIndex=same ? (b+1)%emblem.length : b;
    resetLink();
  };
  $("#clearCall").onclick=()=>{
    restoreCall();
    call.focus();
  };
  function appearance(data) {
    if(!data.outfit) return ["装備の記録がないため、標準の見た目とメカニカル音で再生します。"];
    const frame=data.dayStage ? data.dayStage+"段階" : "なし";
    return [...dopa.describe(data.outfit),"外周 "+frame];
  }
  function replayMode(data) {
    return battle.key==="training" ? "指ガイド練習" : levelName(Object.keys(modes).indexOf(data.mode)+1);
  }
  function introduction(data,run) {
    const hits=(data.typed ?? data.questions).length;
    return ["　",replayMode(data),"　正解 "+hits+"打　ミス "+run.mistakes+
      "回　最高コンボ "+run.bestCombo+"\n"+appearance(data).join("　")];
  }
  let operation=0,sharing=0;
  function clearQR() {
    qr.hidden=true;
    qr.width=qr.height=0;
    showQR.setAttribute("aria-expanded","false");
    showQR.textContent="再生用QR";
  }
  function resetLink() {
    $("#callPair").hidden=call.value!=="pair";
    $("#callResult").hidden=call.selectedIndex===0;
    $("#callPreview").value=replayLink.callName(callNumber());
    sharing=0;
    operation++;
    actions.hidden=send.hidden=true;
    send.disabled=false;
    clearQR();
    field.value="";
    field.hidden=copy.hidden=true;
    make.hidden=false;
    notice.textContent="";
  }
  $("#closeLink").onclick=()=>share.close();
  share.onkeydown=event=>{
    if (event.key!=="Escape" || event.isComposing) return;
    // 閉じるのは手前の説明だけ。下の戦闘メニューや結果画面には伝えない。
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) share.close();
  };
  share.onclose=()=>{ if(!share.open) restoreCall(); };
  send.onclick=async()=>{
    if(!share.open || !field.value || send.hidden || send.disabled) return;
    const request=++operation;
    sharing=request;
    send.disabled=true;
    notice.textContent="共有先を選んでください。";
    let message;
    try {
      // ユーザー操作中にURLだけを渡す。共有先への到達は判定できない。
      await navigator.share({url:field.value});
      message="共有メニューを閉じました。";
    } catch(error) {
      message=error?.name==="AbortError" ? "共有を取り消しました。" :
        "共有メニューを開けません。リンクをコピーしてください。";
    } finally {
      if(sharing===request) send.disabled=false;
    }
    if(share.open && request===operation) notice.textContent=message;
  };
  showQR.onclick=()=>{
    if(!share.open || !field.value) return;
    operation++;
    if(!qr.hidden) {
      clearQR();
      notice.textContent="";
      return;
    }
    try {
      if(!replayQR.draw(qr,field.value)) {
        notice.textContent="リンクが長いため、QRコードを表示できません。リンク全体をコピーしてください。";
      } else {
        qr.hidden=false;
        showQR.textContent="QRを閉じる";
        showQR.setAttribute("aria-expanded","true");
        notice.textContent="別の端末のカメラで読み取ってください。";
        qr.scrollIntoView({block:"nearest"});
      }
    } catch {
      clearQR();
      notice.textContent="QRコードを表示できません。リンク全体をコピーしてください。";
    }
  };
  // LANのHTTPではClipboard APIが使えない。選択した全文をクリック中に同期コピーする。
  function copySelection(link) {
    let delivered=false;
    const put=event=>{
      if (!event.clipboardData) return;
      event.clipboardData.setData("text/plain",link);
      event.preventDefault();
      delivered=true;
    };
    field.addEventListener("copy",put);
    try { return document.execCommand("copy") && delivered; }
    catch { return false; }
    finally { field.removeEventListener("copy",put); }
  }
  copy.onclick=async()=>{
    if (!share.open || !field.value) return;
    const link=field.value;
    const request=++operation;
    const select=()=>{
      field.focus();
      field.select();
      field.setSelectionRange(0,link.length);
    };
    const current=()=>share.open && field.value===link && request===operation;
    notice.textContent="コピー中…";
    select();
    let ok=false;
    try {
      if (window.isSecureContext && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        ok=true;
      } else ok=copySelection(link);
    } catch {
      if (!current()) return;
      select();
      ok=copySelection(link);
    }
    if (!current()) return;
    if (!ok) select();
    notice.textContent=ok ? "リンクをコピーしました。" :
      "自動コピーできません。手動でコピーするには、選択中のリンクを長押しするか、⌘C または Ctrl+C を押してください。";
  };
  function receive() {
    bar.querySelector("img").hidden=false;
    const parsed=replayLink.decode(location.hash);
    // 受け取った文字列は画面にも、再読込用のURLにも残さない。
    history.replaceState(null,"",location.pathname+location.search);
    $("header").hidden=$("#world").hidden=$("#run").hidden=true;
    const data=parsed && readBattleReplay(parsed.data,maxStars,parsed.key);
    if (data) {
      battle.useRecording(parsed.key);
      $("#viewerTitle").textContent=parsed.call ? "リプレイ　"+replayLink.callName(parsed.call) : "匿名リプレイ";
      $("#viewerCallNote").hidden=!parsed.call;
      $("#viewerNotice").replaceChildren(battles[parsed.key].name+"　",replayMode(data),"\n再生しても記録やドパは変わりません。");
      const withSound=$("#viewerSound");
      for (const option of [withSound,viewPlay]) {
        option.hidden=false;
        option.onclick=()=>{
          if (!viewer.open || document.hidden || session) return;
          soundOnly(option===withSound ? "enable" : "disable",{active:false});
          begin(viewer,option,data);
        };
      }
    } else $("#viewerNotice").textContent="リンクが不完全か、対応していない形式です。リンク全体を確認してください。";
    $("#viewerBack").onclick=()=>location.reload();
    viewer.oncancel=event=>{event.preventDefault();location.reload();};
    viewer.showModal();
  }
  function clear() {
    for (const box of $$(".replayActions")) {
      box.querySelector("small").textContent="";
      for (const button of box.querySelectorAll("button")) button.hidden=true;
    }
  }
  function currentRecording() {
    const raw=readRaw(saveKey);
    return sameSave(raw,lastSave) || !!movedLocation(raw);
  }
  function refresh(dialog,notice="") {
    const box=dialog.querySelector(".replayActions");
    const stale=saveConflict || !currentRecording();
    const data=!stale && profiles[current][slot()];
    if (stale) notice=conflictNotice;
    box.querySelector(".shareReplay").hidden=box.querySelector(".watchReplay").hidden=box.querySelector(".eraseReplay").hidden=!data;
    const message=box.querySelector("small");
    if (Array.isArray(notice)) message.replaceChildren(...notice);
    else if (!notice && data) message.replaceChildren(replayMode(data),"　"+(data.events.at(-1)[0]/1000).toFixed(1)+"秒　端末内の直近1戦");
    else message.textContent=notice || (dialog===menu ? "種目ごとに、最後に完走した1戦のリプレイをこの端末に保存します。" : "リプレイはありません。");
  }
  function fresh(dialog) {
    if (!saveConflict && currentRecording()) return true;
    refresh(dialog,conflictNotice);
    return false;
  }
  for (const dialog of [menu,result]) {
    const box=$("#replayActions").content.firstElementChild.cloneNode(true);
    dialog.append(box);
    const play=box.querySelector(".watchReplay");
    box.querySelector(".shareReplay").onclick=()=>{
      if (!dialog.open || session || !fresh(dialog)) return;
      const owner=profiles[current];
      restoreCall(owner.replayCall);
      const saved=owner[slot()];
      if(!saved) return;
      scope.replaceChildren(...[replayMode(saved),starValue(saved.stars),...appearance(saved)].map(text=>{
        const item=document.createElement("span");
        item.append(text);
        return item;
      }));
      make.onclick=()=>{
        if (!share.open || !dialog.open || profiles[current]!==owner || !fresh(dialog)) {
          notice.textContent=conflictNotice;
          return;
        }
        const data=readBattleReplay(profiles[current][slot()],maxStars,battle.key);
        const code=callNumber();
        const link=data && replayLink.url(battle.key,data,code);
        if (!link) {
          notice.textContent=location.protocol==="file:" ? "配信版で開くとリンクを作成できます。" : "このリプレイの共有リンクは作成できません。";
          return;
        }
        let message="共有方法を選んでください。";
        try {
          if (!rememberCall(code)) {
            notice.textContent=conflictNotice;
            return;
          }
        } catch {
          message="リンクは作成しましたが、次回の呼び名を保存できませんでした。";
        }
        field.value=link;
        make.hidden=true;
        actions.hidden=field.hidden=copy.hidden=false;
        send.hidden=!window.isSecureContext || typeof navigator.share!=="function";
        notice.textContent=message;
        copy.focus();
      };
      share.showModal();
    };
    play.onclick=()=>{
      if (!dialog.open || session || document.hidden || !fresh(dialog)) return;
      const data=readBattleReplay(profiles[current][slot()],maxStars,battle.key);
      if (!data) return;
      begin(dialog,play,data);
    };
    box.querySelector(".eraseReplay").onclick=event=>{
      if (!dialog.open || !profiles[current][slot()] || !fresh(dialog)) return;
      deleting={dialog,player:profiles[current]};
      $("#eraseNotice").textContent="このプレイヤーの「"+battles[battle.key].name+"」のリプレイだけを削除します。削除は取り消せません。自己ベストとスターは残ります。";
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
    delete next[current][slot()];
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
    delete player[slot()];
    clear();
    confirm.close();
    refresh(dialog,"リプレイを削除しました。");
    dialog.querySelector(dialog===menu ? "#bossModes button" : "#bossReturn").focus();
  };

  // 前のイベントからの待ち時間を足し続けず、戦闘開始からの時刻に合わせる。
  // 描画が遅れたフレームでも順序を保ち、停止操作を受け付ける。
  function begin(dialog,play,data) {
    // 旧版の予約休憩は実働時間を含まない。再生用の列だけから外す。
    data={...data,events:data.events.filter(([,code])=>code!==restMark)};
    session={dialog,play,previous:round,data,index:0,restore:dopa.wearRecording(data.outfit)};
    dialog.close();
    bar.hidden=false;
    status.textContent="再生中";
    $("#replayTime").textContent="0.0 秒";
    document.body.classList.add("replaying");
    $("#stopReplay").focus({preventScroll:true});
    // 予告を録画の経過時間に含めず、START! を基準に全打鍵を予約する。
    startWithCountdown(data.mode,true,data,()=>{
      session.zero=round.since;
      schedule();
    });
  }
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
        status.textContent="中断";
        battle.pause("中断");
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
      const key=code===0 ? (s.data.typed?.[round.spell.typed.length] ?? round.sequence[round.count]) : replayCaps[code];
      // 記号の誤打は文字ではなく物理位置。再生中の配列で再解釈しない。
      const physical=code>1 ? [...jisCaps].find(([,cap])=>cap===key)?.[0] : undefined;
      answer(key,{code:physical,key:key==="Space" ? " " : key},s.zero+ms,round.signal && code>0);
      if (round.finished) {
        status.textContent="再生完了";
        s.dismiss=playIslandFinish(()=>{
          s.dismiss=null;
          if (session===s) stop();
        });
      } else schedule();
    },Math.max(0,s.zero+ms-performance.now()));
  }
  function stop() {
    if (!session) return;
    const {dialog,previous,play,timer,restore,data,dismiss}=session;
    const summary=round?.finished ? introduction(data,round) : "";
    session=null;
    clearTimeout(timer);
    // 完走中の非表示・別タブでの削除でも合図と自動送りを残さない。
    clearStartCue();
    round.pendingStart=null;
    dismiss?.();
    bar.hidden=true;
    document.body.classList.remove("replaying","bossBattle","dragon","whale","manta","crown","lion");
    $("#repeatCue").hidden=true;
    $("#flight").classList.remove("hit");
    skyShow.stop();
    setSky(0,false);
    renderMotion("A");
    pauseClock("stop");
    for (const cap of keys.values()) cap.classList.remove("active","base");
    $("#strikes").replaceChildren();
    $("#particles").replaceChildren();
    if (round.twin) shiftGuide.reset();
    if (round.romaji && dialog===menu) romaji.reset();
    restore();
    round=previous;
    if (dialog!==menu) window.practiceDays?.sync();
    if (dialog===viewer) {
      if(summary) {
        $("#viewerCallNote").hidden=true;
        $("#viewerNotice").replaceChildren(battles[battle.key].name+"　再生完了\n",starValue(data.stars),...summary,
          "\nこのリプレイは本人や成績を証明するものではありません。");
      }
      soundOnly("disable");
      $("#run").hidden=true;
      document.body.classList.remove("playing","hologram","romaji","recall","reading");
      viewer.showModal();
      play.focus();
      return;
    }
    if (dialog===menu) {
      showMap(selected);
      if (battle.origin) { $("#map").scrollTop=battle.origin.top; anchorAscent(); }
      battle.showMenu(battle.key,battle.origin);
    } else {
      drawDrive(round);
      drawTarget();
      $("#message").textContent=$("#finger").textContent="";
      // スコアと祝奏は再確定せず、元の結果に星座だけを戻す。
      if(round.orrery) window.eclipseArt?.("finish",{count:round.sequence.length,stars:round.stars,playback:true});
      else window.bossArt?.("finish",{count:round.sequence.length,signal:round.signal});
      result.showModal();
    }
    refresh(dialog,summary ? ["匿名　",starValue(data.stars),...summary] : "");
    (play.hidden ? dialog.querySelector(dialog===menu ? "#bossModes button" : "#bossReturn") : play).focus({preventScroll:true});
  }
  $("#stopReplay").onclick=stop;
  window.addEventListener("pagehide",stop);
  window.addEventListener("storage",event=>{
    if (receivingReplay || (event.key && event.key!==saveKey)) return;
    if (currentRecording()) return;
    share.close();
    stop();
    for (const dialog of [menu,result]) if (dialog.open) refresh(dialog);
  });
  return {clear,refresh,stop,receive};
}
