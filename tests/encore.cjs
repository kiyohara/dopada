// node tests/encore.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,send,load,seeds,run,key})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  for (const stage of [1,6,16,19,27,28,31,33,35,39,45,0]) {
    const clean=stage===0,n=stage || 1;
    await send("Emulation.setEmulatedMedia",{features:[
      {name:"prefers-reduced-motion",value:n===6?"no-preference":"reduce"}
    ]});
    const [width,height]=n===6?[1194,669]:[[1194,834],[834,1194],[390,844],[320,568],[568,320]][n%5];
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    const records=Object.fromEntries(ids.slice(0,n-1).map(k=>[k,3]));
    seeds.splice(0,seeds.length,{name:"Test",records,course:2,lastIsland:ids[n-1]});
    await load(true);
    assert.equal(await read("id()"),ids[n-1]);
    await run((ui,n,clean)=>{
      const check=(ok,s)=>{if(!ok) throw Error(n+" "+s);};
      const press=(key,repeat=false)=>{
        const code=key===" "?"Space":/[0-9]/.test(key)?"Digit"+key:/^[a-z]$/i.test(key)?"Key"+key.toUpperCase():"";
        document.body.dispatchEvent(new KeyboardEvent("keydown",
          {key,code,shiftKey:/^[A-Z!?]$/.test(key),repeat,bubbles:true,cancelable:true}));
      };
      ui.click("#start");
      ui.click("#modes button:nth-child("+(n===19?3:1)+")");
      const r=round;
      const missAt=n===27?r.readings.join("").replaceAll(" ","").match(/.[ゃゅょ]?/gu).indexOf("っ"):-1;
      const pos=missAt<0?0:r.reviewSteps.slice(0,missAt).join("").length;
      while(!r.finished) {
        const i=r.count, k=r.spell?.view().next ?? r.sequence[i];
        if (!clean && (i===pos || n===1 && i===1)) press("z");
        press(r.twin?k:k.toLowerCase());
        check(r.count>i,"出題 "+i);
      }
      if(!cutin.hidden) ui.click("#unlockCutin");
      check($("#encoreStart").hidden===clean,"入口");
      const shown=(node,label)=>{
        const b=node.getBoundingClientRect();
        check(node.checkVisibility() && node.innerText.replace(/\s+/g,"")===label,label);
        check(b.left>=-1 && b.top>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1 &&
          node.scrollWidth<=node.clientWidth+1 && node.scrollHeight<=node.clientHeight+1,
          label+" の表示範囲 "+innerWidth+"×"+innerHeight);
      };
      check($("#repeatIsland .levelName")?.dataset.rank===String(n===19?3:1),"再挑戦の紋章");
      shown($("#repeatIsland"),(n===19?"マスター":"ノーマル")+"に再挑戦");
      if(clean) return;
      shown($("#encoreStart"),"ミスを復習");
      for (const button of $$("#resultPanel .options button")) {
        const b=button.getBoundingClientRect();
        check(b.width>=44 && b.height>=44 && button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
          button.id+" の操作範囲 "+innerWidth+"×"+innerHeight);
      }
      check($("#encoreStart").getAttribute("aria-haspopup")==="dialog","復習の入口");
      const review=$("#encore");
      const state=()=>JSON.stringify([localStorage,r.count,r.mistakes,starCount(),$("#resultScore").innerText]);
      const saved=state();
      const first=document.activeElement;
      check(first!==$("#encoreStart"),"初期フォーカス");
      $("#return").focus();
      press("ArrowRight");
      ui.focus("#encoreStart");
      ui.click("#encoreStart");
      shown($("#encoreTitle"),"キーボと復習");
      shown($("#encore button"),"成績に戻る");
      const note=$("#encoreNote");
      check(note.checkVisibility() && /約15打.*成績はそのまま/.test(note.innerText) &&
        review.getAttribute("aria-labelledby")==="encoreTitle" &&
        [review,$("#encoreStart")].every(node=>node.getAttribute("aria-describedby")===note.id),"復習の説明");
      check(review.scrollHeight<=review.clientHeight+1,"復習の縦幅 "+innerHeight);
      const count=()=>$(".echoCount").textContent;
      // 表情や翼が動くSVGの外側で、ダイアログの高さの変化も含めて測る。
      const crew=$(".echoCrew > span"), line=$(".echoCrew strong");
      const start=crew.getBoundingClientRect(), motions=new Set();
      const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
      const singleLine=node=>node.scrollWidth<=node.clientWidth+1 &&
        node.getBoundingClientRect().height<parseFloat(getComputedStyle(node).fontSize)*1.8;
      let applied=false, longExample=false;
      function inspect() {
        const box=crew.getBoundingClientRect(), text=line.getBoundingClientRect();
        const dx=box.x-start.x, dy=box.y-start.y;
        check(dx===0 && dy===0,"キーボのずれ "+dx+" / "+dy);
        check(box.width>0 && box.right<=text.left && line.innerText && singleLine(line) &&
          singleLine(note) && singleLine($(".echoHelp")) && review.scrollWidth<=review.clientWidth+1 &&
          review.scrollHeight<=review.clientHeight+1,"キーボとセリフの表示範囲");
        const motion=crew.firstElementChild.dataset.motion;
        motions.add(motion);
        if(count().startsWith("応用")) applied=true;
        if(motion==="cheer") {
          const hop=crew.getAnimations({subtree:true}).some(a=>a.animationName==="kbo-hop");
          check(hop!==reduced,"応援と動き低減");
        }
      }
      const type=(key,repeat)=>{press(key,repeat);if(review.open) inspect();};
      inspect();
      const before=count();
      const row=r.spell?$(".echoKeys"):$(".echoText");
      const masked=()=>{
        const wait=row.querySelector(".echoWait");
        const complete=review.matches(".complete");
        check(!review.querySelector("[data-glyph]") && !row.hasAttribute("data-length") &&
          (complete ? !row.childNodes.length : !$(".echoHelp").textContent && wait?.innerText.replace(/\s/g,"")==="？ローマ字で入力") &&
          row.getBoundingClientRect().height>0,"想起マスターでの非開示");
      };
      if(n===19) masked();
      else check(row.querySelector(".glyph.current"),"今回のキー");
      const sounds=[];
      const originalSound=window.dopadaSound;
      window.dopadaSound=(type,data)=>{if(type==="encore") sounds.push(data);originalSound(type,data);};
      type("z"); type("Escape",true);
      check($("#encore").open && count()===before,"誤打と長押し");
      check(review.querySelectorAll(".current.miss").length===1 && !review.querySelector(".hit"),"誤打の反応");
      if(n===19) masked();
      type("Escape");
      check(!review.querySelector(".hit,.miss,.echoStrike,.echoWait"),"閉じたときの反応解除");
      check(!$("#encore").open && first===document.activeElement && saved===state(),"復帰");
      ui.click("#encoreStart");
      inspect();
      const target=()=>$(".echoText .current")?.textContent;
      check($("#encore").scrollWidth<=$("#encore").clientWidth+1,"横幅");
      if(n===6) check($(".echoText").textContent==="rf","往復");
      if(n===45) check(target()==="␣","空白");
      if(n===35) {
        type("f"); check(count()===before,"大小");
      }
      if(n===19) {
        type(" ");masked();check(!$(".echoHelp").textContent,"マスター");
      }
      const forms=new Map();
      if(r.spell) r.readings.join("").replaceAll(" ","").match(/.[ゃゅょ]?/gu)
        .forEach((k,i)=>forms.set(k,r.reviewSteps[i].toLowerCase()));
      forms.set("し","shi");forms.set("つ","tsu");forms.set("ち","chi");
      for (let i=0;i<30 && target();i++) {
        const k=target();
        const input=r.spell ? forms.get(k) : k==="␣"?" ":k;
        for (const [offset,ch] of [...input].entries()) {
          const current=row.querySelector(".current");
          const slot=[...row.children].indexOf(current);
          // 促音の次の子音は同じキー列。かなや組が替わる打鍵では旧位置が消える。
          const stays=current && (r.spell ? offset<input.length-1 || k==="っ" : !!current.nextElementSibling);
          type(ch);
          const hit=review.querySelector(".hit");
          check(!review.querySelector(".echoStrike,.miss,.current.hit,.upcoming.hit"),"残光・次のキーへの反応");
          if(stays) {
            check(hit && hit===row.children[slot] && hit.matches(".glyph.done") &&
              review.querySelectorAll(".hit").length===1,"押下位置");
            check(hit.textContent===(ch===" "?"␣":ch),"押した文字だけに反応");
            check(hit.getAnimations().some(a=>a.animationName==="keyPress")!==reduced,"押下と視差低減");
          } else check(!hit,"切替・非開示・完了では反応を残さない");
          if(n===19) masked();
          if (n===33 && row.children.length===5) {
            longExample=true;
            const caps=[...row.children].map(c=>c.getBoundingClientRect());
            const frame=row.getBoundingClientRect();
            check(caps[0].left>=frame.left && caps[4].right<=frame.right,"5打の応用");
          }
        }
      }
      check($(".echoText").textContent==="クリア！" && saved===state(),"完走 "+$(".echoText").textContent);
      if(n===6) check(applied && ["hello","miss","idle","cheer","win"].every(m=>motions.has(m)),"復習の全段階");
      if(n===33) check(longExample,"数字の5打例に未到達");
      check(review.matches(".complete") && !review.querySelector(".hit,.miss,.echoStrike"),"最終打の反応解除");
      check(!sounds.length,"消音中の打鍵");
      window.dopadaSound=originalSound;
      type("Enter");
      check(!$("#encore").open && first===document.activeElement && saved===state(),"成績維持");
      ui.click("#encoreStart");
      ui.click("#encore button");
      check(!review.open && saved===state(),"成績に戻る");
      const snapshot=JSON.stringify(ui.data());
      ui.click("#repeatIsland");
      check(!$("dialog[open]") && round.count===0 && round.hint===r.hint && !round.review &&
        JSON.stringify(ui.data())===snapshot,"復習後は直前のレベルで島全体を即開始");
    },n,clean);
  }
  await run(ui=>{
    // 「っしょ」の別綴り。ミス位置が2打目でも促音から出題する。
    const r={spell:true,readings:["きっしょ"],reviewSteps:["KI","S","SYO"],count:3};
    encore.miss(r);
    if (r.review[0].target.text!=="っしょ") throw Error("拗音と促音");
    const {text,steps}=r.review[0].target;
    for (const k of ["SSHO","SSYO"]) {
      if (!spelling.restore([text],steps,k)) throw Error("別綴り");
    }
    for(const mode of ["boss","trial","playback","endless"]) {
      const outside={[mode]:true};
      encore.miss(outside);
      if(outside.review) throw Error("対象外 "+mode);
    }
  });
  // 通常の最終打で曲を終えた後、実際の発音と装備を照合する。
  await load(true);
  await run(async ui=>{
    const check=(ok,s)=>{if(!ok) throw Error("復習 "+s);};
    ui.click("#sound");
    ui.click("#start");
    ui.click("#modes button");
    ui.press("z");
    for(let i=0;i<24 && !round.finished;i++) ui.press(ui.nextKey());
    check(round.finished,"通常の完走");
    if(!cutin.hidden) ui.click("#unlockCutin");
    ui.click("#encoreStart");
    const send=(key,options={})=>document.body.dispatchEvent(new KeyboardEvent("keydown",
      {key,bubbles:true,cancelable:true,...options}));
    const panel=$("#encore"), calls=[], voices=[];
    const sound=window.dopadaSound, proto=AudioBufferSourceNode.prototype, {start,stop}=proto;
    const saved=JSON.stringify(localStorage);
    window.dopadaSound=(type,data)=>{calls.push({type,data});sound(type,data);};
    const curves=new WeakMap(),setCurve=AudioParam.prototype.setValueCurveAtTime;
    AudioParam.prototype.setValueCurveAtTime=function(values){
      curves.set(this,values);
      return setCurve.apply(this,arguments);
    };
    proto.start=function(...args){voices.push(this);return start.apply(this,args);};
    // 自然な音の終了や光剣のフェードの時刻指定と、試聴切替時の即時停止を区別。
    let cuts=0;
    proto.stop=function(...args){if(!args.length && voices.includes(this)) cuts++;return stop.apply(this,args);};
    try {
      for(const k of ["Shift","ArrowUp","Tab","Backspace","Control","CapsLock"]) send(k);
      for(const opt of [{altKey:true},{ctrlKey:true},{metaKey:true},{repeat:true},{isComposing:true}]) send("f",opt);
      Object.defineProperty(document,"hidden",{configurable:true,value:true});
      send("f");
      delete document.hidden;
      check(!calls.length && !voices.length,"操作・修飾・長押し・非表示で発音");
      function strike(key,miss) {
        const i=calls.length, tone=dopa.tone();
        send(key);
        check(calls.length===i+1 && calls[i].type==="encore" && calls[i].data.tone===tone &&
          calls[i].data.miss===miss && !("combo" in calls[i].data),"正誤・単発 "+tone);
        const node=voices[i];
        check(voices.length===i+1 && node.buffer===dopadaTideSound.clip(node.context,tone+(miss?"Soft":"")) &&
          (tone==="blade" ? curves.get(node.playbackRate)?.at(-1)===1 : node.playbackRate.value===1),
          "基準音 "+tone);
      }
      for(const tone of window.dopadaTones) {
        profiles[current].dopa.tone=tone;
        strike("z",true);
        strike($(".echoText .current").textContent,false);
        check(cuts===0,"直前の音を試聴のように停止 "+tone);
      }
      for(let i=0;i<20 && !panel.matches(".complete");i++) strike($(".echoText .current").textContent,false);
      check(panel.matches(".complete"),"終了");
      const end=voices.length;
      send("f");send("Enter");
      check(!panel.open && voices.length===end && JSON.stringify(localStorage)===saved,"終了後・復帰・保存");
      // かなの別綴り、促音と拗音、任意の n。規定打数と実打数は区別する。
      const practice=(text,steps,recall,hint="always")=>{
        const card={text,steps};
        Object.assign(round,{spell:true,review:[{target:card,example:card}],recall,hint});
        ui.click("#encoreStart");
      };
      const row=$(".echoKeys");
      const quiet=label=>check(!panel.querySelector(".hit,.miss,.echoStrike"),label);
      // 同じ音が連続しても、次の音や同じお題の先頭に前の反応を移さない。
      practice("かか",["KA","KA"],false);
      strike("k",false);
      check(row.querySelector(".done.hit")?.textContent==="k","同じ音の1打目");
      strike("a",false);
      quiet("同じ文字列の次の音");
      strike("k",false);
      check(row.querySelector(".done.hit")?.textContent==="k","同じ音の再押下");
      Object.defineProperty(document,"hidden",{configurable:true,value:true});
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
      quiet("画面の非表示と復帰");
      strike("a",false);
      quiet("次のお題");
      send("Escape");
      practice("っしょ",["S","SYO"],false);
      check(row.textContent==="ssyo","促音の初期案内");
      for (const ch of "ssh") strike(ch,false);
      check(row.textContent==="ssho" && row.querySelector(".done.hit")?.textContent==="h" &&
        row.querySelector(".current")?.textContent==="o","別綴りへ切替");
      strike("o",false);
      quiet("かな切替");
      send("Escape");
      // 1～4打のどの位置でも、文字・属性・読み上げ内容を変えない。
      let hiddenMarkup;
      const waiting=label=>{
        const group=row.querySelector(".echoWait"), cap=row.querySelector(".glyph.masked");
        check(group?.checkVisibility() && cap?.getAttribute("aria-hidden")==="true" &&
          row.textContent==="？ローマ字で入力" && row.querySelectorAll(".glyph").length===1 &&
          !row.hasAttribute("data-length") && !row.querySelector("[data-glyph],[tabindex],[role],button,.current,.done,.hit,.miss") &&
          !panel.querySelector(".echoStrike"),label);
        hiddenMarkup ??=row.outerHTML;
        check(hiddenMarkup===row.outerHTML,"入力待ちに綴り・位置の差 "+label);
        const a=row.getBoundingClientRect(), b=group.getBoundingClientRect();
        check(Math.abs(a.x+a.width/2-b.x-b.width/2)<1 && Math.abs(a.y+a.height/2-b.y-b.height/2)<1 &&
          b.width<=a.width && b.height<=a.height && getComputedStyle(group).pointerEvents==="none","中央の非操作表示");
      };
      practice("んか",["NN","KA"],true);
      waiting("想起の初期非開示");
      const before=voices.length;
      send(" ");
      check(row.textContent==="n" && voices.length===before,"手動ヒントは無音");
      strike("n",false);
      waiting("次のかなは非開示");
      quiet("想起の綴りが消えた後");
      const progress=$(".echoCount").textContent;
      strike("n",false);
      check($(".echoCount").textContent===progress,"任意の n");
      quiet("任意の n は次の音の打鍵ではない");
      strike("x",true);
      check(row.querySelector(".current.miss")?.textContent==="k","誤打ヒント");
      strike("k",false);
      waiting("訂正後の非開示");
      quiet("訂正と再非開示");
      strike("a",false);
      send("Escape");
      practice("っしょ",["S","SYO"],true,"delay");
      waiting("ハードの4打");
      send(" ");
      check(row.textContent==="ssyo","ハードの手動ヒント");
      strike("s",false);
      waiting("促音の次打");
      strike("x",true);
      check(row.querySelector(".current.miss")?.textContent==="s","ハードの誤打ヒント");
      strike("s",false);
      waiting("ハードの訂正");
      send("Escape");
      practice("しょ",["SYO"],true,"none");
      const silent=calls.length;
      waiting("マスターの3打");
      send(" ");
      await new Promise(resolve=>setTimeout(resolve,2100));
      waiting("マスターはスペース・2秒後も非開示");
      check(calls.length===silent,"待機は無音");
      send("Escape");
      practice("し",["SI"],true);
      const top=$(".echoCrew > span").getBoundingClientRect().top;
      const emitted=calls.length;
      waiting("自動ヒントの待機");
      await new Promise(resolve=>setTimeout(resolve,1500));
      waiting("2秒前は非開示");
      await new Promise(resolve=>setTimeout(resolve,650));
      check(row.textContent==="si" && calls.length===emitted &&
        $(".echoCrew > span").getBoundingClientRect().top===top,"2秒ヒントは無音・位置固定");
      send("Escape");
    } finally {
      delete document.hidden;
      window.dopadaSound=sound;
      proto.start=start;proto.stop=stop;
      AudioParam.prototype.setValueCurveAtTime=setCurve;
    }
  });
  await key("Escape");
  console.log("キーボと復習　通常・往復・かな・想起・数字・大小・記号・実空白・記録保護・打鍵位置・全装備音 OK");
});
