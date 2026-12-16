// node tests/stages.cjs [Chrome実行ファイル]  依存パッケージ・配信サーバー不要。
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {pathToFileURL} = require("node:url");
const {execFileSync} = require("node:child_process");

const chrome = process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const site = path.resolve(__dirname,"../public");
const storage = "dopada.profiles.v4";
const original = Object.fromEntries([3,2,1,1,1,1,1,1,1,1].map((stars,i)=>
  [Math.floor(i/5)+"-"+i%5,stars])); // 既存10島、合計13
const seed = {current:0,profiles:[
  {name:"New",world:0,style:"A",records:{}},
  {name:"Old",world:1,style:"D",records:original},
  {name:"Retry",world:0,style:"A",records:{"0-0":1}},
  // 追加前の全12ステージをクリア済み。★13 と ★36 からの加算を別々に検査する。
  {name:"Near",world:1,style:"D",records:{
    ...Object.fromEntries(Object.keys(original).map(id=>[id,1])),"extra-lower":1,"extra-pair":2}},
  {name:"Full",world:0,style:"D",records:{
    ...Object.fromEntries(Object.keys(original).map(id=>[id,3])),"extra-lower":3,"extra-pair":3}}
]};

// ゲーム内部の出題配列や採点関数には触れず、表示された文字で操作する。
function exercise(test,storage,profiles) {
  const check=(condition,why)=>{ if (!condition) throw Error(why); };
  const all=s=>Array.from(document.querySelectorAll(s));
  const el=s=>{
    const node=document.querySelector(s);
    check(node,"要素なし "+s);
    return node;
  };
  const text=s=>el(s).textContent.trim();
  const click=s=>{
    const button=el(s);
    check(!button.disabled && button.getClientRects().length,"操作不可 "+s);
    button.click();
  };
  const press=(key,repeat=false)=>{
    const code=key==="Escape" ? key : key===";" ? "Semicolon" : "Key"+key.toUpperCase();
    document.body.dispatchEvent(new KeyboardEvent("keydown",{key,code,repeat,bubbles:true,cancelable:true}));
  };
  const records=i=>JSON.parse(localStorage.getItem(storage)).profiles[i].records;
  const count=()=>Number(text("#count"));
  const total=n=>check(text("#starTotal").replace(/\s/g,"")==="★"+n,"合計★"+n);
  const islands=()=>all("#islands .island");
  const order=mask=>check(islands().map(b=>Number(!b.disabled)).join("")===mask,"攻略順 "+mask);
  const selected=i=>check(islands()[i].getAttribute("aria-pressed")==="true","島選択 "+i);
  const player=i=>{ click("#player"); click("#profiles button:nth-child("+(i+1)+")"); };
  function begin(mode=0) {
    check(el("#difficulty").open && all("#modes button").length===3,"難易度選択");
    click(mode==="resume" ? "#continue" : "#modes button:nth-child("+(mode+1)+")");
    check(!el("#run").hidden && !el("#difficulty").open,"練習開始");
  }
  function completeIsland(n) {
    for(let i=count();i<n;i++) {
      const key=prompt(false);
      hit(key);
      check(count()===i+1 && el("#finish").open===(i+1===n),"島の進捗 "+i);
    }
  }
  if(el("#sound").getAttribute("aria-pressed")==="true") click("#sound");

  if(test==="islands") {
    // 初回攻略。最初の島→3分岐→最終島、世界移動の順序を両世界で確認。
    for(const [world,lengths] of [[0,[24,24,24,24,32]],[1,[24,24,24,24,30]]]) {
      for(let i=0;i<5;i++) {
        order(i===0?"10000":i===4?"11111":"11110");
        selected(i);
        click("#start"); begin();
        completeIsland(lengths[i]);
        check(records(0)[world+"-"+i]===1,"既存の島の記録 "+world+"-"+i);
        if(!world && i===4) {
          click("#return");
          check(el("#atlas").open,"次の世界を発見");
          click('[data-region="1"]');
        } else click("#return");
      }
    }
    total(10);
    return;
  }
  if(test==="retry") {
    player(2);
    click("#islands button:first-child");
    if(!el("#difficulty").open) click("#start");
    begin();
    press(text("#target").toLowerCase());
    check(count()===1,"再挑戦の1打目");
    press("Escape");
    selected(0);
    click("#start"); begin("resume");
    check(count()===1,"再挑戦の続き");
    completeIsland(24);
    check(all("#routes button").length>0,"再挑戦でも次の島を選べる");
    click("#return");
    selected(0);
    // 世界を制覇済みでも再挑戦で世界地図を自動的に開かない。
    player(1);
    click("#worlds"); click('[data-region="0"]');
    selected(4);
    click("#start"); begin(); completeIsland(32);
    click("#return");
    check(!el("#atlas").open,"再挑戦後の世界地図");
    selected(4);
    total(13);
    return;
  }

  const lower="#lowerStage", seven="#lowerAllStage", pair="#pairStage", mixed="#lowerPairStage";
  const entries=[lower,seven,pair,mixed];
  const homeFor={z:"A",x:"S",c:"D",v:"F",b:"F",n:"J",m:"J"};
  const isPair=s=>s===pair || s===mixed;
  function rect(s) {
    const node=el(s), r=node.getBoundingClientRect();
    check(r.width>0 && r.height>0 && r.left>=-1 && r.top>=-1 &&
      r.right<=innerWidth+1 && r.bottom<=innerHeight+1 && getComputedStyle(node).visibility==="visible",
      "表示範囲 "+s);
    return r;
  }
  function separate(a,b) {
    const r=rect(a), q=rect(b);
    check(r.bottom<=q.top || q.bottom<=r.top || r.right<=q.left || q.right<=r.left,"重なり "+a+" "+b);
  }
  function map() {
    const buttons=all("#world > #extraStages > button");
    check(buttons.map(b=>"#"+b.id).join()===entries.join(),"追加4入口の順序");
    check(text(seven+" strong")==="下段7キー" && text(seven+" span").replace(/\s/g,"")==="zxcvbnm" &&
      text(mixed+" strong")==="下段2文字" && text(mixed+" span").replace(/\s/g,"")==="vmnz","追加練習の案内");
    for(const island of islands()) {
      if(island.disabled) continue;
      const r=island.getBoundingClientRect();
      check(island.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
        "島へのタップ "+island.getAttribute("aria-label"));
    }
    for(const [i,s] of entries.entries()) {
      const b=el("#extraStages button"+s), r=rect(s);
      check(!b.disabled && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),"地図から選択 "+s);
      check(i<2 ? r.right<=innerWidth/2 : r.left>=innerWidth/2,"練習の左右配置 "+s);
      for(const part of ["strong","span","small"]) check(text(s+" "+part),"案内 "+s+" "+part);
      for(const other of ["#start","#worlds","#player","#prizes","#lab","#sound","#help",...entries.slice(0,i)])
        separate(s,other);
      islands().forEach((_,i)=>separate(s,"#islands .island:nth-child("+(i+1)+")"));
    }
  }
  function prompt(isPair) {
    const g=all("#target span.glyph"), second=isPair && count()%2===1;
    check(g.length===(isPair?2:1) && el("#target").classList.contains("pair")===isPair,"お題の文字数");
    check(g.map(x=>x.textContent).join("")===text("#target") && /^[a-z;]+$/.test(text("#target")),"小文字表示");
    g.forEach((x,i)=>{
      const state=second ? (i?"current":"done") : (i?"upcoming":"current");
      check(x.matches("."+state) && ["current","done","upcoming"].filter(c=>x.classList.contains(c)).length===1,
        "入力順 "+state);
    });
    return text("#target .current");
  }
  function hit(key) {
    const n=count(), nodes=[el("#target"),el("#prompt > span#lastHit")];
    const group=text("#target");
    const repeat=!nodes[1].hidden && text("#lastHit")===key && matchMedia("(prefers-reduced-motion:no-preference)").matches;
    const mark=()=>nodes[1].getAnimations().find(a=>a.animationName==="answerMark");
    const before=repeat && mark();
    // hit が付いたままの連打も検出。クラス変更前に一度 hit が外れていること。
    const observer=new MutationObserver(()=>{});
    for(const node of nodes) observer.observe(node,{attributeFilter:["class"],attributeOldValue:true});
    press(key);
    const changes=observer.takeRecords();
    observer.disconnect();
    check(count()===n+1,"1打で1文字 "+n);
    for(const node of nodes) check(node.classList.contains("hit") && changes.some(c=>
      c.target===node && !/\bhit\b/.test(c.oldValue||"")),"正解の再表示 "+node.id+" "+n);
    check(!nodes[1].hidden && text("#lastHit")===key,"直前の正解 "+key);
    if(repeat) check(mark() && mark()!==before,"同字のアニメーション再始動");
    if(el("#finish").open) {
      const done=all("#target .glyph.done");
      check(done.length===group.length && done.map(g=>g.textContent).join("")===group &&
        text("#target")===group && !document.querySelector("#target .current,#target .upcoming"),
        "最終打の正解表示");
      if(group.length===1) {
        for(const animation of nodes[0].getAnimations()) animation.finish();
        check(done[0].offsetParent===nodes[0],"単文字の正解印の基準位置");
        const style=getComputedStyle(done[0],"::after"), box=rect("#target");
        const [x,y,w,h]=[style.right,style.top,style.width,style.height].map(parseFloat);
        check(!["none","normal"].includes(style.content) && style.position==="absolute" &&
          x>=0 && y>=0 && w>0 && h>0 && x+w<=box.width && y+h<=box.height,"正解印が枠内に収まる");
      }
    }
    separate("#lastHit","#target");
    separate("#lastHit","#keyboard");
  }
  function guide(key) {
    const cap=key.toUpperCase(), base=homeFor[key] || cap;
    const fingers={A:"左手の小指",S:"左手の薬指",D:"左手の中指",F:"左手の人さし指",
      J:"右手の人さし指",K:"右手の中指",L:"右手の薬指",";":"右手の小指"};
    check(text("#finger")===fingers[base] && text("#keyboard .key.active b")===cap,"指とキー "+key);
    check(el(".digit.active").dataset.key===base,"出発点 "+key);
    if(homeFor[key]) {
      check(document.body.classList.contains("hologram"),"ホログラム選択 "+key);
      check(text("#keyboard .key.base b")===base,"下段の戻り先 "+key);
      if(test==="stages") check(!el("#glass").hidden && el("#compat").hidden,"ホログラム "+key);
    } else check(!document.querySelector("#keyboard .key.base"),"ホーム復帰 "+key);
  }
  function extra(s,mode=0,{interrupt=false,retry=false}={}) {
    const two=isPair(s), length=s===seven?28:24;
    click(retry?"#again":s);
    // 同時に4つ中断したのは先頭のプレイヤーだけ。クリア後も再開は出ない。
    if(retry || text("#nickname")!==profiles[0].name) check(el("#continue").hidden,"中断記録の混入 "+s);
    begin(mode);
    check(text("#location")===text(s+" strong"),"選択した練習 "+s);
    check(count()===0 && Number(el("#progress").getAttribute("aria-valuemax"))===length,length+"打で開始 "+s);
    check(el("#lastHit").hidden,"開始時の正解履歴");
    let seen="", previous="";
    for(let i=0;i<length;i++) {
      const key=prompt(two), group=text("#target");
      if(s===pair) check(/^[asdfjkl;]{2}$/.test(group),"ホーム段の組 "+group);
      if(s===mixed) check(/^[zxcvbnmasdfjkl;]{2}$/.test(group) && /[zxcvbnm]/.test(group),"下段を含む組 "+group);
      if(two && i%2) {
        check(group===previous,"2打目も同じ組");
        if(!mode && (i===1 || group[0]===key)) {
          if(group[0]===key) {
            check(!el("#repeatCue").hidden,"同字の案内");
            press(key,true);
            check(count()===i,"長押しで進めない");
          }
          press("q");
          check(count()===i && text("#target")===group && prompt(true)===key &&
            text("#lastHit")===group[0],"ミス後に1打目を保持");
        }
      }
      if(interrupt && i===3) {
        press("Escape");
        click(s); begin("resume");
        check(count()===i && text("#target")===group && prompt(two)===key,"中断再開 "+s);
      }
      if(!mode) guide(key);
      hit(key);
      check(el("#finish").open===(i===length-1),"終了タイミング "+i);
      previous=group;
      seen+=key;
    }
    const groups=seen.match(/../g);
    if(s===seven) {
      for(const start of [0,7]) {
        const lap=groups.slice(start,start+7);
        for(const [key,base] of Object.entries(homeFor))
          check(lap.includes(key+base.toLowerCase()),"下段7キーの往復 "+key+" "+lap);
      }
    } else if(s===mixed) {
      for(const key of Object.keys(homeFor)) check(seen.includes(key),"未出題 "+key);
      check(groups.includes("vm") && groups.includes("nz") && groups.some(p=>p[0]===p[1]) &&
        groups.some(p=>/[asdfjkl;]/.test(p)),"下段2文字の組み合わせ "+groups);
    } else if(two) check(groups.some(p=>p[0]===p[1]),"同一文字の組");
    else check(/^(vf|mj)+$/.test(seen) && ["fv","jm"].every(p=>seen.includes(p)),"下段往復 "+seen);
  }
  function pauseAll() {
    // 4つとも未完了のままにして、別プレイヤーの練習後に照合する。
    return entries.map((s,i)=>{
      click(s); begin();
      const n=[1,4,3,7][i];
      for(let j=0;j<n;j++) hit(prompt(isPair(s)));
      const state={s,n,group:text("#target"),key:prompt(isPair(s))};
      press("Escape");
      return state;
    });
  }
  function savedScores(i,a,b) {
    const expected={...profiles[i].records,"extra-lower-all":a,"extra-lower-pair":b};
    const saved=records(i);
    for(const [id,n] of Object.entries(expected)) check(saved[id]===n,"最高記録 "+i+" "+id);
    total(Object.values(expected).reduce((sum,n)=>sum+n,0));
    for(const [s,n] of [[seven,a],[mixed,b]]) check(text(s+" small")==="★".repeat(n)+"☆".repeat(3-n),"星表示 "+s);
  }
  map();
  if(test==="persist") {
    total(16);
    check(text(lower+" small")==="★☆☆" && text(pair+" small")==="★★☆","下段★1と2文字★2の最高記録表示");
    const saved=records(1);
    check(saved["extra-lower"]===1 && saved["extra-pair"]===2,"再起動後の最高記録");
    click("#prizes"); el("#whaleWatch"); click("#collection .close");
    player(0); total(1); order("10000");
    check(records(0)["extra-pair"]===1 && !records(0)["extra-lower"],"別プレイヤーの記録");
    player(1); total(16);
    for(const [id,stars] of Object.entries(profiles[1].records)) check(records(1)[id]===stars,"既存記録 "+id);
    player(3); savedScores(3,1,2);
    player(4); savedScores(4,3,3);
    return;
  }
  const paused=pauseAll();
  player(3); map(); total(13);
  extra(seven); click("#return"); total(14);
  click("#prizes"); check(!document.querySelector("#whaleWatch"),"★14では未解放"); click("#collection .close");
  extra(mixed);
  check(text("#prizeResult").includes("天空のクジラ"),"下段2文字で★15");
  click("#prizeResult"); el("#whaleWatch"); click("#collection .close");
  extra(mixed,1,{retry:true}); click("#return"); savedScores(3,1,2);
  player(4); map(); total(36);
  extra(seven,2); total(39);
  extra(seven,0,{retry:true}); click("#return"); total(39);
  extra(mixed,2); click("#return"); total(42);
  savedScores(4,3,3);
  player(0); total(0); order("10000");
  for(const {s,n,group,key} of paused) {
    click(s);
    check(!el("#continue").hidden,"中断記録の消失 "+s);
    begin("resume");
    check(count()===n && text("#target")===group && prompt(isPair(s))===key,"独立した中断記録 "+s);
    hit(key); press("Escape");
  }
  if(test==="portrait") {
    click("#start"); begin();
    hit(prompt(false));
    const next=prompt(false);
    press("Escape");
    extra(pair,0,{interrupt:true}); click("#return"); total(1); order("10000");
    extra(lower,2,{interrupt:true}); click("#return"); total(4); order("10000");
    extra(seven,2); click("#return"); total(7); order("10000");
    extra(mixed,2); click("#return"); total(10); order("10000");
    click("#worlds"); check(el('[data-region="1"]').disabled,"下段練習では次世界を開かない");
    click("#closeAtlas");
    click("#start"); begin("resume");
    check(count()===1 && prompt(false)===next,"追加練習後も通常の島を再開");
    press("Escape");
    player(1); map();
    click(lower); begin(); hit(prompt(false)); press("Escape");
    return;
  }
  player(1); map(); total(13);
  click("#prizes"); check(!document.querySelector("#whaleWatch"),"★13では未解放"); click("#collection .close");
  extra(lower,0,{interrupt:true});
  check(records(1)["extra-lower"]===1,"下段★1");
  click("#return"); total(14);
  extra(pair,0,{interrupt:true});
  check(records(1)["extra-pair"]===1 && text("#prizeResult").includes("天空のクジラ"),"2文字で★15");
  click("#prizeResult"); el("#whaleWatch"); click("#collection .close");
  click("#again"); begin(1);
  for(let i=0;i<24;i++) hit(prompt(true));
  check(el("#finish").open && records(1)["extra-pair"]===2,"再挑戦で★2");
  click("#return"); total(16);
  extra(pair);
  check(records(1)["extra-pair"]===2,"自己ベスト維持");
  click("#return"); total(16);
  player(0); total(0); order("10000");
  click(pair); begin();
  for(let i=0;i<24;i++) hit(prompt(true));
  click("#return"); total(1); order("10000");
  click("#worlds"); check(el('[data-region="1"]').disabled,"追加ステージでは次世界を開かない");
  click("#closeAtlas"); player(1); total(16);
}

