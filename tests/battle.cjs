// node tests/battle.cjs [Chrome実行ファイル]  表示されたお題と架空の旧セーブだけで完走する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function setup(ui) {
  const {click,press,nextKey,text,data}=ui;
  const el=s=>document.querySelector(s);
  const check=(ok,label)=>{if(!ok) throw Error(label+" ("+text("#count")+"打)");};
  const best=()=>data().profiles[data().current].bossBest?.eclipse1 || {};
  // 出題・判定・保存は実装のまま、時間だけを入力の直前に進める。
  let now=10000;
  performance.now=()=>now;
  function start(mode,from="#bossGate") {
    if(from) click(from);
    check(el("#bossMenu").open && text("#bossTitle").includes("星をのむ巨影"),"入口");
    click('#bossModes button[data-mode="'+mode+'"]');
    check(document.body.classList.contains("bossBattle") && text("#count")==="0","開始");
  }
  function finish(mode,ms,misses,points,rest=false) {
    const saved=JSON.stringify(data()), prior=best()[mode] || 0;
    const middle="asdfghjkl;", upper="qwertyuiop", left="asdfgqwert";
    let paused=0, line="";
    const begin=now;
    const first=nextKey();
    for(const flags of [{repeat:true},{isComposing:true},{ctrlKey:true},{metaKey:true},{altKey:true}]) {
      document.body.dispatchEvent(new KeyboardEvent("keydown",{key:first,
        code:first===";"?"Semicolon":"Key"+first.toUpperCase(),bubbles:true,cancelable:true,...flags}));
      check(text("#count")==="0" && nextKey()===first,"長押し・変換・ショートカット");
    }
    for(let i=0;i<200;i++) {
      const k=nextKey(), beat=i%40, act=Math.floor(i/40);
      check(text("#target")===k && k.length===1 && (middle+upper).includes(k),"1問1キー");
      if(!beat) line="";
      line+=k;
      if(act===2 || act===3) {
        const stride=act===2?1:2;
        check(left.includes(k)===(Math.floor(beat/stride)%2===0),"左右の順序");
      }
      if(beat===39) {
        const keys=[middle,upper][act] || middle+upper;
        for(const c of keys) check(line.split(c).length-1===40/keys.length,"第"+(act+1)+"幕の頻度 "+c);
      }
      if(rest && i===28) {
        click("#bossRest");
        check(el("#bossRest").ariaPressed==="true","幕末休憩の予約");
      }
      now=begin+paused+ms*(i+.5)/200;
      if(i<misses) {
        press(k==="f"?"j":"f");
        check(text("#count")===String(i) && nextKey()===k && text("#combo")==="0COMBO","誤打");
        if(mode==="none") check(text("#finger")==="ヒントなし","マスター誤打");
        if(mode==="delay") check(text("#finger")!=="どの指かな？","誤打でヒント");
      }
      now=begin+paused+ms*(i+1)/200;
      press(k);
      check(+text("#count")===i+1,"正解");
      if(rest && i===39) {
        check(el("#bossBreak").open && !el("#bossResult").open,"予約休憩");
        now+=90000; paused+=90000;
        press("a");
        check(text("#count")==="40" && !el("#target .current,.key.active"),"休憩中の入力と次問");
        click("#bossResume");
      }
      if(i<199) check(!el("dialog[open]") && JSON.stringify(data())===saved,"早期終了・途中保存");
    }
    check(el("#bossResult:modal") && !el("#finish").open && !document.body.classList.contains("bossBattle"),"完走");
    const score=text("#bossScore").replaceAll(",","");
    check(Number(score.match(/\d+/)?.[0])===points,"得点 "+score+" / "+points);
    check(best()[mode]===Math.max(prior,points) &&
      text("#bossBest").replaceAll(",","").includes(String(best()[mode])),"最高点 "+mode);
    const stats=[...el("#bossStats").querySelectorAll("b")].map(b=>b.textContent.replace(/\s/g,""));
    check(stats[0]===(20000/(200+misses)).toFixed(1)+"%" && stats[1]===misses+"回" &&
      stats[2]===(ms/1000).toFixed(1)+"秒" && Number(stats[3])===200-Math.max(0,misses-1) &&
      text("#bossTip"),"内訳と次の目標 "+stats);
    const after=JSON.stringify(data());
    press("f");
    check(JSON.stringify(data())===after,"終了後の二重保存");
  }
  window.bossCheck={start,finish,best,check,el,advance:ms=>{now+=ms;}};
}

