// node tests/ascent.cjs [Chrome実行ファイル]  架空の旧セーブと、実際のタップ・キーで検査。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const names=["はじまりの島","風の森","紅蓮の塔","氷晶の峰","天空城",
  "時空の門","水の庭園","紫水晶の神殿","時計の塔","星の観測所"];
const ids=names.map((_,n)=>Math.floor(n/5)+"-"+n%5);
const bands=[1,4,5,6,9,10,11,12,13,14,15,16,17,18,19,20]; // 各高度までに見える島の累計
const island=id=>'#islands > button[data-stage="'+id+'"]';
const extraIds=["extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge","romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith"];

ids.push(...extraIds);
names.push("星風の駅","七星の階段","月影の灯台","流星の滝","双子星の橋","星を描く島","ことばの星都","星結びの庭","記憶の星図","星環の頂");

// DOM の実座標で測る。未来の島を無効なボタンや縮尺の目盛りとして先に置かない。
function inspect(ui,ids,names,bands,n) {
  const el=s=>document.querySelector(s);
  const check=(ok,why)=>{if(!ok) throw Error(n+"島 "+why)};
  const map=el("#world #map"), sky=el("#map > #journey > .ascentSky"), rail=el("#altitudeRail");
  check(map && sky && rail,"縦地図・空・高度計が必要");
  const box=map.getBoundingClientRect(), h=rail.clientHeight, limit=map.scrollHeight-map.clientHeight;
  const nodes=[...map.querySelectorAll("#journey #islands > button.island")];
  check(nodes.length===n && nodes.every((b,i)=>b.dataset.stage===ids[i] && !b.disabled),"解放順");
  check(nodes.filter(b=>b.getAttribute("aria-pressed")==="true").length===1,"島の選択数");
  check(h>0 && box.top>=document.querySelector("header").getBoundingClientRect().bottom-1 &&
    box.bottom<=el("#brief").getBoundingClientRect().top+1,"地図窓と操作の重なり");
  check(["scroll","auto"].includes(getComputedStyle(map).overflowY) && map.scrollWidth<=map.clientWidth+1,
    "縦スクロール");
  const bg=sky.getBoundingClientRect();
  const orbit=el("#journey > .orbitSky");
  check(Math.abs(bg.bottom+map.scrollTop-box.bottom-limit)<3 && Math.abs(bg.height-h*5)<3,
    "下の2世界の背景は固定");
  check(orbit,"宇宙の背景が必要");
  // 10段分の高さには整数に丸めたclientHeightではなく、描画上の小数を使う。
  const space=orbit.getBoundingClientRect();
  check(Math.abs(space.bottom-bg.top)<3 && Math.abs(space.height-.8*(ascentBands(worlds).length-6)*rail.getBoundingClientRect().height)<3 &&
    getComputedStyle(orbit).backgroundImage.includes("ascent-orbit.svg"),"宇宙の背景とつなぎ目");
  check(n>10 || space.bottom<=sky.parentElement.getBoundingClientRect().top+2,"観測所の先の空が見える");
  check(!el("#practiceIsles,#practiceMap,#extraStages"),"練習諸島の入口が残っている");
  const worldText=el("#world").innerText;
  for(const name of names.slice(n)) check(!worldText.includes(name),"未解放の島名 "+name);
  check(["hidden","clip"].includes(getComputedStyle(sky.parentElement).overflowY) &&
    getComputedStyle(sky).backgroundImage.includes("ascent-sky.svg"),"先の背景の切り取り");
  check(rail.getAttribute("role")==="scrollbar" && rail.getAttribute("aria-controls")==="map" &&
    Math.abs(Number(rail.getAttribute("aria-valuemax"))-limit)<2,"高度計の上限");
  const rows=bands.indexOf(n)+1;
  check((n===1 ? limit<=1 : limit>0) &&
    rail.querySelectorAll(".altitudeMark").length===(n===1?0:rows),"高度計に出す段数");
  const bar=rail.getBoundingClientRect(), track=el(".altitudeScale").getBoundingClientRect();
  check(Math.abs(bar.bottom-box.bottom)<1 && bar.top>=box.top-1,"高度計は下端を固定");
  check(rail.tabIndex===(n===1?-1:0) && getComputedStyle(rail).visibility==="visible" && track.height>=44,
    "高度計の操作範囲");
  check(Math.abs(box.height-el("#mapActions").offsetHeight-bar.height)<1 && !rail.style.getPropertyValue("--charted"),"解放済みの高さで正規化");
  const zones=[...rail.querySelectorAll(".atlasStrip")].map(el=>el.dataset.zone);
  check(zones.join()===(n>10?"2,1,0":n>5?"1,0":"0"),"解放地域と境界");
  check((getComputedStyle(orbit).visibility==="hidden")===(n<=10),"宇宙の表示開始");
  check(sky.parentElement.classList.contains("frontier")===(n<islandCount),"本線上端の境界");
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
  return [map.scrollHeight,bg.height,bar.height,track.height];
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
  const counts=[0,1,3,4,5,6,8,9,10,11,12,13,14,15,16,17,18,19];
  seeds.length=0;
  for(const n of counts) seeds.push({name:"Test"+seeds.length,style:"A",world:Math.min(2,Math.floor(n/5)),
    records:Object.fromEntries(ids.slice(0,n).map(id=>[id,1]))});
  const isolated=seeds.length;
  seeds.push({name:"Test"+isolated,style:"A",world:0,records:{"extra-pair":1}});
  const catchUp=seeds.length;
  seeds.push({name:"Test"+catchUp,style:"A",world:1,records:{...seeds[counts.indexOf(10)].records,"extra-pair":1}});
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
    for(const [i,n] of [1,4,4,5,6,9,9,10,11,12,13,14,15,16,17,18,19,20].entries()) {
      if(i) await run((ui,i)=>ui.player(i),i);
      const [span,bg,bar,track]=await checkMap(n);
      skyHeight ??= bg;
      assert.ok(Math.abs(bg-skyHeight)<3,"解放で背景全体の縮尺が変わった");
      const lengths=[span,bar,track];
      if(sizes.has(n)) assert.deepEqual(lengths,sizes.get(n),"同じ段の途中で地図や高度計が増えた");
      else if(n>1) {
        const previous=sizes.get(bands[bands.indexOf(n)-1]);
        assert.ok(span>previous[0] && bar===previous[1] && track===previous[2],"地図のみ伸長 "+n);
      }
      sizes.set(n,lengths);
      if(n===4 && i===1) {
        const before=await state();
        const max=span-await read('document.querySelector("#map").clientHeight');
        await gesture("#altitudeRail",.5);
        assert.ok(Math.abs(await top()/max-.5)<.03,"短い目盛りの中点");
        await gesture("#altitudeRail",.5,.98);
        assert.ok(Math.abs(await top()-max)<2,"短い目盛りの下端");
        await delay(260);
        assert.equal(await selected(),"0-0","高度計で地上に戻る");
        await key("Home");
        assert.ok(await top()<2,"短い目盛りの上端");
        await delay(260);
        assert.equal(await selected(),"0-2","分岐に到着したら中央の島");
        assert.deepEqual((await state()).slice(3),before.slice(3),"短い目盛りで保存や開始が発生");
        assert.deepEqual((await state())[0],before[0]);
      }
      if(n===10) assert.ok(Math.abs(bg-span+await read('$("#mapActions").offsetHeight'))<3,"観測所までの背景");
      if([1,6,10,11].includes(n)) {
        await tap("#worlds");
        assert.deepEqual(await run(()=>Array.from(document.querySelectorAll("#atlas[open] [data-region]:not([hidden]):enabled"),b=>b.dataset.region)),
          n===1?["0"]:n<=10?["0","1"]:["0","1","2"],"世界の近道の範囲");
        if(n===1) assert.ok(await run(()=>{
          const atlas=document.querySelector("#atlas");
          return !atlas.innerText.includes("浮遊遺跡") && !atlas.querySelector('[data-region="1"] [data-isle]');
        }),"未到達の世界が近道に表示された");
        await key("Escape");
      }
    }
    // 開放された各段で、3つの島すべてに指が届く。左右両端も高度計と重ならない。
    for(const row of [[19],[18],[17],[16],[15],[14],[13],[12],[11],[10],[9],[6,7,8],[5],[4],[1,2,3],[0]]) {
      if(row[0]!==19) await key("ArrowDown");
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
    await gesture("#altitudeRail",.5);
    assert.ok(Math.abs(await top()/max-.5)<.12,"中間高度へタップ");
    await gesture("#altitudeRail",.5,.97);
    assert.ok(await top()>max*.85,"高度計を下へドラッグ");
    const bottom=await top();
    await gesture("#map",.25,.75);
    await waitFor('document.querySelector("#map").scrollTop<'+(bottom-20),"地図の指スクロール");
    await waitFor('document.querySelector("#islands [aria-pressed=true]").dataset.stage!=="0-0"',"手動停止後の島選択");
    await delay(280);
    const centered=await run(()=>{
      const mid=node=>{const r=node.getBoundingClientRect();return r.top+r.height/2};
      const y=mid(document.querySelector("#altitudeRail"));
      const sorted=[...document.querySelectorAll("#islands .island")].sort((a,b)=>Math.abs(mid(a)-y)-Math.abs(mid(b)-y));
      return sorted[0].dataset.band;
    });
    assert.equal(await read('document.querySelector("#islands [aria-pressed=true]").dataset.band'),centered);
    assert.equal(await read('ui.text("#name")'),names[ids.indexOf(await selected())]);
    assert.deepEqual((await state())[0],before[0]);
    assert.deepEqual((await state()).slice(3),before.slice(3),"スクロールで保存や開始が発生");
    await run(()=>document.querySelector("#altitudeRail").focus());
    await key("Home");
    await delay(260);
    assert.equal(await selected(),"romaji-zenith","世界を越えて上端へ");
    assert.deepEqual((await state()).slice(3),before.slice(3),"世界を越えた閲覧で保存や開始が発生");
    await key("End");
    await key("PageUp");
    await delay(260);
    assert.equal(await selected(),"0-2");
    await gesture("#altitudeRail",.01);
    await key("Enter",true);
    assert.ok(await read('document.querySelector("#difficulty").open && ui.text("#mission").startsWith("星環の頂")'),"高度計タップ直後の決定");
    await key("Escape");
    await gesture("#altitudeRail",.99);
    await key("ArrowUp");
    await delay(260);
    assert.equal(await selected(),"0-2");
    await tap(island("0-1"));
    await run(()=>{ document.querySelector("#map").scrollTop+=12; });
    await delay(250);
    assert.equal(await selected(),"0-1","同高度の明示選択を優先");
    await run(()=>{
      const old=document.querySelector("#islands [aria-pressed=true]");
      old.focus({preventScroll:true});
      document.querySelector("#map").scrollTop=0;
    });
    await key("Enter",true);
    assert.ok(await read('document.querySelector("#difficulty").open && ui.text("#mission").startsWith("星環の頂")'),
      "スクロール直後にEnterで別の島を開始");
    await key("Escape");
    await run(()=>{
      document.querySelector("#islands [aria-pressed=true]").focus({preventScroll:true});
      document.querySelector("#map").scrollTop=1e6;
    });
    await delay(260);
    assert.equal(await read('document.activeElement.dataset.stage'),"0-0","手動停止後は新しい島にフォーカス");
    await key("Enter");
    assert.ok(await read('document.querySelector("#difficulty").open && ui.text("#mission").startsWith("はじまりの島")'));
    await key("Escape");
    for(const wait of [0,260]) {
      await run(()=>{
        const last=document.querySelector('[data-stage="romaji-zenith"]');
        if(last.getAttribute("aria-pressed")!=="true") last.click();
        last.focus({preventScroll:true});
      });
      await key("Tab");
      if(wait) await delay(wait);
      assert.equal(await read("document.activeElement.id"),"bossGate","Tabの自動スクロールで入口から移動");
      assert.equal(await selected(),"romaji-zenith");
      await key("Enter");
      assert.ok(await read('document.querySelector("#bossMenu").open && ui.text("#bossTitle")==="星をのむ巨影"'));
      await key("Escape");
      await run(()=>{ document.querySelector("#map").scrollTop=0; });
      if(wait) await delay(wait);
      await key("Enter");
      assert.ok(await read('document.querySelector("#difficulty").open && ui.text("#mission").startsWith("星環の頂")'),
        "選択島に戻ると画面外の入口にフォーカスが残る");
      await key("Escape");
    }
    const writes=await read("window.writes");
    // この進行ではボス入口は1つ。島と入口の順を保ち、次にキーボを操作できる。
    await run(()=>document.querySelector('[data-stage="romaji-zenith"]').focus());
    await key("Tab");
    assert.equal(await read("document.activeElement.id"),"bossGate");
    await key("Tab");
    assert.equal(await read("document.activeElement.id"),"kiiboTap");
    for(const [top,action,target] of [[1e6," ","0-0"],[0,"Enter","romaji-zenith"]]) {
      await run((ui,y)=>{document.querySelector("#map").scrollTop=y;},top);
      await delay(45);
      await key(action);
      assert.equal(await selected(),target);
      assert.equal(await read("document.activeElement.id"),"kiiboTap");
      assert.ok(await read('!document.querySelector("dialog[open],#kiiboTap.reply")'),"移動先で誤決定");
    }
    await run(ui=>{
      document.querySelector("#map").scrollTop=1e6;
      ui.click("#help");
    });
    await delay(240);
    assert.equal(await selected(),"romaji-zenith","ヘルプ中に島を変更");
    await key("Escape");
    await delay(260);
    assert.equal(await selected(),"0-0","ヘルプから戻った後の選択");
    assert.equal(await read("window.writes"),writes);
    await run(()=>{ document.querySelector("#map").scrollTop=0; });
    await tap("#start");
    assert.ok(await read('ui.text("#mission").startsWith("星環の頂")'),"開始先の同期");
    await key("Escape");
    await tap("#worlds");
    await tap('[data-region="0"]');
    assert.equal(await selected(),"0-4");
    await tap("#worlds");
    await tap('[data-region="1"]');
    assert.equal(await selected(),"1-4");
    for(const [w,h] of [[height,width],[width,height]]) {
      await size(w,h);
      await waitFor(`(()=>{
        const b=document.querySelector('#islands [aria-pressed=true]');
        const map=document.querySelector('#map').getBoundingClientRect();
        return innerWidth===${w} && b.dataset.stage==="1-4" && [b,b.querySelector('.label')].every(node=>{
          const r=node.getBoundingClientRect();
          return r.top>=map.top && r.bottom<=map.bottom && r.left>=map.left && r.right<=map.right;
        });
      })()`,"回転後の現在地とラベル");
    }
    await tap("#worlds");
    await tap('[data-region="2"]');
    assert.equal(await selected(),"romaji-zenith");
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
  // 結果で押したEnterを離さず、到着後もキーリピートが届く状態を再現する。
  async function holdEnter(reduce) {
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await load(true);
    await run(ui=>ui.play("#start","0-0",1));
    await delay(430);
    const enter={key:"Enter",code:"Enter",windowsVirtualKeyCode:13};
    const down=autoRepeat=>send("Input.dispatchKeyEvent",{...enter,type:"keyDown",text:"\r",autoRepeat});
    await down(false);
    await waitFor('document.querySelector("#difficulty").open',"Enterで到着");
    await down(true);
    await send("Input.dispatchKeyEvent",{...enter,type:"keyUp"});
    assert.ok(await read('document.querySelector("#difficulty").open && document.querySelector("#run").hidden'),
      "結果からのEnter長押しで難易度まで決定");
    await key("Enter");
    assert.ok(await read('!document.querySelector("#run").hidden'),"離して押し直したEnterで練習開始");
    await key("Escape");
    await run(ui=>ui.map(1,"0-1"));
  }
  async function narrow() {
    await size(540,900);
    await load(true);
    await run((ui,i)=>ui.player(i),counts.indexOf(6));
    await checkMap(9);
    assert.ok(await run(()=>{
      const labels=["1-1","1-2","1-3"].map(id=>
        document.querySelector('[data-stage="'+id+'"] .label').getBoundingClientRect());
      const rail=document.querySelector("#altitudeRail").getBoundingClientRect();
      return labels[0].left>=0 && labels.every((r,i)=>r.width>0 && r.right<=(labels[i+1] || rail).left);
    }),"狭幅で分岐の島名と高度計が重なる");
    for(const width of [430,450,451,500,560,561]) {
      await size(width,375);
      await waitFor(`(()=>{
        const top=document.querySelector("#map").getBoundingClientRect().top;
        const buttons=[...document.querySelectorAll("header button")].filter(b=>b.getClientRects().length);
        return innerWidth===${width} && ["brand","help","sound","prizes","wallet"].every(id=>buttons.some(b=>b.id===id)) &&
          buttons.every(b=>{
            const r=b.getBoundingClientRect();
            return r.top>=0 && r.bottom<=top && r.left>=0 && r.right<=innerWidth &&
              r.width>=44 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          });
      })()`,"ヘッダの見切れ・操作領域の重なり 幅"+width);
    }
    await size(430,375);
    await run((ui,i)=>ui.player(i),counts.indexOf(19));
    await checkMap(20);
    assert.ok(await run(()=>{
      const marks=Array.from(document.querySelectorAll(".altitudeMark"),el=>el.getBoundingClientRect());
      return marks.every((r,i)=>r.height>0 && (!i || r.top>=marks[i-1].bottom));
    }),"低い画面で目盛りが重なる");
  }
  async function repeatTap(duringFlight) {
    await size(844,390);
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    await load(true);
    await run(ui=>ui.play("#start","0-0",1));
    await delay(430);
    const point=await run(()=>{
      const b=document.querySelector("#routes button");
      b.scrollIntoView({block:"center"});
      const r=b.getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y+r.height/2};
    });
    const touch=async()=>{
      await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
      await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    };
    await touch();
    if(duringFlight) {
      // 出発から420msを越えても、飛行中のタップから350ms以内なら連打の続き。
      await delay(195);
      assert.ok(await read('!document.querySelector("#skipTrip").hidden'),"飛行中の2打目");
      await touch();
      await delay(245);
    }
    await waitFor('document.querySelector("#difficulty").open',"視差低減で到着");
    assert.ok(await run((ui,{x,y})=>!!document.elementFromPoint(x,y)?.closest("#modes button"),point),
      "行き先と難易度が重なる位置で試す");
    for(let i=0;i<3;i++) {
      await touch();
      await delay(160);
      assert.ok(await read('document.querySelector("#difficulty").open && document.querySelector("#run").hidden'),
        "行き先への連打で難易度まで決定 "+(i+2));
    }
    await delay(320);
    await touch();
    await waitFor('!document.querySelector("#run").hidden',"連打を止めてから同じ位置で練習開始");
  }
  async function journey() {
    await load(true);
    await tap("#start");
    await run(ui=>ui.play(null,"0-0",1));
    await delay(400);
    await route(3,"0-3"); // 先頭の候補以外を選び、スキップせずに到着
    await run(ui=>ui.play(null,"0-3",1));
    await delay(450);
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
    await dismissUnlock();
    await delay(400);
    await route(1,"0-2","tap");
    await run(ui=>ui.play(null,"0-2",1));
    await delay(400);
    await route(1,"0-4"," ");
    await run(ui=>ui.play(null,"0-4",1,32));
    await delay(450);
    await key("Enter"); // ★5 カットイン
    await delay(450);
    await route(1,"1-0","Escape");
    await key("Escape");
    await run(ui=>ui.map(5,"1-0"));
    await checkMap(6);
    console.log("自由順・同じ島への復帰・移動とスキップ・次世界 OK");
  }
  async function dismissUnlock() {
    await waitFor('document.querySelector("#unlockArt").naturalWidth>0 || !!document.querySelector("#kiiboUnlock:not([hidden]) > span")',"カットインの画像");
    await delay(450);
    await run(ui=>ui.cutin());
    await key("Enter");
  }
  async function toOrbit() {
    await tap("#start");
    const path=[5,7,6,8,9,10,11,12,13,14,15,16,17,18,19];
    for(const [step,i] of path.entries()) {
      const n=i===9?30:i===11?28:[24,48,72,48,72][i-15]||24;
      await run((ui,id,n)=>ui.play(null,id,1,n),ids[i],n);
      if([6,8,10,12,13,15,18,20].includes(step+6)) await dismissUnlock();
      await delay(430);
      const last=i===ids.length-1;
      if(i>=10) {
        assert.deepEqual(await run(ui=>[ui.text("#location"),ui.text("#resultTitle"),ui.text("#routes strong")]),
          [names[i],"第"+(i+1)+"島"+names[i],last?"青の入り江":names[i+1]],"練習・結果・行き先の島名 "+ids[i]);
      }
      assert.deepEqual(await run(ui=>[!!document.querySelector("#finish.twinComplete"),
        !!document.querySelector("#finish.allComplete"),ui.text("#summary").includes("全20島クリア"),
        ui.text("#summary").includes("双子星の橋をクリア3段の総復習")]),
        [i===14,false,false,i===14],"全制覇の判定 "+ids[i]);
      if(!last) {
        if(i===5 || i===7) {
          const choices=await run(()=>Array.from(document.querySelectorAll("#routes button"),b=>b.innerText.replace(/\s+/g,"")));
          const keys={6:"ei",7:"wo",8:"qp"};
          assert.deepEqual(choices,(i===5?[6,7,8]:[6,8]).map(n=>"第"+(n+1)+"島"+(n===6?"おすすめ":"")+names[n]+({6:"中指",7:"薬指",8:"小指"})[n]+keys[n]));
        }
        await route(i===5?2:1,ids[path[step+1]],i===9?null:"tap");
      } else {
        assert.equal(await read('document.querySelectorAll("#routes button").length'),1);
        await tap("#return");
        await run(ui=>ui.map(20,"romaji-zenith"));
        assert.equal(await read('document.querySelectorAll("#islands button").length'),21);
      }
    }
    assert.deepEqual((await run(ui=>ui.data())).profiles[0].records,Object.fromEntries(ids.map(id=>[id,1])));
    console.log("20島の初回攻略・観測所からの移動・全制覇 OK");
  }

  async function legacy() {
    const visible=()=>run(()=>Array.from(document.querySelectorAll("#islands > button"),b=>b.dataset.stage));
    const pair=island("extra-pair");
    await run((ui,i)=>ui.player(i),isolated);
    assert.deepEqual(await visible(),["0-0","extra-pair"]);
    assert.ok(await run(()=>{
      const rail=document.querySelector("#altitudeRail");
      return rail.clientHeight+document.querySelector("#mapActions").offsetHeight===document.querySelector("#map").clientHeight &&
        rail.querySelectorAll(".atlasStrip").length===2 && rail.querySelector(".atlasStrip").dataset.zone==="replay" &&
        rail.querySelectorAll(".altitudeMark").length===2 &&
        rail.querySelectorAll(".altitudeMark.replayOnly").length===1;
    }),"飛び地だけで未到達の目盛りまで開いた");
    assert.ok(await run(()=>{
      const sky=document.querySelector(".ascentSky");
      const clip=getComputedStyle(sky).clipPath.match(/^inset\(([.0-9]+)%/);
      return document.querySelector("#islands .replayOnly")?.dataset.stage==="extra-pair" &&
        !document.querySelector("#roads path") && clip &&
        Math.abs(sky.clientHeight*(1-Number(clip[1])/100)-document.querySelector("#altitudeRail").clientHeight)<3;
    }),"飛び地のために未到達の空や経路が表示された");
    await key("ArrowUp");
    assert.equal(await selected(),"extra-pair");
    await tap(pair);
    await run(ui=>ui.play(null,"extra-pair",3));
    await dismissUnlock();
    await delay(430);
    await run(ui=>ui.result("#return"));
    assert.equal(await read('document.querySelectorAll("#routes button").length'),0);
    await tap("#return");
    await run(ui=>ui.map(3,"extra-pair"));
    assert.deepEqual(await visible(),["0-0","extra-pair"]);
    await tap("#worlds");
    assert.deepEqual(await run(()=>Array.from(document.querySelectorAll("#atlas [data-region]:enabled:not([hidden])"),
      b=>b.dataset.region)),["0"]);
    await key("Escape");
    await load();
    assert.deepEqual(await visible(),["0-0","extra-pair"]);
    await run(ui=>ui.map(3));
    assert.deepEqual((await run(ui=>ui.data())).profiles[isolated].records,{"extra-pair":3});
    await run((ui,i)=>ui.player(i),catchUp);
    assert.deepEqual(await visible(),[...ids.slice(0,11),"extra-pair"]);
    // 観測所の次まで開いた状態。飛び地に当たる1段分は中立背景のまま。
    assert.ok(await run(()=>{
      const sky=document.querySelector(".orbitSky");
      const clip=getComputedStyle(sky).clipPath.match(/^inset\(([.0-9]+)%/);
      if(!clip) return false;
      const edge=sky.getBoundingClientRect().top+sky.clientHeight*Number(clip[1])/100;
      const start=document.querySelector("#journey").getBoundingClientRect().top;
      return Math.abs(edge-start-document.querySelector("#altitudeRail").clientHeight*.8)<3;
    }),"飛び地の下で未到達の宇宙が見える");
    await run(ui=>ui.play("#start","extra-lower",1));
    await dismissUnlock();
    await delay(430);
    await route(1,"extra-lower-all","tap");
    assert.deepEqual(await visible(),ids.slice(0,13),"記録のある2文字だけでは下段2文字に進めない");
    await run(ui=>ui.play(null,"extra-lower-all",1,28));
    await dismissUnlock();
    await delay(430);
    assert.equal(await read('document.querySelectorAll("#routes button").length'),1);
    await route(1,"extra-lower-pair");
    await key("Escape");
    await run(ui=>ui.map(13,"extra-lower-pair"));
    await checkMap(14);
    assert.equal(await read('document.querySelectorAll("#islands .replayOnly").length'),0);
    assert.equal(await read('document.querySelectorAll("#altitudeRail .replayOnly").length'),0);
    assert.equal((await run(ui=>ui.data())).profiles[catchUp].records["extra-pair"],1);
    await run(ui=>ui.player(0));
    await checkMap(1);
    console.log("旧記録の飛び地・再挑戦・再読込・未クリア島への案内 OK");
  }

  // この検査だけは使い捨てのページ内で世界データを増やす。保存はしない。
  async function expansion() {
    await run((ui,i)=>ui.player(i),counts.indexOf(10));
    const before=await run(ui=>ui.data());
    const steps=await run(()=>{
      const map=document.querySelector("#map");
      worlds.splice(2); // 5島ずつの架空の世界を足す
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
  await toOrbit();
  await load(true);
  await legacy();
  await browse(834,1194);
  await expansion();
  await narrow();
  await size(1194,834);
  await holdEnter(false);
  await holdEnter(true);
  await repeatTap(false);
  await repeatTap(true);
  console.log("狭幅・通常と視差低減のEnter長押し・押し直し・連続タップ OK");
}
checkInChrome(exercise);
