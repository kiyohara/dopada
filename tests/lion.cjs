// node tests/lion.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({read,run,send,load})=>{
  await load();
  const frames=await run(()=>{
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
    renderer.setSize(256,256);
    renderer.setClearColor(0,0);
    renderer.autoClear=false;
    renderer.autoClearDepth=false;
    const gl=renderer.getContext(), buf=new Uint8Array(256*256*4);
    const results=[];
    for(let rank=1;rank<=4;rank++) {
      const actor=createLionStage({T:THREE,renderer,rank});
      const snap=(options={})=>{
        renderer.clear();
        actor.draw({time:0,aspect:1,view:"cinema",...options});
        if(renderer.autoClear || renderer.autoClearDepth || !renderer.autoClearColor ||
           !renderer.autoClearStencil) throw Error("描画の設定が戻らない");
        gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,buf);
        if(gl.getError()!==gl.NO_ERROR) throw Error("描画エラー");
        let pixels=0,sum=0;
        for(let i=0;i<buf.length;i+=4) {
          if(buf[i+3]>90) pixels++;
          sum+=buf[i]+buf[i+1]+buf[i+2];
        }
        if(pixels<500 || pixels===256*256) throw Error("獅子または背景の透過を確認できない");
        return {pixels,sum,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
      };
      const rest=snap(),roar=snap({time:2.91});
      const light=snap({time:2.91,quality:0});
      const still=snap({time:1,still:true});
      snap({time:.74,view:"practice",aspect:.69,mirror:true,kick:1});
      snap({time:5,view:"show",x:.42,y:-.35,scale:.48,aspect:1.4});
      const again=snap({time:5,still:true});
      actor.dispose();actor.dispose();
      results.push({rest,roar,light,still,again,memory:{...renderer.info.memory}});
    }
    renderer.dispose();
    return results;
  });
  assert.equal(new Set(frames.map(f=>f.roar.sum)).size,4);
  for(const f of frames) {
    assert.deepEqual(f.still,f.again);
    assert.deepEqual(f.memory,frames[0].memory);
    assert.ok(f.rest.triangles>=7368 && f.roar.calls<32 && f.light.triangles<f.roar.triangles);
  }
  const size=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
  await size(1194,834);
  await run(()=>{
    const visible=()=>getComputedStyle($("#lionSky")).display!=="none";
    const state=document.body.classList;
    state.add("playing");
    if(visible()) throw Error("未解放時の獅子");
    state.add("lion");
    if(!visible() || !getComputedStyle($("#lionSky")).backgroundImage.includes("/assets/lion-i.svg")) throw Error("静止画の代替");
    state.add("lion3d");
    if(visible()) throw Error("獅子の二重表示");
    state.remove("playing","lion","lion3d");
    eclipseArt("start",{count:0});
    for(let count=1;count<=144;count++){
      eclipseArt("hit",{count});
      eclipseArt("miss",{count});
      if($$(".orrerySeals .found").length!==Math.floor(count/24)) throw Error("輪の数");
    }
    eclipseArt("pause",{count:72});
    if(!$("#bossBreak .orrerySeals") || !$(".orrerySky").hidden) throw Error("休憩");
    eclipseArt("resume",{count:72});
    if($$("#board .orrerySeals .found").length!==3 || $(".orrerySky").hidden) throw Error("再開");
    eclipseArt("finish",{count:144,playback:true});
    if($$("#bossResult .orrerySeals .found").length!==6 ||
       $(".orrerySeals").getAnimations({subtree:true}).length) throw Error("再生の終点");
    eclipseArt("stop");
    if($(".orrerySky,.orrerySeals")) throw Error("残像");
  });
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]) {
    await size(width,height);
    await run(()=>{
      eclipseArt("start",{count:0});
      eclipseArt("hit",{count:24});
      if($(".orrerySeals").getAnimations({subtree:true}).length) throw Error("低減");
      eclipseArt("stop");
      if(!playFinale("perfect",{stars:138})) throw Error("凱旋を開けない");
      if(!$(".triumphWing")) throw Error("凱旋への接続");
      mountTriumph($(".finaleStage"));
    });
    await read('Promise.all(Array.from($$(".triumphWing img"),i=>i.decode())).then(()=>true)');
    assert.ok(await read(`$$(".triumphWing img").length===4 && $(".triumphWing img:last-child").src.endsWith("/assets/lion.svg") &&
      !$(".triumphWing").getAnimations({subtree:true}).length &&
      Array.from($$(".triumphWing img")).every(i=>i.getBoundingClientRect().height>0)`));
    await run(()=>new Promise(resolve=>{
      const dialog=$("#finale");
      dialog.addEventListener("close",()=>resolve(true),{once:true});
      dialog.close();
    }));
    assert.ok(!await read('!!$(".triumphWing")'));
  }
  assert.ok(await read(`!playFinale("perfect",{stars:120}) && !playFinale("perfect",{stars:102}) && !$("#finale") && !$(".triumphWing")`));
  console.log("獅子4段階・低画質・静止・資源解放・6輪・休憩と再生・凱旋と★不足 OK");
},true);