// 一時コピーの file URL を実際のブラウザで起動。persist だけは直前のプロファイルを再利用する。
function run(root,name,portrait=false) {
  const profile=path.join(root,name==="persist"?"stages":name);
  const index=path.join(root,"public","index.html");
  const setup=name==="persist"?"":'localStorage.setItem('+JSON.stringify(storage)+','+
    JSON.stringify(JSON.stringify(seed))+');';
  const script='<script>'+setup+
    'window.addEventListener("error",e=>document.title="ERROR "+e.message);'+
    'window.addEventListener("load",()=>{try{('+exercise.toString()+')('+
    [name,storage,seed.profiles].map(x=>JSON.stringify(x)).join(",")+
    ');if(!document.title.startsWith("ERROR "))document.title="PASS"}'+
    'catch(e){document.title="FAIL "+e.message}});</script>';
  const html=fs.readFileSync(path.join(site,"index.html"),"utf8");
  fs.writeFileSync(index,html.replace("</body>",()=>script+"</body>"));
  const dump=execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
    "--user-data-dir="+profile,"--window-size="+(portrait?"834,1194":"1194,834"),
    "--force-device-scale-factor=1","--mute-audio","--dump-dom",
    ...(name==="stages"?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--disable-webgl"]),
    pathToFileURL(index).href],{encoding:"utf8",timeout:90000,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]});
  const result=dump.match(/<title>(.*?)<\/title>/)?.[1];
  if(result!=="PASS") throw Error(result||"検査結果なし");
  console.log(name,"OK");
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-stages-"));
try {
  fs.cpSync(site,path.join(root,"public"),{recursive:true});
  let canReload=false;
  for(const name of ["islands","retry","portrait","stages","persist"]) {
    if(name==="persist" && !canReload) {
      console.error("persist SKIP stages 未完了");
      continue;
    }
    try { run(root,name,name==="portrait"); }
    catch(e) {
      console.error(name,e.message.split("\n")[0]);
      process.exitCode=1;
      continue;
    }
    if(name==="stages") canReload=true;
  }
} finally {
  fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
}
