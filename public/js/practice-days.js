// 日付は端末内での重複判定と詳細表示に使う。再生には外観の段階だけを使う。
(() => {
  "use strict";
  const goals=[1,2,3,5,7,10,14,20,30];
  const names=["星の起源","星の雫","三つ星","流星の道","双子の流星","星の翼","銀の星座","金の星座","天の川"];
  const key=d=>d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
  function profile(raw) {
    if(!Array.isArray(raw)) return;
    const valid=raw.filter(n=>Number.isInteger(n) && n>=10000101 && n<=99991231 &&
      key(new Date(Math.floor(n/10000),Math.floor(n/100)%100-1,n%100,12))===n);
    if(valid.length) return [...new Set(valid)];
  }
  const count=p=>p.days?.length || 0;
  const stage=p=>goals.filter(n=>count(p)>=n).length;
  function award(player,r) {
    if(r.playback || r.exam || (r.trial && !r.boss) ||
       (r.endless ? r.count<100 : !r.finished || !r.count || r.count!==r.sequence.length)) return player.days;
    const today=key(new Date());
    return player.days?.includes(today) ? player.days : [...(player.days || []),today];
  }

  const button=document.createElement("button");
  button.id="practiceDays";
  button.type="button";
  button.className="slate";
  button.setAttribute("aria-haspopup","dialog");
  button.innerHTML="<span>練習日数</span><b></b>";
  document.getElementById("wallet").after(button);
  const dialog=document.createElement("dialog");
  dialog.id="dayDetails";
  dialog.setAttribute("aria-labelledby","dayTitle");
  dialog.innerHTML=`
    <button autofocus class="square close" aria-label="閉じる">×</button>
    <h2 id="dayTitle">練習日数</h2>
    <strong></strong>
    <p class="dayLast">最後に練習した日　<b></b></p>
    <div class="dayChart" aria-hidden="true"></div>
    <p class="dayGrowth"></p>
    <p class="wrapCopy">島の練習・<wbr>ボス戦・<wbr>指ガイド練習の<wbr>いずれかを<wbr>完走すると、<wbr>1日分を<wbr>記録します。<wbr>無限演習場では<wbr>規定100打で<wbr>1日分です。</p>
    <p class="wrapCopy">同じ日は<wbr>1回だけ<wbr>数えます。<wbr>毎日続ける<wbr>必要はありません。</p>
    <p class="wrapCopy">練習日数が<wbr>増えると、<wbr>画面の両側に<wbr>星座や流星が<wbr>広がります。<wbr>30日で<wbr>天の川が<wbr>完成した後も、<wbr>日数の記録は<wbr>続きます。</p>`;
  const sky=document.createElement("div");
  sky.id="daySky";
  sky.setAttribute("aria-hidden","true");
  document.getElementById("run").before(sky);
  document.body.append(dialog);
  dialog.querySelector("button").onclick=()=>dialog.close();
  button.onclick=()=>dialog.showModal();

  // 同じ星図を横向きで詳細に、縦向きで画面の左右に描く。
  const points=[[12,30],[48,12],[74,42],[119,32],[155,52],[198,17],[228,33],[277,11],[308,47],[348,29]];
  function chart(rank,vertical=false) {
    const n=rank+Number(rank>=6), stars=points.slice(0,n);
    const offset=vertical ? "translate(64 0) rotate(90)" : "translate("+((348-stars.at(-1)[0])/2)+" 0)";
    const path=stars.map(p=>p.join(",")).join(" ");
    return `<svg viewBox="0 0 ${vertical?"64 360":"360 64"}" aria-hidden="true">
      <g transform="${offset}">
      <polyline points="${path}" stroke="currentColor" opacity=".68" fill="none" stroke-width="1.4"/>
      ${stars.map(([x,y],i)=>`<g transform="translate(${x} ${y})">
        <circle r="${i===n-1?11:8}" opacity=".22" fill="currentColor"/>
        <path d="M0-10 2-2 8 0 2 2 0 10 -2 2 -8 0 -2-2Z" fill="${i===n-1?"#ffdf84":"white"}"/>
      </g>`).join("")}
    </g></svg>`;
  }
  function decorate(rank) {
    if(sky.dataset.stage===String(rank)) return;
    sky.dataset.stage=rank;
    sky.replaceChildren();
    if(!rank) return;
    const trails=Number(rank>=4)+Number(rank>=7)+Number(rank===9);
    for(let i=0;i<2;i++) {
      const rail=document.createElement("div");
      rail.innerHTML=chart(rank,true)+"<i></i>".repeat(i && rank===4 ? 0 : trails);
      sky.append(rail);
    }
  }
  function sync() {
    const player=profiles[current], total=count(player), rank=stage(player);
    button.querySelector("b").textContent=total+"日";
    dialog.querySelector("strong").textContent="合計 "+total+"日"+(rank?"　"+names[rank-1]:"");
    // 検証済みの年月日を数値で比較し、記録順やタイムゾーンに依存しない。
    const last=player.days?.reduce((latest,day)=>Math.max(latest,day),0);
    dialog.querySelector(".dayLast b").textContent=last ?
      Math.floor(last/10000)+"年"+Math.floor(last/100)%100+"月"+last%100+"日" : "記録なし";
    dialog.querySelector(".dayChart").innerHTML=rank ? chart(rank) : "";
    dialog.querySelector(".dayGrowth").textContent=rank<goals.length ?
      "次は合計"+goals[rank]+"日で「"+names[rank]+"」" : "30日達成　天の川が完成！";
    const saved=round?.dayStage;
    decorate(Number.isInteger(saved) && saved>=0 && saved<=goals.length ? saved : round?.playback ? 0 : rank);
  }
  window.practiceDays={profile,award,stage,sync};
})();
