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
    "FFJJ fFjJ sSlL Sky Moon Star Hi, No. Go! OK? 3-2 12/25 Fly, Sun. Up! Air? A-1 B/2",
    'Q1(2) "A" 2+3=5 @team 12:30 Go␣1 (7) "OK!" 4+5=9 @sky 09:15 Hi␣Q A-B/C Yes, No.',
  ];
  const focus=w=>[...new Set(worlds[w].stages.map(s=>s.focus || "").join(""))];
  const gate=document.createElement("button"), dialog=document.createElement("dialog");
  gate.id="examGate";
  gate.innerHTML='飛び級<span>チャレンジ</span>';
  gate.setAttribute("aria-haspopup","dialog");
  $("#atlasTitle").append(gate);
  dialog.id="exam";
  document.body.append(dialog);
  const shortcut=gate.cloneNode(true);
  shortcut.id="examHere";
  $("#start").before(shortcut);
  let run=null, changed=false, direct=false, guard=0, missTimer;
  const el=s=>dialog.querySelector(s);
  const target=()=>worlds.findIndex((_,w)=>examAvailable(w));
  function sync(i,w){
    const next=target();
    gate.hidden=next<0;
    shortcut.hidden=i!==0 || next<0 || w!==next;
    for(const b of [gate,shortcut]) {
      b.setAttribute("aria-label",b.hidden?"飛び級チャレンジ":"飛び級チャレンジ　"+worlds[next].name);
    }
  }
  function render(title,html) {
    clearTimeout(missTimer);
    dialog.innerHTML='<h2 id="examTitle"></h2>'+html;
    el("h2").textContent=title;
    dialog.setAttribute("aria-labelledby",el("#examRegion")?"examTitle examRegion":"examTitle");
    if(!dialog.open) dialog.showModal();
    (el("[tabindex='-1']") || el("button")).focus({preventScroll:true});
    // showModal が先頭のボタンまでスクロールしても見出しから読めるようにする。
    dialog.scrollTop=0;
  }
  function leave(){
    run=null;
    dialog.close();
    if (changed) showMap(selected);
    if (direct) $("#start").focus({preventScroll:true});
    else {
      atlas.showModal();
      (gate.hidden ? $("#closeAtlas") : gate).focus();
    }
  }
  function moveTo(w){
    dialog.close();
    world=w;
    const i=nextStage();
    rememberIsland(i);
    showMap(i);
    $('.island[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  // 途中の世界や旧版の飛び地では、通過する範囲と加算する島数が異なる。
  function firstIsland(w){
    return 1+worlds.slice(0,w).reduce((n,r)=>n+r.stages.length,0);
  }
  function scope(w){
    const stages=worlds[w].stages;
    const first=firstIsland(w);
    return `<div class="examScope">WORLD 0${w+1}　/　第${first}〜${first+stages.length-1}島</div>
      <strong class="examWorld">${worlds[w].name}</strong>`;
  }
  const back=()=>`<button id="examBack">${direct?"地図":"世界地図"}へ戻る</button>`;
  function preview(){
    guard=0;
    run=null;
    const w=target();
    if(w<0) return leave();
    const parts=courses[w].split(" ").map(part=>{
      if (w>=6) return {keys:part.replaceAll("␣"," ")};
      const [label,steps]=part.split(":");
      return steps ? {label,steps:steps.split("."),keys:steps.replaceAll(".","")} : {keys:label};
    });
    const n=parts.reduce((sum,p)=>sum+p.keys.length,0);
    const {name,stages}=worlds[w], first=firstIsland(w);
    const missing=stages.filter(s=>!records[s.id]).length;
    const all=missing===stages.length;
    const islands=stages.map((s,i)=>{
      const done=!!records[s.id], state=done?"クリア済":"対象";
      return `<li class="${done?"cleared":""}" aria-label="第${first+i}島、${state}">
        <i class="isleArt" data-isle="${s.id}" aria-hidden="true"></i>
        <b><span>第</span>${first+i}島</b>${all?"":`<small>${done?"<span>クリア</span>済":state}</small>`}
      </li>`;
    });
    render("飛び級チャレンジ",`
      <section class="examRoute">
        <h3 id="examRegion"><span>WORLD 0${w+1}</span> ${name} <span>第${first}〜${first+stages.length-1}島</span></h3>
        <ol role="list" aria-label="${all?"すべての島が対象":"島ごとの対象とクリア状況"}">${islands.join("")}</ol>
        <div class="examGain">合格で${all?"全":"残り"}${missing}島をクリア　${starHTML("＋"+missing)}</div>
      </section>
      <p class="examRule"><span>合格条件</span> <span>正確さ90%以上・平均2秒以内</span>
        ${w>=6?"<br>「"+focusLabel(focus(w).join(""))+"」を<span>各1回以上、一発正解</span>":""}</p>
      <p>対象は${levelName(1).outerHTML}クリアで${starHTML(1)}ずつ。<span class="phrase">${w===worlds.length-1?"全島クリア！":"次の世界へ進めます。"}</span><br>
        仲間・アリーナの解放に反映。<span class="phrase">ドパは増えません。</span><br>
        各島の自己最高レベルと<span class="phrase">練習の続きは残ります。</span></p>
      <div class="examActions"><button data-exam="${w}">${n}打に挑戦</button>${back()}</div>`);
    el("[data-exam]").onclick=()=>begin(w,parts,n);
    el("#examBack").onclick=leave;
  }
  function begin(w,parts,n) {
    if(w!==target()) return preview();
    guard=0;
    run={w,parts,n,pending:new Set(focus(w)),missed:false,index:0,offset:0,miss:0,start:null};
    render(worlds[w].name,`<div id="examCount" tabindex="-1"></div><progress max="${n}" value="0"></progress>
      <section><strong></strong><div id="examKeys"></div><small></small></section>
      <p>${w>=6?"大文字は Shift と一緒に打ちます。":""}最初の一打から時間を計ります。${w===7?"␣ はスペース。":"スペースや Enter は不要です。"}中断すると次回は最初からです。</p>
      <button>中断する</button>`);
    // 列が切り替わっても一戦のキー寸法は一定。かなは促音を含め最大4打。
    const slots=Math.max(5,...parts.map(p=>p.steps ? 4 : p.keys.length));
    el("#examKeys").style.setProperty("--slots",slots);
    el("button").onclick=preview;
    nextPart();
  }
  function nextPart(){
    const p=run.parts[run.index];
    run.pos=0;
    run.spell=p.steps ? spelling.create([p.label],p.steps) : null;
    paint();
  }
  function paint(){
    clearTimeout(missTimer);
    const r=run, p=r.parts[r.index], v=r.spell?.view();
    const count=r.offset+(v?.progress??r.pos);
    el("progress").value=count;
    el("#examCount").textContent=count+" / "+r.n+" 打　ミス "+r.miss;
    el("strong").textContent=p.label || "左から順に";
    el("#examKeys").replaceChildren(...[...(v?.keys||p.keys)].map((key,i)=>{
      const b=document.createElement("b"), pos=v?.index??r.pos;
      b.className="glyph "+(i<pos?"done":i>pos?"upcoming":r.missed?"current miss":"current active");
      if(i===pos) b.setAttribute("aria-current","step");
      setGlyph(b,r.w>=6 ? focusLabel(key) : key.toLowerCase());
      return b;
    }));
    // ×だけを短く出し、打ち直すまでは位置と案内を保つ。
    if(r.missed){
      const cap=el(".current");
      missTimer=setTimeout(()=>cap.classList.replace("miss","active"),250);
    }
    el("small").classList.toggle("retry",r.missed);
    el("small").textContent=r.missed?"同じ位置で打ち直す":
      v?.choices.length>1?"次は "+v.choices.join(" または ").toLowerCase():"光ったキーを入力";
  }
  function finishExam(r,ms){
    run=null;
    guard=performance.now()+400;
    const rate=r.n/(r.n+r.miss), pass=rate>=.9 && ms<=2000*r.n && !r.pending.size;
    const change=pass && passExam(r.w);
    const title=!pass?"もう一歩":change?"合格！":"合格　保存できませんでした";
    const stats=`${scope(r.w)}
      <p>${r.n}打　ミス ${r.miss}　正確さ ${Math.floor(1000*rate)/10}%　平均 ${(Math.ceil(ms/r.n/10)/100).toFixed(2)}秒</p>`;
    if(!change){
      render(title,`${stats}<p id="examChange"></p><div class="examActions">
        ${saveConflict?"":'<button id="examRetry">再挑戦</button>'}${back()}</div>`);
      el("#examChange").textContent=!pass ? (r.pending.size ?
        "「"+focusLabel([...r.pending].join(""))+"」は、それぞれ1回以上の一発正解が必要です。" : rate<.9?"合格ラインはミス"+Math.floor(r.n/9)+"回以内です。":"合格には1打平均2秒以内が必要です。") :
        saveConflict?conflictNotice:"記録は変わっていません。ブラウザの保存設定を確認してください。";
      if(el("#examRetry")) el("#examRetry").onclick=()=>begin(r.w,r.parts,r.n);
      el("#examBack").onclick=leave;
      return;
    }
    changed=true;
    sync(selected,world);
    const next=target();
    const done=journeyComplete();
    render(title,`${stats}
      <section><strong id="examChange"></strong></section>
      <p>${done?"全"+islandCount+"島クリア！":next>=0?"次は「"+worlds[next].name+"」":""}</p>
      <div class="examActions">${next>=0?
        '<button id="examNext">次の世界へ</button><button id="examChain">次の飛び級に挑戦</button>'+back():
        '<button id="examMap">地図へ</button>'}</div>`);
    el("#examChange").replaceChildren("合計 ",starValue(change.total),"（＋"+change.gain+"）　",
      ...(change.news.length ? [change.news.join(" ・ ")] : ["未クリアの島で",starValue(1),"を獲得（",levelName(1),"クリア）"]));
    if(next>=0){
      el("#examNext").onclick=()=>moveTo(next);
      el("#examChain").onclick=preview;
      el("#examBack").onclick=leave;
    } else el("#examMap").onclick=()=>moveTo(r.w);
    if(change.gain && done) watchEnding("clear",true);
  }
  shortcut.onclick=()=>{
    settleAscent();
    if(selected!==0 || world!==target()) return;
    direct=true;
    changed=false;
    preview();
  };
  gate.onclick=()=>{
    if(!atlas.open || target()<0) return;
    direct=false;
    atlas.close();
    changed=false;
    preview();
  };
  dialog.oncancel=e=>{
    e.preventDefault();
    if(performance.now()>=guard) run ? preview() : leave();
  };
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey) return;
    if(e.repeat || (!run && performance.now()<guard)){e.preventDefault();return;}
    if(!run && ["ArrowDown","ArrowRight","ArrowUp","ArrowLeft"].includes(e.key)){
      e.preventDefault();
      const buttons=[...dialog.querySelectorAll("button")];
      const step=["ArrowDown","ArrowRight"].includes(e.key)?1:-1;
      buttons[(buttons.indexOf(document.activeElement)+step+buttons.length)%buttons.length].focus();
      return;
    }
    if(!run||e.key.length!==1||document.hidden) return;
    e.preventDefault();
    if(e.key===" " && run.w!==7) return;
    const r=run, p=r.parts[r.index], now=performance.now();
    if (e.location===KeyboardEvent.DOM_KEY_LOCATION_NUMPAD || /^Numpad/.test(e.code)) return;
    if (r.w===5 && /^\d$/.test(e.key) && !rowDigit(e)) return;
    const key=r.w>=6 ? shiftGuide.input(e) : e.key.toUpperCase();
    if (key==null) return;
    r.start??=now;
    const hit=r.spell ? r.spell.hit(key) : key===p.keys[r.pos];
    if(!hit){ r.miss++; r.missed=true; paint(); return; }
    if (!r.missed) r.pending.delete(key);
    r.missed=false;
    if(r.spell ? !hit.done : ++r.pos<p.keys.length){paint();return;}
    r.offset+=p.keys.length;
    if(++r.index===r.parts.length) finishExam(r,now-r.start);
    else nextPart();
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden && run) preview();});
  return {shortcut,sync};
}
