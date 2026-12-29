// READING_SHOTS に任意の保存先ディレクトリを指定して node tests/reading-layout.cjs
// READING_FLAT=1 で WebGL なし、正方形と中間寸法も確認する。
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {checkInChrome}=require("./results.cjs");

const flat=process.env.READING_FLAT==="1";
const shots=process.env.READING_SHOTS && fs.mkdtempSync(path.join(process.env.READING_SHOTS,"dopada-reading-"));
if(shots) console.log(shots);
checkInChrome(async ({read,run,send,load,seeds,delay,key})=>{
  const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
  seeds.splice(0,seeds.length,{name:"Test",world:2,records});
  const sizes=[[1194,834,false,false],[834,1194,true,false],[390,844,true,true],
    [844,390,true,false],[320,568,true,true],[568,320,true,true]];
  if(flat) sizes.push([1024,768,false,false],[768,1024,true,false],[700,680,true,true],[640,640,true,false],
    [480,640,true,true],[540,720,true,false],[600,800,true,false],[500,500,true,true]);
  for(const [width,height,light,reduce] of sizes) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await load(true);
    await run(async (ui,light)=>{
      if(!document.querySelector('link[href$="reading.css"]')) await new Promise((resolve,reject)=>{
        const link=document.createElement("link");
        link.rel="stylesheet";link.href="css/reading.css";
        link.onload=resolve;link.onerror=()=>reject(Error("reading.css"));document.head.append(link);
      });
      const quality=document.querySelector("#quality");
      quality.value=light?"0":"1";
      quality.dispatchEvent(new Event("change"));
      const b=document.querySelector('#islands [data-stage="romaji-trio"]');
      if(b.getAttribute("aria-pressed")!=="true") b.click();
      ui.click("#start");
      ui.click("#modes button");
      if (!document.body.matches(".reading")) throw Error("単語の初期表示");
      document.body.classList.remove("reading");
    },light);
    async function shot(name) {
      if(!shots) return;
      const {data}=await send("Page.captureScreenshot",{format:"png",clip:{x:0,y:0,width,height,scale:1}});
      fs.writeFileSync(path.join(shots,width+"-"+name+".png"),Buffer.from(data,"base64"));
    }
    // 1文字ずつの既存表示と、長文の2文節表示を同じ練習中に比較する。
    async function layout() {
      return run(()=>{
        function box(s) {
          const e=document.querySelector(s),r=e.getBoundingClientRect();
          return [r.x,r.y,r.width,r.height,parseFloat(getComputedStyle(e).fontSize)].map(Math.round);
        }
        return {kana:box("#romajiReading"),pair:box("#target"),keyboard:box("#keyboard")};
      });
    }
    async function check(label,{until,menu=false}={}) {
      await run((ui,label,until,menu)=>{
        const fail=msg=>{throw Error(innerWidth+" "+label+" "+msg)};
        const visible=s=>document.querySelector(s).checkVisibility({opacityProperty:true,visibilityProperty:true});
        // 600msの完成表示が残る同一タスク内でメニューを呼び、両方の実寸を比べる。
        if(until) {
          for(let i=round.count;i<until;i++) ui.press(ui.nextKey());
          if(round.count!==until) fail("連打");
          if(menu) ui.press("Tab");
          if(!visible("#romajiReward")) fail("完成絵なし");
        }
        if(menu && (!document.body.matches(".menuOpen") ||
          !["#back","#mode","#sound","#help"].every(visible))) fail("メニューなし");
        const selectors=["#romajiReading","#target","#finger","#recallHint","#message","#keyboard",
          "#kiiboPlay","#drive","#combo","#romajiReward","#location","#progress","#remaining"];
        if(document.body.classList.contains("bossBattle")) {
          selectors.splice(selectors.indexOf("#location"),1);
        }
        if(document.body.matches(".menuOpen")) {
          selectors.push("#back","#mode","#sound","#help");
          if(document.querySelector("header").getBoundingClientRect().top>innerHeight*.18) fail("メニュー位置");
        }
        for(const el of document.querySelectorAll("#target .glyph"))
          if(Math.abs(el.offsetWidth-el.offsetHeight)>1 || el.offsetWidth<24) fail("正方形キー");
        const seen=[];
        for(const s of selectors) {
          const e=document.querySelector(s);
          if(!e.checkVisibility()) {
            if(["#romajiReading","#target","#message","#keyboard","#drive","#combo"].includes(s)) fail(s+" 非表示");
            continue;
          }
          const r=e.getBoundingClientRect();
          if(r.x<-.5 || r.y<-.5 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5) fail(s+" 画面外");
          for(const [prev,b] of seen) {
            if(Math.min(b.right,r.right)>Math.max(b.x,r.x)+1 &&
              Math.min(b.bottom,r.bottom)>Math.max(b.y,r.y)+1) fail(s+" と "+prev+" が重複");
          }
          seen.push([s,r]);
        }
        const panel=document.querySelector("#romajiReading").getBoundingClientRect();
        for(const e of document.querySelectorAll("#romajiReading span")) {
          const r=e.getBoundingClientRect();
          if(r.x<panel.x || r.right>panel.right || r.y<panel.y || r.bottom>panel.bottom) fail("文節のはみ出し");
        }
        const active=document.querySelector(".key.active");
        if(!active && ui.text("#target .current")!=="?") fail("正解キーなし");
        if(active && (active!==keys.get(ui.text("#target .current").toUpperCase()) ||
          active.offsetWidth<12 || parseFloat(getComputedStyle(active.querySelector("b")).fontSize)<10)) fail("キー判別");
      },label,until,menu);
    }
    async function phrase(words,index=3) {
      await run((ui,words,index)=>{
        const reading=document.querySelector("#romajiReading");
        // 文章の描画スクリプトがある場合は本来の文節処理を使用する。
        if(typeof phrases!=="undefined") {
          const text=words.join(" ");
          const mock=Object.fromEntries(Array.from(text,c=>[c,"KO"]));
          phrases.draw(reading,phrases.compile([text],mock),index*2);
          return;
        }
        reading.dataset.phrase="";
        let offset=0;
        reading.replaceChildren(...words.map(word=>{
          const unit=document.createElement("b");
          unit.className="phraseUnit";
          for(const c of word) {
            const letter=document.createElement("span");
            letter.textContent=c;
            if(offset===index) unit.classList.add("active");
            letter.className=offset<index?"done":offset===index?"current":"";
            offset++;
            unit.append(letter);
          }
          return unit;
        }));
      },words,index);
    }
    await delay(250);
    const old=await layout();
    await shot("old");
    await read('document.body.classList.add("reading")');
    await delay(150);
    const short=await layout();
    await shot("short");
    await check("単語");
    await key("Tab");
    await run(ui=>ui.focus("#back"));
    await check("上部メニュー",{menu:true});
    await shot("menu");
    await key("Escape");
    assert.deepEqual(await layout(),short);
    assert.ok(short.kana[4]>old.kana[4] && short.pair[4]>old.pair[4] && short.keyboard[2]<old.keyboard[2],
      width+" かな・英字の拡大と鍵盤の縮小");
    await run(()=>{window.shortText=[...document.querySelector("#romajiReading").childNodes]});
    await phrase(["こねこも","なかま"],0);
    await check("2文節");
    if(shots && await read('typeof phrases!=="undefined"')) {
      await read('document.body.classList.remove("reading")');
      await shot("sentence-old");
      await read('document.body.classList.add("reading")');
      await shot("sentence");
    }
    await phrase(["そらをこえて","ほしのうみへ"]);
    const now=await layout();
    await shot("phrase");
    await check("短文");
    const sentence=["そらをこえてほしのうみへ","ひかりをおってたびにでる"];
    await phrase(sentence);
    await shot("long");
    await check("長文");
    const long=await layout();
    const positions=()=>run(()=>Array.from(document.querySelectorAll("#romajiReading span"),letter=>{
      const {x,y}=letter.getBoundingClientRect();
      return [x,y];
    }));
    const before=await positions();
    assert.equal(before.length,24);
    assert.ok(before[12][1]>before[11][1]);
    await phrase(sentence,23);
    await check("文末");
    assert.deepEqual(await positions(),before);
    for(const v of [now,long,await layout()]) {
      assert.deepEqual(v.pair,short.pair);
      assert.deepEqual(v.keyboard,short.keyboard);
    }
    console.log(width+"x"+height,"かなpx",old.kana[4],short.kana[4],now.kana[4],long.kana[4],
      "英字px",old.pair[4],short.pair[4],"鍵盤幅px",old.keyboard[2],short.keyboard[2]);
    await run(()=>{
      const e=document.querySelector("#romajiReading");
      if(typeof phrases!=="undefined") phrases.reset(e);
      else delete e.dataset.phrase;
      e.replaceChildren(...window.shortText);
      document.body.classList.remove("reading");
    });
    assert.deepEqual(await layout(),old);
    await run(ui=>{
      document.body.classList.add("reading");
      ui.press("x");
      if(document.querySelector(".key.mistyped")!==keys.get("X") || round.count!==0) throw Error("誤打");
    });
    if(width===390) await shot("miss");
    await check("連打6",{until:6});
    await check("完成と上部メニュー",{until:18,menu:true});
    if(width===1194 || width===834) await shot("drive");
    await key("Escape");
    await run(ui=>{
      ui.click("#back");
      ui.click("#wordGate");
      const option=document.querySelector("#layoutStory input");
      if(!option.checkVisibility() || !option.checked) throw Error("単語戦の文章切替");
      ui.click("#layoutStory input");
      if(option.checked) throw Error("単語戦の切替解除");
      ui.click("#layoutStory input");
      ui.click("#bossModes button");
      if(!document.body.matches(".reading")) throw Error("日本語ボスの初期表示");
      if(ui.text("#target .current")!=="?" || document.querySelector(".key.active")) throw Error("想起前のヒント");
    });
    await check("ボス");
    await key("Tab");
    await check("ボス上部メニュー",{menu:true});
    await key("Escape");
    await run(ui=>{
      ui.click("#recallHint");
      if(ui.text("#target .current")!==ui.nextKey()) throw Error("ヒント");
    });
    await check("ヒント");

    // 実際の島選択から、3打の途中で誤打・中断・取消・再開して位置を比べる。
    await load(true);
    await run(ui=>{
      for(const stage of ["romaji-kana","romaji-word","romaji-trio","romaji-recall","romaji-zenith","story-spray"]) {
        ui.click('[data-stage="'+stage+'"]');
        ui.click("#start");
        if(document.querySelector("#layoutOption input").checked!==(stage!=="romaji-kana")) throw Error("初期設定 "+stage);
        if(stage!=="story-spray") ui.click("#difficulty .close");
      }
      ui.click("#modes button");
    });
    const sample=()=>run(ui=>{
      const letters=Array.from(document.querySelectorAll("#target .glyph"));
      if(ui.text("#target")!=="kyo" || letters.length!==3 || !document.body.matches(".reading"))
        throw Error("3打の先読み");
      const edges=letters.map(n=>[n.offsetLeft,n.offsetWidth]);
      if(edges.some(([x,w],i)=>w<18 || (i && x<edges[i-1][0]+edges[i-1][1]))) throw Error("3枠の幅");
      const i=letters.findIndex(n=>n.matches(".current"));
      if(i<0 || letters.some((n,j)=>!n.matches(j<i?".done":j===i?".current":".upcoming")) ||
        document.querySelector(".key.active")?.dataset.key!=="KYO"[i]) throw Error("3打の強調と指");
      return [i,edges];
    });
    await key("Tab");
    await check("3打のメニュー",{menu:true});
    await key("Escape");
    await check("3打");
    await shot("kyo");
    const [index,edges]=await sample();
    assert.equal(index,0);
    await run(ui=>{ui.press("k");ui.press("x")});
    assert.deepEqual(await sample(),[1,edges]);
    await run(ui=>{
      ui.click("#back");ui.click("#start");document.querySelector("#modes button:last-child").focus();
      ui.click("#modes button:last-child");ui.focus("#keepAttempt");
    });
    await key("Enter");
    await run(ui=>{ui.focus("#modes button:last-child");ui.click("#continue")});
    assert.deepEqual(await sample(),[1,edges]);
    await run(ui=>ui.press("y"));
    assert.deepEqual(await sample(),[2,edges]);
    await run(ui=>{
      ui.press("o");
      if(ui.text("#target")!=="da" || document.querySelector("#target").dataset.strike!=="2" ||
        !document.querySelector("#target .strikeSlot")) throw Error("3打から2打");
      ui.click("#back");ui.click("#start");ui.click("#modes button");
      ui.click("#replaceAttempt");
      if(ui.text("#count")!=="0" || ui.text("#target")!=="kyo") throw Error("上書き");
      ui.click("#help");ui.click("#guideNav button:last-child");ui.click("#layoutHelp input");
      if(document.body.matches(".reading") || document.querySelector("#layoutHelp input").checked)
        throw Error("文章から通常表示へ");
      ui.click("#layoutHelp input");
    });
    await key("Escape");
    // 実際の「みっつ」を第29島の通常表示と第30島の想起で試す。
    await run((ui,recall)=>{
      ui.click("#back");
      ui.click(recall ? '[data-stage="story-bells"]' : '[data-stage="story-chart"]');
      ui.click("#start");ui.click("#modes button");
      for(let n=0;n<round.sequence.length && round.spell.view().kana!=="っ";n++)
        ui.press(round.spell.view().next.toLowerCase());
      if(!document.querySelector("#romajiReading .linked") || ui.text("#target")!==(recall?"???":"ttu"))
        throw Error("みっつの先読み");
    },width!==1194);
    const group=await layout();
    let firstThree;
    for (const [i,key] of ["","t","t","s"].entries()) {
      const slots=await run((ui,key,i)=>{
        if(key) ui.press(key);
        const {count,mistakes}=round;
        const target=document.querySelector("#target");
        if(round.recall && (target.querySelector(".current:not(.masked),.upcoming:not(.masked)") ||
          document.querySelector(".key.active"))) throw Error("促音のヒント漏れ");
        ui.press("x");
        const keys=i<3 ? "ttu" : "ttsu";
        const guided=round.recall ? keys.slice(0,i+1)+"?".repeat(keys.length-i-1) : keys;
        if(round.count!==count || round.mistakes!==mistakes+1 ||
          target.textContent!==guided ||
          target.querySelectorAll(".done").length!==i || !target.children[i].matches(".current"))
          throw Error("促音の誤打と訂正 "+i);
        if(i===3 && (getComputedStyle(target.children[2]).animationName==="none" ||
          getComputedStyle(target.children[3]).animationName!=="none" ||
          getComputedStyle(target.children[3],"::after").opacity!=="1")) throw Error("押下と次のキー");
        // 押下中の変形を除き、4枠目が現れる前後の各キーの配置を比べる。
        return Array.from(target.querySelectorAll(".glyph"),el=>[el.offsetLeft,el.offsetTop,el.offsetWidth]);
      },key,i);
      if(i===0) firstThree=slots;
      assert.deepEqual(slots.slice(0,3),firstThree);
      if(i===3) assert.ok(slots[3][0]>=slots[2][0]+slots[2][2]);
      await check("促音"+i);
      assert.deepEqual(await layout(),group);
    }
    await shot("ttsu");
    await run(ui=>{
      ui.press("u");
      const target=document.querySelector("#target");
      if(target.textContent!==(round.recall?"??":"no") || target.dataset.strike!=="3" ||
        !target.children[3]?.matches(".strikeSlot")) throw Error("4打から2打");
    });
    assert.deepEqual(await layout(),group);
  }
},!flat);
