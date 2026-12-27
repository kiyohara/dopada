"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,load,send,tap,delay,key})=>{
  const saved='localStorage.getItem(saveKey)';
  const click=s=>read('document.querySelector('+JSON.stringify(s)+').click()');
  const feed=(text)=>read(`for(const key of ${JSON.stringify(text)}) {
    const code=/[0-9]/.test(key)?"Digit"+key:"Key"+key;
    $("#exam").dispatchEvent(new KeyboardEvent("keydown",{key,code,bubbles:true,cancelable:true}));
  }`);
  const play=async()=>{
    const n=await read('$("#exam progress").max');
    assert.ok(n>=50 && n<=80);
    const ok=await read(`(()=>{
      for(let i=0;i<100;i++){
        const b=$("#examKeys .active, #examKeys .miss");
        if(!b) return true;
        const key=b.textContent;
        if(/^[0-9]$/.test(key)){
          const count=$("#exam progress").value;
          for(const code of ["Numpad"+key,"NumpadAdd"])
            $("#exam").dispatchEvent(new KeyboardEvent("keydown",{key:code==="NumpadAdd"?"+":key,code,bubbles:true}));
          if($("#exam progress").value!==count || $("#examKeys .miss")) return false;
        }
        $("#exam").dispatchEvent(new KeyboardEvent("keydown",{key,shiftKey:/[A-Z!?()]/.test(key),code:/[0-9]/.test(key)?"Digit"+key:"Key"+key.toUpperCase(),bubbles:true}));
      }
      return false;
    })()`);
    assert.ok(ok,await read('$("#exam").innerText'));
    return read('$("#examTitle").textContent');
  };
  await load();
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[320,568],[568,320]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(100);
    assert.ok(await read(`["#start","#examHere","#worlds"].every(s=>{
      const b=$(s),r=b.getBoundingClientRect();
      return r.left>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
        b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })`),width+"入口");
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await delay(100);
  await key("f");
  await key("Escape");
  assert.equal(await read('attempts().get("0-0").count'),1);
  const initial=await read(saved);
  await tap("#examHere");
  await key("Enter");
  await feed("FJ");
  await key("Escape");
  assert.equal(await read(saved),initial);
  const begin=i=>click('[data-exam="'+i+'"]');
  await begin(0);
  await feed("XXXXXXXXXX");
  assert.equal(await play(),"もう一歩");
  assert.equal(await read(saved),initial);
  await click("#examMenu");
  await click("#examBack");
  await tap("#worlds");
  await tap("#examGate");
  for(let i=0;i<7;i++){
    assert.equal(await read('$$("[data-exam]").length'),i+1);
    await begin(i);
    if(i===3) await feed("AOIUMIKONEKOMONAKAMAFUNEHASHIMAHE");
    if(i===4) await feed("AIBOUGAPIKAPIKASHINGOUGA");
    assert.equal(await play(),"合格！");
    assert.match(await read('$("#exam").innerText'),/ミス 0/);
    assert.equal(await read('starCount()'),[5,10,20,25,30,34,40][i]);
    assert.equal(await read('bossReady("eclipse1")'),false);
    assert.equal(await read('bossReady("words")'),i>=2);
    assert.equal(await read('bossReady("story")'),i>=4);
    if(i===6){
      assert.equal(await read('$("#finale[open]")?.dataset.kind'),"clear");
      await delay(430);
      await click("#finale [data-action=skip]");
      await delay(430);
      await click("#finale [data-action=close]");
      assert.ok(await read('!$("#finale[open]") && $("#exam").open'));
    }
    await click("#examMenu");
    await delay(410);
  }
  assert.equal(await read('attempts().get("0-0").count'),1);
  assert.equal(await read("profiles[current].dopa?.balance||0"),0);
  await begin(5);
  const before=await read(saved);
  assert.equal(await play(),"合格！");
  assert.equal(await read(saved),before);
  await click("#examMap");
  await load();
  assert.equal(await read('starCount()'),40);
  assert.ok(await read('!$("#finale[open]")'));
  // 最初の打鍵から計時。許容誤打数と平均2秒の境界をそれぞれ独立に越える。
  for (const [extraMs,extraMiss] of [[1,0],[0,1],[0,0]]){
    await read('localStorage.removeItem(saveKey)');
    await load();
    await click("#examHere");await begin(0);
    const snapshot=await read(saved);
    const n=await read('$("#exam progress").max');
    await read('window.tick=1000;performance.now=()=>tick;true');
    await feed("X".repeat(Math.floor(n/9)+extraMiss));
    await read("tick+="+(2000*n+extraMs));
    const ok=!extraMs && !extraMiss;
    assert.equal(await play(),ok?"合格！":"もう一歩");
    if(!ok) assert.equal(await read(saved),snapshot);
    else assert.equal(await read("starCount()"),5);
  }
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",
    records:{"0-0":2,"0-1":2,"0-2":2,"0-3":2}}]}))`);
  await load();
  await click("#worlds");await click("#examGate");await begin(0);
  assert.equal(await play(),"合格！");
  assert.match(await read('$("#examChange").textContent'),/★9.*未クリアの島で★1を獲得/);
  await click("#examRetry");
  assert.equal(await play(),"合格！");
  assert.match(await read('$("#examChange").textContent'),/★9.*自己ベストを維持/);
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",
    records:Object.fromEntries(worlds.slice(0,6).flatMap(w=>w.stages.map(s=>[s.id,3]))),
    dopa:{balance:80,owned:[]}}]}))`);
  await load();
  await click("#worlds");await click("#examGate");await begin(6);
  assert.equal(await play(),"合格！");
  assert.match(await read('$("#examChange").textContent'),/★108.*天輪の獅子 Lv\.1.*天輪の獅子 Lv\.2/);
  assert.ok(await read('profiles[current].dopa.balance===80 && worlds.slice(0,6).every(w=>w.stages.every(s=>records[s.id]===3))'));
  const seed=()=>read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",records:{"0-0":3}},{name:"B",records:{"0-1":2}}]}))`);
  for(const mode of ["ok","fail","conflict"]){
    await seed();
    await load();
    await click("#worlds");await click("#examGate");await begin(0);
    if(mode==="fail") await read('Storage.prototype.setItem=()=>{throw Error("full")};true');
    if(mode==="conflict") await read('localStorage.setItem(saveKey,"{}")');
    const old=await read(saved);
    const result=await play();
    assert.equal(await read("starCount()"),mode==="ok"?7:3);
    if(mode!=="ok"){
      assert.match(result,/保存できません/);
      assert.equal(await read(saved),old);
    }else assert.equal(await read('JSON.parse('+saved+').profiles[1].records["0-1"]'),2);
    if(mode==="fail") await load();
  }
  console.log("実力試験の入口・全7世界・別綴り・中断・不合格・再試験・保存失敗と競合 OK");
});
