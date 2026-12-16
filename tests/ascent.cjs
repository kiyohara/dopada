// node tests/ascent.cjs [Chrome実行ファイル]  架空の旧セーブと、実際のタップ・キーで検査。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const names=["はじまりの島","風の森","紅蓮の塔","氷晶の峰","天空城",
  "時空の門","水の庭園","紫水晶の神殿","時計の塔","星の観測所"];
const ids=names.map((_,n)=>Math.floor(n/5)+"-"+n%5);
const bands=[1,4,5,6,9,10]; // 各高度までに見える島の累計
const island=id=>'#islands > button[data-stage="'+id+'"]';
const extra=["lower","lowerAll","pair","lowerPair"];
const extraIds=["extra-lower","extra-lower-all","extra-pair","extra-lower-pair"];

// DOM の実座標で測る。未来の島を無効なボタンや縮尺の目盛りとして先に置かない。
function inspect(ui,ids,names,bands,n) {
  const el=s=>document.querySelector(s);
  const check=(ok,why)=>{if(!ok) throw Error(n+"島 "+why)};
  const map=el("#world #map"), sky=el("#map > #journey > .ascentSky"), rail=el("#altitudeRail");
  check(map && sky && rail,"縦地図・空・高度計が必要");
  const box=map.getBoundingClientRect(), h=map.clientHeight, limit=map.scrollHeight-h;
  const nodes=[...map.querySelectorAll("#journey #islands > button.island")];
  check(nodes.length===n && nodes.every((b,i)=>b.dataset.stage===ids[i] && !b.disabled),"解放順");
  check(nodes.filter(b=>b.getAttribute("aria-pressed")==="true").length===1,"島の選択数");
  check(h>0 && box.top>=document.querySelector("header").getBoundingClientRect().bottom-1 &&
    box.bottom<=el("#brief").getBoundingClientRect().top+1,"地図窓と操作の重なり");
  check(["scroll","auto"].includes(getComputedStyle(map).overflowY) && map.scrollWidth<=map.clientWidth+1,
    "縦スクロール");
  const bg=sky.getBoundingClientRect();
  check(Math.abs(bg.bottom+map.scrollTop-box.bottom-limit)<3 && bg.height>=map.scrollHeight-2 &&
    (n===10 || bg.height>map.scrollHeight+1),"空の下揃えと開放範囲");
  const worldText=el("#world").innerText;
  check(!names.slice(n).some(name=>worldText.includes(name)),"未解放の島名");
  check(["hidden","clip"].includes(getComputedStyle(sky.parentElement).overflowY) &&
    getComputedStyle(sky).backgroundImage.includes("ascent-sky.svg"),"先の背景の切り取り");
  check(rail.getAttribute("role")==="scrollbar" && rail.getAttribute("aria-controls")==="map" &&
    Math.abs(Number(rail.getAttribute("aria-valuemax"))-limit)<2,"高度計の上限");
  const rows=bands.indexOf(n)+1;
  check((n===1 ? limit<=1 : limit>0) &&
    rail.querySelectorAll(".altitudeMark").length===(n===1?0:rows),"高度計に出す段数");
  const heights=[];
  for(const [i,b] of nodes.entries()) {
    const art=b.querySelector("span.isleArt"), r=b.getBoundingClientRect();
    check(art?.dataset.isle===ids[i] && b.innerText.includes(names[i]) && r.width>0 &&
      getComputedStyle(art).backgroundImage!=="none","島と固有の絵 "+ids[i]);
    const row=bands.findIndex(end=>i<end), y=r.top+r.height/2;
    if(heights[row]==null) heights.push(y);
    check(Math.abs(heights[row]-y)<h*.06,"同じ高度の分岐 "+ids[i]);
    check(r.left>=box.left-1 && r.right<=box.right+1,"島の左右の見切れ "+ids[i]);
  }
  for(let i=1;i<rows;i++) check(heights[i-1]-heights[i]>=h*.5,"高度の詰め込み");
  return [map.scrollHeight,bg.height];
}

