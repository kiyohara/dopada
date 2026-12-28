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
      if(el("#best").getBoundingClientRect().bottom>el("#worlds").getBoundingClientRect().top &&
        el("#best").getBoundingClientRect().right>el("#worlds").getBoundingClientRect().left)
        throw Error(width+"px 島の星と世界地図が重なる");
      if(el("#player").checkVisibility() || el("#shareGame").checkVisibility() ||
        !el("#brief #lab") || ui.text("#nickname")!==profiles[current].name)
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
    await tap("#lab");
    assert.ok(await modal("#arena"),width+"px タップでアリーナを開く");
    await tap("#arena .close");
    assert.deepEqual(await run(ui=>ui.data()),before);
  }
  console.log("地図・タイトル・プレイヤー・QR・アリーナのタップとキー操作 11画面 OK");
});
