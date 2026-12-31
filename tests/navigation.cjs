"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

// 入口の移動後も、地図での誤発進やタイトルでの二重操作を防ぐ。
checkInChrome(async({send,read,run,load,seeds,key,tap,delay})=>{
  seeds[0].name="星空を旅する探検隊長";
  const modal=selector=>read('!!document.querySelector('+JSON.stringify(selector+":modal")+')');
  for(const [width,height] of [[1194,834],[834,1194],[768,1024],[736,552],[600,800],[390,844],[320,568],[667,375],[568,320],[430,375],[480,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    const before=await run(ui=>ui.data());
    await run((ui,width)=>{
      const el=s=>document.querySelector(s);
      const rect=s=>el(s).getBoundingClientRect();
      const menu=rect("#mapActions"),map=rect("#map"),exam=rect("#examHere"),rail=rect("#altitudeRail");
      if(menu.top<rect("header").bottom-1 || Math.abs(menu.top-map.top)>1 || Math.abs(rail.top-menu.bottom)>1 ||
        getComputedStyle(el("#mapActions")).backgroundImage!=="none" ||
        getComputedStyle(el("#mapActions")).backgroundColor!=="rgba(0, 0, 0, 0)" ||
        rect("#lab").left>24 || rect("#worlds").right<width-24 || Math.abs(exam.x+exam.width/2-width/2)>1)
        throw Error(width+"px 地図上辺のメニューと高度計");
      if(el("#player").checkVisibility() || el("#shareGame").checkVisibility() ||
        el("#brief button:not(#start)") || !el("#brief .details") || ui.text("#nickname")!==profiles[current].name)
        throw Error("地図の入口と表示名");
      const rects=[];
      for(const s of ["#brand","#nickname","#sound","#help","#prizes","#wallet","#practiceDays","#worlds","#lab","#examHere","#start"]) {
        const b=el(s),r=b.getBoundingClientRect();
        const fail=msg=>{throw Error(width+"px "+s+" "+msg+" "+JSON.stringify(r))};
        if(r.left<-.5 || r.top<-.5 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5 || !r.width) fail("表示範囲");
        if(s!=="#nickname" && (r.width<43.9 || r.height<43.9 ||
           !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))) fail("タップ範囲");
        for(const [name,a] of rects) if(Math.min(a.right,r.right)>Math.max(a.left,r.left)+.5 &&
          Math.min(a.bottom,r.bottom)>Math.max(a.top,r.top)+.5) fail("重なり "+name);
        rects.push([s,r]);
      }
    },width);
    await tap("#brand");
    await tap("#shareGame");
    assert.ok(await modal("#opening") && await modal("#shareDialog"),width+"px QRと背面のタイトル");
    await key("Escape");
    assert.ok(await modal("#opening") && !await modal("#shareDialog"),width+"px QRからの復帰");
    assert.equal(await read("document.activeElement.id"),"shareGame");
    await key("Enter",true);
    assert.ok(await modal("#shareDialog"),width+"px Enter長押しでQRを閉じない");
    await tap("#shareDialog .close");
    await tap("#openingPlayer");
    assert.ok(await modal("#players"),width+"px プレイヤー管理");
    await key("Escape");
    await delay(50);
    await key("Enter");
    assert.ok(!await modal("dialog"),width+"px 地図へ出発");
    await read('document.querySelector("#lab").focus()');
    await key("Enter",true);
    assert.ok(await modal("#arena") && !await modal("#difficulty"),width+"px Enterでアリーナだけを開く");
    await key("Escape");
    assert.ok(!await modal("dialog"),width+"px アリーナから復帰");
    assert.equal(await read("document.activeElement.id"),"lab");
    await key("Tab");
    assert.equal(await read("document.activeElement.id"),"examHere");
    await key("Tab");
    assert.equal(await read("document.activeElement.id"),"worlds");
    await key("Enter");
    assert.ok(await modal("#atlas"));
    await key("Escape");
    assert.equal(await read("document.activeElement.id"),"worlds");
    await tap("#lab");
    assert.ok(await modal("#arena"),width+"px タップでアリーナを開く");
    await tap("#arena .close");
    assert.deepEqual(await run(ui=>ui.data()),before);
  }
  seeds[0].records={"0-0":1};
  seeds[0].lastIsland="0-0";
  await load(true);
  for(const [width,height] of [[1194,834],[834,1194],[568,320],[320,568],[320,480]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(()=>{choose(0,0);});
    const left=await read('$("#worlds").getBoundingClientRect().left');
    assert.ok(await read(`$("#examHere").getBoundingClientRect().right+3<=$("#nextBand").getBoundingClientRect().left`),width+"px 近道");
    await tap("#nextBand");
    assert.ok(await read('$("#examHere").hidden && $("#nextBand").hidden && id()==="0-1"'));
    assert.equal(await read('$("#worlds").getBoundingClientRect().left'),left);
    await key("ArrowRight");
    await key("Enter");
    assert.ok(await modal("#difficulty"));
    await key("Escape");
  }
  await key("Enter");
  await key("Enter");
  assert.ok(await read('!$("#mapActions").getClientRects().length'));
  // 説明が2行の終点から1行の島に移っても、地図の縮尺とタップ位置を保つ。
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,newRoute:true,
    records:Object.fromEntries(ids.map(id=>[id,3])),lastIsland:ids.at(-1)});
  await load(true);
  for(const [width,height] of [[1194,834],[834,1194],[320,568],[390,844],[320,320],[360,320],[375,320],[390,320],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await run(()=>{
      let initial;
      function checkFooter(action) {
        const [name,best,desc,start,map]=["#name","#best","#desc","#start","#map"].map(s=>$(s).getBoundingClientRect());
        const layout=[name.x,name.y,best.x,desc.x,desc.y,start.x,start.y,start.width,start.height,map.height];
        initial ??= layout;
        if(layout.some((value,i)=>Math.abs(value-initial[i])>.1) || $("#start").textContent!==action ||
          start.right>innerWidth || start.height<44 || desc.right>start.left || desc.bottom>innerHeight ||
          (best.right>start.left && best.bottom>start.top) || ["#desc","#start"].some(s=>$(s).scrollWidth>$(s).clientWidth+1))
          throw Error(innerWidth+"×"+innerHeight+" 地図下部の位置・寸法 "+id()+" "+action);
      }
      for(const [w,zone] of worlds.entries()) for(const [i,s] of zone.stages.entries()) {
        choose(i,w,false);
        if(id()!==s.id) throw Error("島を選べない "+s.id);
        checkFooter("再挑戦");
        if(innerHeight===320) {
          centerAscent(id());
          const label=$('.island[aria-pressed="true"] .label').getBoundingClientRect();
          if(label.bottom>$("#map").getBoundingClientRect().bottom)
            throw Error(innerWidth+"px 島札の自己最高が地図下部に隠れた "+id());
        }
      }
      // 最後の島だけ未クリア・中断中に切り替え、ボタン名が最長でも同じ位置に収まること。
      const last=id(),previous=records[last];
      delete records[last];
      choose(selected,world,false);
      checkFooter("挑戦する");
      attempts().set(last,{});
      choose(selected,world,false);
      checkFooter("つづきから");
      attempts().delete(last);
      records[last]=previous;
      // 2段目に実際のキーボと島札を通す。絵は見えても隙間のタップ先は地図だけ。
      const map=$("#map"),y=$("#mapActions").getBoundingClientRect().bottom-16;
      for(const [i,part] of [[0,"#kiiboTap"],[2,".island[aria-pressed=true] .label"]]) {
        choose(i,1,false);
        const el=$(part),r=el.getBoundingClientRect(),x=r.x+r.width/2;
        map.scrollTop+=r.y+r.height/2-y;
        anchorAscent();
        const stack=document.elementsFromPoint(x,y);
        if(stack[0]!==map || !stack.includes(el)) throw Error(innerWidth+"px メニュー背後の表示と操作 "+part);
      }
      for(const b of $$("#mapActions button:not([hidden])")) {
        const r=b.getBoundingClientRect();
        if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
          throw Error(innerWidth+"px 地図より移動ボタンを優先 "+b.id);
      }
    });
  }
  for(const [width,height] of [[320,480],[320,568],[390,320],[425,330]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const rail=await run(()=>{
      choose(worlds.at(-1).stages.length-1,worlds.length-1);
      const r=$("#altitudeRail").getBoundingClientRect();
      return {x:r.left+r.width/2,top:r.top,bottom:r.bottom};
    });
    const visible=async expected=>{
      await delay(320);
      const actual=await run((ui,rail)=>{
        const map=$("#map").getBoundingClientRect(),node=$(".island[aria-pressed=true]");
        const label=node.querySelector(".label").getBoundingClientRect();
        if(document.elementFromPoint(map.width/2,rail.top-4)!==$("#map"))
          throw Error(innerWidth+"px メニューの隙間で地図を操作できない");
        if($("#mapActions").getBoundingClientRect().bottom!==rail.top || map.bottom!==rail.bottom || label.bottom>map.bottom+1 ||
            node.getBoundingClientRect().top<rail.top-1 ||
            !node.contains(document.elementFromPoint(label.x+label.width/2,label.y+label.height/2)))
          throw Error(innerWidth+"×"+innerHeight+" 選択した島が地図から外れた "+id());
        return id();
      },rail);
      if(expected) assert.equal(actual,expected);
      else assert.notEqual(actual,ids.at(-1));
    };
    await visible(ids.at(-1));
    await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:width/2,y:rail.top-16,deltaX:0,deltaY:400});
    await visible();
    for(const [y,target] of [[rail.top+3,ids.at(-1)],[rail.bottom-3,ids[0]],[rail.top+3,ids.at(-1)]]) {
      for(const type of ["mousePressed","mouseReleased"])
        await send("Input.dispatchMouseEvent",{type,x:rail.x,y,button:"left",clickCount:1});
      await visible(target);
    }
  }
  console.log("地図・タイトル・プレイヤー・QR・アリーナのタップとキー操作 11画面 OK");
});
