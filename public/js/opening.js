// 地図の復元後に一度だけ重ねる。プレイヤーと音の保存は既存の操作に任せる。
(() => {
  "use strict";
  if (receivingReplay || document.querySelector("dialog[open]") || round) return;

  const panel=document.createElement("dialog");
  panel.id="opening";
  panel.setAttribute("aria-labelledby","openingLogo");
  panel.innerHTML=`
    <div class="launchScene">
      <div class="launchCrew" aria-hidden="true"></div>
      <span class="launchPilot" aria-hidden="true"></span>
      <h1 id="openingLogo"><img src="assets/opening/logo.svg" alt="DOPADA"></h1>
      <p class="launchTag">空から宇宙へ、タイピングの冒険</p>
      <div class="launchActions">
        <button id="openingStart" type="button" autofocus aria-describedby="openingHint">
          <kbd>Enter</kbd>地図へ<span aria-hidden="true">››</span>
        </button>
        <button id="openingPlayer" type="button" aria-haspopup="dialog">
          <b></b><small></small><span>変更・追加</span>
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

  // 音ボタンそのものを一時的に移す。初回の音復帰とOFF操作を重ねない。
  const mark=document.createComment("sound");
  sound.before(mark);
  nav.append(sound);
  function sync() {
    const total=starCount();
    find("#openingPlayer b").textContent=profiles[current].name;
    find("#openingPlayer small").textContent="★ "+total;
    find("#openingHint").textContent=total ?
      "Enter またはタップで、冒険の続きを。" :
      "キーボードをつないで、光るキーを打とう。";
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
  const observer=new MutationObserver(changes=>{
    if (players.open || guide.open || !panel.open) return;
    if (changes.some(c=>c.target===players)) sync();
    focus();
  });
  observer.observe(players,{attributes:true,attributeFilter:["open"]});
  observer.observe(guide,{attributes:true,attributeFilter:["open"]});
  change.onclick=()=>$("#player").click();
  find("#openingHelp").onclick=()=>$("#help").click();
  function launch(event) {
    if (!panel.open || players.open || guide.open || document.hidden) return;
    guardRepeat(event,document);
    observer.disconnect();
    window.removeEventListener("keydown",choose,true);
    soundOnly("openingLeave");
    panel.close();
    mark.replaceWith(sound);
    panel.remove();
    $("#start").focus({preventScroll:true});
  }
  function choose(event) {
    if (players.open || guide.open || resetDialog.open) return;
    if (event.key!=="Enter" && event.key!==" ") return;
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
    if (e.detail && sound.contains(e.target)) focus();
    if (!e.composedPath().some(n=>n.tagName==="BUTTON")) launch(e);
  });
  sync();
  document.body.append(panel);
  panel.showModal();
  soundOnly("opening");
  focus();
  window.addEventListener("keydown",choose,true);
})();
