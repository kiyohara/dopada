// 地図は選択した島と中断した練習を保持する。タイトルはその上で開閉する。
(() => {
  "use strict";
  // ダイアログの開閉・中断処理は共通の遊び方に任せ、内容だけ切り替える。
  const pages=[...document.querySelectorAll("#guideNav button")];
  const audioSwitch=$("#guideSound");
  function syncAudio() {
    const on=sound.getAttribute("aria-pressed")==="true";
    audioSwitch.setAttribute("aria-pressed",on);
    audioSwitch.textContent=on ? "音 ON" : "音 OFF";
  }
  audioSwitch.onclick=()=>{
    sound.click();
    syncAudio();
  };
  function showPage(selected) {
    for(const button of pages){
      document.getElementById(button.getAttribute("aria-controls")).hidden=button!==selected;
      button.setAttribute("aria-pressed",button===selected);
    }
    $("#guideDev").open=false;
    $("#guideBody").scrollTop=0;
    syncAudio();
  }
  for(const button of pages) button.onclick=()=>{
    showPage(button);
    $("#guideBody").focus({preventScroll:true});
  };
  $("#help").addEventListener("click",()=>showPage(pages[0]),true);
  if (receivingReplay) return;

  const panel=document.createElement("dialog");
  panel.id="opening";
  panel.setAttribute("aria-labelledby","openingLogo");
  panel.innerHTML=`
    <div class="launchScene">
      <div class="launchCrew" aria-hidden="true"></div>
      <span class="launchPilot" aria-hidden="true"></span>
      <h1 id="openingLogo"><img src="assets/opening/logo.svg" alt="DOPADA"></h1>
      <p class="launchTag">星をめぐるタッチタイピング</p>
      <div class="launchActions">
        <button id="openingStart" type="button" autofocus aria-describedby="openingHint">
          <kbd>Enter</kbd>地図へ<span aria-hidden="true">››</span>
        </button>
        <button id="openingPlayer" type="button" aria-haspopup="dialog">
          <b></b><small></small><span>プレイヤー管理</span>
        </button>
      </div>
      <div class="launchNav">
        <span class="launchVersion"></span>
        <button type="button" id="openingHelp" aria-haspopup="dialog">遊び方</button>
      </div>
      <p id="openingHint"></p>
    </div>`;
  const find=s=>panel.querySelector(s);
  const start=find("#openingStart"), change=find("#openingPlayer");
  const nav=find(".launchNav"), crew=find(".launchCrew"), pilot=find(".launchPilot");
  find(".launchVersion").textContent=$("#buildVersion").textContent;

  // ボタンを複製せず、閉じるときに元の位置へ返す。QRの入口はタイトルだけ。
  const mark=document.createComment("sound"), qrMark=document.createComment("qr");
  let lastLeave=-Infinity, cued=false;
  // 音の設定復帰とは分け、タイトルに留まる操作でだけ合図を鳴らす。
  function cueTitle() {
    if (cued || !panel.open || document.hidden || sound.getAttribute("aria-pressed")!=="true") return;
    cued=true;
    soundOnly("opening");
  }
  function sync() {
    const total=starCount();
    shareGame.hidden=false;
    find("#openingPlayer b").textContent=profiles[current].name;
    find("#openingPlayer small").replaceChildren(starValue(total));
    find("#openingHint").textContent=total ?
      "「地図へ」ボタンか Enter で冒険の続きへ。" :
      "キーボードをつないで「地図へ」を選択。";
    const ships=[];
    for (const effect of ["dragon","whale","manta","lion"]) {
      const level=companionRank(effect,total);
      if (!level) continue;
      const base=prizes.find(p=>p.effect===effect);
      if (!base) continue;
      const prize=companionForm(base,level);
      const img=document.createElement("img");
      img.alt="";
      img.src=prize.art;
      img.className="launch-"+effect;
      ships.push(img);
    }
    crew.classList.toggle("quartet",ships.length===4);
    crew.replaceChildren(...ships);
    pilot.replaceChildren();
    kiibo.mount(pilot,itemLevel("kiibo",total));
    if (pilot.firstElementChild) pilot.firstElementChild.dataset.motion="hello";
  }
  const focus=()=>start.focus({preventScroll:true});
  const entry=$("#mobileEntry"), ok=$("#entryOK");
  const entryKey="dopada.keyboardNotice.v1";
  let accepted=false;
  function needsKeyboardNotice() {
    if (accepted) return false;
    const {userAgent,maxTouchPoints}=navigator;
    const mobile=/Android|iPhone|iPod|iPad|Mobile|Tablet|Silk\//i.test(userAgent) || navigator.userAgentData?.mobile;
    // デスクトップ用サイトを表示するiPadも対象。PCのウィンドウ幅だけでは判定しない。
    const tablet=/Macintosh/.test(userAgent) && maxTouchPoints>1;
    const touch=maxTouchPoints>0 || matchMedia("(any-pointer: coarse)").matches;
    if (!tablet && !(mobile && (touch || Math.min(screen.width,screen.height)<=1024))) return false;
    try { accepted=sessionStorage.getItem(entryKey)==="1"; } catch { /* このページ内だけで確認 */ }
    return !accepted;
  }
  // 現在のアドレスや録画ではなく、公開版の固定URLだけを渡す。
  const url=$('meta[property="og:url"]').content;
  const field=$("#entryURL"), share=$("#entryShare"), status=$("#entryStatus");
  const note=status.textContent;
  let action=0;
  function offerKeyboard(event) {
    action++;
    status.textContent=note;
    field.value=url;
    share.hidden=true;
    try {
      share.hidden=!(window.isSecureContext && navigator.share && (!navigator.canShare || navigator.canShare({url})));
    } catch { /* 共有できない環境ではコピーだけを案内 */ }
    guardRepeat(event,entry);
    entry.showModal();
    ok.focus({preventScroll:true});
  }
  field.onclick=()=>field.select();
  $("#entryCopy").onclick=async()=>{
    if (!entry.open) return;
    const id=++action;
    try {
      await navigator.clipboard.writeText(url);
      if (entry.open && id===action) status.textContent="URLをコピーしました。";
    } catch {
      if (!entry.open || id!==action) return;
      field.focus();
      field.select();
      status.textContent="URLを長押ししてコピーしてください。";
    }
  };
  share.onclick=async()=>{
    if (!entry.open || share.hidden) return;
    const id=++action;
    status.textContent=note;
    try { await navigator.share({url}); }
    catch (error) {
      if (entry.open && id===action && error?.name!=="AbortError") status.textContent="共有できません。URLをコピーしてください。";
    }
  };
  $("#entryBack").onclick=entry.oncancel=event=>{
    event.preventDefault();
    guardRepeat(event,panel);
    entry.close();
    focus();
  };
  ok.onclick=event=>{
    if (!entry.open || document.hidden) return;
    accepted=true;
    try { sessionStorage.setItem(entryKey,"1"); } catch { /* 保存できなくても進める */ }
    entry.close();
    launch(event);
  };
  const observer=new MutationObserver(changes=>{
    if (players.open || guide.open || shareDialog.open || entry.open || !panel.open) return;
    if (changes.some(c=>c.target===players)) sync();
    focus();
  });
  change.onclick=()=>$("#player").click();
  find("#openingHelp").onclick=()=>$("#help").click();
  function launch(event) {
    if (!panel.open || players.open || guide.open || shareDialog.open || entry.open || document.hidden) return;
    if (needsKeyboardNotice()) return offerKeyboard(event);
    guardRepeat(event,document);
    observer.disconnect();
    window.removeEventListener("keydown",choose,true);
    soundOnly("openingLeave");
    lastLeave=performance.now();
    panel.close();
    shareGame.hidden=true;
    qrMark.replaceWith(shareGame);
    mark.replaceWith(sound);
    panel.remove();
    $("#start").focus({preventScroll:true});
  }
  function choose(event) {
    if (event.repeat && event.key==="Escape") event.preventDefault();
    if (entry.open) {
      if (event.repeat && ["Enter"," "].includes(event.key)) event.preventDefault();
      return;
    }
    if (players.open || guide.open || resetDialog.open || shareDialog.open) return;
    // 連続した閉じる操作ではブラウザの cancel が取り消せない場合がある。
    if (event.key==="Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && !event.isComposing) launch(event);
      return;
    }
    if (event.key!=="Enter" && event.key!==" ") {
      if (!event.repeat && !event.isComposing &&
          !event.altKey && !event.metaKey && !event.ctrlKey) cueTitle();
      return;
    }
    if (event.repeat || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) {
      event.preventDefault();
      return;
    }
    if (event.target.closest?.("button") && event.target!==start) return;
    event.preventDefault();
    event.stopPropagation();
    launch(event);
  }
  start.onclick=launch;
  panel.oncancel=e=>{e.preventDefault();launch(e);};
  panel.addEventListener("click",e=>{
    if (!panel.open || entry.open) return;
    if ((e.detail && sound.contains(e.target)) || !e.composedPath().some(n=>n.tagName==="BUTTON")) focus();
    cueTitle();
  });
  function show(event) {
    if (round || $("#world").inert || $("dialog[open]")) return;
    if (event) {
      settleAscent();
      guardRepeat(event,panel);
    }
    sound.before(mark);
    shareGame.before(qrMark);
    nav.append(shareGame,sound);
    sync();
    for (const dialog of [players,guide]) {
      observer.observe(dialog,{attributes:true,attributeFilter:["open"]});
    }
    document.body.append(panel);
    panel.showModal();
    // 初回は操作による復帰を待つ。地図曲は続け、短い往復で合図を重ねない。
    cued=performance.now()-lastLeave<2500;
    if (event) cueTitle();
    focus();
    window.addEventListener("keydown",choose,true);
  }
  $("#brand").addEventListener("click",show);
  show();
})();
