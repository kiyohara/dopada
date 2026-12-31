// 結果、再読込、コレクションをつなぎ、音への開始・終了通知も実画面で追う。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,read,run,load,delay,key,send})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  assert.equal(ids.length,46);
  const full=3*ids.length;
  const signals=()=>read("window.endingCalls");
  const kind=()=>read('document.querySelector("#finale[open]")?.dataset.kind || ""');
  const invoke=async action=>{
    await delay(410);
    await run((ui,a)=>ui.click('#finale [data-action="'+a+'"]'),action);
  };
  for(const [n,mode,expect,first] of [[84,1,"clear"],[full-3,1,"clear"],[full-3,3,"perfect"],[full-1,3,"perfect"],[full-1,3,"perfect",true],[full-1,1,""],[full,3,""]]) {
    const records=Object.fromEntries(ids.slice(0,Math.ceil(n/3)).map((id,i)=>[id,Math.min(3,n-i*3)]));
    if(n===84) Object.assign(records,Object.fromEntries(ids.slice(0,45).map((id,i)=>[id,i<6?1:2])));
    if(first) { records[ids[0]]=2; records[ids.at(-1)]=3; }
    seeds.splice(0,seeds.length,{name:"Test0",course:2,records,lastIsland:first?ids[0]:ids.at(-1)});
    await load(true);
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
    const final=await run((ui,m,upgrade)=>{
      window.endingCalls=[];
      const sound=window.dopadaSound;
      window.dopadaSound=(type,data)=>{
        if(type==="finale") endingCalls.push(data.kind);
        if(type==="finaleSkip") endingCalls.push("skip");
        if(type==="finaleClose") endingCalls.push("close");
        sound(type,data);
      };
      ui.click("#start");
      ui.click("#modes button:nth-child("+m+")");
      for(const c of round.sequence) {
        if(round.twin) document.body.dispatchEvent(new KeyboardEvent("keydown",{
          key:c,code:c===" "?"Space":/[A-Za-z]/.test(c)?"Key"+c.toUpperCase():/\d/.test(c)?"Digit"+c:"",
          shiftKey:/[A-Z!"?+()]/.test(c),bubbles:true,cancelable:true
        }));
        else if(/^[0-9]$/.test(c)) document.body.dispatchEvent(new KeyboardEvent("keydown",{
          key:c,code:"Digit"+c,bubbles:true,cancelable:true
        }));
        else ui.press(c.toLowerCase());
      }
      if(!finish.open) throw Error("未完走");
      if(upgrade && (cutin.hidden || ui.text("#unlockName")!=="天球のマンタ")) throw Error("進化の先行");
      if(!cutin.hidden) {
        if(endingCalls.length) throw Error("進化より前に終幕が再生された");
        ui.click("#unlockCutin");
      }
      return [starCount(),JSON.stringify(ui.data())];
    },mode,n===84);
    assert.equal(final[0],!expect?n:expect==="clear"?n+1:full);
    assert.equal(await kind(),expect);
    assert.deepEqual(await signals(),expect?[expect]:[]);
    if(expect) {
      await invoke("skip");
      await invoke("replay");
      await invoke("skip");
      await invoke("close");
      await key("Enter");
      assert.equal(await kind(),"");
      assert.deepEqual(await signals(),[expect,"skip",expect,"skip","close"]);
      assert.equal(await read("finish.open && finish.contains(document.activeElement)"),true);
      assert.equal(await run(ui=>JSON.stringify(ui.data())),final[1]);
    }
    await run((ui,target)=>ui.focus(target),n===84?"#starRoute":!expect && n<full?"#again":"#return");
    await load();
    assert.equal(await kind(),"");
    await run(ui=>{ui.click("#prizes");ui.click("#theater");});
    assert.equal(await read('document.querySelector("#watchPerfect").hidden'),final[0]!==full);
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    for(const ending of final[0]===full?["clear","perfect"]:["clear"]) {
      const trigger=ending==="clear"?"#watchClear":"#watchPerfect";
      await run((ui,t)=>{document.querySelector(t).focus();ui.click(t);},trigger);
      assert.equal(await kind(),ending);
      await invoke("close");
      assert.equal(await read("document.activeElement.id"),trigger.slice(1));
      assert.equal(await run(ui=>JSON.stringify(ui.data())),final[1]);
      await delay(390);
    }
    console.log(n,mode,"終幕・同時達成・再鑑賞・保存不変 OK");
  }
});
