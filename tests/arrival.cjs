// node tests/arrival.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");

async function install() {
  if(!window.dopadaArrival) {
    // 単体検査のときだけ、既存の通知と同じタイミングに接続する。
    for(const [tag,key,src] of [["link","href","css/arrival.css"],["script","src","js/arrival.js"]]) {
      await new Promise((resolve,reject)=>{
        const el=document.createElement(tag);
        if(tag==="link") el.rel="stylesheet";
        el[key]=src;
        el.onload=resolve; el.onerror=reject;
        document.head.append(el);
      });
    }
    const light=window.dopadaLight;
    window.dopadaLight=(type,data)=>{ window.dopadaArrival(type,data); light?.(type,data); };
  }
  for(const name of ["whale-crown","manta-azure"]) {
    const img=new Image();
    img.src="assets/"+name+".svg";
    await img.decode();
    if(img.naturalWidth<900 || !img.naturalHeight) throw Error("解放絵 "+name);
  }
}

function models() {
  const T=THREE, whale=buildWhale(T), swim=createWhaleMotion(whale), manta=buildManta(T);
  const check=(ok,msg)=>{ if(!ok) throw Error(msg); };
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(2*Math.atan(5/12)*180/Math.PI,1.5,.1,100);
  camera.position.z=12;
  const r=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true});
  r.setSize(360,240);
  r.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f)+gl.getProgramInfoLog(p));};
  scene.add(whale.root,manta.root,new T.HemisphereLight(0xd7faff,0x9e6dff,2));
  const gl=r.getContext(),pixels=new Uint8Array(360*240*4);
  const stats=[];
  function draw(model,time,still=false,light=false) {
    whale.root.visible=model===whale;
    manta.root.visible=model===manta;
    if(model===whale) swim.swim("card",time,1.5,.5,still);
    else manta.glide("card",time,1.5,.5,still,light);
    r.render(scene,camera);
    gl.readPixels(0,0,360,240,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let hash=0,visible=0;
    for(let i=0;i<pixels.length;i++) {
      hash=Math.imul(hash^pixels[i],16777619);
      if(i%4===3 && pixels[i]>10) visible++;
    }
    check(visible>600 && gl.getError()===gl.NO_ERROR,"実描画");
    return hash;
  }
  for(const [model,normal,other] of [[whale,1,2],[manta,2,1]]) {
    const before=draw(model,1);
    model.root.setForm(other);
    const changed=draw(model,1);
    check(changed!==before && changed!==draw(model,2),"異なる形態・遊泳");
    check(draw(model,1,true)===draw(model,5,true),"静止の再現性");
    const full=r.info.render.calls;
    model.setForm(other,true);
    draw(model,1,true,true);
    const lite=r.info.render.calls;
    stats.push([full,lite,r.info.render.triangles]);
    if(model===whale) {
      check(lite<full && full<=6 && !model.root.getObjectByName("whale-stardust"),"星の尾の軽量化");
      const wings=model.root.children.filter(m=>m.name==="whale-crystal");
      const angle=wings[0].rotation.z;
      swim.bank(1,.25,.5,false);
      check(wings.length===2 && wings[0].rotation.z!==angle && wings[0].rotation.z===-wings[1].rotation.z,"胸びれの関節");
    } else check(!manta.ring.visible && lite===1,"蒼穹の輪郭");
    const cached=model.root.children.slice();
    for(let i=0;i<5;i++) {
      model.setForm(normal);
      check(draw(model,1)===before,"従来の姿への復帰");
      model.setForm(other,true);
      check(cached.every(mesh=>mesh.parent===model.root),"再利用");
    }
    model.setForm(other);
    check(draw(model,1)===changed,"時間・形態の再現性");
  }
  r.dispose();
  return stats;
}

