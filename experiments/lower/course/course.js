"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const course=courseData.map((s,i)=>({...s,no:i+1}));
  const get=no=>course[no-1], sum=rows=>rows.reduce((n,s)=>n+s.n,0);
  const escape=str=>str.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const visible=str=>escape(str).replaceAll(" ","␣");
  const numbers=xs=>xs.map(n=>String(n).padStart(2,"0")).join(" → ");
  const phrases=s=>s.groups.flatMap(g=>g.split(" "));
  const unique=xs=>[...new Set(xs)];
  // 通常進行で前提になる島だけを数える。試行順では同じ組の先行分を別途渡す。
  function before(no){
    if(no>=2 && no<=4) return 1;
    if(no>=7 && no<=9) return 6;
    if(no===24) return 22;
    return no-1;
  }
  function analyze(s,prior=course.slice(0,before(s.no))){
    const prev=prior.filter(p=>!!p.spell===!!s.spell);
    const known=new Set(prev.flatMap(p=>p.units));
    const letters=unique([...s.input]).filter(c=>!prev.some(p=>p.input.includes(c)));
    const seen=new Set(prev.flatMap(phrases));
    const positions=new Map();
    s.units.forEach((u,i)=>{
      if(!positions.has(u)) positions.set(u,[]);
      positions.get(u).push(i+1);
    });
    const fresh=[...positions.keys()].filter(u=>!known.has(u));
    const once=fresh.filter(u=>positions.get(u).length===1);
    const repeated=unique(phrases(s)).filter(g=>seen.has(g));
    return {fresh,once,positions,repeated,prev,letters};
  }
  const prereq=no=>({
    1:"入口",5:"2・3・4島をすべて完走",10:"7・8・9島をすべて完走",
    15:"1〜14島をすべて完走",23:"21・22島を完走（おすすめ）",24:"21・22島を完走（23島と自由順）",25:"23・24島の両方を完走"
  }[no]||before(no)+"島を完走"+(before(no)!==no-1||no===2||no===7?"（同じ段は自由順）":""));
  function press(attr,current){
    document.querySelectorAll(`button[data-${attr}]`).forEach(b=>
      b.setAttribute("aria-pressed",String(b.dataset[attr]===String(current))));
  }
  function mode(id){
    for(const el of document.querySelectorAll("main > section")) el.hidden=el.id!==id;
    press("mode",id);
    window.scrollTo(0,0);
    document.querySelector(`nav [data-mode="${id}"]`).focus({preventScroll:true});
  }
  let route="free",done=[];
  function drawPath(){
    press("route",route);
    $("instruction").textContent=route==="free"?"おすすめは23島。24島からも選べます。両方を終えたら25島に合流します。":"以前の航路では23島から順に進みます。";
    $("paths").innerHTML=[23,24,25].map(n=>{
      const s=get(n),finished=done.includes(n);
      const open=n===25?done.length===2:n===23||route==="free"||done.includes(23);
      const label=finished?`${done.indexOf(n)+1}番目に完走`:
        n===25?(open?"合流先を見る →":"両方の完走後"):open?"完走を試す →":"23島の完走後";
      return `<button data-step="${n}" class="s${n} ${finished?"done":""}" ${!open||finished?"disabled":""}>
        <small>${n}　／　${s.n}打</small><strong>${escape(s.name)}</strong>
        <span>${escape(s.skill)}</span><b>${label}</b></button>`;
    }).join("");
    $("trail").textContent="22"+(done.length?" → "+numbers(done):" 島まで完走")+(done.length===2?" → 25 合流可":"");
    $("reset").disabled=!done.length;
  }
  const orders=[[23,24],[24,23]].map(order=>{
    const prior=course.slice(0,22);
    return order.map(n=>{
      const s=get(n),a=analyze(s,prior);
      prior.push(s);
      return {s,...a};
    });
  });
  function drawOrder(index){
    press("order",index);
    $("contrast").innerHTML=orders[index].map(({s,fresh,once,repeated,letters},i)=>`
      <article class="panel s${s.no}">
        <small>${i+1}島目　／　${s.no}　${s.name}</small>
        <h3>${s.skill}　${s.n}打</h3>
        <p>冒頭「${s.groups[0]}」<br>初出 ${fresh.length} 種のうち、1回のみ ${once.length} 種</p>
        <div class="tokens">${fresh.map(u=>`<b>${u}</b>`).join("")}</div>
        <p>かな入力で初めて使う英字　${letters.join("・")||"なし"}<br>既出のまとまり　${repeated.join("・")||"なし"}</p>
        <button data-detail="${s.no}">島ごとの反復位置を見る →</button>
      </article>`).join("");
  }
  $("orders").innerHTML=orders.map((pair,i)=>`<button data-order="${i}">
    <b>${i?"24 → 23":"23 → 24"}</b><span class="bar">${pair.map(({s,fresh})=>
      `<span class="s${s.no}" style="flex:${s.n}">${s.no}島　初出 ${fresh.length} 種</span>`).join("")}</span>
    </button>`).join("");
  const a=orders[0][0].fresh,b=orders[1][0].fresh,shared=a.filter(u=>b.includes(u));
  $("overlap").textContent=`順番を変えても合計138打、初出は計${unique([...a,...b]).length}種類。両島に共通する新しい読みは「${shared.join("・")}」の${shared.length}種類です。`;
  const world=$("world");
  world.add(new Option("すべて","0"));
  for(const s of course) if(world.options.length===s.w) world.add(new Option(`${s.w}　${s.world}`,s.w));
  function drawList(){
    const rows=course.filter(s=>!+world.value||s.w===+world.value);
    $("stats").textContent=`${rows.length}島　／　計 ${sum(rows).toLocaleString("ja-JP")} 打　／　棒は規定打数`;
    const max=Math.max(...course.map(s=>s.n));
    $("islands").innerHTML=rows.map(s=>`<button data-island="${s.no}">
      <small>${numbers([s.no])}</small><b>${escape(s.name)}</b><span>${s.n}打</span>
      <i style="width:${100*s.n/max}%"></i></button>`).join("");
    detail(rows[0].no);
  }
  function detail(no){
    press("island",no);
    const s=get(no),{fresh,once,positions,prev,repeated,letters}=analyze(s);
    const table=[...positions].sort(([a],[b])=>Number(fresh.includes(b))-Number(fresh.includes(a)))
      .map(([u,at])=>{
        const earlier=prev.filter(p=>p.units.includes(u)).map(p=>p.no);
        const next=course.find(p=>before(p.no)>=no && !!p.spell===!!s.spell && p.units.includes(u));
        return `<tr><th>${visible(u)}${s.spell?` <code>${unique(at.map(i=>visible(s.spell[i-1]))).join("/")}</code>`:""}</th>
          <td>${earlier.length?earlier.join("・"):"<b>初出</b>"}</td><td>${at.length}</td>
          <td>${at.join("・")}</td><td>${next?.no||"—"}</td></tr>`;
      }).join("");
    $("detail").innerHTML=`<small>WORLD ${numbers([s.w])}　／　${s.world}</small>
      <h2>${numbers([no])}　${escape(s.name)}</h2>
      <strong>${escape(s.skill)}</strong>
      <p>前提　${prereq(no)}${s.recall?"　／　綴りを想起":""}${s.focus?"　／　重点 "+visible(s.focus):""}</p>
      <div class="metrics">${[[s.n,"規定打数"],[s.units.length,s.spell?"読みの数":"文字数"],[fresh.length,"初出の種類"],[once.length,"1回のみ"]].map(([n,label])=>`<div><b>${n}</b>${label}</div>`).join("")}</div>
      <h3>出題順${s.random?"（抽選例）":""}</h3>
      <div class="groups">${s.groups.map(g=>`<span>${s.spell?escape(g):visible(g)}</span>`).join("")}</div>
      <p>標準の入力列${s.input.includes(" ")?"（␣ は実際に押す空白）":s.spell?"（表示上の空白は打ちません）":""}</p>
      <code class="input">${visible(s.input)}</code>
      ${s.spell?`<p>かな入力で初めて使う英字　${letters.join("・")||"なし"}<br>既出のまとまり　${repeated.join("・")||"なし"}</p>`:""}
      <h3>反復の位置</h3>
      <p>番号順に見た既出の島と次の島です。同じ段の自由順の島どうしは除きます。位置はこの島の先頭から数えます。</p>
      <table><thead><tr><th>${s.spell?"読み":"文字"}</th><th>既出の島</th><th>回数</th><th>位置</th><th>次の島</th></tr></thead><tbody>${table}</tbody></table>`;
  }
  function openDetail(no){
    world.value=get(no).w;
    drawList();
    mode("list");
    const target=document.querySelector(`[data-island="${no}"]`);
    detail(no);
    target.scrollIntoView({block:"nearest"});
    if(matchMedia("(max-width: 760px)").matches) $("detail").scrollIntoView();
    target.focus({preventScroll:true});
  }
  world.onchange=drawList;
  document.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button||button.disabled) return;
    const d=button.dataset;
    if(d.mode) mode(d.mode);
    if(d.detail) openDetail(+d.detail);
    if(d.route||button.id==="reset"){
      route=d.route||route; done=[];
      drawPath();drawOrder(0);
    }
    if(d.step){
      if(+d.step===25) return openDetail(25);
      done.push(+d.step);
      drawOrder(Number(done[0]===24));
      drawPath();
      document.querySelector("#paths button:enabled").focus({preventScroll:true});
    }
    if(d.order) drawOrder(+d.order);
    if(d.island){
      detail(+d.island);
      if(matchMedia("(max-width: 760px)").matches) $("detail").scrollIntoView();
      else if($("detail").getBoundingClientRect().top<0) $("detail").scrollIntoView();
    }
  });
  drawList();drawPath();drawOrder(0);
  press("mode","compare");
})();
