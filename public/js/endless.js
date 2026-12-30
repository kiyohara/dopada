"use strict";

// 一章ずつ読み込み、入力履歴と位置表を章の終わりで手放す。
const endless=(()=>{
  const chapters=[
    ["くらいそらに ひとつだけ","あかいしんごうが とどいた","きこえるのは ちいさなあしおと",
     "ふねのゆかに みみをあてると","はるかとおくの ほしのうらで","だれかが とびはねている",
     "こちらも さんかいとぶと","むこうからも さんかいかえった"],
    ["あさいうみに いかりをおろす","なみのしたで きらきらと","すなつぶほどの まちがひかる",
     "まどにうつった ぼくらのかおを","みあげたひとが てをふった","おおきなゆびを そっとふると",
     "まちじゅうの あかりがゆれた","みなとのかねが よるをつげる"],
    ["ひこうせんを おいこしたのは","ぎんいろの おおきなくじらだ","せなかのもりに はながさいている",
     "くしゃみを ひとつするたびに","ちいさなたねが そらにちらばる","ひとつだけ ぼうしでうけた",
     "あしたのあさは どんなはなが","ぼくのあたまに さくのだろう"],
    ["しずかなえきで きっぷをかった","いきさきは きのうのよるだ","れっしゃのまどに あのひのぼくが",
     "がっかりして すわっている","なくしたかぎは くつのなかだよ","おおごえで そうさけんだら",
     "あのひのぼくが たちあがった","くつをぬいで わらっていた"],
    ["とけいのしまは ひるのままだ","おおきなはりが うごかない","はしごをかけて のぼってみたら",
     "からみついた くものいとに","あおいほしが つかまっていた","いとをほどいて はなしたとたん",
     "よるがいっきに おいかけてきた","いちばんぼしは あのこだろうか"],
    ["みかづきの せんたんから","ながいつりいとを たらしてみる","ひっぱるちからが つよすぎて",
     "つきがぐるりと うらがえった","いとをつかんで いたのはなんと","べつのつきの つりびとだった",
     "たがいにつれた おおものをみて","ふたりでしばらく わらいあった"],
    ["こおりのどうくつに ふみこむと","こつんと おとがこだました","にほめをだすと たいこがなった",
     "あいぼうが かけだしたので","あわててぼくも おいかけた","いりぐちまで もどったころには",
     "しまのとりが あつまってきて","さいごのいっぽに はくしゅをくれた"],
    ["うちゅうゆうびんの おてつだいだ","さいごのにもつは かるいはこ","あてなはひとこと あさひさま",
     "ひがしのそらで まっていると","ひかりのてが のびてきた","ふたをあけたら まぶしいきんいろ",
     "よるのあいだに みがきあげた","きょうのぶんの ひざしだった"],
    ["あめあがりの そらにかかる","にじのまんなかに あながあいた","そこからぽたりと たれてくる",
     "いろをこびんに あつめてまわる","さいごのひとつは むらさきだ","それをえのぐに まぜてかいた",
     "ちっちゃなふねが かみをぬけだし","まっしろなくもへ のぼっていった"],
    ["かぜのない うみのうえで","しろいほだけが ふくらんでいる","ほばしらに はしごをかけた",
     "うえでねむる りゅうのこどもが","すうすうと いきをするたび","ふねがみぎへ ひだりへすすむ",
     "おこさないように かじをきった","きょうはゆっくり たびをしよう"],
    ["ふるいちずには かいていない","まるいしまに たどりついた","あるいても あるいてもずっと",
     "おなじいわが みえてくる","したをのぞくと いわのうしろに","おおきなめが ふたつならんだ",
     "かめのせなかで かめといっしょに","ぼくらはずっと まわっていた"],
    ["ひとすじの ながれぼしが","ふねのさきに まいおりてきた","ひかりをなくして こまっている",
     "てもちのらんぷを さしだすと","だいじそうに かかえてとんだ","そらのむこうで そっとひとつ",
     "あかりがともり せんのほしが","それにこたえて またたきだした"],
  ];
  function chapter(deck) {
    if (!deck.left.length) {
      const rest=chapters.slice();
      while(rest.length) deck.left.push(rest.splice(Math.floor(Math.random()*rest.length),1)[0]);
      if (deck.left.at(-1)===deck.last) deck.left.reverse();
    }
    const readings=deck.last=deck.left.pop();
    const {steps}=phrases.compile(readings,story.spellings);
    return {name:"無限演習場",romaji:"phrase",recall:true,readings,steps,deck};
  }
  function fresh() { return chapter({left:[],last:null}); }

  // 支給済みの境界は保存が成功してから進める。失敗分は次の境界・休止時に再試行。
  function credit(r) {
    const due=100*Math.floor(r.count/100);
    if (due<=r.paid || saveConflict) return;
    const player=profiles[current], next=profiles.slice();
    const wallet=dopa.credit(player,due-r.paid);
    // 別の練習を挟んだ再試行でも、到達日のみを既存記録に加える。
    const days=r.pendingDays ? [...new Set([...(player.days || []),...r.pendingDays])] : player.days;
    next[current]={...player,dopa:wallet,days};
    try {
      if (!writeProfiles(next)) return;
    } catch { return; }
    r.earned+=wallet.balance-(player.dopa?.balance || 0);
    player.dopa=wallet;
    const grew=days?.length>0 && days.length!==(player.days?.length || 0);
    player.days=days;
    r.pendingDays=undefined;
    r.paid=due;
    if (grew && window.practiceDays) {
      r.dayStage=practiceDays.stage(player);
      practiceDays.sync();
    }
  }
  function advance(r,units) {
    r.hits++;
    if (Math.floor(r.count/100)>Math.floor((r.count-units)/100)) {
      r.pendingDays=window.practiceDays?.award({days:r.pendingDays || profiles[current].days},r);
      credit(r);
    }
    if (r.lastHit.done) {
      const s=chapter(r.deck);
      r.offset=r.count;
      r.readings=s.readings;
      r.sequence=questions(s);
      r.spell=spelling.create(s.readings,s.steps);
    }
  }

  const panel=document.createElement("dialog");
  panel.id="endlessReport";
  panel.setAttribute("aria-labelledby","endlessTitle");
  document.body.append(panel);
  function leave() {
    const top=round.top;
    panel.close();
    showMap(selected);
    $("#map").scrollTop=top;
    anchorAscent();
    openArena("endless");
  }
  function resume() {
    panel.close();
    playMenu.hide();
    updateMeter(true);
    drawTarget();
    resumeClock();
  }
  function report(done) {
    const r=round;
    credit(r);
    const seconds=Math.floor(r.time/1000);
    const rate=r.hits+r.mistakes ? (100*r.hits/(r.hits+r.mistakes)).toFixed(1)+"%" : "—";
    const unpaid=100*Math.floor(r.count/100)-r.paid;
    panel.innerHTML=`
      <div class="eyebrow">ARENA　/　∞</div>
      <h2 id="endlessTitle">${done?"演習完了":"無限演習場　休憩中"}</h2>
      <dl>
        <div><dt>総打数</dt><dd>${r.hits+r.mistakes}</dd></div>
        <div><dt>最高コンボ</dt><dd>${r.bestCombo}</dd></div>
        <div><dt>正確さ</dt><dd>${rate}</dd></div>
        <div><dt>演習時間</dt><dd>${Math.floor(seconds/60)}分${seconds%60}秒</dd></div>
      </dl>
      <p>正解 ${r.hits}　ミス ${r.mistakes}　規定 ${r.count}打</p>
      <strong>獲得　＋${r.earned} ドパ</strong>
      <p role="status">${saveConflict ? conflictNotice : unpaid ? unpaid+" ドパを保存できませんでした。ブラウザの保存設定を確認してください。" :
        "規定100打ごとに100ドパを獲得します。スターとリプレイは残りません。"}</p>
      ${done?"":'<p class="endlessNote">このページを閉じると、続きから再開できません。<br>保存済みのドパは残ります。</p>'}
      ${done?"":'<label>ヒント <select id="endlessHint"><option value="always">手動・自動</option><option value="delay">自動のみ</option><option value="none">なし</option></select></label>'}
      <div class="endlessActions">${done?'<button class="primary" id="endlessExit">アリーナへ</button>':
        '<button class="primary" id="endlessResume">再開</button><button class="slate" id="endlessSuspend">あとで続ける</button><button class="slate" id="endlessFinish">終了する</button>'}</div>`;
    if (done) $("#endlessExit").onclick=leave;
    else {
      const choice=$("#endlessHint");
      choice.value=r.hint;
      choice.onchange=()=>{
        r.hint=choice.value;
        $("#mode").replaceChildren(...levelParts(modes[r.hint].title));
        updateRomajiHelp();
      };
      $("#endlessResume").onclick=resume;
      $("#endlessSuspend").onclick=leave;
      $("#endlessFinish").onclick=()=>{
        r.finished=true;
        attempts().delete("endless");
        window.skyMeter?.stop();
        emitCue("finish");
        report(true);
      };
    }
    if (!panel.open) panel.showModal();
    panel.querySelector("button").focus();
  }
  function pause() {
    if (!round?.endless || round.finished || panel.open) return;
    pauseClock();
    document.body.classList.remove("dragon","whale","manta","crown","lion");
    $("#flight").classList.remove("hit");
    renderMotion("A");
    skyShow.stop();
    setSky(0,false);
    report(false);
  }
  panel.oncancel=e=>{
    e.preventDefault();
    if(round.finished) leave();
    else resume();
  };
  panel.onkeydown=e=>{
    e.stopPropagation();
    if(e.repeat && ["Escape","Enter"," "].includes(e.key)) e.preventDefault();
    if(e.target.tagName==="SELECT" || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const buttons=[...panel.querySelectorAll("button")];
    const d=e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:1;
    buttons[(buttons.indexOf(e.target)+d+buttons.length)%buttons.length].focus();
  };
  function entry() {
    const b=document.createElement("button"), pending=attempts().get("endless");
    b.id="endlessEntry";
    b.innerHTML='<strong>無限演習場</strong><span>長文　規定100打で100ドパ</span><b>'+(pending?"続き "+pending.count+"打":"すぐ開始")+'</b>';
    b.onclick=()=>{
      if (!$("#arena").open || round) return;
      $("#arena").close();
      startStage(false,pending?.hint || "always",!!pending,false,null,true);
    };
    return b;
  }
  return {fresh,advance,pause,entry};
})();
