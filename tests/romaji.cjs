// node tests/romaji.cjs [Chrome実行ファイル]  専用プロファイルで16・17島の進行・入力・記録を検査。
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

const kana="かこくなねまみもはぎごせ";
const spellings="ka ko ku na ne ma mi mo ha gi go se".split(" ");
const words=["ねこ","はな","くも","かぎ","ごま","みせ","かみ","こま","はこ","かご","はね","せみ"];
const previous=Array.from({length:10},(_,i)=>Math.floor(i/5)+"-"+i%5)
  .concat("extra-lower","extra-lower-all","extra-pair","extra-lower-pair","extra-twin-bridge");

const stages=["romaji-kana","romaji-word"];
const selector=stage=>'#islands [data-stage="'+stages[stage-16]+'"]';

// 入力直後の状態を同じタスク内で照合。ゲーム側の配列・タイマー・進行変数は参照しない。
function install(ui,kana,spellings,words) {
  const el=s=>document.querySelector(s);
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const visible=b=>b?.checkVisibility({opacityProperty:true,visibilityProperty:true}) && b.getBoundingClientRect().width>0;
  const letters=word=>[...word].map(c=>spellings[kana.indexOf(c)]).join("");
  const count=()=>+ui.text("#count");
  const levels=["","ノーマル","ハード","マスター"];
  const fingers=["左手の小指","左手の薬指","左手の中指","左手の人さし指",
    "右手の人さし指","右手の中指","右手の薬指","右手の小指"];
  function prompt(stage,i,mode,show=mode===1) {
    const group=stage===16?2:4, word=(stage===16?kana:words)[Math.floor(i/group)];
    const pos=Math.floor(i%group/2), pair=letters(word[pos]), k=pair[i%2];
    const label=stage+"島 "+i+"打後 ";
    check(count()===i && document.body.matches(".romaji") && !el("dialog[open]") &&
      el("#progress").getAttribute("aria-valuemax")===String(stage===16?24:48) && ui.text("#mode")===levels[mode],label+"進行と難度");
    if(stage===16 || i<4) check(!el("#romajiReward").checkVisibility(),label+"完成前の絵");
    const reading=[...el("#romajiReading").children];
    check(reading.length===word.length && reading.every((b,n)=>visible(b) && b.textContent===word[n] &&
      b.matches(".current")===(n===pos) && b.matches(".done")===(n<pos)),label+"読み "+word);
    const keys=[...document.querySelectorAll("#target .glyph")];
    check(keys.length===2 && keys.every((b,n)=>visible(b) && b.textContent===pair[n] &&
      b.matches(".current")===(n===i%2) && b.matches(".done")===(n<i%2) &&
      b.matches(".upcoming")===(n>i%2)),label+"綴り "+pair);
    const home=({e:"d",g:"f",h:"j",i:"k",m:"j",n:"j",o:"l",u:"j"})[k]||k;
    if(show) {
      if(k==="n") check(/j.*置くだけ/.test(ui.text("#message")),label+"戻り先は押さない");
      check(ui.text("#keyboard .active b")===k && ui.text("#finger")===fingers["asdfjkl;".indexOf(home)] &&
        (el("#keyboard .base b")?.textContent||"")===(home===k?"":home),label+"指と位置 "+k);
    } else {
      check(!el("#keyboard .active,#keyboard .base,#glass:not([hidden])") && !visible(el("#motion")) &&
        ui.text("#finger")===(mode===2?"ヒント待機中":"ヒントなし") &&
        !/[左右]|指|[a-z]/i.test(ui.text("#message").replace("左から","")),label+"ヒントの先出し");
    }
    return k;
  }
  function miss(stage,i,mode) {
    ui.press("z");
    check(el("#keyboard .mistyped")?.dataset.key==="Z","誤打位置");
    prompt(stage,i,mode,mode!==3);
  }
  function finish(stage,mode,mistakes,first,before) {
    const record=ui.detailText("#record");
    check(el("#finish.romajiResult:modal") && !el("#finish.cutin,#finish.twinComplete") &&
      !el("#finish").matches(".allComplete") && !/全\d+島クリア/.test(ui.text("#summary")) &&
      !ui.text("#summary").includes("英字26") && !el("#romajiReward").checkVisibility() &&
      !/体験|記録されません/.test(el("#finish").innerText),stage+"島 達成の区別");
    check(el("#resultMode").checkVisibility() && ui.text("#resultMode")===levels[mode]+"クリア" &&
      ui.text("#earned")==="★+"+Math.max(0,mode-(before.profiles[before.current].records[stage===16?"romaji-kana":"romaji-word"]||0)) &&
      ui.detailText("#resultBest").length>0 && el("#resultMore").checkVisibility(),stage+"島 難易度と星");
    if(mode===1) check(record.includes("ミス"+mistakes+"回"),"ミス数");
    if(mode===3) check(record.includes(Math.floor(100/(1+mistakes/(stage===16?24:48)))+"%"),"正確さ");
    const {profiles,current}=ui.data();
    const records=profiles[current].records;
    check(ui.text("#routes strong")===(records["romaji-word"]?"星結びの庭":"ことばの星都"),"次の行き先");
    ui.focus(first ? "#routes button" : records["romaji-"+(stage===16?"kana":"word")]===3 ? "#repeatIsland" : "#again");
    check(el("#romajiGallery").checkVisibility()===(stage===17),"結果と完成絵の分離");
  }
  function play(stage,mode,start=0,stop=stage===16?24:48,mistakes=0,first=false,growth=0) {
    const before=JSON.stringify(ui.data()), writes=saves;
    const openings=results;
    for(let i=start;i<stop;i++) {
      const k=prompt(stage,i,mode);
      ui.press(k);
      check(count()===i+1 && !el("#keyboard .mistyped"),stage+"島 正解 "+(i+1));
      check(el("#target.hit")?.dataset.strike===String(i%2),"押した文字 "+i);
      if(i===(stage===16?23:47)) {
        if(growth) ui.growth(growth);
        finish(stage,mode,mistakes,first,JSON.parse(before));
        const saved=JSON.stringify(ui.data());
        ui.press(k);
        check(saves===writes+1 && results===openings+1 &&
          saved===JSON.stringify(ui.data()) && count()===(stage===16?24:48),"終端の確定回数");
      } else {
        check(saves===writes && JSON.stringify(ui.data())===before,"途中の記録 "+i);
        prompt(stage,i+1,mode);
        if(stage===17 && i%4===3) {
          const word=words[(i-3)/4], img=el("#romajiReward img");
          check(visible(img) && img.getAttribute("src")==="assets/romaji-"+letters(word)+".svg" &&
            ui.text("#romajiReward").includes(word),"次語と同時に表示 "+word);
        }
      }
    }
  }
  async function gallery() {
    const images=[...document.querySelectorAll("#romajiGallery img")];
    check(images.length===12,"完成絵12枚");
    await Promise.all(images.map(img=>img.decode()));
    for(const word of words) {
      const img=images.find(b=>b.getAttribute("src")==="assets/romaji-"+letters(word)+".svg");
      const caption=img?.closest("figure")?.querySelector("figcaption");
      check(visible(img) && img.naturalWidth && visible(caption) && caption.textContent===word,"完成絵と語 "+word);
    }
  }
  window.lesson={prompt,miss,play,gallery};
  let saves=0, results=0;
  const set=Storage.prototype.setItem, open=el("#finish").showModal;
  Storage.prototype.setItem=function(key,value) {
    if(this===localStorage && key==="dopada.profiles.v4") saves++;
    return set.apply(this,arguments);
  };
  el("#finish").showModal=function() {
    results++;
    return open.apply(this,arguments);
  };
}

