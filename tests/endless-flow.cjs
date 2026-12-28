// 長文を何巡か打ち、実際のイベントと保存内容の両方を各節目で照合する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
checkInChrome(async({read,run,load,seeds,send,tap,key,delay})=>{
  const records=await read("Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,world:6,newRoute:true,records,
    lastIsland:"twin-40",dopa:{balance:17},bossBest:{eclipse1:{always:4321}}},
    {name:"Nova",records:{"0-0":2},dopa:{balance:21}});
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  await tap("#lab");
  // 章順だけ固定し「ん」を N で確定する打鍵が支給境界をまたぐようにする。
  await run(()=>{
    const fresh=endless.fresh, random=Math.random;
    endless.fresh=()=>{
      let state=53;
      Math.random=()=>(state=state*16807%2147483647)/2147483647;
      try {return fresh();} finally {Math.random=random; endless.fresh=fresh;}
    };
  });
  await tap("#endlessEntry");

  await run(ui=>{
    const art=window.trainerArt;
    if(!round.endless || !art || !$("#trainer")) throw Error("無限演習と訓練機");
    window.notice={hits:0,miss:0,sh:0,nn:0,skip:0};
    window.trainerArt=(type,d)=>{
      if(d.endless && type==="hit") notice.hits++;
      if(d.endless && type==="miss") notice.miss++;
      return art(type,d);
    };
    window.beforeRun={profiles:structuredClone(profiles)};
    // 他のプレイヤーには旧記録の移行印も書き込まない。
    delete beforeRun.profiles[1].growth;
    window.advance=end=>{
      const n=end-round.count;
      let hits=0;
      while(round.count<end && hits++<n*2+5) {
        const view=round.spell.view();
        let letter=view.next;
        if(view.kana==="し" && view.choices.includes("H") && letter==="I") {
          letter="H"; notice.sh++;
        }
        const prior=round.count;
        if(prior%97===21 && view.index===0) {
          const misses=round.mistakes;
          ui.press("x");
          if(round.count!==prior || round.combo!==0 || round.mistakes!==misses+1) throw Error("誤打で進捗");
        }
        ui.press(letter.toLowerCase());
        if(prior<28 && round.count>=28){
          if(round.od.level!==8 || round.lv!==2 || skyLevel()<3 || skyCanvas.hidden ||
              skyEnsemble.layout(round).join()!=="crown") throw Error("最初の交代で共演");
        }
        const units=round.count-prior;
        if(units===2 && view.kana==="ん") {
          notice.nn++;
          if(prior%100===99) notice.skip++;
        } else if((units!==1 && !(units===0 && letter==="H" && view.kana==="し")) || round.finished) {
          throw Error("通算の進行 "+prior);
        }
        const balance=ui.data().profiles[0].dopa.balance;
        if(balance!==17+100*Math.floor(round.count/100)) throw Error("保存時期 "+round.count+" "+balance);
      }
      if(round.count<end || round.count>end+1 || starCount()!==138 || round.boss) throw Error("通算 "+round.count);
    };
  });
  for(let n=0;n<12;n++) {
    await read('advance('+(100*n+99)+')');
    await read('advance('+(100*n+100)+')');
    await delay(26);
  }
  const report=await read('[round.count,notice.hits,notice.sh,notice.miss,round.mistakes,round.od.level,notice.nn,notice.skip,round.hits]');
  assert.equal(report[0],1200);
  assert.ok(report[2]>0 && report[1]===1200+report[2]-report[6] && report[7]>0 && report[8]===report[1],JSON.stringify(report));
  assert.ok(report[3]>0 && report[3]===report[4]);
  assert.equal(report[5],20);
  await key("Escape");
  const note=await read('$(".endlessNote").textContent');
  assert.match(note,/ページを閉じると.*再開できません/);
  assert.match(note,/保存済みのドパは残ります/);
  await tap("#endlessFinish");
  await tap("#endlessExit");
  await run(ui=>{
    const before=beforeRun.profiles[0], data=ui.data();
    if(JSON.stringify(data.profiles[1])!==JSON.stringify(beforeRun.profiles[1])) throw Error("別のプレイヤー");
    const current=data.profiles[0];
    if(before.bossBest?.eclipse1?.always!==4321 || JSON.stringify(before.records)!==JSON.stringify(current.records) ||
       JSON.stringify(before.bossBest)!==JSON.stringify(current.bossBest) ||
       Object.keys(current).some(k=>/replay/i.test(k)) || current.dopa.balance!==1217) throw Error("記録の分離");
  });
  await load();
  assert.equal(await read("ui.data().profiles[0].dopa.balance"),1217);
  console.log("規定1200打・別綴り・誤打通知・即時保存12回・終了後の再読込 OK");
});
