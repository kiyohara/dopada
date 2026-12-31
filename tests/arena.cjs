"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

checkInChrome(async({send,seeds,load,run,read,key,tap,delay})=>{
  const checkLayout=()=>run(()=>{
    const close=document.querySelector("#arena .close");
    const box=close.getBoundingClientRect();
    if(box.width<44 || box.height<44 || !close.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))
      throw Error("アリーナを閉じる操作域 "+innerWidth);
    const list=document.querySelector("#arenaList");
    const columns=innerWidth>=541 && innerHeight<=480 && list.childElementCount>1 ? 2 : 1;
    const arena=document.querySelector("#arena");
    if(arena.scrollWidth>arena.clientWidth+1 || arena.scrollHeight>arena.clientHeight+1)
      throw Error("一覧の見切れ "+innerWidth+"×"+innerHeight+" "+arena.scrollHeight+"/"+arena.clientHeight);
    const panel=document.querySelector("#arenaPanel");
    if(panel.scrollWidth>panel.clientWidth+1 || panel.scrollHeight>panel.clientHeight+1)
      throw Error("項目の見切れ "+innerWidth+"×"+innerHeight+" "+panel.scrollHeight+"/"+panel.clientHeight);
    for(const button of arena.querySelectorAll("button")) {
      const r=button.getBoundingClientRect();
      if(r.height<43 || button.scrollWidth>button.clientWidth+1 ||
         !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
        throw Error("操作域 "+innerWidth+" "+button.textContent);
    }
    const gap=parseFloat(getComputedStyle(list).rowGap);
    const buttons=[...list.children];
    const boxes=buttons.map(b=>b.getBoundingClientRect());
    for(const [i,b] of buttons.entries()) {
      const r=boxes[i];
      if(r.top<box.bottom && r.bottom>box.top && r.left<box.right && r.right>box.left)
        throw Error("閉じるボタンと入口の重なり "+innerWidth+" "+b.textContent);
      if(i%columns) {
        if(Math.abs(r.top-boxes[i-1].top)>1 || r.left<boxes[i-1].right)
          throw Error("左右の段ずれ "+innerWidth);
        continue;
      }
      const space=r.top-(i ? boxes[i-columns].bottom : list.getBoundingClientRect().top);
      if(Math.abs(space-(i ? gap : 0))>1)
        throw Error("同じ種目の間隔 "+innerWidth+" "+i+" "+space);
    }
    if(Math.abs(list.getBoundingClientRect().bottom-boxes.at(-1).bottom)>1)
      throw Error("末尾の余白 "+innerWidth);
  });
  async function selected(id) {
    assert.ok(await read(`$("#arenaTabs").getAttribute("role")==="tablist" &&
      $$('#arenaTabs [aria-selected="true"]').length===1 &&
      $$("#arenaTabs button").every(b=>b.getAttribute("role")==="tab" &&
        b.getAttribute("aria-controls")==="arenaPanel" && b.tabIndex===(b.id==="${id}"?0:-1)) &&
      $("#${id}").ariaSelected==="true" && $("#arenaPanel").getAttribute("role")==="tabpanel" &&
      $("#arenaPanel").getAttribute("aria-labelledby")==="${id}"`),id);
  }
  seeds.splice(0,seeds.length,{name:"Test0",world:2,records:records(20),
    bossBest:{training:{always:7654},keys:{always:10000,delay:0},words:{none:8901},eclipse1:{delay:2345}}},{name:"Test1",records:{}});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[375,667],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#lab");
    await checkLayout();
    await selected("arenaPractice");
    await run(ui=>{
      ui.focus("#arenaPractice");
      if(ui.text("[data-battle=training] .arenaScores")!=="自己ベスト7,654点" ||
         document.querySelector("[data-battle=eclipse1]")) throw Error("練習の表示");
    });
    await key("ArrowRight",true);
    await selected("arenaBoss");
    await checkLayout();
    await run(ui=>{
      ui.focus("#arenaBoss");
      if(document.querySelector("#arenaList [data-battle=eclipse1]")) throw Error("旧戦の混在");
      const scores=key=>ui.text('[data-battle="'+key+'"] .arenaScores');
      if(document.querySelector("[data-battle=training]") ||
        scores("keys")!=="ノーマル10,000点ハード0点マスター未挑戦" ||
        scores("words")!=="ノーマル未挑戦ハード未挑戦マスター8,901点" ||
        scores("eclipse1")!=="ノーマル未挑戦ハード2,345点マスター未挑戦") throw Error("戦い別の難易度と点数");
      if(document.querySelector("#arena p").getBoundingClientRect().bottom>innerHeight)
        throw Error("補足文の見切れ "+innerWidth);
      for(const el of document.querySelectorAll("#arenaList button")) {
        const b=el.getBoundingClientRect();
        for(const cell of el.querySelectorAll(".arenaScores span")) {
          if(cell.scrollWidth>cell.clientWidth+1) throw Error("成績の重なり "+innerWidth+" "+cell.textContent);
        }
        if(b.height<43 || b.bottom>innerHeight || b.top<0 || el.scrollWidth>el.clientWidth+1)
          throw Error("入口の配置 "+innerWidth+" "+el.textContent);
      }
    });
    await key("Tab");
    await run(ui=>ui.focus("[data-battle=keys]"));
    await key("ArrowDown",true);
    await run(ui=>ui.focus("[data-battle=words]"));
    await key("Enter",true);
    assert.ok(await read('document.querySelector("#bossMenu").open'));
    await key("Escape",true);
    await selected("arenaBoss");
    await run(ui=>ui.focus("[data-battle=words]"));
    await key("ArrowLeft");
    await selected("arenaPractice");
    await key("Escape");
    await run(ui=>ui.map(60));
    await tap("#lab");
    await tap("#arenaBoss");
    await tap("[data-battle=eclipse1]");
    await run(ui=>{
      const selector='#bossModes [data-mode=delay] small', cell=document.querySelector(selector);
      const box=cell.getBoundingClientRect();
      if(!cell.checkVisibility() || box.top<0 || box.bottom>innerHeight ||
         !cell.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)) ||
         ui.text(selector)!=="最高2,345点") throw Error("旧戦のハードの最高点 "+innerWidth);
    });
    await key("Escape");
    await run(ui=>ui.focus("[data-battle=eclipse1]"));
    await key("Escape");
    await run(ui=>ui.map(60));
  }
  await send("Emulation.setDeviceMetricsOverride",{width:320,height:568,deviceScaleFactor:1,mobile:true});
  await run(ui=>{
    const map=document.querySelector("#map");
    map.scrollTop=155;
    const before=map.scrollTop;
    ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=keys]");ui.click("#bossModes button");
    ui.press(ui.nextKey());ui.click("#back");ui.click("#bossLeave");
    if(Math.abs(map.scrollTop-before)>1) throw Error("高度の復元");
    ui.click("#lab");ui.click("#arenaBoss");
    if(!ui.text("[data-battle=keys] b").includes("再開ノーマル1/200") ||
       !ui.text("[data-battle=keys]").includes("10,000点")) throw Error("中断と記録の併記");
    ui.click("[data-battle=words]");
    ui.click("#bossModes button:nth-child(2)");
    ui.click("#back");ui.click("#bossLeave");ui.click("#lab");ui.click("#arenaBoss");
    if(!ui.text("[data-battle=words] b").includes("再開ハード0/216") ||
       !ui.text("[data-battle=words] .arenaScores").includes("ハード中断中マスター8,901点")) throw Error("中断した難度の識別");
    const pending=document.querySelectorAll("#arenaList .pending");
    if(pending.length!==2) throw Error("中断した戦いの件数");
    for(const el of pending) {
      const box=el.getBoundingClientRect(), resume=el.querySelector("b").getBoundingClientRect();
      const scores=el.querySelector(".arenaScores").getBoundingClientRect();
      if(resume.top<box.top || resume.left<box.left || resume.right>box.right || resume.bottom>scores.top ||
         scores.bottom>box.bottom || scores.left<box.left || scores.right>box.right) throw Error("再開と成績の配置");
    }
    ui.click("#arena .close");
    ui.click("#bossGate");ui.click("#bossContinue");
    if(ui.text("#count")!=="1") throw Error("共通の続き");
    ui.click("#back");ui.click("#bossLeave");ui.player(1);ui.click("#lab");
    if(!document.querySelector("#arenaTabs").hidden || ui.text("#arenaList").includes("巨影") || bossReady("keys") ||
       document.querySelector("[data-battle=eclipse1]") || ui.text("#arenaList").includes("再開") ||
       ui.text("[data-battle=training] .arenaScores")!=="自己ベスト未挑戦") throw Error("未解放・他プレイヤー");
  });
  const entries=()=>read('$$("#arenaList button").map(b=>(b.dataset.battle || b.id)+(b.disabled?"?":""))');
  const initial=["endlessEntry","training"];
  assert.deepEqual(await entries(),initial);
  await key("Escape");
  for(const [width,height] of [[1194,834],[834,1194],[568,320],[320,568]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await tap("#lab");
    assert.deepEqual(await entries(),initial);
    await checkLayout();
    await tap("#arena .close");
    assert.ok(await read('!$("#arena").open && !round'));
  }
  // 各節目の直前・直後。点数だけでは経路を進めず、未解放の入口は生成しない。
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  for(const n of [9,10,11,12,19,20,29,30,31,32,38,39,40,45,46]) {
    seeds.splice(0,seeds.length,{name:"Test",newRoute:true,course:2,records:Object.fromEntries(ids.slice(0,n).map(id=>[id,1]))});
    await load(true);
    const before=await run(ui=>ui.data());
    await tap("#lab");
    assert.deepEqual(await entries(),n<40 ? initial : ["endlessEntry","endlessMixEntry","training"]);
    if(n>=40) assert.equal(await read('$("#endlessMixEntry").textContent.includes("時刻")'),n===46);
    assert.deepEqual(await read('$$("#arenaTabs button").map(b=>b.innerText)'),
      n<10 ? [] : n<32 ? ["練習","ボス"] : ["練習","ボス","おまけ"]);
    if(n>=10) {
      await selected("arenaPractice");
      await tap("#arenaBoss");
      await selected("arenaBoss");
      const expected=[n<12?"keys?":"keys"];
      if(n>=20) expected.push("words");
      if(n>=30) expected.push("story");
      if(n>=39) expected.push("orrery?");
      if(n>=46) expected.push("signal");
      assert.deepEqual(await entries(),expected,n+"島クリア");
      if(n===10 || n===12) {
        await checkLayout();
        if(n===10) assert.match(await read('$("[data-battle=keys] b").innerText'),/七星の階段.*12島/);
        await key("ArrowDown");
        await run((ui,focus)=>ui.focus(focus),n===10?"#arenaPanel":"[data-battle=keys]");
        if(n===10) {
          await key("Enter");
          assert.ok(await read('$("#arena").open && !$("#bossMenu").open'));
        }
      }
      if(n>=32) {
        await key("ArrowRight");
        await selected("arenaBonus");
        assert.deepEqual(await entries(),["calcGate"]);
        await key("Tab");await key("Enter");
        assert.ok(await read('$("#calculation").open'));
        await key("Escape");
        await delay(90);
        await selected("arenaBonus");
        await run(ui=>ui.focus("#calcGate"));
      }
    }
    await key("Escape");
    await run(ui=>ui.focus("#lab"));
    assert.deepEqual(await run(ui=>ui.data()),before);
  }
  // 低い横画面でも見出しの下に全入口を収める。予告だけの段と全解放時も確認。
  await send("Emulation.setDeviceMetricsOverride",{width:568,height:320,deviceScaleFactor:1,mobile:true});
  for(const [n,score] of [[10,1],[39,1],[46,3]]) {
    seeds.splice(0,seeds.length,{name:"Test",newRoute:true,course:2,records:Object.fromEntries(ids.slice(0,n).map(id=>[id,score]))});
    await load(true);
    await tap("#lab");
    await tap("#arenaBoss");
    await checkLayout();
    await run(()=>{
      const frame=document.querySelector("#arena").getBoundingClientRect();
      for(const button of document.querySelectorAll("#arenaList button")) {
        const r=button.getBoundingClientRect();
        if(r.top<frame.top || r.bottom>frame.bottom || r.height<44)
          throw Error("横画面で入口の見切れ "+button.textContent);
      }
    });
    await key("Escape");
  }
  // 狭く低い画面では一覧だけスクロールし、最後の戦いからも切り替えられる。
  await send("Emulation.setDeviceMetricsOverride",{width:430,height:320,deviceScaleFactor:1,mobile:true});
  await tap("#lab");await tap("#arenaBoss");
  for(let i=0;i<5;i++) await key("ArrowDown");
  await run(ui=>{
    ui.focus("[data-battle=signal]");
    for(const s of ["#arena .close","#arenaBoss","[data-battle=signal]"]) {
      const el=document.querySelector(s), r=el.getBoundingClientRect();
      if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) throw Error("一覧のスクロール "+s);
    }
  });
  await key("ArrowRight");
  await selected("arenaBonus");
  await tap("#arenaPractice");
  await selected("arenaPractice");
  await tap("[data-battle=training]");
  await key("Escape");
  await selected("arenaPractice");
  await run(ui=>ui.focus("[data-battle=training]"));
  console.log("アリーナのタブ・配置・移動・高度・共通の続き・予告・未解放 OK");
});
