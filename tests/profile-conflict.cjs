// node tests/profile-conflict.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const {once} = require("node:events");
const {checkInChrome} = require("./results.cjs");

// 同一オリジンの別タブから実際に操作する。テスト中だけローカルに public/ を配信。
const types = {html:"text/html",css:"text/css",js:"text/javascript",svg:"image/svg+xml",png:"image/png"};
const server = http.createServer((req,res)=>{
  const file = req.url.match(/^\/dopada\/(index\.html|(?:css|js|assets|vendor|wasm)\/[\w.-]+\.(?:js|css|svg|png))$/)?.[1];
  const source = file && path.join(__dirname,"../public",file);
  if (!source || !fs.existsSync(source)) return res.writeHead(404).end();
  res.setHeader("Content-Type",types[path.extname(file).slice(1)]);
  res.end(fs.readFileSync(source));
});

checkInChrome(async ({send,read,run,load,key,seeds,delay})=>{
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  try {
    const url="http://127.0.0.1:"+server.address().port+"/dopada/index.html";
    const wait=async expression=>{
      for(let i=0;i<150;i++) {
        if (await read(expression)) return;
        await delay(20);
      }
      throw Error("タブの準備待ち "+expression);
    };
    await send("Page.navigate",{url});
    await wait('location.protocol==="http:" && document.readyState==="complete"');
    seeds.splice(0,seeds.length,
      {name:"Test0",world:0,style:"D",records:{"0-0":3}},
      {name:"Test1",world:0,style:"D",records:{"0-0":1}});
    const openTabs=async(total=3)=>{
      await read("window.peer?.close()");
      await load(true);
      await read(`window.addEventListener("keydown",event=>{
        event.preventDefault();
        event.stopImmediatePropagation();
        window.peer=window.open(location.href,"_blank");
      },{once:true,capture:true})`);
      await key("Enter");
      await wait('window.peer && peer.document.readyState==="complete" && peer.document.querySelector("#starTotal")?.textContent==="★ '+total+'"');
      const targets=await send("Target.getTargets");
      assert.equal(targets.targetInfos.filter(t=>t.type==="page" && t.url===url).length,2);
      const other=targets.targetInfos.find(t=>t.type==="page" && t.url===url && t.openerId);
      await send("Page.bringToFront");
      await wait("!document.hidden");
      return other.targetId;
    };
    const resetOther=async()=>{
      await run(()=>{
        for (const s of ["#player","#resetPlayer","#resetConfirm"]) peer.document.querySelector(s).click();
      });
      await wait('window.ui.data().profiles[0].records["0-0"]===undefined');
      const clean=await run(ui=>ui.data());
      assert.deepEqual(clean.profiles[0].records,{});
      assert.deepEqual(clean.profiles[1],seeds[1]);
      return clean;
    };
    await openTabs();
    const original=await run(ui=>ui.data());
    const clean=await resetOther();
    await run(ui=>{ ui.click("#player"); ui.click("#profiles button:nth-child(2)"); });
    assert.deepEqual(await run(ui=>ui.data()),clean,"別タブの切替で記録が復活");
    const warning=section=>run((ui,section)=>{
      const notes=document.querySelectorAll(section+' [role="alert"]');
      return notes.length===1 && notes[0].checkVisibility() && notes[0].textContent.includes("読み直");
    },section);
    assert.ok(await warning("#brief"));
    await run(ui=>{
      ui.click("#player"); ui.click("#resetPlayer"); ui.click("#resetConfirm");
      ui.focus("#resetCancel");
      if (!ui.text("#resetError").includes("読み直")) throw Error("消去の再試行で競合を見逃した");
      ui.click("#resetCancel"); ui.click("#players .close");
    });
    assert.deepEqual(await run(ui=>ui.data()),clean);
    // 他の画面で元と等しい値に戻っても、一度競合したタブは再読込まで保存しない。
    await run((ui,snapshot)=>{
      peer.localStorage.setItem("dopada.profiles.v4",JSON.stringify(snapshot));
    },original);
    await wait('window.ui.data().profiles[0].records["0-0"]===3');
    await run(ui=>{
      ui.click("#player");
      document.querySelector("#newName").value="Test2";
      ui.click("#addPlayer button");
    });
    assert.equal(await read('document.querySelector("#nickname").textContent'),"Test2");
    assert.deepEqual(await run(ui=>ui.data()),original,"元の値が戻った後に保存を再開");
    assert.ok(await warning("#brief"));
    console.log("別タブの切替・再消去からリセットを保護し、競合後の保存を停止 OK");

    // 古いタブの練習中にリセットし、初めから取り直した★1を古いタブの完走から守る。
    const targetId=await openTabs();
    await run(ui=>{
      ui.click("#start"); ui.click("#modes button");
      for(let i=0;i<3;i++) ui.press(ui.nextKey());
    });
    await send("Target.activateTarget",{targetId});
    await wait("!peer.document.hidden");
    const fresh=await resetOther();
    await run(()=>{
      const el=s=>peer.document.querySelector(s);
      el("#start").click(); el("#modes button").click();
      for(let i=0;i<24;i++) {
        const key=el("#target .current").textContent;
        peer.document.body.dispatchEvent(new peer.KeyboardEvent("keydown",{
          key,code:"Key"+key.toUpperCase(),bubbles:true,cancelable:true
        }));
      }
      if (!el("#finish[open]") || el("#earned").textContent!=="★☆☆") throw Error("消去後の初挑戦");
    });
    await send("Page.bringToFront");
    await wait('!document.hidden && window.ui.data().profiles[0].records["0-0"]===1');
    fresh.profiles[0].records["0-0"]=1;
    fresh.profiles[0].dopa={balance:72,owned:[],keyboard:"default",partner:"default"};
    await run(ui=>{
      if (ui.text("#count")!=="3") throw Error("練習の続き");
      for(let i=3;i<24;i++) ui.press(ui.nextKey());
      if (!document.querySelector("#finish[open]")) throw Error("古いタブでの完走");
    });
    assert.deepEqual(await run(ui=>ui.data()),fresh);
    assert.ok(await warning("#resultScore"));
    await run(ui=>{
      ui.click("#return"); ui.click("#player");
      document.querySelector("#newName").value="Test2";
      ui.click("#addPlayer button");
    });
    assert.deepEqual(await run(ui=>ui.data()),fresh);
    assert.ok(await warning("#brief"));
    await read("peer.close()");
    await load();
    await run(ui=>{
      ui.map(1);
      ui.player(1); ui.map(1);
      ui.player(0); ui.map(1);
      ui.click("#start"); ui.click("#modes button");
      for(let i=0;i<24;i++) ui.press(ui.nextKey());
    });
    assert.deepEqual(await run(ui=>ui.data().profiles[0].records),{"0-0":1,"0-1":1});
    assert.equal(await read('document.querySelector("#resultScore [role=alert]")!==null'),false);
    console.log("新しい挑戦・古い完走と追加・再読込後の再保存 OK");

    // 変更のない再保存・音の設定は競合にしない。他者の追加は保護する。
    await openTabs();
    await run(()=>{
      const el=s=>peer.document.querySelector(s);
      el("#sound").click(); el("#player").click(); el("#profiles button").click();
    });
    await run(ui=>{ ui.player(1); ui.player(0); });
    assert.equal(await warning("#brief"),false);
    await run(()=>{
      const el=s=>peer.document.querySelector(s);
      el("#player").click(); el("#newName").value="Test2"; el("#addPlayer button").click();
    });
    await wait('window.ui.data().profiles.length===3');
    await run(ui=>{ui.click("#player"); ui.click("#profiles button:first-child");});
    assert.equal(await run(ui=>ui.data().profiles[2].name),"Test2");
    assert.ok(await warning("#brief"));
    await read("peer.close()");
    console.log("同一内容・設定変更での保存継続と別タブでの追加保護 OK");

    // 一方のタブで完走する前に、もう一方から同じ人の記録を消す。
    seeds[0].records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,1]));
    Object.assign(seeds[0].records,{"extra-lower":1,"extra-lower-all":1});
    seeds[0].bossBest={keys:{none:1}};
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await openTabs(12);
    await run(ui=>{ui.click("#bossGate");ui.click("#bossModes button[data-mode=none]");ui.press(ui.nextKey());});
    const afterReset=await resetOther();
    assert.equal(afterReset.profiles[0].bossBest,undefined);
    await run(ui=>{
      for(let i=1;i<200;i++) ui.press(ui.nextKey());
      if(!ui.text("#bossReason").includes("読み直") || ui.text("#bossBest").includes("更新"))
        throw Error("ボス戦の結果で競合を表示");
      ui.click("#bossReturn");
    });
    assert.deepEqual(await run(ui=>ui.data()),afterReset);
    assert.ok(await warning("#brief"));
    await read("peer.close()");
    console.log("古いボス戦の完走で別タブの消去を巻き戻さない OK");
  } finally {
    server.close();
  }
});