function inspect(ui,reduced) {
  const el=s=>document.querySelector(s);
  const cue=window.dopadaArrival;
  const check=(ok,msg)=>{ if(!ok) throw Error(innerWidth+"×"+innerHeight+" "+msg); };
  const before=ui.text("#count"),focus=document.activeElement;
  cue("start");
  const trigger=(arrival,stars,up=true,arrivalRank)=>cue("hit",{arrival,stars,count:7,up,arrivalRank});
  trigger("whale",14);trigger("manta",25);trigger("dragon",7);trigger("crown",23);trigger("whale",40,false);
  check(!el("#arrivalName"),"未解放または昇格なし");
  const colors=new Set();
  const bounds=selector=>el(selector).getBoundingClientRect();
  const target=bounds("#target");
  check(target.width>0 && target.height>0,"お題");
  const separate=(a,b)=>a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top;
  for(const [id,stars,title,rank] of [
    ["dragon",8,"天空の飛龍"],["crown",28,"天冠の飛龍"],
    ["crown",60,"日輪の飛龍"],["whale",75,"極光のクジラ"],["manta",85,"天球のマンタ"],
    ["crown",100,"星核の飛龍"],["whale",105,"銀河のクジラ"],["manta",110,"双極のマンタ"],
    ["whale",39,"天空のクジラ"],["whale",42,"星海のクジラ"],
    ["manta",26,"蒼穹のマンタ"],["manta",50,"星環のマンタ"],["whale",52,"天空のクジラ",1]
  ]) {
    trigger(id,stars,true,rank);
    const name=el("#arrivalName");
    const sides=[...name.children];
    check(sides.length===2 && sides.every(node=>node.textContent===title &&
      getComputedStyle(node).writingMode==="vertical-rl"),title+" 両側に正式名");
    check(name.getAttribute("aria-hidden")==="true" && getComputedStyle(name).pointerEvents==="none" &&
      name.nextElementSibling===el("#run") && getComputedStyle(name).zIndex==="auto","入力面の背後");
    colors.add(getComputedStyle(name).getPropertyValue("--halo"));
    trigger(id,stars,true,rank);
    check(name===el("#arrivalName") && document.querySelectorAll("#arrivalName").length===1,"二重再生");
    const runs=name.getAnimations({subtree:true});
    check(reduced ? !runs.length : runs.length===2 && runs.every(a=>a.animationName==="arrivalRise" &&
      a.effect.getTiming().duration===runs[0].effect.getTiming().duration),"低減・同時走行");
    let last;
    for(const phase of reduced ? [.5] : [0,.14,.28,.5,.72,.86,1]) {
      for(const a of runs) {a.pause();a.currentTime=phase*a.effect.getTiming().duration;}
      const [left,right]=sides.map(node=>node.getBoundingClientRect());
      check(left.left>=0 && right.right<=innerWidth+.1 && left.right<target.left && right.left>target.right,
        title+" お題の外側");
      check(Math.abs(left.top-right.top)<.1 && Math.abs(left.bottom-right.bottom)<.1,"同時");
      if(last) check(left.top<last.top,"下から上へ");
      last=left;
      if(phase===0) check(left.top>innerHeight,"下端外から");
      if(phase===1) check(left.bottom<0,"上端外まで");
      if(phase===.5) {
        check(left.top>0 && left.bottom<innerHeight,"全文表示");
        for(const selector of ["#target","#keyboard","#message","#romajiReading","#finger"]) {
          const b=bounds(selector);
          check(separate(left,b) && separate(right,b),title+" 中間点の重複 "+selector);
        }
      }
    }
  }
  check(colors.size===6 && !colors.has(""),"姿ごとの光色");
  check(document.activeElement===focus && before===ui.text("#count"),"進行への干渉");
  for(const type of ["pause","resume","finish","stop"]) {
    cue("start");
    trigger("manta",32);
    cue(type);
    check(!el("#arrivalName"),"残留 "+type);
  }
  const lite=document.body.classList.contains("lightFX");
  document.body.classList.add("lightFX");
  trigger("whale",40);
  const simple=el("#arrivalName.simple");
  check(getComputedStyle(simple.firstChild,"::before").content==="none" &&
    simple.getAnimations({subtree:true}).length===(reduced ? 0 : 2),"軽量");
  document.body.classList.toggle("lightFX",lite);
  cue("stop");
}

checkInChrome(async({run,send,load,seeds,delay})=>{
  const row="RTYUEIWOQP";
  const trainingReplay={v:1,stars:32,mode:"always",questions:(row+[...row].reverse().join("")).repeat(5),
    events:Array.from({length:100},(_,i)=>[i<99 ? 5*i : 60000,0])};
  seeds.splice(0,seeds.length,{name:"Test",world:0,growth:{v:1,floor:{}},records:records(20),trainingReplay});
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(520,390);
  await load(true);
  await run(install);
  console.log("WebGL 形態・関節・再現性 OK（標準/軽量の描画回数と軽量三角形数）",await run(models));
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await run(ui=>{
    window.titles=[];
    const arrive=window.dopadaArrival;
    window.dopadaArrival=(type,data)=>{
      arrive(type,data);
      if(type==="hit" && data.arrival) {
        const names=Array.from(document.querySelectorAll("#arrivalName span"),s=>s.textContent);
        window.titles.push([data.stars,...names]);
      }
    };
    ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossMenu .watchReplay");
  });
  for(let i=0;i<120 && await run(ui=>Number(ui.text("#count"))<99);i++) await delay(50);
  assert.deepEqual(await run(()=>window.titles),
    ["天冠の飛龍","天空のクジラ","星環のマンタ"].map(title=>[32,title,title]));
  await run(ui=>ui.click("#stopReplay"));
  assert.deepEqual(await run(ui=>ui.data().profiles[0].trainingReplay),trainingReplay);
  for(const mode of ["boss","reading","normal"]) {
    await load(true);
    await run(install);
    await run((ui,mode)=>{
      if(mode==="boss") {
        ui.click("#lab");ui.click("[data-battle=training]");ui.click("#bossModes button");
      } else {
        world=mode==="reading" ? 3 : 0;
        selected=0;
        startStage();
      }
      if(document.body.classList.contains("reading")!==(mode==="reading") ||
         document.body.classList.contains("bossBattle")!==(mode==="boss")) throw Error(mode);
    },mode);
    for(const reduced of [true,false]) {
      await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
      const sizes=[[1194,834],[834,1194],[390,844],[568,320]];
      if(!reduced) sizes.push([1024,900],[667,375],[800,1000],[320,568],[768,1024],[520,390]);
      for(const dims of sizes) {
        await size(...dims);
        await run(inspect,reduced);
      }
    }
  }
  await run(ui=>{
    window.dopadaArrival("hit",{up:true,count:4,arrival:"whale",stars:40});
    ui.press(ui.nextKey());
    if(ui.text("#count")!=="1") throw Error("登場中の打鍵");
  });
  await delay(2000);
  assert.ok(await run(()=>!document.getElementById("arrivalName")),"自然消失");
  console.log("旧録画の★・6形態の両側全文・同期・上下端通過・通常/簡略/ボス・縦横・狭幅・軽量・低減・操作・解除 OK");
},true);
