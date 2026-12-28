// node tests/swoop.cjs [Chrome実行ファイル]
// 画面外の翼端を含む幅と、実際に画面に入る部分を分けて測る。
"use strict";
const {browser}=require("./whale.cjs");
const chrome=process.argv[2] || process.env.CHROME_BIN ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profiles=[8,28].map((stars,i)=>{
  const records={};
  for (let n=0;stars>0;n++,stars-=3) records[Math.floor(n/5)+"-"+n%5]=Math.min(3,stars);
  return {name:"Sky"+i,world:0,records};
});

function exercise() {
  const sky=window.skyTest,canvas=$("#show3d"),report=[];
  const check=(ok,label)=>{if (!ok) throw Error([innerWidth,sky.cast,round?.count,label].join(" "));};
  $("#quality").value="1";
  $("#quality").dispatchEvent(new Event("change"));
  const point=new THREE.Vector3();
  function project(node,x=0,y=0,z=0) {
    point.set(x,y,z).applyMatrix4(node.matrixWorld).project(sky.camera);
    return {x:.5+.5*point.x,y:.5-.5*point.y};
  }
  // 静止した同じフレームで噴流の面だけを外し、点群だけでは得られない光を測る。
  function lightArea(water) {
    const slice=document.createElement("canvas");
    slice.width=300;
    slice.height=Math.round(300*innerHeight/innerWidth);
    const ctx=slice.getContext("2d",{willReadFrequently:true});
    const surface=sky.jet.children[0];
    function pixels() {
      sky.render();
      ctx.clearRect(0,0,slice.width,slice.height);
      ctx.drawImage(canvas,0,0,slice.width,slice.height);
      return ctx.getImageData(0,0,slice.width,slice.height).data;
    }
    // 実際の表示を先に採取し、検査側で消えた面を有効にしない。
    const visible=surface.visible;
    check(visible,"噴流の面が非表示");
    const after=pixels();
    let before;
    try {
      surface.visible=false;
      before=pixels();
    } finally {
      surface.visible=visible;
      sky.render();
    }
    let count=0;
    for(let i=0;i<after.length;i+=4) {
      // 透明な画素のRGBを過大に扱わない。
      const k=i+(sky.cast==="dragon" ? 0 : 2);
      if(after[k]*after[i+3]-before[k]*before[i+3]>24*255) count++;
    }
    const area=count*4/after.length;
    check(area>(water ? .002 : .015),"発光面積 "+area);
    return (100*area).toFixed(1)+"%";
  }
  function path(n,id) {
    while(round.count<n) answer(round.sequence[round.count]);
    sky.enter(.12);
    const water=id==="whale",xs=[];
    let peak=0,inside=0,edge=false,area;
    for(let i=0;i<=12;i++) {
      if(i) sky.tick(150);
      check(sky.cast===id && sky.pending===1 && document.body.matches(".swoop"),"交代");
      const {root,mouth}=sky.hero;
      let left=Infinity,right=-Infinity;
      root.traverse(node=>{
        if(!node.isMesh) return;
        const attr=node.geometry.attributes.position;
        for(let j=0;j<attr.count;j++) {
          point.fromBufferAttribute(attr,j).applyMatrix4(node.matrixWorld);
          check(point.z<sky.camera.position.z-sky.camera.near,"カメラを通過");
          const x=.5+.5*point.project(sky.camera).x;
          left=Math.min(left,x);
          right=Math.max(right,x);
        }
      });
      const face=water ? project(root,-.1,-.01,.267) : project(mouth);
      xs.push(face.x);
      if(i<=4) {
        peak=Math.max(peak,right-left);
        inside=Math.max(inside,Math.min(1,right)-Math.max(0,left));
        edge ||= left<0 || right>1;
        const jet=project(sky.jet);
        const source=water ? project(root,0,.096,.16) : face;
        check(sky.breath && Math.hypot(jet.x-source.x,jet.y-source.y)<.001,"噴出口のずれ");
        if(!i) check(right-left>.4,"初回の大きさ");
      }
      if(i===2) {
        const eye=water ? face : project(mouth.parent,-.402,.073,.27);
        for(const p of [face,eye]) {
          check(p.x>.01 && p.x<.99 && p.y>0 && p.y*innerHeight<$("#keyboard").getBoundingClientRect().top,
            "顔の位置 "+JSON.stringify(p));
          for(const el of $$("header button,#target,#finger,#location,#combo,#message")) {
            const r=el.getBoundingClientRect(),x=p.x*innerWidth,y=p.y*innerHeight;
            check(x<r.left || x>r.right || y<r.top || y>r.bottom,"顔と案内 "+el.id+" "+JSON.stringify(p));
          }
        }
        area=lightArea(water);
      }
    }
    const span=Math.max(...xs)-Math.min(...xs);
    check(peak>1 && inside>=.70 && edge && span>.4,"通過幅 "+[peak,inside,span]);
    report.push([n,id,"全幅",peak.toFixed(2),"画面内",inside.toFixed(2),"横移動",span.toFixed(2),"発光",area].join(" "));
  }
  for(const i of [0,1]) {
    switchPlayer(i);
    showMap(0);
    startStage(false,"always");
    path(2,i?"crown":"dragon");
    if(i) {
      path(12,"whale");
      while(round.count<20) answer(round.sequence[round.count]);
      sky.enter();sky.tick(34);
      check(sky.cast==="manta","MAX中の交代");
    }
    showMap(0);
    check(!sky.pending && !sky.breath && !document.body.matches(".swoop"),"地図に残留");
  }
  document.body.dataset.flight=encodeURIComponent([innerWidth+"×"+innerHeight,...report].join("\n"));
}
for(const size of ["1194,921","834,1281","500,931"]) browser(chrome,true,exercise,profiles,false,{size});
