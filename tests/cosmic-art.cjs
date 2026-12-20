"use strict";
const {checkInChrome}=require("./results.cjs");

async function install() {
  for(const name of ["key-art","cosmic-art"]) {
    if(window[name==="key-art"?"KeyArt":"CosmicArt"]) continue;
    for(const tag of ["link","script"]) await new Promise((ok,fail)=>{
      const node=document.createElement(tag);
      if(tag==="link") {node.rel="stylesheet";node.href="css/"+name+".css";}
      else node.src="js/"+name+".js";
      node.onload=ok;node.onerror=fail;document.head.append(node);
    });
  }
}
checkInChrome(async({run,send,delay,load,key})=>{
  await load();
  await run(install);
  await run(ui=>{
    const el=s=>document.querySelector(s), check=(ok,msg)=>{if(!ok) throw Error(msg);};
    if(el("#wallet")) ui.click("#wallet");
    else {ui.click("#prizes");ui.click("#shop");}
    const before=JSON.stringify(ui.data()), focus=document.activeElement;
    const item={group:"set",id:"quasar",name:"双星のクエーサー",level:3};
    check(!CosmicArt.acquired({...item,saved:false}) && !el(".itemReveal"),"保存失敗");
    for(const method of ["preview","acquired"]) {
      CosmicArt[method]({...item,saved:true});
      const panel=el(".twinSet");
      check(panel?.querySelector(".keySample path") && panel.querySelectorAll(".kiiboArt").length===1,"セット両方");
      check(panel.classList.contains("acquired")===(method==="acquired"),"購入時だけ祝う");
    }
    document.body.dataset.partner="ember";
    const colors=new Set();
    for(const id of ["prism","orbit","ember","sun","lilac","default"]) {
      for(let level=1;level<=3;level++) {
        CosmicArt.preview({group:"partner",id,name:id,level});
        const model=el(".itemModel .kiiboArt"), style=getComputedStyle(model,"::before");
        check(!!model.querySelector(".kbo-wing")===(level>1),"翼");
        check(!!model.querySelector('[id$="-crystal"]')===(level===3),"進化");
        if(["sun","lilac","default"].includes(id)) check(style.content==="none","旧商品への残留");
        else {check(style.content!=="none" && style.backgroundImage!=="none","試着");colors.add(style.backgroundImage);}
      }
    }
    check(colors.size===3 && JSON.stringify(ui.data())===before && document.activeElement===focus,"試着中の変更");
    CosmicArt.clear();
  });
  await key("Escape");
  if(await run(()=>document.querySelector("#collection").open)) await key("Escape");
  await run(ui=>{ui.click("#start");ui.click("#modes button");});
  for(const [width,height,reduce] of [[1194,834,false],[390,844,false],[568,320,true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}]});
    await delay(70);
    await run((ui,reduce)=>{
      const el=s=>document.querySelector(s), styles=new Set(), traces=new Set();
      const target=el("#target"), key=el('.key[data-key="X"]');
      const before=[target.textContent,target.offsetWidth,ui.text("#count")].join();
      for(const id of ["bolt","aurora","frost","plasma","nebula","quasar"]) {
        document.body.dataset.keyboard=id;
        target.dataset.strike="0";
        dopadaKeyArt("hit",{key:"F"});
        styles.add(getComputedStyle(key).backgroundImage);
        const origin=el(".keyOrigin"), halo=el(".keyHalo");
        if(origin?.dataset.skin!==id || !halo || !!origin.querySelector("svg")===reduce) throw Error("打鍵 "+id);
        if(!reduce) traces.add(origin.querySelector("path").getAttribute("d"));
        dopadaKeyArt("miss");
        if(el(".keyFlare")) throw Error("誤打");
      }
      if(styles.size!==6 || (!reduce && traces.size!==6)) throw Error("テーマの区別");
      if(before!==[target.textContent,target.offsetWidth,ui.text("#count")].join()) throw Error("練習への干渉");
      ui.press(ui.nextKey());
    },reduce);
  }
  console.log("セット・単品の試用、取得、進化、旧装備、実打と低減 OK");
});
