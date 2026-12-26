"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,send,run,read,load,key,delay,tap})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const player=n=>({name:"Test"+n,records:Object.fromEntries(ids.slice(0,n).map(k=>[k,3]))});
  const other={...player(29),name:"Test1"};
  seeds.splice(0,seeds.length,player(30),other);
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(1194,834);
  await load(true);
  await run(ui=>{
    ui.map(90,"amber-31");
    ui.click("#lab");
    if($("#calcGate") || !bossReady("story")) throw Error("初期解放");
    $("#arena").close();
  });
  const tasks=["566547744567765454676754","129038831209093212893081","1234567890098765432124681357","a1j7f4k8star5nova6m2n3sky90"];
  let midway;
  for(const [index,letters] of tasks.entries()) {
    await run((ui,index,letters)=>{
      const num=31+index;
      const check=(ok,msg)=>{if(!ok) throw Error(num+" "+msg)};
      const press=k=>document.body.dispatchEvent(new KeyboardEvent("keydown",{key:k,bubbles:true,
        code:/\d/.test(k)?"Digit"+k:"Key"+k.toUpperCase()}));
      check($$("#islands button").length===num,"未到達の島");
      const selector='[data-stage="amber-'+num+'"]';
      if(id()!=="amber-"+num) ui.click(selector);
      const cues=[], sound=window.dopadaSound;
      window.dopadaSound=(type,data)=>{
        if(["start","hit","finish"].includes(type)) cues.push([type,data.music,data.od?.level]);
        sound(type,data);
      };
      ui.click("#start");
      ui.click("#modes button:nth-child(3)");
      check(round.sequence.join("").toLowerCase()===letters && !$(".key.active"),"出題・マスター");
      press(letters[0]); press("0");
      check(round.count===1 && round.mistakes===1,"誤打");
      ui.click("#back");
      ui.click("#start");
      ui.click("#continue");
      check(round.count===1 && round.mistakes===1,"中断復帰");
      for(const k of letters.slice(1)) {
        check(ui.text("#target .current")===k,"お題 "+k);
        press(k);
      }
      check(cues[0][0]==="start" && cues.at(-1)[0]==="finish" &&
        cues.every(([,music])=>music==="amber") &&
        [...new Set(cues.map(c=>c[2]))].join()==="1,2,3,4,5,6,7,8","数字世界の曲と昇格");
      check(round.finished && round.log===null && starCount()===num*3,"成績");
      check(ui.text("#summary").includes("全34島")===(num===34),"全島達成");
      check(ui.text("#summary").includes("軌道計算室")===(num===32),"解放案内");
      check(!!$("#routes button")===(num!==34),"次の島");
      if (num===34) {
        check($("#finale[open]")?.dataset.kind==="perfect","完全達成の終幕");
        return;
      }
      ui.click("#return");
      ui.click("#lab");
      check(!!$("#calcGate")===(num>=32),"計算の入口");
      $("#arena").close();
    },index,letters);
    if (index===1) midway=await run(ui=>ui.data().profiles);
    if (index===3) {
      await delay(450);
      await key("Escape");
      await delay(450);
      if(await read('!!$("#finale[open]")')) await key("Escape");
      await delay(450);
      await run(ui=>{
        ui.click("#return");ui.click("#lab");
        if(!$("#calcGate")) throw Error("全島達成後の計算室");
        $("#arena").close();
      });
    }
    await load();
    assert.equal(await read("id()"),"amber-"+(31+index));
  }
  console.log("30島から34島・★102・中断再開・任意解放 OK");
  const complete=await run(ui=>ui.data().profiles);
  // 第32島の直後にも完走し、報酬で第33島の記録や第34島の入口が増えないことを確認。
  seeds.splice(0,seeds.length,...midway);
  await load(true);
  await run(ui=>{
    ui.click("#lab");
    ui.click("#calcGate");
  });
  const initial=await run(ui=>ui.data());
  const answers=["9","2","12","15","8","16","10","0","21","14","30","11"];
  for(const answer of answers) {
    await run((ui,answer)=>{
      for(const digit of answer) ui.click("#calcKeys button:nth-child("+(Number(digit)||10)+")");
      if(!$("#calculation").matches(".correct")) throw Error("計算の正解 "+answer);
    },answer);
    await delay(680);
  }
  const earned=await run(ui=>ui.data());
  assert.ok(earned.profiles[0].dopa.balance>(initial.profiles[0].dopa?.balance||0));
  initial.profiles[0].dopa.balance=earned.profiles[0].dopa.balance;
  assert.deepEqual(earned,initial);
  await load();
  assert.equal(await read('starCount()===96 && !records["amber-33"] && !$("[data-stage=amber-34]")'),true);
  seeds.splice(0,seeds.length,...complete);
  await load(true);
  const before=await run(ui=>ui.data());
  for(const [width,height] of [[834,1194],[320,568],[390,844],[568,320],[1194,834]]) {
    await size(width,height);
    await load();
    await run(ui=>{
      ui.map(102,"amber-34");
      ui.click("#worlds");
      if(!ui.text('[data-region="5"]').includes("琥珀の機関星")) throw Error("世界の入口");
      if($("#atlas").scrollHeight>$("#atlas").clientHeight+1) throw Error("世界地図の高さ "+innerWidth);
      ui.click('[data-region="5"]');
      ui.click("#lab");
    });
    await delay(320);
    await read('$("#calcGate").scrollIntoView({block:"center",behavior:"instant"})');
    await tap("#calcGate");
    await delay(320);
    await run(ui=>{
      const el=$("#calculation");
      if(!el.open || el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1 ||
        !$("#calcPilot").firstElementChild) throw Error("計算の表示 "+el.scrollWidth+"×"+el.scrollHeight);
    });
    await tap("#calcKeys button:nth-child(9)");
    await delay(80);
    await run(ui=>{
      if(!ui.text("#calcFormula").endsWith("9") || !$("#calculation").matches(".correct")) throw Error("タッチ正解");
    });
    if (process.env.AMBER_SHOTS) {
      const {data}=await send("Page.captureScreenshot",{format:"png"});
      require("node:fs").writeFileSync(require("node:path").join(process.env.AMBER_SHOTS,width+".png"),Buffer.from(data,"base64"));
    }
    await key("Escape");
    await delay(100);
    assert.equal(await read("document.activeElement.id"),"calcGate");
  }
  assert.deepEqual((await run(ui=>ui.data())).profiles[0].dopa,before.profiles[0].dopa);
  console.log("横縦・狭幅の計算表示、タッチ・途中退出・アリーナ復帰 OK");
  await run(ui=>{
    ui.click("#calcGate");
    window.calcDigit=(n,repeat=false)=>$("#calcKeys").dispatchEvent(new KeyboardEvent("keydown",{
      key:n,code:"Digit"+n,bubbles:true,repeat
    }));
    window.calcDigit("9",true);
    if($("#calculation").matches(".correct")) throw Error("長押し");
    window.calcDigit("8");
    if(!$("#calculation").matches(".wrong")) throw Error("誤答");
  });
  for(const [index,answer] of answers.entries()) {
    await run((ui,answer,index)=>{
      if(index===2) {
        window.calcDigit("1"); window.calcDigit("3");
        if(!ui.text("#calcFormula").endsWith("1＿")) throw Error("訂正時の桁保持");
        answer=answer.slice(1);
      }
      for(const n of answer) window.calcDigit(n);
      window.calcDigit("2");
      if(!$("#calculation").matches(".correct")) throw Error("正解 "+index);
    },answer,index);
    await delay(300);
    assert.ok((await read("document.querySelector('#calcFormula').textContent")).endsWith(answer));
    await delay(360);
    if(index<11) assert.equal(await read("document.querySelector('#calcFormula strong').textContent"),"＿");
  }
  const after=await run(ui=>ui.data());
  const total=answers.join("").length;
  const expected=before.profiles[0].dopa.balance+Math.round(total*(1+total/(total+2))+total-3);
  assert.equal(after.profiles[0].dopa.balance,expected);
  before.profiles[0].dopa.balance=expected;
  assert.deepEqual(after,before);
  await run(ui=>{
    if(!ui.text("#calcNote").includes("ドパ")) throw Error("獲得表示");
    ui.click("#calcAgain");
    window.calcDigit("9");
    $("#calculation").close();
  });
  await delay(700);
  assert.deepEqual(await run(ui=>ui.data()),after);
  // 保存に失敗しても達成を二度支払わず、未保存を明示する。
  await load();
  await run((ui,answers)=>{
    ui.click("#lab");
    ui.click("#calcGate");
    const save=Storage.prototype.setItem, wait=window.setTimeout;
    let writes=0;
    Storage.prototype.setItem=()=>{writes++;throw Error("保存不可")};
    window.setTimeout=(fn,ms,...args)=>ms===600 ? fn() : wait(fn,ms,...args);
    try {
      for(const n of answers.join("")+"11") {
        $("#calcKeys").dispatchEvent(new KeyboardEvent("keydown",{key:n,code:"Digit"+n,bubbles:true}));
      }
      if(writes!==1 || !ui.text("#calcNote").includes("保存できません")) throw Error("未保存の案内");
    } finally {
      Storage.prototype.setItem=save;
      window.setTimeout=wait;
    }
  },answers);
  assert.deepEqual(await run(ui=>ui.data()),after);
  await load();
  await run(ui=>{
    ui.player(1);
    ui.click("#lab");
    if($("#calcGate") || $('[data-stage="amber-31"]')) throw Error("別の人への引継ぎ");
  });
  console.log("12問・誤答と訂正・完成式・連打抑止・完走報酬1回・別人 OK");
});
