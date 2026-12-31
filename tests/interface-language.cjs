// 画面に出るシステム文を対象にする。教材、物語、キーボの台詞は一括判定しない。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({load,seeds,read,run,tap,key,send,delay})=>{
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,records,newRoute:true,vowelFirst:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  // 外枠の幅だけでは末尾数文字の折り返しを検出できない。句の実描画を測る。
  const checkPhrase=(selector,phrase)=>run((ui,selector,phrase)=>{
    const p=document.querySelector(selector);
    const nodes=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
    const range=new Range();
    for(let node;node=nodes.nextNode();) {
      const start=node.data.indexOf(phrase);
      if(start<0) continue;
      range.setStart(node,start);
      range.setEnd(node,start+phrase.length);
      const box=range.getBoundingClientRect(), bounds=p.getBoundingClientRect();
      if(box.width && box.left>=bounds.left-1 && box.right<=bounds.right+1 &&
         box.height<=parseFloat(getComputedStyle(p).lineHeight)*1.5) return;
    }
    throw Error("中央の案内の折り返し "+innerWidth+" "+phrase);
  },selector,phrase);
  // 呼びかけの代表例を検出。文章の自然さや説明の正しさは実画面と併せて判断する。
  function inspect(where,text) {
    assert.ok(text.trim(),where);
    assert.doesNotMatch(text,/マップへ|次のステージ|次のワールド/,where);
    assert.doesNotMatch(text,/(?:だよ|だね|できるよ|[るたすいんう]よ|てね|しよう|みよう|[打戻待持]とう|目指そう|めざそう|離そう|押そう|使おう|添えよう|がんばろう)(?:[。！？!?」]|$)/mu,where);
  }
  for(const [w,h] of [[320,568],[568,320],[834,1194],[1194,834]]){
    await send("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:true});
    await load(true,{opening:true});
    const before=await run(ui=>ui.data());
    inspect("タイトル",await read('$("#openingHint").innerText'));
    await tap("#shareGame");
    await checkPhrase("#shareDialog p","名前や記録は共有されません。");
    const scope=await read('$("#shareDialog p").innerText');
    inspect("公開版QR",scope);
    assert.match(scope,/公開版/);
    assert.match(scope,/記録.*共有されません/);
    await key("Escape");
    await tap("#openingPlayer");
    await checkPhrase("#players p","今の記録は残ります。");
    await tap("#profiles [aria-pressed=true] + .managePlayer");
    await run(ui=>ui.click("#resetPlayer"));
    const notice=await read('$("#resetWarning").innerText');
    inspect("プレイヤーの記録消去",notice);
    for(const word of ["練習日数","リプレイ","購入品","ドパ","名前","戻せません"]) assert.ok(notice.includes(word),word);
    assert.ok(await read('$("#resetDialog").open && document.activeElement===$("#resetCancel")'));
    await tap("#resetCancel");
    await tap("#resetScope .close");
    await tap("#players .close");
    await tap("#openingStart");
    assert.deepEqual(await run(ui=>ui.data()),before);
    await tap("#worlds");
    await checkPhrase("#destination","挑戦できる島へ移動します。");
    await key("Escape");
    for(const [button,box] of [["#help","#guideBody"],["#wallet","#customize"],["#lab","#arena"]]){
      await tap(button);
      const text=await read('document.querySelector("'+box+'").innerText');
      inspect(box,text);
      if(box==="#guideBody"){
        await tap("#guideNav button:nth-child(2)");
        const rules=await read('$("#guideRules").innerText');
        inspect("ルール",rules);
        assert.match(rules,/␣.*スペースを1回/);
        await tap("#guideNav button:last-child");
        inspect("設定",await read('$("#guideSettings").innerText'));
      }
      if(box==="#customize") {
        assert.match(await read('$(".toneShelf p").innerText'),/試聴は無料.*購入時/);
        assert.match(await read('$("#shopStatus").innerText'),/お試しは無料/);
        for(const section of [".keyboard",".partnerSkins",".sets"]){
          const labels=await run((_,s)=>Array.from(document.querySelectorAll("#customize "+s+" [data-try]"),b=>b.innerText),section);
          assert.ok(labels.length>0 && labels.every(t=>t===(section===".partnerSkins"?"無料試着":"無料で試す")),section);
        }
      }
      assert.ok(await read('(()=>{const el=document.querySelector("'+box+'");return el.clientWidth>0 && el.scrollWidth<=el.clientWidth+1})()'),box+" "+w);
      if(box==="#arena"){
        await checkPhrase("#arenaNote","スターは変わりません。");
        assert.match(await read('$("#arenaNote").innerText'),/指ガイド練習.*自己ベスト.*リプレイ/);
        await tap("[data-battle=training]");
        const guide=await read('$("#bossMenu p").innerText');
        inspect("指ガイド練習",guide);
        assert.match(guide,/上段.*ホームには指を戻すだけ/);
        assert.match(await read("trainingKeys()"),/^[QWERTYUIOP]{100}$/);
        await key("Escape");
      }
      await key("Escape");
    }
  }
  const tips=await run(()=>{
    const out=[];
    for(const [w,region] of worlds.entries()) for(const [i,s] of region.stages.entries()){
      choose(i,w);
      if(id()!==s.id) throw Error("島の選択 "+s.id);
      pickMode();
      out.push([s.id,$("#desc").innerText,$("#missionTip").innerText,$("#modes").innerText]);
      $("#difficulty").close();
    }
    return out;
  });
  assert.equal(tips.length,46);
  const last=tips.find(([id])=>id==="symbol-46");
  assert.match(last[2],/大文字・数字・記号.*半角スペース/);
  assert.doesNotMatch(last[2],/小文字/);
  const signal=await read('questions(symbolStages.at(-1)).join("")');
  for(const chars of [/[A-Z]/,/[0-9]/,/[@:]/,/ /]) assert.match(signal,chars);
  assert.doesNotMatch(signal,/[a-z]/);
  for(const [id,...lines] of tips) for(const text of lines) inspect(id,text);
  seeds.splice(0,seeds.length,{name:"Test",course:2,lastIsland:"0-0",records:{}});
  await load(true,{opening:true});
  const hint=await read('$("#openingHint").innerText');
  inspect("タイトルの初回案内",hint);
  await tap("#openingStart");
  await tap("#start");
  await tap("#modes button");
  await run(ui=>{ui.press("x");ui.press("f");});
  inspect("練習中の案内",await read('$("#message").textContent'));
  await tap("#back");
  await tap("#start");
  await tap("#modes button");
  inspect("上書き確認",await read('$("#restartNotice").innerText'));
  assert.ok(await read('$("#restartPrompt").open && document.activeElement===$("#keepAttempt")'));
  await key("Escape");
  await tap("#continue");
  assert.ok(await read("round.count===1 && round.mistakes===1"));
  assert.match(await read('$("#message").innerText'),/右の突起の j/);
  await run(ui=>{ui.press("j");ui.press("f");});
  // 最初の案内を終えた後、入力を待つときだけ出る声援。
  await delay(3850);
  assert.equal(await read('$("#message").innerText'),"一打ずつ、確実に");
  console.log("タイトル、消去・上書きの取消、共有範囲、46島の案内、縦横と狭幅 OK");
});
