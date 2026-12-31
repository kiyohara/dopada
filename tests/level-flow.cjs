// 実際の入力で、選んだレベル・認定・自己最高・増分を個別に照合する。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,read,run,load,seeds,key})=>{
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  async function select(best) {
    const records=Object.fromEntries(ids.slice(0,5).map(k=>[k,1]));
    if(best) records[ids[5]]=best;
    seeds.splice(0,seeds.length,{name:"Test",course:2,records,lastIsland:ids[5],dopa:{balance:360,owned:[]}});
    await load(true);
    await run((ui,best)=>{
      ui.click("#start");
      const get=s=>document.querySelector(s);
      if(ui.text("#mission")!=="時空の門" || ui.text("#islandBest")!==["未クリア","ノーマル","ハード","マスター"][best] ||
        get("#difficulty").innerText.includes("今回") || get("#difficulty .isleArt").dataset.isle!=="1-0")
        throw Error("島と自己最高レベル");
      ui.focus("#modes button:nth-child("+Math.min(3,best+1)+")");
      if((get("#modes .recommended")?.dataset.level||"")!==(best===3?"":String(best+1))) throw Error("おすすめ");
      for(const label of document.querySelectorAll("#difficulty .levelName")) {
        const style=getComputedStyle(label,"::before");
        if(!style.backgroundImage.includes(["","level-normal.svg","level-hard.svg","level-master.svg"][label.dataset.rank]) ||
           !label.checkVisibility() || parseFloat(style.width)<10) throw Error("紋章 "+label.textContent);
      }
    },best);
  }
  for(const best of [0,1,2,3]) {
    await select(best);
    await run(ui=>{
      let t=performance.now();
      performance.now=()=>t;
      try {
        ui.click("#modes button:last-child");
        if(ui.text("#mode .levelName")!=="マスター") throw Error("練習レベル");
        for(let i=0;i<24;i++) {
          t+=1500;
          if([0,8,16].includes(i)) ui.press("x");
          ui.press(ui.nextKey());
        }
      } finally { delete performance.now; }
      if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
    });
    const gain=Math.max(2-best,0);
    await run((ui,best,gain)=>{
      const get=s=>document.querySelector(s);
      if(!get(".seal").hidden || !get(".reason").checkVisibility() ||
        !/マスター.*88%.*90%以上/.test(ui.text(".reason",true)) ||
        ui.text("#resultMode",true)!=="ハードクリア" || !get("#again").hidden ||
        ui.text("#repeatIsland")!=="マスターに再挑戦") throw Error("今回と挑戦先");
      if(ui.text("#earned",true)!=="★+"+gain || ui.text("#coins",true)!=="+53")
        throw Error("増分 "+ui.text("#coins"));
      ui.focus("#repeatIsland");
      const before=JSON.stringify(ui.data());
      ui.click("#resultMore");
      if(ui.text("#resultStars",true)!==(5+best+gain)+"（+"+gain+"）" ||
        ui.text("#resultDopa",true)!=="413（+53）" ||
        ui.text("#resultBest .levelName",true)!==(best===3?"マスター":"ハード") ||
        !ui.text("#goal",true).includes("あと1回") || ui.text("#goal").includes("達成") ||
        !ui.text(".outcome small",true).includes("マスター") ||
        !ui.text("#record",true).includes("平均1打1.50秒") ||
        !ui.text(".firstRule",true).includes("時間にかかわらず")) throw Error("今回・合計・自己最高の区別");
      ui.click("#resultDetails .close");
      ui.click("#repeatIsland");
      if(get("dialog[open]") || round.count!==0 || round.hint!=="none" || ui.text("#mode")!=="マスター")
        throw Error("ハード認定後もマスターで即開始");
      if(JSON.stringify(ui.data())!==before) throw Error("詳細や再挑戦による記録変更");
    },best,gain);
    await key("Escape");
  }
  await select(0);
  await run(ui=>{
    let now=performance.now();
    performance.now=()=>now;
    try {
      ui.click("#modes button:nth-child(2)");
      for(let i=0;i<24;i++) {
        now+=i<12?2000:1000;
        ui.press(ui.nextKey());
      }
    } finally { delete performance.now; }
    if(!document.querySelector("#unlockCutin").hidden) ui.click("#unlockCutin");
    if(ui.text("#resultMode")!=="ノーマルクリア" || !/ハード.*12打.*15打/.test(ui.text(".reason",true)) ||
      !ui.detailText("#record").includes("ミス0回") || !ui.detailText(".firstRule").includes("ヒントが出る前に") ||
      !ui.detailText("#goal").includes("あと3打")) throw Error("ミスなし・2秒境界の一発正解");
    ui.focus("#repeatIsland");
    ui.click("#return");
    ui.click("#start");
    ui.focus("#modes button:nth-child(2)");
    if(ui.text("#islandBest")!=="ノーマル") throw Error("地図に戻った後の選択");
  });
  const records=Object.fromEntries(ids.map(k=>[k,3]));
  seeds.splice(0,seeds.length,{name:"Test",records,course:2,lastIsland:ids[45]});
  // 重点不足でノーマル認定。最高がハードなら再挑戦だけ、ノーマルなら別の挑戦も残る。
  for(const best of [2,1]) {
    records[ids[45]]=best;
    await load(true);
    assert.equal(await read('$("#starTotal").textContent'),String(135+best));
    assert.equal(await read('$("#nextReward > span").textContent'),"スター全獲得");
    await run(symbolChallenge,best);
  }
  function symbolChallenge(ui,best) {
    ui.click("#prizes");
    if(!ui.text("#starGoal").startsWith("合計★"+(135+best)) || !$("#prizes").ariaLabel.includes("全島マスターまで あと"+(3-best)+"スター")) throw Error("全島達成直前の説明");
    ui.click("#collection .close");
    ui.click("#start");
    ui.click("#modes button:last-child");
    let now=performance.now();
    performance.now=()=>now;
    try {
      const r=round;
      for(const k of r.sequence) {
        now+=2300;
        if(r.focus.includes(k) || r.count<16) ui.press("x");
        document.body.dispatchEvent(new KeyboardEvent("keydown",{key:k,code:k===" "?"Space":/[0-9]/.test(k)?"Digit"+k:/[a-z]/i.test(k)?"Key"+k.toUpperCase():"",
          shiftKey:/[A-Z!?()+="]/.test(k),bubbles:true,cancelable:true}));
      }
    } finally {delete performance.now;}
    ui.focus("#repeatIsland");
    if(ui.text("#repeatIsland")!=="マスターに再挑戦" || $("#again").hidden!==(best===2))
      throw Error("自己最高の次と再挑戦の重複");
    const reason=ui.text(".reason",true);
    for(const part of ["マスター","必要90%以上","2秒以内","一発正解","「@」0回","「:」0回","「␣」0回","各2回"])
      if(!reason.includes(part)) throw Error("不足 "+part+" "+reason);
    if(ui.text("#resultMode")!=="ノーマルクリア" || !ui.detailText(".focusReport").includes("␣") ||
       !ui.detailText("#goal").includes("「@:␣」を各2回") || reason.includes("ヒント前") || ui.text("#earned")!=="★+0") throw Error("重点の認定");
    if(best===1) {
      if(ui.text("#again",true)!=="ハードに挑戦") throw Error("重点不足時の上位挑戦");
      ui.click("#again");
      ui.focus("#modes button:nth-child(2)");
      ui.click("#backToResult");
      ui.focus("#again");
    }
  }
  records[ids[45]]=3;
  seeds.splice(0,seeds.length,{name:"Test",records,course:2,lastIsland:ids[5]});
  await load(true);
  await run(ui=>{
    ui.play("#start","1-0",2,24,3);
    if(ui.detailText("#resultDetails .next h3")!=="次の目標" || !ui.detailText("#goal").includes("あと1回") ||
       ui.detailText("#resultStars")!=="138（+0）") throw Error("全獲得後の再挑戦で今回の課題が消える");
    ui.focus("#repeatIsland");
    ui.play("#repeatIsland","1-0",3);
    ui.focus("#return");
    if(ui.detailText("#resultDetails .next h3")!=="スター全獲得" || !ui.detailText("#goal").includes("全島でマスター"))
      throw Error("全獲得時のマスタークリア");
  });
  console.log("選択・紋章・4段階の自己最高・理由・増分・ミスなしの2秒境界・複数の重点不足 OK");
});
