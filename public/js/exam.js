"use strict";

// かなの照合・進捗は通常の練習と共通。長い別綴りでも採点の分母は規定打数。
function createExams() {
  const courses=[
    "FJFJDKDK SLSLA;A; GFHJGFHJ ASDFJKL; FGSJAHLD DKFJ;ASL HGFJKSDA ;LJSGAHK",
    "RFUJTFYJ EDIKWS OLQAP; YJTFUJRF IKEDOLWS P;QA QWERYUIOPT TPYQIWOU REYT",
    "VFMJBFNJ CDXSZA ZXCVBNM FJDKKISO VMNEMONA GFHJGHHG ねこ:NE.KO はな:HA.NA こねこ:KO.NE.KO なかま:NA.KA.MA",
    "あおい:A.O.I うみ:U.MI こねこも:KO.NE.KO.MO なかま:NA.KA.MA ふねは:HU.NE.HA しまへ:SI.MA.HE そらを:SO.RA.WO ほしを:HO.SI.WO たよりに:TA.YO.RI.NI",
    "あいぼうが:A.I.BO.U.GA ぴかぴか:PI.KA.PI.KA しんごうが:SI.NN.GO.U.GA ひかった:HI.KA.T.TA きょだいな:KYO.DA.I.NA くしゃみ:KU.SYA.MI みっつの:MI.T.TU.NO すずが:SU.ZU.GA",
    "56477465 12903821 0987654321 13579 24680 STAR5 M2N3 ORBIT7 3A8K9S 1J0F",
    'FFJJ fFjJ sSlL Sky Moon Star aA! Hi? @2 (8) "A" 7@B Sky7! Go(3) "OK" Sun9? V2.0 End!',
  ];
  const gate=document.createElement("button"), dialog=document.createElement("dialog");
  gate.id="examGate";
  gate.textContent="実力試験";
  gate.setAttribute("aria-haspopup","dialog");
  $("#atlasTitle").append(gate);
  dialog.id="exam";
  dialog.setAttribute("aria-labelledby","examTitle");
  document.body.append(dialog);
  const shortcut=gate.cloneNode(true);
  shortcut.id="examHere";
  shortcut.hidden=true;
  $("#start").before(shortcut);
  let run=null, changed=false, direct=false, guard=0;
  const el=s=>dialog.querySelector(s);
  function render(title,html) {
    dialog.innerHTML='<h2 id="examTitle"></h2>'+html;
    el("h2").textContent=title;
    dialog.scrollTop=0;
    el("button").focus({preventScroll:true});
  }
  function leave(){
    run=null;
    dialog.close();
    if (changed) showMap(selected);
    if(direct){$("#start").focus({preventScroll:true}); return;}
    atlas.showModal();
    gate.focus();
  }
  function chooseExam(only){
    run=null;
    render("世界の実力試験",`
      <p>正確さ90%以上、平均2秒以内で合格。合格した世界の全島が★1以上になり、先の航路やアリーナも開きます。</p>
      <div id="examList"></div>
      <p>最高記録と練習の続きは残ります。ドパは増えません。</p>
      <button id="examBack">世界地図へ</button>`);
    courses.forEach((line,w)=>{
      if (!examAvailable(w) || (only!=null && only!==w)) return;
      const b=document.createElement("button");
      const parts=line.split(" ").map(part=>{
        const [label,steps]=part.split(":");
        return steps ? {label,steps:steps.split("."),keys:steps.replaceAll(".","")} : {keys:label};
      });
      const n=parts.reduce((sum,p)=>sum+p.keys.length,0);
      b.dataset.exam=w;
      b.textContent=worlds[w].name+"　"+n+"打";
      b.onclick=()=>begin(w,parts,n);
      el("#examList").append(b);
    });
    if(direct) el("#examBack").textContent="地図へ";
    el("#examBack").onclick=leave;
    el("#examList button")?.focus({preventScroll:true});
  }
  function begin(w,parts,n) {
    run={w,parts,n,index:0,offset:0,miss:0,start:null};
    render(worlds[w].name,`<div id="examCount"></div><progress max="${n}" value="0"></progress>
      <section><strong></strong><div id="examKeys"></div><small></small></section>
      <p>${w===6?"大文字はShiftと一緒に。":""}最初の打鍵で開始。空白・確定は不要です。中断すると試験は最初からです。</p>
      <button>試験を中断</button>`);
    el("button").onclick=()=>chooseExam();
    nextPart();
  }
  function nextPart(){
    const p=run.parts[run.index];
    run.pos=0;
    run.spell=p.steps ? spelling.create([p.label],p.steps) : null;
    paint();
  }
  function paint(error=false){
    const r=run, p=r.parts[r.index], v=r.spell?.view();
    const count=r.offset+(v?.progress??r.pos);
    el("progress").value=count;
    el("#examCount").textContent=count+" / "+r.n+" 打　ミス "+r.miss;
    el("strong").textContent=p.label || "左から順に";
    el("#examKeys").replaceChildren(...[...(v?.keys||p.keys)].map((key,i)=>{
      const b=document.createElement("b"), pos=v?.index??r.pos;
      b.className=i<pos?"done":i>pos?"":error?"miss":"active";
      b.textContent=r.w===6 ? key : key.toLowerCase();
      return b;
    }));
    el("small").textContent=error?"同じ位置から打ち直し":
      v?.choices.length>1?"次は "+v.choices.join(" または ").toLowerCase():"光ったキーを入力";
  }
  function finishExam(r,ms){
    run=null;
    guard=performance.now()+400;
    const rate=r.n/(r.n+r.miss), pass=rate>=.9 && ms<=2000*r.n;
    const firstClear=pass && !journeyComplete();
    const change=pass && passExam(r.w);
    if (change?.gain) changed=true;
    const title=!pass?"もう一歩":change?"合格！":"合格　保存できませんでした";
    render(title,`<p>${worlds[r.w].name}　${r.n}打　ミス ${r.miss}</p>
      <strong>正確さ ${Math.floor(1000*rate)/10}%　平均 ${(Math.ceil(ms/r.n/10)/100).toFixed(2)}秒</strong>
      <p id="examChange"></p><button id="examMap">地図へ</button>
      <button id="examRetry">再挑戦</button><button id="examMenu">試験一覧</button>`);
    el("#examChange").textContent=!pass ? (rate<.9?"ミスを"+Math.floor(r.n/9)+"回以内に。":"平均2秒以内を目指そう。") :
      !change ? (saveConflict?conflictNotice:"記録は変わっていません。保存先を確認してください。") :
      "合計 ★"+change.total+"（+"+change.gain+"）　"+(change.news.length?change.news.join(" ・ "):change.gain?"未クリアの島で★1を獲得":"自己ベストを維持");
    el("#examRetry").onclick=()=>begin(r.w,r.parts,r.n);
    el("#examMenu").onclick=()=>chooseExam();
    el("#examMap").onclick=()=>{
      dialog.close();
      if (change) {
        world=r.w;
        const i=nextStage();
        rememberIsland(i);
        showMap(i);
      } else if(changed) showMap(selected);
      $('.island[aria-pressed="true"]')?.focus({preventScroll:true});
    };
    if (change?.gain && firstClear && journeyComplete()) watchEnding("clear",true);
  }
  shortcut.onclick=()=>{
    settleAscent();
    if(selected!==0 || !examAvailable(world)) return;
    direct=true;
    changed=false;
    chooseExam(world);
    dialog.showModal();
    el("#examList button")?.focus();
  };
  gate.onclick=()=>{
    direct=false;
    atlas.close();
    changed=false;
    chooseExam();
    dialog.showModal();
    el("#examList button")?.focus();
  };
  dialog.oncancel=e=>{
    e.preventDefault();
    if(performance.now()>=guard) run ? chooseExam() : leave();
  };
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey) return;
    if(e.repeat || (!run && performance.now()<guard)){e.preventDefault();return;}
    if(!run||e.key.length!==1||document.hidden) return;
    e.preventDefault();
    if(e.key===" ") return;
    const r=run, p=r.parts[r.index], now=performance.now();
    if (e.location===KeyboardEvent.DOM_KEY_LOCATION_NUMPAD || /^Numpad/.test(e.code)) return;
    if (r.w===5 && /^\d$/.test(e.key) && !rowDigit(e)) return;
    const key=r.w===6 ? shiftGuide.input(e) : e.key.toUpperCase();
    if (key==null) return;
    r.start??=now;
    const hit=r.spell ? r.spell.hit(key) : key===p.keys[r.pos];
    if(!hit){ r.miss++; paint(true); return; }
    if(r.spell ? !hit.done : ++r.pos<p.keys.length){paint();return;}
    r.offset+=p.keys.length;
    if(++r.index===r.parts.length) finishExam(r,now-r.start);
    else nextPart();
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden && run) chooseExam();});
  return {shortcut};
}
