"use strict";

// Tab で操作を呼び出す。ゲームの打鍵・ヒントには触れない。
function createPlayMenu() {
  // 開くたびに本文の先頭へ。設定から本文に戻るときは読んでいた位置を保つ。
  const guideBody = $("#guideBody");
  guideBody.addEventListener("focus",event=>{
    if (!guide.contains(event.relatedTarget)) guideBody.scrollTop = 0;
  });
  const header = $("header");
  const controls = "header button,header select,#recallHint";
  const choices = {
    difficulty:"#continue,#modes button,#backToResult",
    arena:'#arenaTabs [aria-selected="true"],#arenaPanel[tabindex="0"],#arenaList button,#arenaNote button',
    bossMenu:"#bossContinue,#bossModes button,.replayActions button",
    eraseReplay:"button",
    bossBreak:"button",
    bossResult:"button",
    finish:"#resultPanel button",
  };
  let timeout;
  const active = () => round && !round.playback && !round.finished && !$("dialog[open]");
  // 選択を開いた操作も拾う。キーから生成される click やポインターの移動では切り替えない。
  window.addEventListener("keydown",e=>{
    if (!e.isTrusted || e.repeat || e.isComposing || e.keyCode===229 || e.ctrlKey || e.altKey || e.metaKey ||
        !["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Enter"," ","Tab","Escape"].includes(e.key)) return;
    if (round?.playback || e.target.closest?.("input:not([type=checkbox]),textarea,[contenteditable]")) return;
    // 練習中の空白はお題やヒントに使う。
    if (active() && !["Tab","Escape"].includes(e.key) && (e.key===" " || !e.target.closest?.("header"))) return;
    if (e.key===" " && $("#encore[open],#exam[open] #examKeys")) return;
    document.documentElement.classList.add("menuKeys");
  },true);
  const pointer=e=>{
    if (e.isTrusted) document.documentElement.classList.remove("menuKeys");
  };
  for (const type of ["pointerdown","wheel"]) {
    window.addEventListener(type,pointer,{capture:true,passive:true});
  }
  function hide() {
    if (header.contains(document.activeElement)) document.activeElement.blur();
    clearTimeout(timeout);
    document.body.classList.remove("menuOpen");
  }
  function show() {
    if (!active()) return;
    document.body.classList.add("menuOpen");
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (!header.contains(document.activeElement)) hide();
    },2600);
  }
  // タッチの互換マウスイベントで指の下のボタンを有効にしない。
  document.addEventListener("pointermove",e=>{
    if (e.pointerType==="mouse" && !e.buttons) show();
  });
  document.addEventListener("click",e=>{
    if (!active() || e.target.closest("button,select,label,dialog,#board,header")) return;
    show();
  });
  header.addEventListener("focusout",show);
  header.addEventListener("click",e=>{
    if (active() && e.target.closest("button") && e.detail) {
      e.target.closest("button").blur();
      show();
    }
  },true);
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) hide(); });

  function navigate(event) {
    const {key,repeat,shiftKey} = event;
    const dialog = $("#eraseReplay[open]") || $("dialog[open]");
    const arrow = ["ArrowUp","ArrowLeft","ArrowDown","ArrowRight"].includes(key);
    if (repeat && (arrow || ["Enter","Escape"," ","Tab"].includes(key)) &&
        (choices[dialog?.id] || (dialog===guide && key==="Enter") ||
         (!dialog && !event.target.closest?.("select,#altitudeRail")))) {
      event.preventDefault();
      return true;
    }
    if (dialog && (!choices[dialog.id] || (dialog===finish && !cutin.hidden))) return false;
    if (!dialog && !active()) return false;
    const tab = !dialog && key==="Tab";
    const inMenu = document.body.classList.contains("menuOpen") && document.activeElement.matches(controls);
    if (!dialog && inMenu && key==="Escape" && document.activeElement!==hint) {
      event.preventDefault();
      hide();
      return true;
    }
    if (!tab && !arrow) return false;
    if (!dialog && arrow && (!inMenu || event.target===hint)) return false;
    event.preventDefault();
    if (!dialog) show();
    if (dialog?.id==="arena" && (key==="ArrowLeft" || key==="ArrowRight") && !$("#arenaTabs").hidden) {
      const tabs=$$("#arenaTabs button");
      const index=tabs.findIndex(b=>b.getAttribute("aria-selected")==="true");
      tabs[(index+(key==="ArrowLeft"?-1:1)+tabs.length)%tabs.length].click();
      return true;
    }
    const selector = dialog ? choices[dialog.id] : controls;
    const buttons = [...(dialog || document).querySelectorAll(selector)]
      .filter(b=>!b.disabled && b.getClientRects().length);
    if (!buttons.length) return true;
    const index = buttons.indexOf(document.activeElement);
    const backward = tab ? shiftKey : key==="ArrowLeft" || key==="ArrowUp";
    const start = index<0 && backward ? 0 : index;
    const next = buttons[(start + (backward ? -1 : 1) + buttons.length) % buttons.length];
    next.focus({preventScroll:true});
    if (dialog) next.scrollIntoView({block:"nearest"});
    return true;
  }
  return {navigate,hide};
}
