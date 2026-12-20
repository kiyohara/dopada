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
checkInChrome(async ({read,run,send,load,seeds,delay})=>{
  const records=await read('Object.fromEntries(worlds.flatMap((w,n)=>w.stages.map((s,i)=>[id(i,n),3])))');
  seeds.splice(0,seeds.length,{name:"Test",world:2,records});
  const sizes=[[1194,834,false,false],[834,1194,true,false],[390,844,true,true],
    [844,390,true,false],[320,568,true,true],[568,320,true,true]];
  if(flat) sizes.push([1024,768,false,false],[768,1024,true,false],[700,680,true,true],[640,640,true,false]);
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
    async function check(label) {
      await run((ui,label)=>{
        const fail=msg=>{throw Error(innerWidth+" "+label+" "+msg)};
        const selectors=["#romajiReading","#target","#finger","#recallHint","#message","#keyboard",
          "#kiiboPlay","#drive","#combo","#romajiReward","#location","#progress"];
        if(document.body.classList.contains("bossBattle")) {
          selectors.splice(selectors.indexOf("#location"),1,"#bossHud");
        }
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
      },label);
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
    for(const n of [6,18]) {
      await run((ui,n)=>{
        for(let i=round.count;i<n;i++) ui.press(ui.nextKey());
        if(round.count!==n) throw Error("連打");
      },n);
      await check("連打"+n);
    }
    if(width===1194 || width===834) await shot("drive");
    await run(ui=>{
      ui.click("#back");
      ui.click("#wordGate");
      ui.click("#bossModes button");
      document.body.classList.add("reading");
      if(ui.text("#target .current")!=="?" || document.querySelector(".key.active")) throw Error("想起前のヒント");
    });
    await check("ボス");
    await run(ui=>{
      ui.click("#recallHint");
      if(ui.text("#target .current")!==ui.nextKey()) throw Error("ヒント");
    });
    await check("ヒント");
  }
},!flat);
