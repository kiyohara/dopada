// node tests/lower-branch.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const words="voyage-words",particles="voyage-particles",sail="voyage-sail",phrase="romaji-phrase";
const inputs={
  [phrase]:"kokohamisehakohakokonakamihakonekokonekomonakamakagohakokonakamihakoma",
  [words]:"umisiosaiuminekosakanasiroikaihosiakarihosinoumitakaramonohunanoriasahiyuuhi",
  [particles]:"hunehahayaiumihaaoihosiwomirusorawowatarunamininorusimahemukau"
};
checkInChrome(async({read,send,delay,key,tap,seeds,run,load})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  assert.deepEqual(ids.slice(20,25),["voyage-vowels",phrase,words,particles,sail]);
  const records=n=>Object.fromEntries(ids.slice(0,n).map(k=>[k,2]));
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const begin=async(scores,lastIsland=phrase,vowelFirst=true)=>{
    seeds.splice(0,seeds.length,{name:"Test0",course:2,world:3,records:scores,lastIsland,vowelFirst},
      {name:"Test1",course:2,world:3,records:records(21),lastIsland:phrase,vowelFirst:true});
    await load(true);
  };
  const choices=()=>read("destinations().map(s=>s.key)");
  const visible=()=>read('$$(".island").slice(20).map(b=>b.dataset.stage)');
  const saved=()=>run(ui=>ui.data().profiles[0].records);
  const click=selector=>run((ui,s)=>ui.click(s),selector);
  const until=async condition=>{
    for(let i=0;i<100;i++){
      if(await read(condition)) return;
      await delay(35);
    }
    throw Error(condition);
  };
  const enter=async k=>{
    await until('$("#difficulty").open');
    assert.equal(await read("id()"),k);
    await click("#modes button");
  };
  const type=text=>run((ui,text)=>{for(const k of text) ui.press(k);},text);
  const finish=async(k,text=inputs[k])=>{
    await type(text);
    assert.deepEqual(await read('[id(),round.finished,round.mistakes,round.count,$("#finish").open]'),
      [k,true,0,inputs[k].length,true]);
    if(await read('!$("#unlockCutin").hidden')) await click("#unlockCutin");
    assert.equal((await saved())[k],1);
  };
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await size(1194,834);
  await begin(records(21));
  // 期待値は本編の地図から生成しない。各分岐を逆順に通り、全地点の前提を確認する。
  const progress=await run(()=>{
    const bands=[[1],[2,3,4],[5],[6],[7,8,9],[10]];
    for(let i=11;i<=46;i++) if(i!==24) bands.push(i===23?[23,24]:[i]);
    const all=worlds.flatMap(({stages},w)=>stages.map((s,i)=>({w,i,key:s.id})));
    for(const reverse of [false,true]){
      const scores={};
      for(const band of bands) for(const no of reverse?[...band].reverse():band){
        const actual=all.flatMap(({w,i,key},n)=>!scores[key] && onRoute(i,w,scores)?[n+1]:[]);
        const expected=band.filter(n=>!scores[all[n-1].key]);
        if(String(actual)!==String(expected)) return {no,actual,expected};
        scores[all[no-1].key]=1;
      }
    }
    return true;
  });
  assert.equal(progress,true,JSON.stringify(progress));
  console.log("46島の正順・逆順で未完の行き先を照合 OK");

  for(const [first,width,height] of [[words,1194,834],[particles,834,1194]]){
    const second=first===words?particles:words;
    await size(width,height);
    await begin(records(21));
    assert.deepEqual(await visible(),["voyage-vowels",phrase]);
    await tap("#start");await enter(phrase);await finish(phrase);
    assert.deepEqual(await choices(),[words,particles]);
    const links=await read('$$("#routes button").map(b=>b.textContent)');
    assert.equal(links.length,2);
    assert.match(links[0],/潮風の浜/);assert.match(links[0],/おすすめ/);
    assert.match(links[1],/風を結ぶ港/);
    assert.ok(await read('document.activeElement===$("#routes button")'));
    assert.match(await read('$("#routeNote").textContent'),/両方.*25島/);
    if(first===words){
      // 最終打直後の決定キーが貫通しない時間を過ぎてから、推奨先を確定する。
      await until("performance.now()>=round.resultReady");
      await key("Enter");
    }else await tap("#routes button:nth-child(2)");
    await until('$("#difficulty").open');
    if(first===particles){
      const tip=await read('$("#missionTip").textContent.toLowerCase()');
      for(const spell of ["ha","he","wo","hu","fu","si","shi"]) assert.ok(tip.includes(spell),spell);
    }
    await enter(first);
    // fu と shi の途中で中断。復帰時はすでに打った文字を要求しない。
    const text=inputs[first].replaceAll("hu","fu").replaceAll("si","shi");
    const cut=first===particles?1:5;
    await type(text.slice(0,cut));
    await key("Escape");
    assert.equal(await read("id()"),first);
    assert.deepEqual(await visible(),["voyage-vowels",phrase,words,particles]);
    await tap("#start");await click("#continue");
    await finish(first,text.slice(cut));
    assert.deepEqual(await choices(),[second]);
    assert.match(await read('$("#routeTitle").innerText'),/第25島まで\s*あと1島/);
    assert.equal(await read('$$("#routes button").length'),1);
    assert.match(await read('$("#routes button").textContent'),second===words?/潮風の浜/:/風を結ぶ港/);
    await click("#return");
    await load();
    assert.equal(await read("id()"),first);
    assert.ok(!(await visible()).includes(sail));
    assert.match(await read('$("#nextBand").textContent'),/^次へ/);
    await tap("#nextBand");
    assert.equal(await read("id()"),second);
    await tap("#start");await enter(second);await finish(second);
    assert.deepEqual(await choices(),[sail]);
    assert.equal(await read('$("#routeTitle").innerText'),"星明かりの帆への道が開いた");
    assert.deepEqual(await saved(),{...records(21),[phrase]:1,[words]:1,[particles]:1});
    await tap("#routes button");
    await until('$("#difficulty").open');
    assert.equal(await read("id()"),sail);
    await key("Escape");
    await load();
    assert.equal(await read("id()"),sail);
    // 第22島から両島、両島から第25島。未完の合流先へはまだ点線。
    const roads=await run(()=>$$("#roads path").slice(-4).map(p=>{
      const a=p.getPointAtLength(0),b=p.getPointAtLength(p.getTotalLength());
      return [Math.round(a.x),Math.round(b.x),Math.round(a.y-b.y),p.classList.contains("lit")];
    }));
    assert.deepEqual(roads,[[50,25,80,true],[50,75,80,true],[25,50,80,false],[75,50,80,false]]);
    assert.equal(await read('$$(".mapRecommend").length'),0);
    console.log(first,"別綴り・中断再開・次へ・合流・保存 OK");
  }

  for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]){
    await size(width,height);
    await begin(records(22));
    await key("ArrowUp");
    assert.equal(await read("id()"),words);
    await key("ArrowRight");
    assert.equal(await read("id()"),particles);
    await delay(350);
    assert.equal(await read("id()"),particles);
    assert.ok(await read(`(()=>{
      const a=$('[data-stage="voyage-words"]'), b=$('[data-stage="voyage-particles"]');
      const l=a.querySelector(".label").getBoundingClientRect(), r=b.querySelector(".label").getBoundingClientRect();
      const box=$("#map").getBoundingClientRect();
      return a.dataset.band===b.dataset.band && a.querySelector(".mapRecommend") && !b.querySelector(".mapRecommend")
        && l.right<r.left && l.left>=box.left && r.right<=$("#altitudeRail").getBoundingClientRect().left
        && Math.max(l.bottom,r.bottom)<=box.bottom+1;
    })()`),width+" 分岐ラベル");
    await key("ArrowLeft");await key("ArrowDown");
    await read('$("#map").scrollTop=0');
    await until('id()==="voyage-words"');
    await tap('[data-stage="voyage-particles"]');
    await load();
    assert.equal(await read("id()"),particles);
    await run(ui=>ui.player(1));
    assert.deepEqual(await visible(),["voyage-vowels",phrase]);
  }
  console.log("横・縦・狭幅での選択とプレイヤー切替 OK");

  await begin({...records(20),[phrase]:3},phrase,false);
  assert.deepEqual(await choices(),["voyage-vowels"]);
  assert.deepEqual(await visible(),["voyage-vowels",phrase]);
  await begin(records(23),words);
  await click("#worlds");
  await click('[data-region="3"]');
  assert.equal(await read("id()"),particles);
  await click('[data-stage="voyage-words"]');
  assert.deepEqual(await choices(),[particles]);
  await key("ArrowDown");await key("ArrowUp");
  assert.equal(await read("id()"),particles);
  await begin({...records(22),[particles]:3},particles);
  assert.deepEqual(await choices(),[words]);
  await click("#worlds");
  await click('[data-region="3"]');
  assert.equal(await read("id()"),words);
  await click("#worlds");await click("#examGate");await click('[data-exam="3"]');
  for(let n=0;n<90;n++){
    const k=await read('$("#examKeys .active")?.textContent');
    if(!k) break;
    await key(k.toLowerCase());
  }
  await until('$("#examTitle").textContent==="合格！"');
  assert.deepEqual(await saved(),{...records(22),[particles]:3,[words]:1,[sail]:1});
  await load();
  assert.deepEqual(await choices(),["voyage-signal"]);
  console.log("旧記録・片方のみ・飛び級と★維持 OK");
});
