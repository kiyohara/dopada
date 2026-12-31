// 再訪のスター集めは、未クリアの分岐や今いる島のレベル選択とは独立した進路。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({run,read,load,seeds,key,tap,send,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  async function visit(no,done,expected,next,exam=false) {
    const records=Object.fromEntries(done.map(([n,score])=>[ids[n-1],score]));
    seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:true,records,lastIsland:ids[no-1]});
    await size(1194,834);
    await load(true);
    await run((ui,exam)=>{
      if(exam) {
        if(passExam(0)?.gain!==4) throw Error("飛び級");
        showMap(0);
      }
      ui.click("#start");
      ui.click("#modes button");
      for(let i=0;i<300 && !round.finished;i++) answer(round.spell?.view().next ?? round.sequence[round.count]);
      if(!cutin.hidden) revealResult();
      if(!finish.open || !round.finished) throw Error("成績");
      ui.focus(round.advance ? "#routes button" : records[id()]<3 ? "#again" :
        $("#routes button") ? "#routes button" : !$("#starRoute").hidden ? "#starRoute" : "#return");
    },exam);
    assert.equal(await read("id()"),ids[no-1]);
    assert.deepEqual(await read('$$("#routes .isleArt").map(e=>e.dataset.isle)'),next.map(n=>ids[n-1]));
    assert.equal(await read('$(".routeRecommend")?.closest("button").querySelector(".isleArt").dataset.isle || null'),
      next.length>1 ? ids[next[0]-1] : null);
    assert.equal(await read('$("#starRoute").checkVisibility()'),!!expected);
    if(!expected) return;
    assert.equal(await read('$("#starRoute").innerText.replace(/\\s/g,"")'),
      "スター集め第"+expected+"島"+await read("worlds.flatMap(w=>w.stages)["+(expected-1)+"].name"));
    for(const [w,h] of [[834,1194],[320,568],[568,320],[667,375]]) {
      await size(w,h);
      assert.ok(await read(`finish.scrollHeight<=finish.clientHeight+1 && finish.scrollWidth<=finish.clientWidth+1 &&
        $$("#resultPanel button").filter(b=>b.checkVisibility()).every(b=>{
          const r=b.getBoundingClientRect();
          return r.height>=44 && b.scrollWidth<=b.clientWidth+1 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })`),"第"+no+"島 "+w+"×"+h);
    }
  }
  async function travel(n,level,keyboard) {
    const before=await read("records");
    if(keyboard) {
      for(const selector of ["#routes button","#routes button:nth-child(2)"]) {
        await key("ArrowDown");
        await run((ui,s)=>ui.focus(s),selector);
      }
      await key("ArrowDown");
      assert.equal(await read("document.activeElement.id"),"starRoute");
      await key("Enter",true);
    } else await tap("#starRoute");
    for(let i=0;i<40 && !await read("difficulty.open");i++) await delay(50);
    assert.deepEqual(await read('[difficulty.open,id(),document.activeElement.dataset.level,$("#backToResult").hidden]'),
      [true,ids[n-1],String(level),true]);
    assert.deepEqual(await read("records"),before);
  }
  const through=n=>Array.from({length:n},(_,i)=>[i+1,1]);
  await visit(2,through(1),null,[3,4]); // 初回
  await visit(1,through(1),null,[2,3,4]); // 自分だけ
  await visit(1,[[1,1],[3,2]],3,[2,4]);
  await travel(3,3,true);
  await visit(4,through(4),1,[5]); // 合流・一巡
  await visit(1,[[1,1],[2,3],[3,3],[4,3]],null,[5]);
  await visit(1,[[1,2]],2,[6],true);
  await visit(6,through(6),1,[7,8,9]);
  await visit(22,through(22),1,[23,24]);
  await visit(46,through(46),1,[]);
  assert.ok(await read('$("#endingAgain").checkVisibility()'));
  await travel(1,2,false);
  await visit(46,[...through(45),[46,3]],1,[]);
  await visit(46,through(46).map(([n])=>[n,3]),null,[]);
  assert.ok(await read('$("#endingAgain").checkVisibility()'));
  console.log("スター集め・初回・分岐・合流・飛び級・一巡・全島と全獲得・矢印とタップ・狭幅 OK");
});
