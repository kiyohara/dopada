// node tests/kiibo-art.cjs [Chrome実行ファイル]
"use strict";
const {checkInChrome}=require("./results.cjs");

async function prepare() {
  // 単体でも組み込み後でも、実際のページのスタイルと合わせて検査する。
  if (!window.KiiboArt) await new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="js/kiibo-art.js"; script.onload=resolve; script.onerror=reject;
    document.head.append(script);
  });
  if (!document.querySelector('link[href$="kiibo-art.css"]')) await new Promise((resolve,reject)=>{
    const css=document.createElement("link");
    css.rel="stylesheet"; css.href="css/kiibo-art.css"; css.onload=resolve; css.onerror=reject;
    document.head.append(css);
  });
  const scene=document.createElement("div");
  scene.id="cast";
  scene.style.cssText="position:fixed;inset:0;z-index:999;display:flex;gap:6px;align-items:center;justify-content:center";
  document.body.append(scene);
}

function inspect(ui,width,reduce) {
  const check=(ok,msg)=>{ if(!ok) throw Error(width+"px "+msg); };
  const scene=document.querySelector("#cast");
  scene.replaceChildren();
  const sprites=[1,2,3,3].map(level=>{
    const box=document.createElement("button");
    box.style.cssText="width:"+width+"px;padding:0;border:none";
    const art=window.KiiboArt.create(level);
    check(art.matches('span[aria-hidden="true"][data-motion="idle"]'),"操作要素と分離");
    scene.append(box);
    box.append(art);
    const r=art.getBoundingClientRect(), svg=art.querySelector("svg");
    check(r.width===width && r.height===width && svg.getBoundingClientRect().width===width &&
      svg.getBoundingClientRect().height===width,"正方形 "+level);
    check(document.elementFromPoint(r.x+width/2,r.y+width/2)===box,"親の操作 "+level);
    check(!art.querySelector("image,foreignObject,script,filter") &&
      getComputedStyle(art).backgroundColor==="rgba(0, 0, 0, 0)","透明・外部画像なし");
    check(art.querySelectorAll(".kbo-arm").length===2 && art.querySelectorAll(".kbo-wing").length===(level===1?0:2),"両腕・翼");
    check(!!art.querySelector('[id$="-space"]')===(level===3),"ガラス形態");
    for(const node of art.querySelectorAll("[fill],[stroke]")) {
      for(const paint of [node.getAttribute("fill"),node.getAttribute("stroke")]) {
        if(!paint?.startsWith("url(")) continue;
        check(paint.startsWith("url(#") && art.contains(document.getElementById(paint.slice(5,-1))),"描画参照 "+paint);
      }
    }
    return art;
  });
  const ids=Array.from(scene.querySelectorAll("[id]"),node=>node.id);
  check(new Set(ids).size===ids.length,"重複ID");
  const controls=sprites.pop();
  const animations=node=>node.getAnimations({subtree:true});
  for(const motion of ["idle","hello","hint","miss","cheer","spin","boost","win"]) {
    for(const [index,art] of sprites.entries()) {
      art.dataset.motion=motion;
      const runs=animations(art), label="Lv."+(index+1)+" "+motion;
      check(controls.dataset.motion==="idle","他個体に波及");
      if(reduce) {
        check(!runs.length,"視差低減 "+label);
        continue;
      }
      check(runs.length && runs.every(a=>a.effect.getTiming().iterations===(motion==="idle"?Infinity:1)),"再生回数 "+label);
      for(const a of runs) a.pause();
      const bounds=art.getBoundingClientRect();
      const duration=Math.max(...runs.map(a=>a.effect.getTiming().duration));
      for(let step=0;step<=20;step++) {
        const time=duration*step/20;
        for(const a of runs) a.currentTime=time;
        // 各パーツを同じ経過時間で止め、全身の回転と関節の変形を含めて検査。
        const tip=art.querySelector('.kbo-head circle[cy="-55"]').getBoundingClientRect();
        check(tip.top>=bounds.top-.5 && tip.left>=bounds.left-.5 && tip.right<=bounds.right+.5 &&
          tip.bottom<=bounds.bottom+.5,"アンテナ見切れ "+label+" "+time);
        const flame=new DOMPoint(0,87).matrixTransform(art.querySelector(".kbo-jet > g").getScreenCTM());
        check(flame.x>=bounds.left && flame.x<=bounds.right && flame.y>=bounds.top && flame.y<=bounds.bottom,
          "噴射見切れ "+label+" "+time);
        for(const wing of art.querySelectorAll(".kbo-wing")) {
          const pt=new DOMPoint(493,164).matrixTransform(wing.getScreenCTM());
          check(pt.x>=bounds.left && pt.x<=bounds.right && pt.y>=bounds.top && pt.y<=bounds.bottom,
            "翼見切れ "+label+" "+time);
        }
      }
      check(runs.every(a=>a.effect.getComputedTiming().progress===null || motion==="idle"),"動きの残留 "+label);
    }
  }
  for(const art of sprites) art.dataset.motion="idle";
  check(animations(controls).length===animations(sprites[2]).length,"待機に復帰");
}

checkInChrome(async({run,send})=>{
  await run(prepare);
  for(const [width,height,size,reduce] of [[1194,834,270,false],[834,1194,84,false],[390,844,44,false],
    [1194,834,270,true],[390,844,44,true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await send("Emulation.setEmulatedMedia",{features:[
      {name:"prefers-reduced-motion",value:reduce?"reduce":"no-preference"}
    ]});
    await run(inspect,size,reduce);
    console.log(size+"px "+(reduce?"低減":"通常")+" 3形態・8動作・同時表示 OK");
  }
});
