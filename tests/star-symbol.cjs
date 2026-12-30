// node tests/star-symbol.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

// 記号を含む名前は文字のまま。表示用のスターだけを画像で読む。
checkInChrome(async({load,send,run,read,seeds})=>{
  const name="A★3<i>☆";
  seeds.splice(0,seeds.length,{name,course:2,records:{"0-0":1},lastIsland:"0-0"});
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true,{opening:true});
    const before=await run(ui=>ui.data());
    await run((ui,name)=>{
      const get=s=>document.querySelector(s);
      const expect=(ok,msg)=>{if(!ok) throw Error(msg);};
      const quantity=(s,n)=>{
        const host=get(s), images=host.querySelectorAll(".starSymbol");
        const image=images[0];
        expect(images.length===1 && image.parentElement.textContent===String(n),s+" 数量");
        const rect=image.getBoundingClientRect();
        expect(image.checkVisibility() && rect.width>0 && rect.height>0 &&
          getComputedStyle(image).backgroundImage.includes("star-symbol.svg"),s+" 画像");
        expect(image.role==="img" && image.ariaLabel==="スター",s+" 単位");
      };
      expect(get("#openingPlayer b").textContent===name && !get("#openingPlayer b").children.length,"タイトル名");
      quantity("#openingPlayer",1);
      ui.click("#openingPlayer");
      const profile=get("#profiles button");
      expect(profile.firstChild.textContent.includes(name) && !profile.querySelector("i"),"登録名");
      quantity("#profiles button",1);
      ui.click("#resetPlayer");
      expect(get("#resetTarget").firstChild.textContent.trim()===name && !get("#resetTarget i"),"消去対象名");
      quantity("#resetTarget",1);
      ui.click("#resetCancel");
      ui.click("#players .close");
      ui.click("#openingStart");
      const total=get("#starTotal");
      expect(total.textContent==="1" && total.querySelectorAll(".starSymbol").length===1 &&
        total.querySelector(".starSymbol").ariaHidden==="true" && getComputedStyle(total).backgroundImage==="none",
        "地図の合計は画像1個");
      expect(get("#prizes").ariaLabel.includes("合計1スター") && !/[★☆]/.test(get("#prizes").title),"合計の読み上げ");
      const island=get('#islands [data-stage="0-0"]');
      expect(island.ariaLabel.includes("自己最高 1スター") && island.querySelectorAll(".mapStars .isEmpty").length===2,
        "地図の自己最高");
      expect(get("#best").ariaLabel.includes("1スター") && get("#best").querySelectorAll(".starSymbol").length===3,
        "選択島");
      const trail=get("#guide .flightDiagram.trail");
      expect(trail.ariaHidden==="true" && trail.querySelectorAll(".starSymbol").length===1 &&
        !get("#guide").textContent.includes("★") && get("#guide").querySelectorAll(".starValue .starSymbol").length>=10,
        "航路の装飾と数量を区別");
      ui.click("#prizes");
      expect(get("#starRule").textContent.includes("各島の自己最高レベルに応じたスターを合計"),"合計の説明");
      ui.click("#collection .close");
    },name);
    assert.deepEqual(await run(ui=>ui.data()),before);
    const ax=await send("Accessibility.getFullAXTree");
    assert.ok(ax.nodes.some(n=>n.role.value==="button" && /合計1スター/.test(n.name?.value)),"合計を読み上げるボタン");
    await run(ui=>{
      const get=s=>document.querySelector(s);
      ui.click("#start");
      if(!get("#mission").textContent.includes("自己最高レベル　ノーマル") ||
         get("#mission").textContent.includes("今回")) throw Error("島選択の表示");
      ui.play(null,"0-0",2);
      if(!get("#unlockCutin").hidden) ui.click("#unlockCutin");
      if(get("#earned").ariaLabel!=="今回のスター 2個" ||
         get("#earned").querySelectorAll('.starSymbol[aria-hidden="true"]').length!==2)
        throw Error("今回のスター");
      ui.click("#resultMore");
      const rows=[...document.querySelectorAll("#resultDetails .grade")];
      if(rows.length!==3) throw Error("条件の数");
      rows.forEach((row,i)=>{
        const mark=row.querySelector(":scope > b > .starValue > .starSymbol");
        const rule=row.querySelector(":scope > span");
        if(!mark?.checkVisibility() || mark.ariaLabel!=="スター" ||
           mark.parentElement.textContent!==String(i+1) || !rule?.innerText.includes(["NORMAL","HARD","MASTER"][i]) ||
           row.classList.contains("reached")!==(i===1) || row.scrollWidth>row.clientWidth+1)
          throw Error("詳しい成績のスターと条件 "+(i+1));
      });
      const panel=get("#resultDetails");
      if(panel.scrollWidth>panel.clientWidth+1 || /[★☆]/.test(panel.innerText)) throw Error("詳細の見切れ・星文字");
      if(!ui.text("#prizeResult",true).includes("合計★2（+1）")) throw Error("合計と差分");
      ui.click("#resultDetails .close");
      ui.focus("#resultMore");
    });
    assert.equal(await read('document.querySelector("#starTotal").textContent'),"2");
    console.log(width+"×"+height+" 名前・読み上げ・地図・獲得・詳しい成績 OK");
  }
});
