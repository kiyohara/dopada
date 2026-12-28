"use strict";

// アリーナのおまけ。島・ボスの round や録画は生成しない。
const calculation = (() => {
  const dialog=document.getElementById("calculation");
  const equations=[[4,5],[9,-7],[6,6],[8,7],[11,-3],[7,9],[20,-10],[10,-10],[12,9],[18,-4],[25,5],[17,-6]];
  const sequence=equations.map(([a,b])=>String(a+b)).join("");
  const pad=dialog.querySelector("#calcKeys"), again=dialog.querySelector("#calcAgain");
  const formula=dialog.querySelector("#calcFormula"), note=dialog.querySelector("#calcNote");
  const pilot=dialog.querySelector("#calcPilot");
  let session, timer;

  function ready() {
    return amberReady(records) && !!records["amber-31"] && !!records["amber-32"];
  }
  function entry() {
    const b=document.createElement("button");
    b.id="calcGate";
    b.setAttribute("aria-haspopup","dialog");
    b.innerHTML="<strong>軌道計算室</strong><span>足し算・引き算　12問</span><b>おまけ　＋ドパ</b>";
    b.onclick=()=>{
      if (!$("#arena").open || !ready() || session) return;
      $("#arena").close();
      start();
      dialog.showModal();
      pad.focus();
    };
    return b;
  }
  function start() {
    session={player:profiles[current],sequence,index:0,count:0,typed:"",mistakes:0,combo:0,bestCombo:0};
    again.hidden=true;
    pad.hidden=false;
    pilot.replaceChildren(window.KiiboArt.create(itemLevel("kiibo",starCount())));
    question();
  }
  function question() {
    const [a,b]=equations[session.index];
    session.answer=String(a+b);
    session.typed="";
    session.hold=false;
    $("#calcStatus").textContent=(session.index+1)+" / "+equations.length+" 問";
    dialog.classList.remove("correct","wrong");
    pilot.firstChild.dataset.motion="idle";
    formula.textContent=a+(b<0?" − ":" ＋ ")+Math.abs(b)+" ＝ ";
    formula.append(document.createElement("strong"));
    formula.lastChild.textContent="＿";
    note.textContent="答えの数字だけを入力　Enter は不要";
  }
  function credit(s) {
    const amount=dopa.reward(s), next=profiles.slice();
    const wallet=dopa.credit(s.player,amount);
    next[current]={...s.player,dopa:wallet};
    try {
      if (!writeProfiles(next)) return "別の画面で記録が変わりました。ページを読み直してください";
    } catch {
      return "ドパを保存できませんでした";
    }
    const gain=wallet.balance-(s.player.dopa?.balance || 0);
    s.player.dopa=wallet;
    dopa.sync();
    return "＋"+gain+" ドパ";
  }
  function press(key) {
    const s=session;
    if (!dialog.open || !s || s.hold || s.finished || document.hidden || profiles[current]!==s.player) return;
    if (key!==s.answer[s.typed.length]) {
      s.mistakes++;
      s.combo=0;
      dialog.classList.add("wrong");
      pilot.firstChild.dataset.motion="miss";
      note.textContent="同じ桁をもう一度入力";
      return;
    }
    dialog.classList.remove("wrong");
    s.typed+=key;
    s.count++;
    s.bestCombo=Math.max(s.bestCombo,++s.combo);
    const full=s.typed===s.answer;
    formula.lastChild.textContent=s.typed+(full?"":"＿");
    if (!full) {
      note.textContent="続けて次の桁を入力";
      return;
    }
    // 完成した瞬間に受付を閉じ、最終問の報酬もここで一度だけ確定。
    s.hold=true;
    s.finished=s.index===equations.length-1;
    dialog.classList.add("correct");
    pilot.firstChild.dataset.motion=s.finished?"win":"cheer";
    soundOnly("preview",{tone:dopa.tone(),count:s.count});
    note.textContent=s.finished ? "全問クリア！　"+credit(s) : "正解！";
    timer=setTimeout(()=>{
      if (!dialog.open || session!==s) return;
      if (s.finished) {
        pad.hidden=true;
        again.hidden=false;
        again.focus();
      } else {
        s.index++;
        question();
      }
    },600);
  }
  pad.tabIndex=-1;
  for (const n of "1234567890") {
    const button=document.createElement("button");
    button.textContent=n;
    button.onclick=()=>press(n);
    pad.append(button);
  }
  dialog.addEventListener("keydown",e=>{
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const key=rowDigit(e);
    if (key || (e.repeat && ["Enter"," "].includes(e.key))) e.preventDefault();
    if (key && !e.repeat) press(key);
  });
  again.onclick=()=>{
    if (!session?.finished || again.hidden || !dialog.open) return;
    start();
    pad.focus();
  };
  dialog.addEventListener("close",()=>{
    clearTimeout(timer);
    session=null;
    pilot.replaceChildren();
    openArena();
    $("#calcGate")?.focus();
  });
  return {entry,ready};
})();