async function exercise({send,read,run,load,key,tap,delay,seeds}) {
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const selected=()=>read('document.querySelector("#islands [aria-pressed=true]")?.dataset.stage');
  const state=()=>run(ui=>[ui.data(),document.querySelector("#islands [aria-pressed=true]")?.dataset.stage,
    ui.text("#name"),document.querySelector("#run").hidden,!!document.querySelector("dialog[open]"),window.writes]);
  const checkMap=n=>run(inspect,ids,names,bands,n);
  const top=()=>read('document.querySelector("#map").scrollTop');
  async function waitFor(expression,why) {
    for(let i=0;i<80;i++) {
      if(await read(expression)) return;
      await delay(50);
    }
    throw Error(why);
  }
  async function gesture(selector,from,to=from) {
    const {x,y,h}=await run((ui,s)=>{
      const b=document.querySelector(s),r=b.getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y,h:r.height};
    },selector);
    const touch=(type,f)=>send("Input.dispatchTouchEvent",{type,touchPoints:f==null?[]:[{x,y:y+f*h}]});
    await touch("touchStart",from);
    if(from!==to) for(let i=1;i<=6;i++) {
      await delay(25);
      await touch("touchMove",from+(to-from)*i/6);
    }
    await touch("touchEnd");
  }
  // 最初の視界、分岐の途中、世界の境目、全制覇からの切替。
  const counts=[0,1,3,4,5,6,8,9,10];
  seeds.length=0;
  for(const n of counts) seeds.push({name:"Test"+seeds.length,style:"A",world:Number(n>=5),
    records:Object.fromEntries(ids.slice(0,n).map(id=>[id,1]))});
  async function browse(width,height) {
    await size(width,height);
    await load(true);
    await run(()=>{
      window.writes=0;
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(this===localStorage && k==="dopada.profiles.v4") window.writes++;
        return set.call(this,k,v);
      };
    });
    const sizes=new Map();
    let skyHeight;
    for(const [i,n] of [1,4,4,5,6,9,9,10,10].entries()) {
      if(i) await run((ui,i)=>ui.player(i),i);
      const [span,bg]=await checkMap(n);
      skyHeight ??= bg;
      assert.ok(Math.abs(bg-skyHeight)<3,"解放で背景全体の縮尺が変わった");
      if(sizes.has(n)) assert.equal(span,sizes.get(n),"同じ段の途中で地図が増えた");
      else if(n>1) assert.ok(span>sizes.get(bands[bands.indexOf(n)-1]),"地図が伸びない");
      sizes.set(n,span);
      if(n===10) assert.ok(Math.abs(bg-span)<3,"全解放時の背景");
      if(n===1 || n===6) {
        await tap("#worlds");
        assert.deepEqual(await run(()=>Array.from(document.querySelectorAll("#atlas[open] [data-region]:not([hidden]):enabled"),b=>b.dataset.region)),
          n===1?["0"]:["0","1"],"世界の近道の範囲");
        if(n===1) assert.ok(await run(()=>{
          const atlas=document.querySelector("#atlas");
          return !atlas.innerText.includes("浮遊遺跡") && !atlas.querySelector('[data-region="1"] [data-isle]');
        }),"未到達の世界が近道に表示された");
        await key("Escape");
      }
    }
    // 開放された各段で、3つの島すべてに指が届く。左右両端も高度計と重ならない。
    for(const row of [[9],[6,7,8],[5],[4],[1,2,3],[0]]) {
      if(row[0]!==9) await key("ArrowDown");
      for(const i of row) {
        const selector=island(ids[i]);
        assert.ok(await run((ui,s)=>{
          const b=document.querySelector(s), r=b.getBoundingClientRect();
          const label=b.querySelector(".label").getBoundingClientRect();
          const rail=document.querySelector("#altitudeRail").getBoundingClientRect();
          return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) &&
            label.left>=0 && label.right<=rail.left+1;
        },selector),"島のタップ領域・高度計 "+ids[i]);
        if(await selected()!==ids[i]) await tap(selector);
        assert.equal(await selected(),ids[i]);
      }
    }
    const before=await state();
    const max=await read('Number(document.querySelector("#altitudeRail").getAttribute("aria-valuemax"))');
    await run(()=>document.querySelector("#altitudeRail").focus());
    await key("End"); assert.ok(Math.abs(await top()-max)<2,"高度計の下端");
    await key("PageUp"); assert.ok(await top()<max-1,"高度計の上昇");
    await key("Home"); assert.ok(await top()<2,"高度計の上端");
    await key("Enter");
    await gesture("#altitudeRail",.5);
    assert.ok(Math.abs(await top()/max-.5)<.12,"中間高度へタップ");
    await gesture("#altitudeRail",.5,.97);
    assert.ok(await top()>max*.85,"高度計を下へドラッグ");
    const bottom=await top();
    await gesture("#map",.25,.75);
    await waitFor('document.querySelector("#map").scrollTop<'+(bottom-20),"地図の指スクロール");
    assert.deepEqual(await state(),before,"閲覧で選択・保存・開始が発生");
    await tap("#worlds");
    await tap('[data-region="0"]');
    assert.equal(await selected(),"0-4");
    await tap("#worlds");
    await tap('[data-region="1"]');
    assert.equal(await selected(),"1-4");
    await run(ui=>ui.player(0));
    await checkMap(1);
    assert.equal(await top(),0,"プレイヤー切替後に高度が残留");
    console.log(width+"×"+height,"視界・高度計・指スクロール・個人別切替 OK");
  }
  async function route(position,id,skip) {
    await tap("#routes button:nth-child("+position+")");
    assert.ok(await run(()=>document.querySelector("#world").inert &&
      document.querySelector("#altitudeRail").getAttribute("aria-disabled")==="true" &&
      !document.querySelector("#skipTrip").hidden && !document.querySelector("#difficulty").open),
      "移動中は地図の再操作を防ぐ");
    if(skip==="tap") await tap("#skipTrip");
    else if(skip) await key(skip);
    await waitFor('document.querySelector("#difficulty").open',"到着時の難易度 "+id);
    assert.equal(await selected(),id);
    assert.ok((await run(ui=>ui.text("#mission"))).includes(names[ids.indexOf(id)]),"到着先 "+id);
    assert.ok(await run(()=>!document.querySelector("#world").inert &&
      document.querySelector("#skipTrip").hidden && document.querySelectorAll("dialog[open]").length===1),
      "到着後の操作復帰");
  }
  async function journey() {
    await load(true);
    await tap("#start");
    await run(ui=>ui.play(null,"0-0",1));
    await delay(400);
    await route(3,"0-3"); // 先頭の候補以外を選び、スキップせずに到着
    await run(ui=>ui.play(null,"0-3",1));
    await key("Enter"); // ★2 カットイン
    await delay(400);
    await key("Escape");
    await run(ui=>ui.map(2,"0-3"));
    await checkMap(4);
    await key("ArrowLeft");
    assert.equal(await selected(),"0-2");
    await key("ArrowDown");
    assert.equal(await selected(),"0-0");
    await key("ArrowUp");
    assert.equal(await selected(),"0-2");
    await tap(island("0-1"));
    assert.equal(await selected(),"0-1");
    await tap(island("0-1"));
    await run(ui=>ui.play(null,"0-1",1));
    await delay(400);
    await route(1,"0-2","tap");
    await run(ui=>ui.play(null,"0-2",1));
    await delay(400);
    await route(1,"0-4"," ");
    await run(ui=>ui.play(null,"0-4",1,32));
    await key("Enter"); // ★5 カットイン
    await delay(450);
    await route(1,"1-0","Escape");
    await key("Escape");
    await run(ui=>ui.map(5,"1-0"));
    await checkMap(6);
    console.log("自由順・同じ島への復帰・移動とスキップ・次世界 OK");
  }
  async function practice() {
    for(const [i,button] of extra.entries()) {
      const before=await state();
      await tap("#practiceIsles");
      const s="#"+button+"Stage";
      assert.equal(await run((ui,s)=>document.querySelector(s+" .isleArt").dataset.isle,s),extraIds[i]);
      await tap(s);
      assert.ok(await run(()=>document.querySelector("#difficulty").open && !document.querySelector("#practiceMap").open));
      await key("Escape");
      assert.deepEqual(await state(),before,"練習を選ぶだけで本編の位置や記録が変化");
    }
    await tap("#practiceIsles");
    await tap("#pairStage");
    await run(ui=>ui.play(null,"extra-pair",1));
    await delay(420);
    await tap("#return");
    await run(ui=>ui.map(6,"1-0"));
    await checkMap(6);
    console.log("練習諸島4入口・本編の位置保持 OK");
  }

  // この検査だけは使い捨てのページ内で世界データを増やす。保存はしない。
  async function expansion() {
    await run(ui=>ui.player(8));
    const before=await run(ui=>ui.data());
    const steps=await run(()=>{
      const map=document.querySelector("#map");
      return [2,4,6].map(count=>{
        while(worlds.length<count) {
          const w=worlds.length;
          worlds.push(worlds[0]);
          for(let i=0;i<5;i++) records[w+"-"+i]=1;
        }
        drawAscent([]);
        const nodes=[...map.querySelectorAll("#islands > button.island")];
        const centers=nodes.filter((_,i)=>[0,2,4].includes(i%5)).map(b=>{
          const r=b.getBoundingClientRect();
          return r.top+r.height/2;
        });
        return {n:nodes.length,height:map.scrollHeight,window:map.clientHeight,
          gaps:centers.slice(1).map((y,i)=>centers[i]-y)};
      });
    });
    const base=steps[0].gaps[0];
    for(const [i,s] of steps.entries()) {
      assert.equal(s.n,(i+1)*10);
      assert.ok(s.gaps.every(g=>Math.abs(g-base)<3 && g>=s.window*.5),"高度間隔 "+s.n);
      assert.ok(Math.abs(s.height-s.window-s.gaps.length*base)<5,"地図の伸長 "+s.n);
    }
    assert.deepEqual(await run(ui=>ui.data()),before,"仮の島を保存した");
    console.log("10・20・30島の配置と高さ OK");
  }

  await browse(1194,834);
  await journey();
  await practice();
  await browse(834,1194);
  await expansion();
}
checkInChrome(exercise);
