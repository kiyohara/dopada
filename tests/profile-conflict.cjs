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
  const file = req.url.match(/^\/dopada\/(index\.html|(?:css|js|assets|assets\/opening|vendor|wasm)\/[\w.-]+\.(?:js|css|svg|png))$/)?.[1];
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
    const openTabs=async(total=3,empty=false)=>{
      await read("window.peer?.close()");
      if (empty) await read("localStorage.clear()");
      await load(!empty);
      await read(`window.addEventListener("keydown",event=>{
        event.preventDefault();
        event.stopImmediatePropagation();
        window.peer=window.open(location.href,"_blank");
      },{once:true,capture:true})`);
      await key("Enter");
      await wait('window.peer && peer.document.readyState==="complete" && peer.document.querySelector("#starTotal .starSymbol")?.parentElement.textContent==="'+total+'"');
      const targets=await send("Target.getTargets");
      assert.equal(targets.targetInfos.filter(t=>t.type==="page" && t.url===url).length,2);
      const other=targets.targetInfos.find(t=>t.type==="page" && t.url===url && t.openerId);
      await send("Target.activateTarget",{targetId:other.targetId});
      await wait("!peer.document.hidden");
      await read('peer.document.querySelector("#openingStart").click()');
      await send("Page.bringToFront");
      await wait("!document.hidden");
      return other.targetId;
    };
    const resetOther=async()=>{
      await run(()=>{
        for (const s of ["#player","#profiles [aria-pressed=true] + .managePlayer","#resetPlayer","#resetConfirm"]) peer.document.querySelector(s).click();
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
    await run(ui=>{ ui.click("#player"); ui.click("#profiles .profileRow:nth-child(2) [aria-pressed]"); });
    assert.deepEqual(await run(ui=>ui.data()),clean,"別タブの切替で記録が復活");
    const warning=section=>run((ui,section)=>{
      const notes=document.querySelectorAll(section+' [role="alert"]');
      return notes.length===1 && notes[0].checkVisibility() && notes[0].textContent.includes("読み直");
    },section);
    assert.ok(await warning("#brief"));
    await run(ui=>{
      ui.click("#player"); ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer"); ui.click("#resetConfirm");
      ui.focus("#resetCancel");
      if (!ui.text("#resetError").includes("読み直")) throw Error("消去の再試行で競合を見逃した");
      ui.click("#resetCancel"); ui.click("#resetScope .close"); ui.click("#players .close");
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

    // 対象の位置だけが変われば消去可。進捗まで変わった場合は消去しない。
    for (const action of ["#resetPlayer","#resetIslands"]) for (const progress of [false,true]) {
      await openTabs();
      await run((ui,progress,action)=>{
        ui.click("#player"); ui.click("#profiles [aria-pressed=true] + .managePlayer"); ui.click(action);
        const other=ui.data();
        other.profiles[0].lastIsland="0-2";
        if(progress) other.profiles[0].records["0-2"]=2;
        peer.localStorage.setItem("dopada.profiles.v4",JSON.stringify(other));
      },progress,action);
      const latest=await run(ui=>ui.data());
      await run(ui=>ui.click("#resetConfirm"));
      if(progress) {
        assert.deepEqual(await run(ui=>ui.data()),latest);
        assert.ok(await read('document.querySelector("#resetError").textContent.includes("読み直")'));
      } else {
        const reset=await run(ui=>ui.data());
        assert.deepEqual(reset.profiles[0].records,{});
        assert.equal(reset.profiles[0].lastIsland,undefined);
        assert.deepEqual(reset.profiles[1],latest.profiles[1]);
      }
      await read("peer.close()");
    }

    // 管理中に相手の進捗が変われば削除を止める。位置だけならそのまま引き継ぐ。
    for (const progress of [true,false]) {
      await openTabs();
      await run((ui,progress)=>{
        ui.click("#player");
        ui.click(".profileRow:nth-child(2) .managePlayer");
        ui.click("#deletePlayer");
        const other=ui.data();
        if (progress) other.profiles[1].records["0-1"]=2;
        else other.profiles[0].lastIsland="0-2";
        peer.localStorage.setItem("dopada.profiles.v4",JSON.stringify(other));
      },progress);
      const latest=await run(ui=>ui.data());
      await run(ui=>ui.click("#resetConfirm"));
      if (progress) {
        assert.deepEqual(await run(ui=>ui.data()),latest);
        assert.ok(await read('$("#resetError").textContent.includes("読み直")'));
      } else {
        const remaining={current:0,profiles:[latest.profiles[0]]};
        assert.deepEqual(await run(ui=>ui.data()),remaining);
        await run(()=>{
          const el=s=>peer.document.querySelector(s);
          el("#player").click();
          el(".profileRow:nth-child(2) [aria-pressed]").click();
        });
        assert.deepEqual(await run(ui=>ui.data()),remaining,"古いタブで削除した人が復活");
      }
      await read("peer.close()");
    }

    // 実際の島ボタンで位置だけを変更。別世界なら world も変わる。
    const initial=seeds[0], otherPlayer=seeds[1];
    // 14島クリア後に最初の世界に戻った人。読込時の world 再計算を保存に混ぜない。
    seeds[1]={...otherPlayer,lastIsland:"0-0",records:require("./drive-flow.cjs").records(14)};
    for (const [island,region,reset] of [["0-2",0,false],["1-0",1,false],["1-0",1,true]]) {
      seeds[0]={...initial,lastIsland:"0-0",records:{"0-0":1,"0-1":1,"0-2":1,"0-3":1,"0-4":1}};
      await openTabs(5);
      await run((ui,island,reset)=>{
        if (reset) {ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");}
        else {ui.click("#start");ui.click("#modes button:nth-child(2)");ui.press(ui.nextKey());}
        peer.document.querySelector('[data-stage="'+island+'"]').click();
      },island,reset);
      const moved=await run(ui=>ui.data());
      assert.deepEqual(moved.profiles[1],seeds[1],"選択で別プレイヤーの記録が変わった");
      assert.equal(moved.profiles[0].lastIsland,island);
      assert.equal(moved.profiles[0].world,region);
      // 完走で世界番号を正規化するが、初期化では選んでいない人の保存値に触れない。
      if (!reset) moved.profiles[1].world=2;
      if (reset) {
        await run(ui=>ui.click("#resetConfirm"));
        assert.deepEqual(await run(ui=>ui.data().profiles[0].records),{});
        assert.equal(await run(ui=>ui.data().profiles[0].lastIsland),undefined);
      } else {
        await run(ui=>{for(let i=1;i<24;i++) ui.press(ui.nextKey());});
        assert.ok(await read('document.querySelector("#finish").open'));
        assert.equal(await warning("#resultScore"),false,"位置だけの移動で保存停止");
        const saved=await run(ui=>ui.data());
        assert.equal(saved.profiles[0].dopa.balance,72);
        delete saved.profiles[0].dopa;
        moved.profiles[0].records["0-0"]=2; // ヒント前に全打正解
        moved.profiles[0].days=[await read("((d)=>d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate())(new Date())")];
        assert.deepEqual(saved,moved,"完走で別タブの位置を巻き戻した");
      }
      assert.deepEqual(await run(ui=>ui.data().profiles[1]),moved.profiles[1]);
      await read("peer.close()");
    }
    seeds[0]=initial;seeds[1]=otherPlayer;
    console.log("別タブの島選択・世界移動と完走・初期化の両立 OK");

    // 初回は両方が同じ空の状態から始められ、先に完走した側の成績を保存する。
    await openTabs(0,true);
    await run(()=>{
      for(const s of ["#start","#modes button"]) peer.document.querySelector(s).click();
      if(peer.document.querySelector("#run").hidden) throw Error("別タブの初回開始");
    });
    assert.equal(await read('localStorage.getItem("dopada.profiles.v4")'),null);
    await run(ui=>{
      ui.click("#start");ui.click("#modes button");
      for(let i=0;i<24;i++) ui.press(ui.nextKey());
    });
    const first=await run(ui=>ui.data().profiles[0]);
    assert.equal(first.records["0-0"],1);
    assert.equal(first.lastIsland,"0-0");
    assert.equal(first.dopa.balance,72);
    await read("peer.close()");

    // 新しい選択は優先し、装備変更だけなら繰り返しても別画面の位置を保つ。
    seeds[0]={...initial,lastIsland:"0-1"};
    for(const start of [true,false]) {
      await openTabs();
      await run(()=>peer.document.querySelector('[data-stage="0-2"]').click());
      assert.equal(await run(ui=>ui.data().profiles[0].lastIsland),"0-2");
      if(start) {
        await run(ui=>{ui.click("#start");ui.click("#modes button");});
        assert.equal(await run(ui=>ui.data().profiles[0].lastIsland),"0-1");
      } else {
        await run(ui=>{ui.click("#wallet");ui.click("[data-item=classic]");ui.click("[data-item=mechanical]");});
        assert.equal(await run(ui=>ui.data().profiles[0].lastIsland),"0-2");
        assert.equal(await run(ui=>ui.data().profiles[0].dopa.tone),"mechanical");
        await run(ui=>ui.click("[data-item=wood]"));
        assert.equal(await run(ui=>ui.data().profiles[0].dopa.tone),undefined);
        assert.equal(await run(ui=>ui.data().profiles[0].lastIsland),"0-2");
      }
      await read("peer.close()");
    }
    seeds[0]=initial;
    console.log("空の初回記録・移動後の明示開始と連続装備 OK");

    // 切替だけが保存できなかった間に、別タブで元の人が移動する。
    for(const reset of [true,false]) {
      await openTabs();
      await run((ui,reset)=>{
        const set=Storage.prototype.setItem;
        try {
          Storage.prototype.setItem=()=>{throw Error("quota");};
          ui.click("#player");ui.click("#profiles .profileRow:nth-child(2) [aria-pressed]");
        } finally { Storage.prototype.setItem=set; }
        if(current!==1 || ui.data().current!==0) throw Error("切替保存の失敗を再現できない");
        peer.document.querySelector('[data-stage="0-2"]').click();
        const first=ui.data().profiles[0];
        if(first.lastIsland!=="0-2") throw Error("別タブの移動");
        if(reset) {
          ui.click("#player");ui.click("#profiles [aria-pressed=true] + .managePlayer");ui.click("#resetPlayer");ui.click("#resetConfirm");
        } else {
          ui.click('[data-stage="0-3"]');
          ui.click("#wallet");ui.click("[data-item=classic]");ui.click("#customize .close");
        }
        const saved=ui.data();
        if(saved.current!==1 || saveConflict ||
          (reset ? Object.keys(saved.profiles[1].records).length : saved.profiles[1].lastIsland!=="0-3"))
          throw Error("切替後の再保存");
        if(saved.profiles[0].lastIsland!=="0-2" || profiles[0].lastIsland!=="0-2")
          throw Error("切替失敗後に別人の位置を巻き戻した "+reset);
      },reset);
    }
    for(const create of [false,true]) {
      await openTabs();
      await run((ui,create)=>{
        peer.document.querySelector('[data-stage="0-2"]').click();
        if (create) {
          ui.click("#player");document.querySelector("#newName").value="Test2";ui.click("#addPlayer button");
        } else ui.player(1);
        if(ui.data().current!==(create?2:1) || ui.data().profiles[0].lastIsland!=="0-2" || saveConflict)
          throw Error("移動後の切替と追加");
      },create);
    }
    await openTabs();
    await run(ui=>{
      const set=Storage.prototype.setItem;
      try {
        Storage.prototype.setItem=()=>{throw Error("quota");};
        ui.click('[data-stage="0-2"]');
      } finally { Storage.prototype.setItem=set; }
      if(ui.data().profiles[0].lastIsland==="0-2") throw Error("失敗の再現");
      ui.click('[data-stage="0-2"]');
      if(ui.data().profiles[0].lastIsland!=="0-2") throw Error("同じ島の保存再試行");
    });
    await openTabs();
    await run(ui=>{
      ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
      for(let i=0;i<100;i++) ui.press(ui.nextKey());
    });
    await read("peer.close()");
    await load();
    seeds[0]=await run(ui=>ui.data().profiles[0]);
    await openTabs();
    await run(ui=>{
      ui.click("#lab");ui.click("[data-battle=training]");
      peer.document.querySelector('[data-stage="0-2"]').click();
    });
    await delay(100);
    await run(ui=>{
      ui.click("#bossMenu .watchReplay");
      if(!round?.playback) throw Error("島選択後の録画再生");
      peer.document.querySelector('[data-stage="0-3"]').click();
    });
    await delay(100);
    await run(ui=>{
      if(!round?.playback) throw Error("島選択で録画停止");
      ui.click("#stopReplay");ui.click("#bossModes button");
      ui.press(ui.nextKey()==="f" ? "j" : "f");
      for(let i=0;i<100;i++) ui.press(ui.nextKey());
      if(saveConflict || ui.data().profiles[0].lastIsland!=="0-3" ||
        document.querySelector("#bossResult .watchReplay").hidden) throw Error("録画保存");
    });
    const updated=await run(ui=>ui.data().profiles[0].trainingReplay);
    assert.equal(updated.events.length,101);
    assert.ok(updated.events[0][1]>0,"新しい録画の誤打が保存されていない");
    await read("peer.close()");
    await load();
    await run(ui=>{ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");});
    await wait("round?.playback && round.finished");
    assert.equal(await read("round.mistakes"),1);
    await openTabs();
    const erased=await run(ui=>{
      ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");
      if(!round?.playback) throw Error("録画の削除前の再生");
      for (const s of ["#lab","[data-battle=training]","#bossMenu .eraseReplay","#eraseConfirm"])
        peer.document.querySelector(s).click();
      const saved=ui.data();
      if(saved.profiles[0].trainingReplay) throw Error("別タブでの削除");
      return saved;
    });
    await wait('!round?.playback && $("#bossMenu").open && $("#bossMenu .watchReplay").hidden');
    assert.equal(await read('$("#bossMenu .replayActions small").textContent===conflictNotice'),true);
    assert.deepEqual(await run(ui=>ui.data()),erased);
    seeds[0]=initial;
    console.log("移動後の切替・追加・録画再生と保存・同じ島への保存再試行 OK");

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
      for(const s of ["#start","#modes button"]) peer.document.querySelector(s).click();
    });
    await wait('!!peer.document.querySelector("#target .current")');
    await run(ui=>{
      const el=s=>peer.document.querySelector(s);
      for(let i=0;i<24;i++) {
        const key=el("#target .current").textContent;
        peer.document.body.dispatchEvent(new peer.KeyboardEvent("keydown",{
          key,code:"Key"+key.toUpperCase(),bubbles:true,cancelable:true
        }));
      }
      const view=el("#islandFinish:modal");
      if (!view || view.querySelector(".finishWord")?.innerText!=="FINISH!" || el("#finish[open]"))
        throw Error("消去後の初挑戦で完走表示");
      const saved=ui.data();
      if (saved.profiles[0].records["0-0"]!==1) throw Error("別タブの最終打で未保存");
      view.click();
      if (el("#islandFinish") || !el("#finish:modal") || el("#earned").querySelectorAll(".starSymbol:not(.isEmpty)").length!==1)
        throw Error("消去後の初挑戦");
      if (JSON.stringify(saved)!==JSON.stringify(ui.data())) throw Error("完走表示を送ると記録が変化");
    });
    await send("Page.bringToFront");
    await wait('!document.hidden && window.ui.data().profiles[0].records["0-0"]===1');
    fresh.profiles[0].lastIsland="0-0";
    fresh.profiles[0].records["0-0"]=1;
    fresh.profiles[0].days=[await read("((d)=>d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate())(new Date())")];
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
      ui.map(1,"0-0");
      ui.player(1); ui.map(1,"0-1");
      ui.player(0); ui.map(1,"0-0");
      ui.click('[data-stage="0-1"]');
      ui.map(1,"0-1");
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
