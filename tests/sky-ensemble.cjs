// node tests/sky-ensemble.cjs  架空の進捗で星空と実際の原版描画を照合する。
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"ensemble-"));
process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(root,true);
async function exercise(ui,still) {
  const check=(v,msg)=>{if(!v)throw Error(msg);};
  const trio=["crown","whale","manta","lion"].map(partner=>({partner}));
  const sky=window.skyTest;
  const pixels=(stars,full=true)=>{
    const r={lineup:trio,partner:"",stars,od:{full}};
    const c=document.createElement("canvas");
    const ctx=c.getContext("2d");
    skyEnsemble.background(r)(ctx,300,150,.43,false);
    return ctx.getImageData(0,0,300,150).data.reduce((sum,v,i)=>sum+(i%4===3 && v>0),0);
  };
  check(!pixels(123) && pixels(124)>0 && !pixels(135,false),"新花火");
  check(pixels(134)===pixels(124) && pixels(135)>pixels(134)+2000,"背景");
  for(const [stars,expected] of [[119,""],[120,"manta"],[127,"manta"],[128,"manta,whale"]]) {
    const r={lineup:trio,partner:"lion",stars,od:{full:true}};
    check(skyEnsemble.layout(r).join()===expected,"解放境界 "+stars);
    r.partner="crown";
    check(!skyEnsemble.layout(r).length,"先出し");
    r.endless=true;
    if(stars===128) check(skyEnsemble.layout(r).join()==="lion,manta","無限の次周");
  }
  await skyPreload(starCount());
  const draws=new Set(), canvas=$("#show3d");
  const original=THREE.Mesh.prototype.onAfterRender;
  THREE.Mesh.prototype.onAfterRender=function(r,...args){
    if(r.domElement===canvas && !canvas.hidden && this.name.startsWith("sky-ascend-"))
      draws.add(this.name.slice(11));
    original.call(this,r,...args);
  };
  function quality(value) {
    $("#quality").value=value;
    $("#quality").dispatchEvent(new Event("change"));
  }
  quality("1");
  const cost=[];
  for(const boss of still?[false]:[false,true]) {
    if(boss) {
      $("#bossGate").click();
      $("#bossModes button[data-mode=none]").click();
    } else startStage(false,"always");
    for(let i=0;i<4;i++) {
      const count=round.plan[round.lineup[i].entryLevel-1].at;
      for(let n=round.count;n<count;n++) {
        draws.clear();
        answer(round.sequence[n]);
      }
      if(!still) for(let j=0;j<5;j++) {
        draws.clear();
        sky.tick(110);
      }
      check(sky.target===round.lineup[i].partner,"主役の交代");
      const expected=["dragon","whale","manta"].slice(Math.max(0,i-(still?0:2)),i+1);
      check(draws.size===expected.length && expected.every(k=>draws.has(k)),"共演 "+i+" "+[...draws]);
      check(sky.pending===Number(!still),"描画予約数");
      if(i>=2) cost.push([sky.calls,sky.triangles]);
    }
    draws.clear();
    quality("0");
    sky.tick(110);
    check(!draws.size && !skyShow.escorting("manta"),"軽量時の脇役");
    quality("1");
    showMap(0);
    check(!sky.pending && !skyShow.escorting("manta") && canvas.hidden,"残留");
  }
  return {still,cost};
}
checkInChrome(async({send,read,seeds,load,run})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test",course:2,lastIsland:"0-0",records:Object.fromEntries(ids.map(id=>[id,3]))});
  for(const still of [false,true]) {
    await send("Emulation.setDeviceMetricsOverride",{width:still?390:680,height:still?720:480,deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:still?"reduce":"no-preference"}]});
    await load(true);
    console.log(await run(exercise,still));
  }
},true,path.join(root,"index.html"));
