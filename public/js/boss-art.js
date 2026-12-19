"use strict";

// 進行はゲームから受け取り、再開時も通算打数だけで鎧と星座を復元する。
(() => {
  const board=document.getElementById("board");
  const sky=document.getElementById("show3d");
  if(!board || !sky) return;
  const quiet=matchMedia("(prefers-reduced-motion: reduce)");
  const quality=document.getElementById("quality");

  const result=document.getElementById("bossResult");
  const rest=document.getElementById("bossBreak");
  const shapes=[
    [[7,18],[23,9],[32,27],[48,11],[57,20]],
    [[9,26],[22,10],[35,18],[53,7],[49,32],[35,18]],
    [[7,10],[17,30],[36,32],[54,11],[30,18],[7,10]],
    [[12,23],[29,6],[46,12],[54,28],[30,22],[15,33]],
    [[6,12],[20,20],[32,6],[44,20],[58,12],[49,32],[15,32],[6,12]]
  ];
  function part(name,parent) {
    const div=document.createElement("div");
    div.className=name;
    div.setAttribute("aria-hidden","true");
    parent.append(div);
    return div;
  }
  function vector(parent,name,attrs) {
    const node=document.createElementNS("http://www.w3.org/2000/svg",name);
    for(const key in attrs) node.setAttribute(key,attrs[key]);
    parent.append(node);
    return node;
  }
  function chart(points) {
    const svg=vector(rack,"svg",{viewBox:"0 0 64 40",focusable:"false"});
    vector(svg,"polyline",{points:points.join(" "),fill:"none",stroke:"currentColor","stroke-width":1.6});
    for(const [x,y] of points) vector(svg,"path",{d:"M"+x+" "+(y-5)+"l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5Z"});
    return svg;
  }

  const scene=part("eclipseScene",document.body);
  sky.before(scene);
  const face=part("eclipseFace",scene);
  const rack=part("bossStars",board);
  const stars=shapes.map(chart);
  const armor=shapes.map(()=>part("bossPlate",face));
  const flares=[part("bossFlare",face),part("bossFlare",face)];
  const shots=new Map();
  function stop() {
    for(const shot of shots.values()) shot.cancel();
    shots.clear();
  }
  function animate(node,frames,duration) {
    if(!node.animate) return;
    shots.get(node)?.cancel();
    const shot=node.animate(frames,{duration,easing:"ease-out"});
    shots.set(node,shot);
    shot.onfinish=()=>{ if(shots.get(node)===shot) shots.delete(node); };
  }
  quiet.addEventListener("change",stop);
  document.addEventListener("visibilitychange",stop);
  let previous=-1;
  window.bossArt=(event,{count=0}={})=>{
    if(event==="miss") return;
    const finish=event==="finish";
    const active=event==="hit" || event==="resume" || event==="start";
    if(event!=="hit") stop();
    scene.hidden=!active;
    rack.hidden=event==="stop";
    if(event==="stop") {
      board.append(rack);
      previous=-1;
      return;
    }
    const panel=finish ? result : event==="pause" ? rest : null;
    const host=panel || board;
    if(rack.parentNode!==host) host.insertBefore(rack,panel?.querySelector("h2") || null);
    // 全体に広がる亀裂と空の光は1打ごとに蓄積。OD昇格・完走で装甲をはがす。
    const total=round?.sequence.length || bossLength;
    const milestones=[...bossDriveSteps.slice(1).map(n=>Math.round(n*total/bossLength)),total];
    const damage=count/total;
    const won=milestones.filter(n=>count>=n).length;
    const broken=won>previous && event==="hit";
    scene.style.setProperty("--damage",damage);
    if(previous!==won) {
      for(let i=0;i<armor.length;i++) {
        stars[i].classList.toggle("found",i<won);
        armor[i].classList.toggle("broken",i<won);
      }
      previous=won;
    }
    for(let i=won;i<armor.length;i++) {
      armor[i].style.setProperty("--fracture",count/milestones[i]);
    }
    if(quiet.matches || document.hidden || quality?.value==="0" ||
       document.body.classList.contains("lightFX") || !(event==="hit" || finish)) return;
    if(finish) {
      animate(rack,[{opacity:.4,transform:"scale(.8)"},{opacity:1,transform:"scale(1)"}],620);
      return;
    }
    // 左右の光は各一つだけ。連打で直前の光を置き換え、節目の破片だけは残す。
    for(const flare of flares) {
      animate(flare,[{opacity:.87,transform:"scale(.42)"},{opacity:0,transform:"scale("+(1.1+.65*damage)+")"}],330);
    }
    if(broken && won) {
      animate(armor[won-1],[{opacity:1,translate:"0 0"},{opacity:0,translate:(won%2?"-72%":"72%")+" -82%"}],680);
      animate(stars[won-1],[{transform:"scale(1.45)"},{transform:"scale(1)"}],740);
    }
  };
  scene.hidden=rack.hidden=true;
})();
