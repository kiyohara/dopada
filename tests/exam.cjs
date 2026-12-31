"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,load,send,tap,delay,key})=>{
  const saved='localStorage.getItem(saveKey)';
  const click=s=>read('document.querySelector('+JSON.stringify(s)+').click()');
  const feed=(text)=>read(`for(const key of ${JSON.stringify(text)}) {
    const code=/[0-9]/.test(key)?"Digit"+key:"Key"+key;
    $("#exam").dispatchEvent(new KeyboardEvent("keydown",{key,code,shiftKey:/[A-Z!?()+"]/.test(key),bubbles:true,cancelable:true}));
  }`);
  const play=async()=>{
    const n=await read('$("#exam progress").max');
    assert.ok(n>=50 && n<=80);
    const ok=await read(`(()=>{
      for(let i=0;i<100;i++){
        const b=$("#examKeys .active, #examKeys .miss");
        if(!b) return true;
        const cells=$$("#examKeys .glyph"), pos=cells.indexOf(b);
        if(pos<0 || b.ariaCurrent!=="step" || !cells.every((c,j)=>
          c.dataset.glyph===c.textContent && c.classList.contains(j<pos?"done":j===pos?"current":"upcoming"))) return false;
        const key=b.textContent==="␣"?" ":b.textContent;
        if(/^[0-9]$/.test(key)){
          const count=$("#exam progress").value;
          for(const code of ["Numpad"+key,"NumpadAdd"])
            $("#exam").dispatchEvent(new KeyboardEvent("keydown",{key:code==="NumpadAdd"?"+":key,code,bubbles:true}));
          if($("#exam progress").value!==count || $("#examKeys .miss")) return false;
        }
        $("#exam").dispatchEvent(new KeyboardEvent("keydown",{key,shiftKey:/[A-Z!?()+"]/.test(key),code:key===" "?"Space":/[0-9]/.test(key)?"Digit"+key:"Key"+key.toUpperCase(),bubbles:true}));
      }
      return false;
    })()`);
    assert.ok(ok,await read('$("#exam").innerText'));
    return read('$("#examTitle").textContent');
  };
  const list=async()=>{await click("#worlds");await click("#examGate");};
  const begin=async i=>{
    await click('[data-exam="'+i+'"]');
    assert.ok(await read('!$("#examRegion") && $("#exam").getAttribute("aria-labelledby")==="examTitle"'));
  };
  const preview=async(i,gain)=>{
    assert.deepEqual(await read('$$("[data-exam]").map(b=>Number(b.dataset.exam))'),[i]);
    const text=await read('$("#exam").textContent');
    assert.equal(await read('$(".examRoute .starSymbol")?.parentElement.textContent'),"＋"+gain);
    const range=["1〜5","6〜10","11〜20","21〜25","26〜30","31〜34","35〜40","41〜46"][i];
    const name=await read("worlds["+i+"].name");
    const stages=await read(`worlds[${i}].stages.map(s=>[s.id,!!records[s.id]])`);
    const all=stages.length===gain;
    for(const expected of ["飛び級チャレンジ",name,"第"+range+"島","合格で"+(all?"全":"残り")+gain+"島をクリア","90%","2秒","各島の自己最高レベル","ドパ"])
      assert.ok(text.includes(expected),expected+" / "+text);
    if(i>=6) assert.ok(text.includes("「"+(i===6?'.,!?-/':'()"+=@:␣')+"」を各1回以上、一発正解"));
    if(i===7) assert.ok(text.includes("全島クリア！"));
    const first=Number(range.split("〜")[0]);
    const cards=await read(`$$(".examRoute li").map(b=>[
      b.querySelector(".isleArt").dataset.isle,b.querySelector("b").textContent,
      b.classList.contains("cleared"),b.querySelector("small")?.textContent??""
    ])`);
    assert.deepEqual(cards,stages.map(([id,done],j)=>[id,"第"+(first+j)+"島",done,all?"":done?"クリア済":"対象"]));
    const {nodes}=await send("Accessibility.getFullAXTree");
    const title=nodes.find(n=>n.role.value==="dialog").name.value;
    for(const label of ["飛び級チャレンジ","WORLD 0"+(i+1),name,"第"+range+"島"]) assert.ok(title.includes(label),title);
    assert.deepEqual(nodes.filter(n=>n.role.value==="listitem").map(n=>n.name.value),
      stages.map(([,done],j)=>"第"+(first+j)+"島、"+(done?"クリア済":"対象")));
    assert.ok(!text.includes("試験一覧"));
  };
  await load();
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[320,568],[568,320]]){
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await delay(100);
    assert.ok(await read(`["#start","#examHere","#worlds"].every(s=>{
      const b=$(s),r=b.getBoundingClientRect();
      return r.left>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
        b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })`),width+"入口");
    await tap("#examHere");
    await preview(0,5);
    assert.ok(await read('$("#exam").scrollWidth<=$("#exam").clientWidth+1'),width+"案内");
    await click("#examBack");
  }
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,deviceScaleFactor:1,mobile:true});
  await delay(100);
  await key("f");
  await key("Escape");
  assert.equal(await read('attempts().get("0-0").count'),1);
  const initial=await read(saved);
  await tap("#examHere");
  await key("Enter");
  await feed("FJX");
  assert.ok(await read('!!$("#exam small.retry")'));
  await key("Escape");
  assert.ok(await read('!$("#exam small.retry") && !$("#examKeys")'));
  assert.equal(await read(saved),initial);
  await preview(0,5);
  await begin(0);
  await feed("XXXXXXXXXX");
  assert.ok(await read('$("#examCount").textContent.endsWith("ミス 10") && $("#exam small.retry") && $("#examKeys .miss").textContent==="f"'));
  await feed("FJFJDKDXK");
  assert.ok(await read('$("#examKeys").textContent==="slsla;a;" && !$("#exam small.retry")'));
  assert.equal(await play(),"もう一歩");
  assert.equal(await read(saved),initial);
  await click("#examRetry");
  await delay(350);
  assert.ok(await read('!$("#exam small.retry") && $("#examKeys .active").textContent==="f" && $("#examCount").textContent.endsWith("ミス 0")'));
  await key("Escape");
  await click("#examBack");
  await tap("#worlds");
  await tap("#examGate");
  await key("Escape");
  assert.ok(await read('atlas.open && document.activeElement===$("#examGate")'));
  await tap("#examGate");
  for(let i=0;i<8;i++){
    await preview(i,[5,5,10,5,5,4,6,6][i]);
    await begin(i);
    if(i===3) await feed("AOIUMIKONEKOMONAKAMAFUNEHASHIMAHE");
    if(i===4) await feed("AIBOUGAPIKAPIKASHINGOUGA");
    assert.equal(await play(),"合格！");
    assert.match(await read('$("#exam").innerText'),/ミス 0/);
    assert.equal(await read('starCount()'),[5,10,20,25,30,34,40,46][i]);
    assert.equal(await read('bossReady("eclipse1")'),false);
    assert.equal(await read('bossReady("words")'),i>=2);
    assert.equal(await read('bossReady("story")'),i>=4);
    assert.equal(await read('bossReady("signal")'),i===7);
    if(i===6) assert.ok(await read('!$("#finale[open]")'));
    if(i===7){
      assert.equal(await read('$("#finale[open]")?.dataset.kind'),"clear");
      await delay(430);
      await click("#finale [data-action=skip]");
      await delay(430);
      await click("#finale [data-action=close]");
      assert.ok(await read('!$("#finale[open]") && $("#exam").open'));
    }
    assert.ok(await read('!$("#examRetry") && !$("#examMenu")'));
    if(i===7){
      assert.ok(await read('!$("#examNext") && !$("#examChain") && $("#exam").textContent.includes("全46島")'));
      break;
    }
    assert.ok(await read('$("#examNext").textContent==="次の世界へ" && $("#examChain").textContent==="次の飛び級に挑戦"'));
    await delay(410);
    if(i===1 || i===2){
      await key("Enter");
      await tap("#lab");
      assert.ok(await read('$("#arenaPractice").ariaSelected==="true" && !!$("[data-battle=training]")'));
      await tap("#arenaBoss");
      assert.deepEqual(await read('$$("[data-battle]").map(b=>b.dataset.battle+(b.disabled?"?":""))'),
        i===1 ? ["keys?"] : ["keys","words"]);
      await key("Escape");
      await list();
    } else if(i===0){
      await key("Enter");
      assert.deepEqual(await read('[world,selected,id(),$("#examHere").hidden]'),[1,0,"1-0",false]);
      await read('choose(0,0)');
      assert.equal(await read('$("#examHere").hidden'),true);
      await list();
    } else {
      await key("ArrowRight");
      await key("Enter");
    }
  }
  assert.equal(await read('attempts().get("0-0").count'),1);
  assert.equal(await read("profiles[current].dopa?.balance||0"),0);
  const before=await read(saved);
  assert.equal(await read('passExam(5)'),null);
  assert.equal(await read(saved),before);
  await click("#examMap");
  assert.ok(await read('$("#examGate").hidden && $("#examHere").hidden'));
  await load();
  assert.equal(await read('starCount()'),46);
  assert.ok(await read('!$("#finale[open]") && $("#examGate").hidden'));
  await read("choose(0,0)");
  assert.ok(await read('$("#examHere").hidden'));
  await list();
  assert.ok(await read('atlas.open && !$("#exam").open'));
  // 最初の打鍵から計時。許容誤打数と平均2秒の境界をそれぞれ独立に越える。
  for (const [extraMs,extraMiss] of [[1,0],[0,1],[0,0]]){
    await read('localStorage.removeItem(saveKey)');
    await load();
    await click("#examHere");await begin(0);
    const snapshot=await read(saved);
    const n=await read('$("#exam progress").max');
    await read('window.tick=1000;performance.now=()=>tick;true');
    await feed("X".repeat(Math.floor(n/9)+extraMiss));
    await read("tick+="+(2000*n+extraMs));
    const ok=!extraMs && !extraMiss;
    assert.equal(await play(),ok?"合格！":"もう一歩");
    if(!ok) assert.equal(await read(saved),snapshot);
    else assert.equal(await read("starCount()"),5);
  }
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",
    records:{"0-0":2,"0-1":2,"0-2":2,"0-3":2}}]}))`);
  await load();
  await list();await preview(0,1);await begin(0);
  assert.equal(await play(),"合格！");
  assert.match(await read('$("#examChange").textContent'),/合計 9.*未クリアの島で1を獲得/);
  await click("#examBack");
  assert.ok(await read('atlas.open && !$("#exam").open && records["0-0"]===2'));
  await click("#examGate");await preview(1,5);
  await begin(1);await feed("RFUJ");
  await read('Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden');
  await preview(1,5);
  assert.equal(await read("starCount()"),9);
  // 旧版で後ろの島だけクリア済み。地図の選択と飛び級の対象は別。
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",
    lastIsland:"extra-lower-pair",records:{"extra-lower-pair":3}}]}))`);
  await load();
  assert.ok(await read('id()==="extra-lower-pair" && $("#examHere").hidden'));
  await list();await preview(0,5);
  for(const i of [0,1]){
    await begin(i);
    assert.equal(await play(),"合格！");
    await click("#examChain");
  }
  await preview(2,9);
  await begin(2);
  assert.equal(await play(),"合格！");
  assert.ok(await read('records["extra-lower-pair"]===3 && starCount()===22'));
  await click("#examNext");
  assert.equal(await read("id()"),"voyage-vowels");
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",
    records:Object.fromEntries(worlds.slice(0,6).flatMap(w=>w.stages.map(s=>[s.id,3]))),
    dopa:{balance:80,owned:[]}}]}))`);
  await load();
  await click("#worlds");await click("#examGate");await begin(6);
  assert.equal(await play(),"合格！");
  assert.match(await read('$("#examChange").textContent'),/合計 108.*銀河のクジラ Lv\.4.*鍵盤の波紋 Lv\.8/);
  assert.ok(await read('profiles[current].dopa.balance===80 && worlds.slice(0,6).every(w=>w.stages.every(s=>records[s.id]===3))'));
  // 全達成者の地図と別のプレイヤーで対象が混ざらない。
  await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[
    {name:"A",course:2,records:Object.fromEntries(worlds.flatMap(w=>w.stages.map(s=>[s.id,3])))},
    {name:"B",records:{"0-0":1}}]}))`);
  await load();
  assert.ok(await read('starCount()===138 && $("#examGate").hidden && $("#examHere").hidden'));
  await read('switchPlayer(1)');
  await tap("#worlds");
  assert.ok(await read('$("#examGate").checkVisibility()'));
  await tap("#examGate");
  await preview(0,4);
  await begin(0);
  assert.equal(await play(),"合格！");
  await click("#examChain");await preview(1,5);
  await click("#examBack");
  assert.ok(await read('atlas.open && !$("#exam").open && starCount()===5 && starCount(profiles[0].records)===138'));
  const seed=()=>read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",records:{"0-0":3}},{name:"B",records:{"0-1":2}}]}))`);
  for(const mode of ["ok","fail","conflict"]){
    await seed();
    await load();
    await click("#worlds");await click("#examGate");await begin(0);
    if(mode==="fail") await read('Storage.prototype.setItem=()=>{throw Error("full")};true');
    if(mode==="conflict") await read('localStorage.setItem(saveKey,"{}")');
    const old=await read(saved);
    const result=await play();
    assert.equal(await read("starCount()"),mode==="ok"?7:3);
    if(mode!=="ok"){
      assert.match(result,/保存できません/);
      assert.ok(await read('!$("#examNext") && !$("#examChain")'));
      assert.equal(await read('!!$("#examRetry")'),mode!=="conflict");
      assert.equal(await read(saved),old);
    }else assert.equal(await read('JSON.parse('+saved+').profiles[1].records["0-1"]'),2);
    if(mode==="fail") await load();
  }
  // 第3世界は10枚。途中の飛び地、残り1島、記号の長い条件も画面内で対応を読める。
  for(const [w,first,done,gain] of [[2,11,[11,12,14],7],[3,21,[21,23],3],[7,41,[41,42,43,44,45],1]]) {
    await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",course:2,
      records:Object.fromEntries(worlds.flatMap(w=>w.stages).flatMap((s,j)=>
        j+1<${first} || ${JSON.stringify(done)}.includes(j+1) ? [[s.id,2]] : []))}]}))`);
    await load();
    await list();
    await preview(w,gain);
    for(const [width,height] of [[1194,834],[834,1194],[320,568],[568,320],[430,320],[320,480]]) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      if(w===2 && (width===430 || height===480)){
        await click("#examBack");
        await key("Escape");
        await tap("#worlds");
        await tap("#examGate");
        assert.ok(await read('$("#exam").open && !$("#exam").scrollTop && document.activeElement===$("[data-exam]")'));
      }
      assert.ok(await read(`(()=>{
        const d=$("#exam");
        return d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1 &&
          $$(".examRoute li").every(b=>{
            const art=b.querySelector(".isleArt");
            return art.offsetWidth>0 && getComputedStyle(art).backgroundImage!=="none" &&
              ["b","small"].every(tag=>{
                const t=b.querySelector(tag);
                return t.getBoundingClientRect().height<=parseFloat(getComputedStyle(t).lineHeight)+1 &&
                  t.getBoundingClientRect().width<=b.clientWidth+1;
              });
          });
      })()`),[w,width,height].join("/"));
    }
  }
  // 各世界の長い列とかなの別綴り。ミスしても同じキーの位置で訂正する。
  for(const [w,prefix,face,pos] of [
    [0,"FJF","fjfjdkdk",3],[1,"RFUJTFYJEDIKWSOLQAP;YJTFUJRFIKEDOLWSP;QAQWE","qweryuiopt",3],
    [2,"VFMJBFNJCDXSZAZXCVBNMFJDKKISOVMNEMONA","gfhjghhg",0],
    [3,"AOIUMIKONEKOMONAKAMAF","fu",1],
    [4,"AIBOUGAPIKAPIKASHINNGOUGAHIKATTAKY","kyo",2],
    [5,"56477465129038210987","0987654321",4],
    [6,"FFJJfF","fFjJ",2],[7,'Q1(2)"A"2+3=5@team12:30Go',"Go␣1",2],
  ]) {
    await read(`localStorage.setItem(saveKey,JSON.stringify({current:0,profiles:[{name:"A",course:2,
      records:Object.fromEntries(worlds.slice(0,${w}).flatMap(r=>r.stages.map(s=>[s.id,1])))}]}))`);
    await load();await list();await begin(w);
    await feed(prefix);
    assert.deepEqual(await read('[$("#examKeys").textContent,$$("#examKeys .done").length,$("#examCount").textContent.endsWith("ミス 0")]'),[face,pos,true],String(w));
    for(const [width,height] of [[1194,834],[834,1194],[320,480],[430,320]]){
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      assert.ok(await read(`(()=>{
        const row=$("#examKeys").getBoundingClientRect(), d=$("#exam");
        return d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1 &&
          $$("#examKeys .glyph").every(c=>{
            const r=c.getBoundingClientRect();
            return r.left>=row.left && r.right<=row.right && r.width>=21 && r.width===r.height &&
              getComputedStyle(c,"::before").backgroundImage!=="none" &&
              (getComputedStyle(c,"::after").content==="none")===c.classList.contains("upcoming");
          });
      })()`),[w,width,height].join("/"));
    }
    if(w===7) await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    const location='[...Object.values($("#examKeys .current").getBoundingClientRect().toJSON()),$("#exam progress").value,$("#exam small").getBoundingClientRect().top]';
    const before=await read(location);
    await feed("x");
    assert.deepEqual(await read(location),before);
    assert.ok(await read('getComputedStyle($("#examKeys .current.miss")).outlineStyle==="dashed" && $("#exam small").textContent.includes("打ち直")'));
    if(w===0 || w===3 || w===7){
      await delay(500);
      assert.deepEqual(await read(location),before);
      assert.equal(await read('$("#examKeys .current.active[aria-current=step]").textContent'),face[pos]);
      assert.ok(await read('!$("#examKeys .miss") && $("#exam small.retry").textContent==="同じ位置で打ち直す"'));
    }
    if(face[pos]==="␣") await key(" ");
    else await feed(face[pos]);
    assert.ok(await read('!$("#examKeys .miss") && !$("#exam small.retry") && !$("#exam small").textContent.includes("打ち直") && $("#examCount").textContent.endsWith("ミス 1")'));
  }
  console.log("飛び級の入口・全8世界の範囲と対象・読み上げ名・入力列と訂正・別綴り・中断・不合格・再挑戦・飛び地・保存失敗と競合 OK");
});
