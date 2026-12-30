// node tests/replay-hand.cjs [Chrome実行ファイル]
// 再生時計を指定時刻へ進め、実際に描画に渡った金色の指先断面を追跡する。
"use strict";
const {checkInChrome}=require("./results.cjs");

function exercise(ui,engine,reduce) {
  const check=(ok,label)=>{if(!ok) throw Error(engine+" "+innerWidth+" "+label);};
  const saved=JSON.stringify(ui.data());
  prepareGlass();
  $('[data-engine="'+engine+'"]').click();
  $('[data-rate="0"]').click();
  check($('[data-engine="'+engine+'"]').getAttribute("aria-pressed")==="true","描画方式");
  const gl=$("#glass").getContext("webgl2");
  const draw=gl.drawElements;
  let tips=[];
  gl.drawElements=function(mode,count,type,offset) {
    const {sides,points,faces,gpu}=perfLab.engine;
    const start=offset/faces.BYTES_PER_ELEMENT;
    const first=faces[start], end=faces[start+count-1];
    // 片手描画の境界が指輪を含む正しい側にあることも調べる。
    const stride=gpu ? 8 : 7;
    const unit=$("#motion > g").transform.baseVal.getItem(0).matrix.a;
    let k=gpu ? first/sides : first;
    const limit=gpu ? (end+1)/sides : end+1;
    while(k<limit && points[k*stride+stride-(gpu?3:1)]!==1) k++;
    check(k<limit,"指先の描画範囲");
    let x=0,y=0,z=0;
    const n=gpu ? 1 : sides;
    for(let j=0;j<n;j++) {
      const p=(k+j)*stride;
      x+=points[p];y+=points[p+1];z+=points[p+2];
    }
    tips.push({x:x*unit/n,y:y*unit/n,z:z/n});
    if(count!==faces.length) {
      const split=(start ? 132 : 136)*sides;
      check(start ? first===split : end+1===split,"片手の境界 "+[first,end,split]);
    }
    return draw.call(this,mode,count,type,offset);
  };

  let now=0,serial=0;
  const frames=new Map(),timers=new Map();
  performance.now=()=>now;
  window.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial;};
  window.cancelAnimationFrame=id=>frames.delete(id);
  window.setTimeout=(fn,ms=0)=>{timers.set(++serial,{fn,when:now+ms});return serial;};
  window.clearTimeout=id=>timers.delete(id);
  function sample(ms) {
    now=ms;
    tips=[];
    for(const [id,t] of timers) {
      if(t.when>now) continue;
      timers.delete(id);
      t.fn();
    }
    const frame=frames.get(motionFrame);
    check(!!frame!==reduce,"視差低減 "+ms);
    if(frame) {
      frames.delete(motionFrame);
      tips=[];
      frame(now);
    }
    check(gl.getError()===gl.NO_ERROR,"WebGL "+ms);
    check(tips.length<=2 && tips.every(t=>Number.isFinite(t.x+t.y+t.z)),"姿勢 "+ms);
  }
  function at(key,pressed) {
    const cap=keys.get(key);
    const dx=t=>Math.abs(t.x-cap.offsetLeft-cap.offsetWidth/2)/cap.offsetWidth;
    const tip=tips.find(t=>dx(t)<.04 && Math.abs(t.y-cap.offsetTop-cap.offsetHeight*.9)<cap.offsetHeight*.35);
    check(tip && (pressed ? tip.z<.16 : tip.z>.3),key+" "+now+" "+JSON.stringify(tips));
  }
  ui.click("#lab");ui.click("#arenaBoss");ui.click("[data-battle=eclipse1]");
  ui.click("#bossMenu .watchReplay");
  if(reduce) {
    at("V",true);
    sample(600);
    at("U",true);
    sample(710);
    check(!tips.length,"低減時は次打まで静止");
  } else {
    sample(100); at("F",false);
    sample(480);
    check(tips[0].z>.6,"持ち上げ");
    sample(600); at("V",true);
    check($(".mistyped")?.dataset.key==="V","誤打");
    sample(670);
    check(tips.length===2 && tips.every(t=>t.z>.4),"左右同時に離鍵・移動");
    sample(740); at("U",true);
    sample(950); at("F",false);
    sample(1300); at("R",true);
    sample(1420); at("F",false);
    sample(1560); at("R",true);
    sample(1615); at("F",false);
    sample(1680); at("G",true);
    check(!$(".mistyped") && round.count===1,"訂正");
    sample(1681); sample(1682); sample(1683); sample(1684);
    check(round.count===4 && round.mistakes===6,"短間隔と同時刻");
    sample(1900); at("A",false);
    check(!$(".key.down"),"戻り後の押下");
    if (engine==="js") {
      const last=round.playback.events.at(-1)[0], to=round.sequence.at(-1);
      sample(last);
      check(round.finished && !$("#glass").hidden,"完走と最終打");
      at(to,true);
      sample(last+200);
      at(origin[to] || to,false);
      check(!$(".key.down"),"最終打の離鍵");
      renderMotion(...lastMotion);
      check(!$(".key.down"),"再配置による最終打の二重押下");
    }
  }
  ui.click("#stopReplay");
  check(!frames.has(motionFrame) && !$(".key.down") && $("#glass").hidden,"停止");
  check(saved===JSON.stringify(ui.data()),"記録の保護");
}

checkInChrome(async ({send,read,run,load,seeds,delay})=>{
  const records=Object.fromEntries(Array.from({length:10},(_,i)=>[Math.floor(i/5)+"-"+i%5,1]));
  const questions="GJFDAS;LKH".repeat(4)+await read('bossQuestions().slice(40).join("")');
  const miss=key=>key.charCodeAt(0)-63;
  const events=[[600,miss("V")],[740,miss("U")],[1300,miss("R")],[1560,miss("R")],
    [1680,0],[1681,0],[1681,0],[1682,miss("R")],[1683,miss("T")],[1684,0]];
  while(events.length<206) events.push([2400+events.length*200,0]);
  seeds.splice(0,seeds.length,{name:"Test",world:1,records,
    bossReplay:{v:1,stars:10,questions,events,mode:"none"}});
  for(const [width,height,engine,reduce=false] of [[1194,834,"js"],[834,1194,"jsGPU"],
    [390,844,"wasm"],[844,390,"wasmGPU"],[320,568,"jsGPU",true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await load(true);
    if(engine.startsWith("wasm")) {
      await read('$("#openLab").click(); $("#perf").close(); true');
      for(let n=0;n<50 && await read("$('[data-engine=wasm]').disabled");n++) await delay(40);
    }
    await run(exercise,engine,reduce);
    console.log(width,height,engine,reduce?"低減":"左右・誤打訂正・復帰・同指連打・短間隔","OK");
  }
},true);