async function exercise({send,load,run,seeds,read,delay}) {
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  // 多数の得点例は静止表示で検査。動きと各幕の同期は battle-motion で検査する。
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const hole=records(20);
  delete hole["0-2"];
  seeds.splice(0,seeds.length,...[records(9),hole,records(10),records(20)].map((records,i)=>({
    name:"Test"+i,world:i?2:1,records
  })));
  await load(true);
  await run(setup);
  await run(ui=>{
    const {el,check}=bossCheck;
    check(el("#bossGate")?.hidden,"9島で未解放");
    ui.player(1);
    check(el("#bossGate").hidden,"★57でも未達の島がある");
    ui.player(0);
    ui.play("#start","1-4",1,30);
    ui.focus("#routes button");
    bossCheck.start("always","#bossFromResult");
    bossCheck.finish("always",200000,0,8500,true);
    ui.click("#bossReturn");
    ui.map(28,"1-4");
    check(el('[data-stage="extra-lower"]') && !el("#bossGate").hidden,"本線とボスの両方を選べる");
    ui.player(2);
    ui.map(30);
    bossCheck.start("delay");
    check(ui.text("#finger")==="どの指かな？","開始時のヒント");
    bossCheck.finish("delay",150000,10,8163);
    ui.click("#bossReturn");
    ui.player(3);
    ui.map(60);
  });
  const saved=await run(ui=>ui.data());
  await run(ui=>{
    bossCheck.start("none");
    bossCheck.finish("none",200000,1,8416);
    ui.click("#bossAgain");
    bossCheck.start("none",null);
    bossCheck.finish("none",150000,0,9000);
    ui.click("#bossAgain");
    bossCheck.start("none",null);
    // 秒表示は同じ 150.0 でも、得点には丸める前の時間を使う。
    bossCheck.finish("none",150042,0,8999);
    ui.click("#bossReturn");
    bossCheck.start("always");
    bossCheck.finish("always",99500,0,10000);
    ui.click("#bossReturn");
    ui.map(60);
  });
  await load();
  await run(setup);
  const after=await run(ui=>ui.data());
  assert.deepEqual(after.profiles.slice(0,3),saved.profiles.slice(0,3));
  assert.deepEqual(after.profiles[3].records,records(20));
  assert.deepEqual(after.profiles.map(p=>p.bossBest?.eclipse1 || {}),
    [{always:8500},{},{delay:8163},{none:9000,always:10000}]);
  await run(ui=>{
    const {el,check,start}=bossCheck;
    start("delay");
    for(let i=0;i<43;i++) ui.press(ui.nextKey());
    const k=ui.nextKey();
    ui.click("#back");
    check(el("#bossBreak").open && !el("#target .current,.key.active"),"中断");
    bossCheck.advance(100000);
    ui.click("#bossLeave");
    ui.player(2);
    ui.click("#bossGate");
    check(el("#bossContinue").hidden,"別プレイヤーの続き");
    ui.click("#bossMenu .close");
    ui.player(3);
    ui.click("#bossGate"); ui.click("#bossContinue");
    check(ui.nextKey()===k && ui.text("#count")==="43","再開");
    bossCheck.advance(60000);
    for(let i=43;i<200;i++) ui.press(ui.nextKey());
    check(el("#bossResult.reference:modal") && !bossCheck.best().delay &&
      ui.text("#bossStats").includes("60.0秒") && ui.text("#bossReason").includes("参考点"),
      "再開後は参考点・中断中は計時しない");
    ui.click("#bossReturn");
  });
  // 再読込後のプレイヤー切替で本編の再開先が更新されるため、消去直前を基準にする。
  const beforeReset=await run(ui=>ui.data());
  assert.deepEqual(beforeReset.profiles.map(p=>[p.records,p.bossBest]),after.profiles.map(p=>[p.records,p.bossBest]));
  await run(ui=>{
    const {check,el}=bossCheck;
    ui.click("#player"); ui.click("#resetPlayer"); ui.click("#resetConfirm");
    check(!Object.keys(bossCheck.best()).length && el("#bossGate").hidden,"初期化で最高点・入口を消去");
  });
  await load();
  const reset=await read("ui.data()");
  assert.deepEqual(reset.profiles.slice(0,3),beforeReset.profiles.slice(0,3));
  assert.deepEqual(reset.profiles[3].records,{});
  assert.ok(!reset.profiles[3].bossBest?.eclipse1?.always);
  // 途中の本編とボス戦を交互に開く。ヘルプの close 通知後に同じお題から戻れる。
  await run(ui=>{
    ui.player(2);
    const first='#islands [data-stage="0-0"]';
    if(!document.querySelector(first).matches('[aria-pressed="true"]')) ui.click(first);
    ui.click("#start"); ui.click("#modes button");
    ui.press(ui.nextKey()); ui.click("#back");
    ui.click("#bossGate"); ui.click('#bossModes button[data-mode="delay"]');
  });
  await delay(2150);
  await run(async ui=>{
    if(!document.querySelector(".key.active")) throw Error("2秒ヒント");
    ui.press(ui.nextKey());
    const k=ui.nextKey(), guide=document.querySelector("#guide");
    if(document.querySelector(".key.active")) throw Error("次問のヒントの先出し");
    ui.click("#help");
    if(!guide.open || document.querySelector("#target .current,.key.active")) throw Error("ヘルプ中のお題");
    const closed=new Promise(resolve=>guide.addEventListener("close",resolve,{once:true}));
    ui.click("#guide .primary");
    await closed;
    if(ui.nextKey()!==k) throw Error("ヘルプ後のお題");
    ui.click("#back"); ui.click("#bossLeave");
    ui.click("#start"); ui.click("#continue");
    if(document.body.classList.contains("bossBattle") || ui.text("#count")!=="1" ||
      ui.text("#max")!=="/24") throw Error("本編の続き");
    ui.click("#back");
    ui.click("#bossGate");
    if(!ui.text("#bossContinue").includes("参考点")) throw Error("ヘルプ後の記録");
  });
  await load();
  await run(ui=>{
    ui.click("#bossGate");
    if(!document.querySelector("#bossContinue").hidden) throw Error("再読込後の続き");
    ui.click("#bossMenu .close");
  });

  // 別の画面で最後の入力前に他のプレイヤーが記録を更新済み。
  await run(setup);
  await run(ui=>{
    bossCheck.start("always");
    for(let i=0;i<199;i++) ui.press(ui.nextKey());
    const peer=ui.data();
    peer.profiles[0].bossBest.eclipse1.always=9600;
    const storage="dopada.profiles.v4", changed=JSON.stringify(peer);
    localStorage.setItem(storage,changed);
    ui.press(ui.nextKey());
    bossCheck.check(localStorage.getItem(storage)===changed &&
      bossCheck.el("#bossResult:modal") && !bossCheck.el("#bossReason").hidden &&
      ui.text("#bossReason").includes("保存") && !/初記録|更新/.test(ui.text("#bossBest")),"保存競合");
  });
  console.log("10島解放・五幕200問・実働時間と得点・休憩と再開・難易度別記録・リセット OK");
}
checkInChrome(exercise);
