"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,read,run,load,seeds,tap,key,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,...[40,46,39].map((n,i)=>({
    name:"Test"+i,course:2,records:Object.fromEntries(ids.slice(0,n).map(id=>[id,1]))
  })));
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await size(1194,834);
  await load(true);
  await run(()=>{
    // 最初の章を固定。2周目も同じ章から出題しない。
    Math.random=()=>.999;
    window.stroke=(key,code,shiftKey=false)=>document.body.dispatchEvent(new KeyboardEvent("keydown",{
      key,code:code || (/^[A-Z]$/.test(key)?"Key"+key:/^\d$/.test(key)?"Digit"+key:""),shiftKey,bubbles:true
    }));
    window.advance=n=>{
      for(let i=0;i<2*n && round.count<n;i++) {
        const {next,kana,choices}=round.spell.view();
        const letter=kana==="し" && choices.includes("H") ? "H" : next;
        const mistakes=round.mistakes;
        stroke(letter);
        if(round.mistakes!==mistakes || !$("#romajiReading .current") || !$("#target .current") ||
           round.count>=72 && !round.od.full || round.earned!==100*Math.floor(round.count/100))
          throw Error("章の進行と支給 "+round.count+" "+letter);
      }
      if(round.count<n) throw Error("進行停止");
    };
  });
  const suspend=async()=>{
    await key("Escape");
    await tap("#endlessSuspend");
    assert.ok(await read('!round && $("#arena").open && !$("#shiftLayout")'));
  };
  await tap("#lab");
  await tap("#endlessMixEntry");
  assert.ok(await read('round.mixed && round.spell.view().next==="3" && !$("#keyboard .active")'));
  await key(" ");
  assert.equal(await read('$("#keyboard .active").dataset.key'),"3");
  await run(()=>{
    stroke("3","Numpad3");
    stroke("#","Digit3",true);
    if(round.count || round.mistakes!==1) throw Error("数字段の判定");
    stroke("3");
    if(round.count!==1 || $("#keyboard .active")) throw Error("数字から記号");
    advance(5);
  });
  await key(" ");
  assert.ok(await read('$(".needShift").dataset.side==="ShiftRight" && $("#keyboard .active").dataset.key==="1"'));
  await run(()=>{stroke("!","Digit1",true);advance(99);});
  assert.ok(await read('!round.earned && !profiles[current].days && round.count===99'));
  await suspend();
  await run(ui=>ui.focus("#endlessMixEntry"));
  await tap("#endlessEntry");
  await run(()=>{if(round.mixed || round.count) throw Error("通常版との混在");advance(12);});
  await suspend();
  await run(ui=>ui.focus("#endlessEntry"));
  await tap("#endlessMixEntry");
  await run(ui=>{
    if(round.count!==99 || round.spell.typed.length!==round.hits) throw Error("Lv.2の再開");
    advance(100);
    if(ui.data().profiles[0].dopa.balance!==100 || ui.data().profiles[0].days.length!==1) throw Error("初回支給");
  });
  await suspend();
  await key("Escape");
  await run(ui=>{ui.player(2);ui.click("#lab");if($("#endlessMixEntry")) throw Error("第39島");});
  await key("Escape");
  await run(ui=>ui.player(1));
  for(const [w,h] of [[320,568],[568,320],[834,1194],[1194,834]]) {
    await size(w,h);
    await tap("#lab");
    await run(()=>{
      if($("#arenaList").textContent.includes("続き") || !$("#endlessMixEntry").textContent.includes("時刻"))
        throw Error("第46島と別のプレイヤー");
      for(const el of $$("#arenaList button")) {
        const b=el.getBoundingClientRect();
        if(b.height<44 || el.scrollWidth>el.clientWidth+1 || b.bottom>innerHeight ||
           !el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) throw Error("入口 "+innerWidth);
      }
    });
    await key("Escape");
  }
  await tap("#lab");await tap("#endlessMixEntry");
  await run(()=>{advance(7);if(round.spell.view().next!==":") throw Error("時刻");});
  await tap("#recallHint");
  assert.ok(await read('$("#keyboard .active").dataset.key===":" && !$(".needShift")'));
  await key("Tab");
  await tap("#shiftLayout");
  assert.ok(await read('$("#keyboard .active").dataset.key===";" && $(".needShift").dataset.side==="ShiftLeft"'));
  for(const [w,h] of [[320,568],[568,320],[834,1194],[1194,834]]) {
    await size(w,h);await delay(60);
    await run(()=>{
      for(const s of ["#romajiReading","#target .current","#finger","#message","#keyboard"]) {
        const el=$(s), r=el.getBoundingClientRect();
        if(!r.width || r.left< -1 || r.right>innerWidth+1 || r.bottom>innerHeight+1 || el.scrollWidth>el.clientWidth+1)
          throw Error("案内の範囲 "+s+" "+innerWidth);
      }
    });
  }
  await run(()=>{
    stroke(":","Semicolon",true);
    if(round.count!==8 || $(".needShift") || $("#keyboard .active")) throw Error("USの時刻");
  });
  await key("Escape");
  await run(()=>{
    $("#endlessHint").value="none";
    $("#endlessHint").dispatchEvent(new Event("change"));
  });
  await key("Escape");
  await key(" ");
  await run(()=>{
    stroke("4");
    if(round.count!==8 || !round.missed || !$("#recallHint").hidden || $("#keyboard .active") ||
       !$("#target .current.masked")) throw Error("ヒントなしでの誤打");
  });
  // 両範囲で全章を実打。文節の区切りは消費せず、綴りの差は規定打数に含めない。
  for(const player of [1,0]) {
    const seen=new Set();
    for(let i=0;i<8;i++) {
      const text=await run(()=>{
        const sentence=round.readings.join(" ");
        if(round.sequence.includes(" ")) throw Error("入力用の空白が混在");
        advance(round.offset+round.sequence.length);
        if(round.spell.typed || round.log || round.finished) throw Error("次の章");
        return sentence;
      });
      seen.add(text);
    }
    assert.equal(seen.size,8);
    const text=[...seen].join("");
    for(const c of "0123456789.,!?-/") assert.ok(text.includes(c),c);
    for(const c of '()"+=@:') assert.equal(text.includes(c),!!player,c);
    await run((ui,i)=>{
      const data=ui.data().profiles[i];
      if(data.days.length!==1 || data.dopa.balance!==round.earned || round.earned<1000 ||
         starCount()!==(i?46:40) || Object.keys(data).some(k=>/Replay|endless/.test(k))) throw Error("演習以外への影響");
    },player);
    await suspend();await key("Escape");
    if(player) {
      await run(ui=>ui.player(0));await tap("#lab");await tap("#endlessMixEntry");
      assert.ok(await read('round.count===100 && attempts().get("endless").count===12'));
    }
  }
  await run(ui=>{
    const previous=attempts().get("endlessMix"), text=previous.readings;
    if(!passExam(7)) throw Error("第46島までの飛び級");
    ui.click("#lab");ui.click("#endlessMixEntry");
    if(round!==previous || round.readings!==text) throw Error("拡張で途中の章が変化");
    advance(round.offset+round.sequence.length);
    if(!round.readings[0].includes("(7)")) throw Error("次の章から拡張");
    ui.click("#back");ui.click("#endlessFinish");ui.click("#endlessExit");
    ui.focus("#endlessMixEntry");
    if(attempts().has("endlessMix") || attempts().get("endless").count!==12) throw Error("終了の分離");
    ui.click("#endlessMixEntry");
    if(round.count || round.earned) throw Error("再入場");
    ui.click("#back");ui.click("#endlessSuspend");ui.click("#arena .close");
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");
    ui.click("#resetIslands");ui.click("#resetConfirm");ui.click("#lab");
    if($("#endlessMixEntry") || attempts().size || !profiles[0].dopa.balance || profiles[0].days.length!==1)
      throw Error("進行だけをやり直す");
    ui.click("#arena .close");ui.player(1);
    if(!attempts().get("endlessMix")?.count) throw Error("別プレイヤーの続き");
  });
  console.log("無限演習場 Lv.2・全章・記号とShift・中断分離・支給・進行初期化 OK");
});
