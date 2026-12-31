"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,load,run,read,send,delay,tap,key})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const full={course:2,records:Object.fromEntries(ids.map(id=>[id,3])),lastIsland:ids[11]};
  const old=await read('({v:1,mode:"none",stars:114,questions:orrery.sequence,events:Array.from(orrery.sequence,()=>[0,0])})');
  seeds.splice(0,seeds.length,
    {...full,name:"Test0",bossBest:{keys:{always:0},words:{delay:1},story:{none:10000}},orreryReplay:old},
    {...full,name:"Test1",bossBest:{training:{always:1},eclipse1:{none:100},signal:{none:100},keys:{none:-1}},
      bossClears:["training","eclipse1","signal"],orreryReplay:{...old,events:old.events.slice(1)}});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await load(true);
  const marks=()=>read('$$(".bossMark").map(m=>m.parentElement.id).sort()');
  assert.deepEqual(await marks(),["bossGate","orreryGate","storyGate","wordGate"]);
  const {nodes}=await send("Accessibility.getFullAXTree");
  assert.equal(nodes.filter(n=>n.role.value==="button" && n.name.value?.includes("完走済み")).length,4);
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320],[430,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(170);
    await run((ui,ids)=>{
      for(const [selector,n] of [["#bossGate",12],["#wordGate",20],["#storyGate",30],["#orreryGate",40]]) {
        centerAscent(ids[n-1]);
        const button=$(selector),mark=button.querySelector(".bossMark");
        const r=mark.getBoundingClientRect(),m=$("#map").getBoundingClientRect();
        const label=button.querySelector("b").getBoundingClientRect();
        if(r.width<22 || r.left<m.left || r.top<m.top || r.right>m.right || r.bottom>m.bottom ||
          (r.right>label.left && r.bottom>label.top) || !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          throw Error("剣の配置 "+selector+" "+innerWidth+"×"+innerHeight);
      }
    },ids);
  }
  await tap("#orreryGate");
  await run(ui=>{
    ui.click("#bossMenu .eraseReplay");ui.click("#eraseConfirm");ui.click("#bossMenu .close");
    if(ui.data().profiles[0].orreryReplay) throw Error("録画の削除");
  });
  await load();
  assert.equal((await marks()).length,4,"旧録画を削除後も完走");
  await run(ui=>ui.player(1));
  assert.deepEqual(await marks(),[],"練習・旧戦・通信戦・不正記録の除外");
  await run(ui=>{
    ui.click("#bossGate");ui.click("#bossModes button");
    ui.press(ui.nextKey());ui.click("#back");ui.click("#bossLeave");
  });
  assert.deepEqual(await marks(),[]);
  assert.equal(await read('$("#bossGate small").textContent'),"つづきあり");
  await key("Enter");
  await run(ui=>{
    ui.click("#bossContinue");
    for(let i=1;i<200;i++) ui.press(ui.nextKey());
    if(!$("#bossResult.reference[open]") || ui.data().profiles[1].bossBest?.keys) throw Error("参考点");
    ui.click("#bossResult .eraseReplay");ui.click("#eraseConfirm");ui.click("#bossReturn");
  });
  await load();
  assert.deepEqual(await marks(),["bossGate"]);
  await run(ui=>{
    ui.click("#bossGate");ui.click("#bossModes button");ui.click("#back");ui.click("#bossLeave");
    if(!$("#bossGate").getAttribute("aria-label").includes("完走済み　つづきあり")) throw Error("再挑戦の続き");
    ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");
  });
  assert.deepEqual(await marks(),[]);
  assert.ok(await read('!ui.data().profiles[1].bossClears && $("#bossGate").hidden'));
  await run(ui=>ui.player(0));
  assert.equal((await marks()).length,4);
  // 総合戦の再解放待ちは、既存の記録があっても必要数だけを案内。
  const locked=Object.fromEntries(ids.slice(0,39).map((id,i)=>[id,i<37?3:1]));
  seeds.splice(0,seeds.length,{name:"Test0",course:2,records:locked,orreryReplay:old});
  await load(true);
  assert.ok(await read('$("#orreryGate[aria-disabled=true] small .starSymbol") && !$("#orreryGate .bossMark")'));
  // 録画を外した再保存が成功した場合に限り、参考点の完走も確定。
  seeds[0]={name:"Test0",course:2,records:Object.fromEntries(ids.slice(0,12).map(id=>[id,1]))};
  for(const failAll of [true,false]) {
    await load(true);
    await run((ui,failAll)=>{
      ui.click("#bossGate");ui.click("#bossModes button");ui.press(ui.nextKey());
      ui.click("#back");ui.click("#bossResume");
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k===saveKey && (failAll || JSON.parse(v).profiles[0].keysReplay)) throw Error("容量不足");
        return write.call(this,k,v);
      };
      try {for(let i=1;i<200;i++) ui.press(ui.nextKey());}
      finally {Storage.prototype.setItem=write;}
      if(!$("#bossResult.reference[open]") || ui.data().profiles[0].keysReplay ||
          ui.data().profiles[0].bossBest || !ui.text("#bossResult").includes("保存できません")) throw Error("保存失敗");
      ui.click("#bossReturn");
    },failAll);
    assert.deepEqual(await marks(),failAll?[]:["bossGate"]);
    await load();
    assert.deepEqual(await marks(),failAll?[]:["bossGate"]);
  }
  console.log("4入口の剣・読み上げ・5寸法・0点・旧録画・削除・中断と参考点・切替・リセット・保存失敗 OK");
});
