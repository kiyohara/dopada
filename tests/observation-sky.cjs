// node tests/observation-sky.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

function start(ui,island="1-4",mode=1){
  const s='#islands [data-stage="'+island+'"]';
  if(document.querySelector(s).ariaPressed!=="true") ui.click(s);
  ui.click("#start");
  ui.click("#modes button:nth-child("+mode+")");
}

function advance(ui,until,quiet=false){
  const check=(ok,what)=>{if(!ok) throw Error(what+" "+ui.text("#count")+"打")};
  const el=s=>document.querySelector(s);
  const previous=el(".skyBird");
  for(let n=Number(ui.text("#count"))+1;n<=until;n++){
    ui.press(ui.nextKey());
    check(Number(ui.text("#count"))===n,"入力");
    const bird=el(".skyBird");
    if(n<20){check(!bird,"序盤");continue}
    check(bird && (!previous || previous===bird) && document.querySelectorAll(".skyBird").length===1,"星座の枚数");
    check(bird.querySelectorAll(".birdStep").length===10 &&
      bird.querySelectorAll(".lit").length===n-20 &&
      bird.querySelectorAll(".lit .birdLine").length===Math.max(n-21,0),"星と線");
    if(quiet) check(!bird.getAnimations({subtree:true}).length,"静止表示");
    if(n!==30) check(bird.parentElement===el("#run") && ui.text(".skyBird")==="星"+(n-20)+"/10","観測窓");
    else check(el("#finish:modal :is(#unlockFinish,#resultScore) .skyBird[role=img]")===bird && el("#earned"),"最終打で完成");
  }
}

function layout(ui,result){
  const el=s=>document.querySelector(s);
  const box=s=>el(s).getBoundingClientRect();
  const check=(ok,msg)=>{if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+msg)};
  const b=box(".skyBird");
  check(b.width>0 && b.height>0 && b.left>=0 && b.right<=innerWidth+1 &&
    b.top>=0 && b.bottom<=innerHeight+1 && getComputedStyle(el(".skyBird")).pointerEvents==="none","表示領域");
  const protect=result?["#kiiboWin","#resultTitle","#earned","#resultMode","#coins",".seal",".reason",
    "#bossPreview","#summary","#romajiGallery","#routes","#repeatIsland","#return"]:
    ["#progress","#remaining","#level","#location","#target","#finger","#romajiReading","#recallHint","#romajiReward","#combo","#message","#kiiboPlay","#keyboard"];
  for(const s of protect){
    const r=box(s);
    check(!r.width || !r.height || r.right<=b.left+1 || r.left>=b.right-1 ||
      r.bottom<=b.top+1 || r.top>=b.bottom-1,"重なり "+s);
  }
  const star=box(".birdStep.lit .birdStar path");
  check(star.width>2 && star.height>2,"星の大きさ");
  if(result){
    const d=el("#finish");
    check(box(".birdGlass").width>0 && box("#repeatIsland").height>=43,"完成と操作");
    check(d.scrollHeight<=d.clientHeight+1 && d.scrollWidth<=d.clientWidth+1,"成績のはみ出し");
  }
}