async function exercise({send,run,load,key,tap,delay,seeds}) {
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  const old=Object.fromEntries(previous.map(id=>[id,3]));
  const full={...old,"romaji-kana":3,"romaji-word":3};
  const profile=(i,records)=>({name:"Test"+i,world:2,style:"B",records});
  const saved=()=>run(ui=>ui.data().profiles.map(p=>p.records));
  async function setup(...profiles) {
    if(profiles.length) seeds.splice(0,seeds.length,...profiles);
    await load(!!profiles.length);
    await run(install,kana,spellings,words);
    assert.ok(await run(()=>!document.querySelector("#romajiTrial,#romajiMenu,#romajiResume") &&
      !document.querySelector("#world").innerText.includes("ローマ字体験")),"試作入口の撤去");
  }
  async function start(stage,mode,offset=0) {
    await run((ui,s)=>{
      const b=document.querySelector(s);
      if(!b) throw Error("未開放 "+s);
      if(b.ariaPressed!=="true") ui.click(s);
      ui.click("#start");
    },selector(stage));
    const [name,keys]=stage===16?["星を描く島","ひらがなかkaねneぎgi"]:["ことばの星都","ひらがな2文字ねこnekoはなhana"];
    assert.deepEqual(await run(ui=>[ui.text("#name"),ui.text("#mission").split("/")[0]]),[name,name],"地図と難易度の島名");
    assert.equal(await run(ui=>ui.text("#desc")),keys,"練習内容とローマ字のキー例");
    assert.equal(await run(()=>document.querySelector("#continue").checkVisibility()),!!offset,"中断の有無 "+stage);
    await tap(offset?"#continue":"#modes button:nth-child("+mode+")");
    await run((ui,s,m,i)=>lesson.prompt(s,i,m),stage,mode,offset);
  }

  await size(1194,834);
  await setup();
  assert.ok(await run(ui=>!ui.data() && document.querySelectorAll("#islands button").length===1 &&
    !document.querySelector('[data-stage^="romaji-"]')),"新規の視界");
  await tap("#brand");
  await tap("#shareGame");
  assert.equal(await run(()=>document.querySelector("#shareDialog:modal img").getAttribute("src")),"assets/dopada-qr.png");
  await key("Escape");

  // 旧版の最大記録をそのまま読む。橋の再挑戦なしで進める。
  await setup({...profile(0,old),world:0});
  await run(ui=>{
    ui.map(45,"romaji-kana");
    if(document.querySelector('[data-stage="romaji-word"]')) throw Error("ことばの先取り");
  });
  await start(16,1);
  await run(()=>{
    lesson.play(16,1,0,23);
    lesson.miss(16,23,1);
    lesson.play(16,1,23,24,1,true,46);
  });
  assert.deepEqual(await saved(),[{...old,"romaji-kana":1}]);
  await delay(450);
  await tap("#return");
  await run(ui=>ui.map(46,"romaji-kana"));
  await start(17,1);
  await run(ui=>{
    for(const flags of [{repeat:true},{isComposing:true},{ctrlKey:true},{metaKey:true},{altKey:true}])
      document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"n",code:"KeyN",bubbles:true,...flags}));
    lesson.prompt(17,0,1);
    if(document.querySelector(".mistyped")) throw Error("除外キー");
    lesson.play(17,1,0,48,0,true);
  });
  await delay(450);
  await run(()=>lesson.gallery());
  await tap("#again");
  await tap("#modes button:first-child");
  await run(()=>lesson.play(17,1));
  await delay(450);
  await key("Escape");
  const both={...old,"romaji-kana":1,"romaji-word":1};
  assert.deepEqual(await saved(),[both]);
  await run(ui=>ui.map(47,"romaji-word"));
  console.log("新規と旧★45・全72打・12語と絵・初達成と再挑戦・終端の保存 OK");

  // 同じ島で異なる位置を中断し、別の島・指ガイド体験・別プレイヤーを挟む。
  await size(834,1194);
  await setup(profile(0,both),profile(1,both));
  await start(17,3);
  await run(()=>{
    lesson.play(17,3,0,3);
    lesson.miss(17,3,3);
  });
  await tap("#help");
  await run(ui=>ui.press("o"));
  await key("Escape");
  await delay(60);
  await run(()=>lesson.prompt(17,3,3));
  await key("Escape");
  await start(16,1);
  await run(()=>lesson.play(16,1,0,1));
  await tap("#back");
  await tap("#lab"); await tap("[data-battle=training]"); await tap("#bossModes button");
  await run(ui=>{
    if(document.body.matches(".romaji") || document.querySelector("#timing").hidden ||
      document.querySelector("#romajiReading").checkVisibility()) throw Error("指ガイド体験への持ち越し");
    ui.press(ui.text("#target .current"));
    ui.click("#back"); ui.click("#bossLeave");
    ui.player(1);
  });
  await start(17,1);
  await run(ui=>{lesson.play(17,1,0,5); ui.click("#back"); ui.player(0);});
  assert.deepEqual(await saved(),[both,both]);
  await start(17,3,3);
  await run(()=>lesson.play(17,3,3,48,1,false,48));
  await delay(400);
  await run(()=>lesson.gallery());
  await key("Escape");
  await start(16,1,1);
  await key("Escape");
  await run(ui=>ui.player(1));
  await start(17,1,5);
  await key("Escape");
  await setup();
  assert.deepEqual(await saved(),[{...both,"romaji-word":3},both]);
  await start(17,1);
  await key("Escape");
  console.log("nekの誤打訂正・ヘルプ・プレイヤーと島別の中断・体験・再起動 OK");

  // 2枚目だけ読込を保留。「はな」に前の猫が残らず、絵が届く前にも次の k を打てる。
  await setup(profile(0,both));
  await run(()=>{
    const proto=HTMLImageElement.prototype, src=Object.getOwnPropertyDescriptor(proto,"src");
    let pending;
    Object.defineProperty(proto,"src",{...src,set(value){
      if(value.endsWith("romaji-hana.svg")) pending=()=>src.set.call(this,value);
      else src.set.call(this,value);
    }});
    window.releaseArt=()=>{
      Object.defineProperty(proto,"src",src);
      if(!pending) throw Error("花の読込保留が未成立");
      pending();
    };
  });
  await start(17,1);
  await run(async ui=>{
    lesson.play(17,1,0,4);
    const img=()=>document.querySelector("#romajiReward img");
    await img().decode();
    for(const k of "hana") ui.press(k);
    if(!ui.text("#romajiReward").includes("はな") || img().currentSrc.includes("neko"))
      throw Error("次の語に前の絵が残った");
    ui.press("k");
    lesson.prompt(17,9,1);
    if(!document.querySelector("#romajiReward").hidden) throw Error("次の打鍵に完成絵が残った");
    releaseArt();
    await img().decode();
    if(!img().currentSrc.endsWith("romaji-hana.svg")) throw Error("遅延した絵の復帰");
  });
  await key("Escape");
  console.log("完成絵の遅延中の連続入力と前の絵の消去 OK");

  await size(500,844);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await setup(profile(0,both));
  await start(16,2);
  await tap("#help");
  const help=await run(()=>document.querySelector("#guide[open] #romajiHelp:not([hidden])").innerText);
  assert.match(help,/英字を左から順に.*指は元のキーに置くだけ/);
  assert.match(help,/変換や確定.*スペースや Enter .*必要はありません/);
  await delay(2150);
  await key("Escape");
  await delay(80);
  await run(()=>lesson.prompt(16,0,2));
  await delay(2050);
  await run(ui=>{
    ui.press(lesson.prompt(16,0,2,true));
    lesson.prompt(16,1,2);
    lesson.miss(16,1,2);
    ui.press("a");
    lesson.play(16,2,2,24,0,false,48);
    if(!ui.detailText("#record").includes("22/24")) throw Error("2秒と誤打後の採点");
  });
  await delay(450);
  await key("Escape");
  await start(17,2);
  const shift={key:"Shift",code:"ShiftLeft",location:1};
  await send("Input.dispatchKeyEvent",{type:"rawKeyDown",...shift,modifiers:8});
  await send("Input.dispatchKeyEvent",{type:"rawKeyDown",key:"N",code:"KeyN",modifiers:8});
  await send("Input.dispatchKeyEvent",{type:"keyUp",key:"N",code:"KeyN",modifiers:8});
  await send("Input.dispatchKeyEvent",{type:"keyUp",...shift});
  await run(ui=>{
    lesson.play(17,2,1);
    if(!ui.detailText("#record").includes("48/48")) throw Error("ヒント前の正解数");
  });
  await delay(400);
  await run(()=>lesson.gallery());
  await key("Escape");
  assert.deepEqual(await saved(),[{...old,"romaji-kana":2,"romaji-word":2}]);
  console.log("狭幅・視差低減・2秒と誤打後のヒント・Shift・難度別加算 OK");

  // 実際の待ち時間に左右されず、ヘルプ中だけを除いて平均秒数を検証。
  await size(1194,834);
  await run(()=>{
    let now=performance.now();
    performance.now=()=>now;
    window.tick=ms=>{now+=ms;};
  });
  await start(16,3);
  await run(ui=>{tick(1200);lesson.play(16,3,0,1);ui.click("#help");tick(7200);});
  await key("Escape");
  await delay(80);
  await run(ui=>{
    tick(2400);
    lesson.play(16,3,1,24,0,false,50);
    if(!ui.detailText("#record").includes("平均1打0.15秒")) throw Error("中断を除く計時 "+ui.detailText("#record"));
  });
  await delay(450);
  await key("Escape");
  await start(17,3);
  await run(()=>lesson.play(17,3,0,48,0,false));
  await delay(450);
  await key("Escape");
  await run(ui=>{
    ui.map(51,"romaji-word");
    ui.click("#worlds");
    if(ui.text('#atlas [data-region="2"] span')!=="★21/30") throw Error("星の航路の最高記録");
    ui.click("#closeAtlas");
    ui.play("#start","romaji-word",1);
    if(ui.detailText("#resultStars")!=="51（+0）" || !ui.detailText("#resultBest").includes("マスター") ||
      document.querySelector("#finish.allComplete")) throw Error("低得点再挑戦");
    ui.click("#return");
  });
  await setup();
  await run(ui=>{
    ui.map(51,"romaji-word");
    ui.click('[data-stage="romaji-trio"]');
    ui.map(51,"romaji-trio");
  });
  assert.deepEqual(await saved(),[full]);
  console.log("ヘルプを除く計時・旧17島の★51・自己ベスト維持と再読込 OK");

  // 難度を選んだだけでは上限の星を得られない。初回の保存値まで検査。
  await setup(profile(0,old));
  for(const [stage,mode,misses,detail,earned] of [[16,2,10,"14/24","★"],[17,3,6,"88%","★★"]]) {
    await start(stage,mode);
    await run((ui,n,detail,earned)=>{
      for(let i=0;i<+document.querySelector("#progress").ariaValueMax;i++) {
        if(i<n) ui.press("z");
        ui.press(ui.text("#target .current"));
      }
      ui.growth(n===10?46:48);
      if(!ui.detailText("#record").includes(detail) || ui.text("#resultMode")!==["","ノーマルクリア","ハードクリア"][earned.length])
        throw Error("基準未達の成績 "+ui.detailText("#record")+" "+ui.text("#earned"));
    },misses,detail,earned);
    await delay(450);
    await key("Escape");
  }
  assert.deepEqual(await saved(),[{...old,"romaji-kana":1,"romaji-word":2}]);
  console.log("ハード・マスターの基準未達と保存 OK");

  // ことばの初回クリアと同時に★24を越える。解放の後も次の島へ進める。
  const prior=Object.fromEntries([...previous,"romaji-kana"].map((id,i)=>[id,i<6?2:1]));
  await setup({...profile(0,prior),growth:{v:1,floor:{}}});
  await run(ui=>{ui.map(22,"romaji-word"); ui.play("#start","romaji-word",3);});
  await delay(400);
  await run(ui=>ui.cutin());
  await key("Enter");
  await delay(400);
  await run(async ui=>{
    ui.result("#routes button");
    if(document.querySelector("#finish.allComplete") || /全\d+島クリア/.test(ui.text("#summary")) ||
       ui.text("#routes strong")!=="星結びの庭") throw Error("解放後の次の島");
    await lesson.gallery();
  });
  await key("Escape");
  await run(ui=>ui.map(25,"romaji-word"));
  assert.deepEqual(await saved(),[{...prior,"romaji-word":3}]);
  console.log("★24の飛び越し解放と18島目への導線 OK");

  // 旧版の飛び地を再挑戦しても、途中に穴がある間は橋にもローマ字にも進めない。
  const gap={...old};
  delete gap["extra-twin-bridge"];
  delete gap["extra-lower-all"];
  await setup(profile(0,gap));
  await run(ui=>{
    const last='[data-stage="extra-lower-pair"]';
    if(!document.querySelector(last+".replayOnly")) throw Error("飛び地の再挑戦");
    ui.play("#start","extra-lower-pair",3);
    if(ui.text("#routes") || document.querySelector("#finish.twinComplete,#finish.allComplete"))
      throw Error("飛び地からの先取り");
    ui.click("#return");
    ui.map(39,"extra-lower-pair");
    if(document.querySelector('[data-stage="extra-twin-bridge"],[data-stage^="romaji-"]'))
      throw Error("飛び地の先の表示");
  });
  assert.deepEqual(await saved(),[gap]);
  console.log("旧版の飛び地の再挑戦と解放制限 OK");
}
checkInChrome(exercise);
