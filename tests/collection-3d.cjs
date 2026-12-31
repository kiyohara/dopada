// node tests/collection-3d.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({send,load,run,read,seeds,delay})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds[0].records=Object.fromEntries(ids.map(id=>[id,3]));
  await send("Emulation.setDeviceMetricsOverride",{width:1194,height:834,mobile:true,deviceScaleFactor:1});
  await load(true);
  const wait=async expression=>{
    for(let n=0;n<80;n++) {
      if(await read(expression)) return;
      await delay(50);
    }
    throw Error("切替待ち "+expression);
  };
  const inspect=(still=[])=>run((ui,still)=>{
    const panels=$$("#showcase .companion.available canvas");
    if(panels.length!==4) throw Error("全解放の仲間");
    for(const panel of panels) {
      const id=panel.dataset.effect, fallback=still.includes(id);
      const {width,height}=panel;
      const rgba=panel.getContext("2d").getImageData(0,0,width,height).data;
      let pixels=0;
      for(let i=3;i<rgba.length;i+=4) if(rgba[i]) pixels++;
      const image=getComputedStyle(panel).backgroundImage;
      const art={crown:"dragon-iv",whale:"whale-iv",manta:"manta-iv",lion:"lion-iv"};
      if(fallback && !image.includes("/assets/"+art[id]+".svg"))
        throw Error(id+" 描画失敗時のイラスト");
      if(panel.classList.contains(id+"Still")!==fallback ||
        (fallback ? pixels!==0 || !image.includes("url(") : pixels<width*height*.02 || image!=="none"))
        throw Error(id+" 静止画 "+fallback+" 不透明画素 "+pixels);
    }
    for(const id of ["rainbow","disco","fireworks"]) {
      const panel=$('#showcase canvas[data-effect="'+id+'"]');
      const data=panel.getContext("2d").getImageData(0,0,panel.width,panel.height).data;
      if(!data.some((v,i)=>i%4===3 && v>50)) throw Error(id+" が消えた");
    }
  },still);
  const all=["crown","manta","whale","lion"];
  const quality=q=>run((ui,q)=>{
    $("#quality").value=q;
    $("#quality").dispatchEvent(new Event("change"));
  },q);
  await read("skyPreload(starCount())");
  await read("openCollection()");
  await inspect();
  await quality("0");
  await inspect(all);
  await quality("1");
  await inspect();
  for(const reduce of [true,false]) {
    await send("Emulation.setEmulatedMedia",{features:[
      {name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}
    ]});
    await wait('!!$("#showcase .whaleStill")==='+reduce);
    await inspect(reduce?all:[]);
  }
  await run(()=>{
    // 実際の描画からの転写失敗と、例外・失敗の戻り値を別々に確認。
    const ctx=$('#showcase canvas[data-effect="whale"]').getContext("2d");
    ctx.drawImage=()=>{throw Error("転写失敗");};
    const preview=skyShow.preview;
    window.attempts=0;
    skyShow.preview=(ctx,id,t)=>{
      if(id!=="crown" && id!=="lion") return preview(ctx,id,t);
      window.attempts++;
      ctx.fillRect(0,0,10,10);
      if(id==="lion") throw Error("描画中断");
      return false;
    };
    previewPrizes(starCount());
    window.restorePreview=()=>{skyShow.preview=preview;delete ctx.drawImage;};
  });
  await inspect(["crown","whale","lion"]);
  await run(async()=>{
    for(let n=0;n<10;n++) await new Promise(requestAnimationFrame);
    if(window.attempts!==2) throw Error("失敗したモデルの再描画");
    restorePreview();
    $("#collection").close();
    openCollection();
  });
  await inspect();
  await run(()=>{
    window.loss=$("#show3d").getContext("webgl2").getExtension("WEBGL_lose_context");
    loss.loseContext();
  });
  await wait('!!$("#showcase .mantaStill")');
  await inspect(all);
  await read("loss.restoreContext()");
  await wait('!$("#showcase .mantaStill")');
  await inspect();
  console.log("仲間4種の3Dと静止画・他の演出・軽量・低減・描画失敗・再訪・WebGL復旧 OK");
},true);
