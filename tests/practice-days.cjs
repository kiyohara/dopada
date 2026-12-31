// node tests/practice-days.cjs  使い捨ての保存領域で、日をまたぐ完走・再試行を検査する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,read,run,tap,key,load})=>{
  const days=Array.from({length:30},(_,i)=>20010101+i);
  seeds.splice(0,seeds.length,{name:"Test",course:2,records:{}},
    {name:"Guest",course:2,days,records:{}});
  const saved=()=>read("ui.data().profiles[current].days || []");
  const latest=()=>read('$("#dayDetails .dayLast b").textContent');
  const date=day=>run((ui,d)=>{
    const Real=window.clockBase ??= Date;
    window.Date=class extends Real {
      constructor(...args) { super(...(args.length ? args : [2000,1,d,0,1])); }
    };
  },day);
  const island=()=>run(ui=>{
    startStage();
    for(const letter of round.sequence) ui.press(letter);
    if(!round.finished) throw Error("島完走");
  });

  await load(true);
  assert.deepEqual(await saved(),[]);
  await run((ui,dates)=>{
    const {profile,award,stage}=window.practiceDays;
    const sample=profile([20000229,20000229,20010229,20000001,20010431,0,null,"20000101"]);
    if(String(sample)!=="20000229") throw Error("日付の検証");
    for(let n=0;n<=30;n++) {
      const goals=[1,2,3,5,7,10,14,20,30];
      if(stage({days:dates.slice(0,n)})!==goals.filter(x=>x<=n).length) throw Error("段階 "+n);
    }
    for(const reason of [{playback:{}},{exam:true},{trial:true},{finished:false},{endless:true}]) {
      if(award({},{sequence:["F"],count:1,finished:true,...reason})) throw Error("対象外の加算");
    }
  },days);
  for(const [width,height] of [[320,650],[430,310],[568,320],[834,1194],[1194,834]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await run(()=>{
      const rects=[];
      for(const node of document.querySelectorAll("header > *")) {
        const b=node.getBoundingClientRect();
        if(!b.width) continue;
        if(b.left< -1 || b.right>innerWidth+1 || b.bottom>$("#map").getBoundingClientRect().top+1 ||
          rects.some(r=>b.left<r.right-1 && b.right>r.left+1 && b.top<r.bottom-1 && b.bottom>r.top+1))
          throw Error("操作の重なり "+node.id+" "+innerWidth);
        rects.push(b);
      }
    });
  }
  await tap("#practiceDays");
  assert.ok(await read('$("#dayDetails").open && $("#dayDetails").textContent.includes("合計 0日")'));
  assert.equal(await latest(),"記録なし");
  await key("Escape");
  assert.ok(await read('!$("#dayDetails").open && !round'));
  for(const [day,n] of [[28,1],[28,1],[29,2],[28,2]]) {
    await date(day);
    await island();
    assert.equal((await saved()).length,n);
    await load();
    assert.equal(await latest(),n===1?"2000年2月28日":"2000年2月29日");
  }
  await run(ui=>{
    switchPlayer(1);
    if(ui.text("#practiceDays")!=="練習日数30日" || ui.text(".dayLast b")!=="2001年1月30日") throw Error("切替");
    startStage();
    if($("#daySky").dataset.stage!=="9" || !$("#daySky i")) throw Error("天の川");
    round.playback={};
    delete round.dayStage;
    practiceDays.sync();
    if($("#daySky").children.length) throw Error("旧録画に現在の星座");
    round.dayStage=3;
    practiceDays.sync();
    if($("#daySky").dataset.stage!=="3" || $("#daySky i")) throw Error("録画の星座");
  });
  await load();
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await run(ui=>{
    startStage();
    if(getComputedStyle($("#daySky i")).animationName!=="none") throw Error("低減");
    showMap(0);
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");
    if(ui.text("#practiceDays")!=="練習日数0日" || ui.text(".dayLast b")!=="記録なし") throw Error("初期化");
    switchPlayer(0);
    if(ui.text("#practiceDays")!=="練習日数2日") throw Error("初期化の波及");
  });
  await date(27);
  await run(ui=>{
    battle.showMenu("training");
    ui.click("#bossModes button");
    for(const letter of round.sequence) ui.press(letter);
    if(!round.finished) throw Error("指ガイド完走");
  });
  assert.deepEqual(await saved(),[20000228,20000229,20000227]);
  await load();
  assert.equal(await latest(),"2000年2月29日");
  await date(26);
  await tap("#lab");
  await tap("#endlessEntry");
  const advance=n=>run((ui,n)=>{
    for(let i=0;round.count<n && i<300;i++) ui.press(round.spell.view().next);
    if(round.count<n) throw Error("無限入力");
  },n);
  await advance(99);
  assert.equal((await saved()).length,3);
  await read('window.put=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error("full")};true');
  await advance(100);
  assert.equal(await read("profiles[current].days.length"),3);
  await date(25);
  await read("Storage.prototype.setItem=window.put;true");
  await tap("#back");
  assert.deepEqual(await saved(),[20000228,20000229,20000227,20000226]);
  await tap("#endlessResume");
  await advance(200);
  assert.deepEqual(await saved(),[20000228,20000229,20000227,20000226,20000225]);
  assert.equal(await read('$("#daySky").dataset.stage'),"4");
  // 競合したとき、他の画面が保存した練習日を上書きしない。
  await load();
  await date(24);
  await run(ui=>{
    const other=ui.data();
    other.profiles[current].days.push(20000223);
    localStorage.setItem(saveKey,JSON.stringify(other));
  });
  await island();
  assert.ok(await read("saveConflict && profiles[current].days.length===5"));
  assert.equal((await saved()).at(-1),20000223);
  // 日数の名前・次の節目・達成後の記録を、画面から開き直して検査する。
  for(const [n,now,next,goal,width,height] of [
    [0,"","星の起源",1,320,568],[1,"星の起源","星の雫",2,834,1194],
    [2,"星の雫","三つ星",3,568,320],[3,"三つ星","流星の道",5,320,568],
    [21,"金の星座","天の川",30,834,1194],[29,"金の星座","天の川",30,1194,834],
    [30,"天の川","",null,320,568],[31,"天の川","",null,430,310]
  ]) {
    seeds.splice(0,seeds.length,{name:"Test",course:2,records:{},days:Array.from({length:n},(_,i)=>20010101+i)});
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    const before=await saved();
    await tap("#practiceDays");
    const [total,growth,body]=await run(()=>{
      const d=$("#dayDetails"), close=d.querySelector(".close"), b=close.getBoundingClientRect();
      if(!d.open || !close.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)) ||
        d.scrollWidth>d.clientWidth+1 || d.getBoundingClientRect().bottom>innerHeight+1)
        throw Error("日数の幅と閉じる操作 "+innerWidth);
      const result=[d.querySelector("strong").innerText,d.querySelector(".dayGrowth").innerText,d.innerText];
      const last=d.querySelector(".dayLast").getBoundingClientRect();
      if(!last.height || last.top<d.querySelector("strong").getBoundingClientRect().bottom-1 ||
         last.bottom>d.querySelector(".dayChart").getBoundingClientRect().top+1 ||
         last.bottom>d.getBoundingClientRect().bottom) throw Error("最終練習日の配置 "+innerWidth);
      d.scrollTop=d.scrollHeight;
      if(d.lastElementChild.getBoundingClientRect().bottom>d.getBoundingClientRect().bottom+1)
        throw Error("日数の説明の末尾");
      return result;
    });
    assert.equal(total.replace(/\s+/g,""),"合計"+n+"日"+now);
    assert.ok(body.replace(/\s+/g,"").includes("最後に練習した日"+(n?"2001年1月"+n+"日":"記録なし")));
    if(next) {
      assert.ok(growth.includes(next) && growth.includes("合計"+goal+"日"),growth);
    } else {
      assert.match(growth,/完成/);
    }
    assert.match(body,/30日[^。\n]*後も[^。\n]*日数の記録は続きます/);
    for(const word of ["島","ボス戦","指ガイド練習","無限演習場","規定100打","星座","流星"])
      assert.ok(body.includes(word),word);
    assert.match(body,/(?:同じ日|同日|1日).{0,4}1回/);
    assert.match(body,/(?:連続|毎日).{0,10}(?:不要|必要.{0,2}ありません)/);
    assert.match(body,/両側|左右/);
    assert.doesNotMatch(body,/よ[。！]|しよう|目指そう|星のたね|星のしずく/);
    await key("Escape");
    assert.deepEqual(await saved(),before);
    if(n===30) {
      await date(15);
      await island();
      assert.equal((await saved()).length,31);
      await load();
      assert.equal(await read('$("#practiceDays b").textContent'),"31日");
    }
  }
  // 旧記録に順序の違いや無効な日付があっても、表示のために書き戻さない。
  for(const [raw,total,last] of [
    [[20010229,20010431,null,"20020202"],0,"記録なし"],
    [[20000229,20001231,20001231,20000101,20010229],3,"2000年12月31日"]
  ]) {
    seeds.splice(0,seeds.length,{name:"Test",course:2,records:{},days:raw});
    await send("Emulation.setDeviceMetricsOverride",{width:320,height:568,deviceScaleFactor:1,mobile:true});
    await load(true);
    await tap("#practiceDays");
    assert.equal(await latest(),last);
    assert.equal(await run(ui=>ui.text("#practiceDays")),"練習日数"+total+"日");
    assert.ok(await read('$("#dayDetails").scrollWidth<=$("#dayDetails").clientWidth+1'));
    await key("Escape");
    assert.deepEqual(await saved(),raw);
  }
  console.log("練習日数・最終練習日・星座・中断と保存再試行 OK");
});