checkInChrome(async({seeds,load,send,read,run,delay})=>{
  const sizes=[[1194,834],[834,1194],[1024,768],[768,1024],[820,1024],[768,768],
    [1366,768],[1024,600],[390,844],[320,568],[568,320],[844,390]];
  const sizesCheck=async result=>{
    for(const [width,height] of sizes){
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      await delay(100);
      await run(layout,result);
    }
  };
  seeds.splice(0,seeds.length,...[9,10].map((n,i)=>({name:"Test"+i,world:1,course:2,records:records(n)})));
  await load(true);
  await run(start);
  await run(advance,25);
  await run(ui=>{
    ui.press("z");ui.press("z");
    if(document.querySelectorAll(".skyBird .lit").length!==5 || ui.text("#combo")!=="0COMBO") throw Error("誤打");
    ui.click("#back");
  });
  assert.equal(await read('document.querySelector(".skyBird")'),null);
  await run(ui=>{
    ui.click("#start");ui.click("#continue");
    if(ui.text("#count")!=="25" || ui.text(".skyBird")!=="星5/10" || document.querySelector(".skyBird .fresh"))
      throw Error("再開時の位置");
  });
  await run(advance,29);
  await sizesCheck(false);
  await run(advance,30);
  await run(ui=>{
    ui.focus("#unlockCutin");
    if(document.querySelectorAll(".skyBird").length!==1 || !document.querySelector("#unlockFinish .skyBird .birdGlass").checkVisibility()) throw Error("解放時の完成星座");
    ui.click("#unlockCutin");
  });
  await delay(1500);
  await sizesCheck(true);
  await run(ui=>{ui.click("#repeatIsland");if(round.count || round.finished) throw Error("再挑戦の開始");});
  assert.equal(await read('document.querySelector(".skyBird")'),null);
  await run(ui=>{ui.click("#back");ui.player(1)});
  for(const quiet of [true,false]){
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:quiet?"reduce":"no-preference"}]});
    await run(start,"1-4",3);
    if(!quiet) await read('document.querySelector("#quality").value="0"');
    await run(advance,30,true);
    await run(ui=>{
      if(!document.querySelector("#finish[open]:not(.cutin)") || !document.querySelector(".birdGlass").getClientRects().length)
        throw Error("解放なしの完成形");
      ui.click("#return");
    });
  }
  await run(start,"1-3");
  await run(ui=>{
    for(let i=0;i<24;i++) ui.press(ui.nextKey());
    if(document.querySelector(".skyBird")) throw Error("別島への持ち越し");
  });
  // 島数・打数が異なる実データで、規定の残り打数を基準に追う。
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  seeds.splice(0,seeds.length,{name:"Test",records:{}});
  const shapes=new Set();
  for (const no of [5,10,20,25,30,34,40,46]){
    await load(true);
    await run((ui,no)=>{
      const islands=worlds.flatMap(w=>w.stages);
      for(const s of islands.slice(0,no-1)) records[s.id]=1;
      profiles[current].newRoute=true;
      world=worlds.findIndex(w=>w.stages.at(-1)===islands[no-1]);
      selected=worlds[world].stages.length-1;
      startStage(false,"none");
      round.time=31840;
      for(let i=0;i<300 && round.count<round.sequence.length-6;i++){
        if(i%2===0) answer("~",{code:"KeyG"},undefined,true);
        answer(round.spell?.view().next ?? round.sequence[round.count]);
        const n=10-(round.sequence.length-round.count);
        const sky=document.querySelector(".skyBird");
        if(n<0 ? sky : !sky || sky.querySelectorAll(".lit").length!==n) throw Error(no+"島の点灯 "+n);
      }
      if(round.count!==round.sequence.length-6) throw Error(no+"島の残り6打");
      if(no===20 && document.querySelector("#romajiReward").hidden) throw Error("完成絵なし");
    },no);
    const measure=async result=>{
      for(const [width,height] of [[1194,669],[834,1194],[768,1024],[320,568],[568,320]]){
        await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
        await run(layout,result);
        if(!result && no===20){
          await run(()=>document.body.classList.remove("reading"));
          await run(layout,false);
          await run(()=>document.body.classList.add("reading"));
        }
      }
    };
    await measure(false);
    shapes.add(await run((ui,no)=>{
      // 「ん」を n で完成したときも、画面の残り規定打数と一致する。
      for(let i=0;i<10 && !round.finished;i++){
        answer(round.spell?.view().next ?? round.sequence[round.count]);
        const left=round.sequence.length-round.count;
        if(document.querySelectorAll(".skyBird .lit").length!==10-left) throw Error(no+"島の残り"+left);
      }
      if(!cutin.hidden) revealResult();
      document.querySelector("#finale[open]")?.close();
      const sky=document.querySelector("#finish:modal #resultScore .skyBird[role=img]");
      if(!sky || !sky.ariaLabel.includes("星座が完成") || sky.getAnimations({subtree:true}).length)
        throw Error(no+"島の静止した完成形");
      if(no===10 && !sky.ariaLabel.includes("光翼")) throw Error("観測所の光翼");
      return sky.querySelector(".birdGlass path").getAttribute("d");
    },no));
    await measure(true);
  }
  assert.equal(shapes.size,8);
  console.log("全8世界の星座・誤打・再開・連打・進化と成績・静止・低減・別島・縦横 OK");
});
