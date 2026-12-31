"use strict";

// 星座と封印の回復に共通の反動。本体の配置用 transform と分けて左右に減衰させる。
function bossRecoil(node,won) {
  const side=won%2 ? 1 : -1;
  return node.animate?.([0,1,-.48,.21,-.07,0].map(x=>({
    translate:(side*x*2)+"% "+(-x*1.3)+"%", easing:"ease-out"
  })),{duration:320,easing:"linear"});
}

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
  // 巨影の原画と同じ座標。外れた装甲の下から、眉・頬・額の順に裂け目が走る。
  const scars=vector(face,"svg",{class:"bossScars",viewBox:"0 0 1080 640",focusable:"false"});
  const cracks=[
    ["M132 113 203 183 193 200 260 216 248 241 337 261 273 234 286 209 220 189 226 179Z",
     "M150 127 214 181 205 195 274 213 263 237 325 258 M205 195 158 198 169 211 124 209 M271 214 301 177 298 193 343 180 M283 244 316 236 352 246"],
    ["M944 121 864 171 873 193 811 210 829 231 746 265 803 226 786 206 853 186 845 169Z",
     "M940 123 855 170 864 190 800 208 815 229 750 264 M864 190 907 192 895 205 945 201 M801 209 765 179 770 195 716 181 M799 237 756 231 742 216"],
    ["M195 199 227 255 197 271 271 302 256 330 340 352 315 393 363 347 277 321 291 295 218 271 242 258Z",
     "M204 196 235 256 208 271 282 299 267 326 353 349 316 393 M236 256 172 248 143 218 M281 299 311 325 359 326 M268 326 207 355 256 345 195 415 M324 341 351 334 369 318"],
    ["M874 186 852 252 899 295 811 293 819 322 714 361 787 311 777 279 864 283 836 258Z",
     "M866 189 845 255 882 289 793 286 803 316 717 360 M793 286 758 312 708 303 M802 317 853 339 836 343 890 411 M871 280 916 270 949 230 M765 331 761 355 788 385"],
    ["M434 159 505 198 495 224 528 241 500 286 546 244 516 216 525 192Z M549 248 609 201 588 185 647 149 570 183 586 199Z M536 237 559 276 540 301 577 347 537 404 555 350 519 301 544 274Z",
     "M171 121 248 152 263 135 332 182 377 155 386 174 434 159 514 194 506 220 539 243 503 284 M539 243 597 201 580 184 647 149 705 173 734 157 767 184 831 134 847 150 921 107 M539 243 551 275 530 301 566 348 539 401"]
  ].map(([gap,vein])=>{
    const shard=vector(scars,"g",{});
    vector(shard,"path",{d:gap,fill:"#110729"});
    vector(shard,"path",{d:vein,fill:"none",stroke:"#94ffff","stroke-width":4});
    return shard;
  });
  const flares=[part("bossFlare",face),part("bossFlare",face)];
  const shots=new Map();
  function stop() {
    for(const shot of shots.values()) shot.cancel();
    shots.clear();
  }
  function animate(node,frames,duration,easing="ease-out") {
    if(!node.animate) return;
    shots.get(node)?.cancel();
    const shot=node.animate(frames,{duration,easing});
    shots.set(node,shot);
    shot.onfinish=()=>{ if(shots.get(node)===shot) shots.delete(node); };
  }
  quiet.addEventListener("change",stop);
  document.addEventListener("visibilitychange",stop);
  let previous=-1;
  window.bossArt=(event,{od=round?.od,signal=false,count,total}={})=>{
    if(event==="miss") return;
    const finish=event==="finish";
    const active=event==="hit" || event==="resume" || event==="start";
    if(event!=="hit") stop();
    if(event==="start" || event==="resume") face.dataset.encounter=battle.key;
    scene.classList.toggle("signalTower",active && signal);
    scene.hidden=!active;
    rack.hidden=event==="stop";
    // 成績から直接リプレイを始める場合も、同じ本体を戦闘の背景に戻す。
    if(!finish && face.parentNode!==scene) scene.append(face);
    if(event==="stop") {
      for(const crack of cracks) crack.classList.remove("split");
      board.append(rack);
      previous=-1;
      return;
    }
    const panel=finish ? result : event==="pause" ? rest : null;
    const host=panel || board;
    if(rack.parentNode!==host) host.insertBefore(rack,panel?.querySelector("h2") || null);
    // 残り打数は正解ごとに減る。装甲と背景はOD段階に同期し、最後の星は完走時に戻す。
    const damage=finish ? 1 : od.intensity;
    const giant=battle.key==="keys";
    // リプレイは結果に移らず、最後の正解も hit として描く。
    const last=event==="hit" && count===total && total>0;
    const won=finish || last ? armor.length : od.power-1;
    const broken=won>previous && event==="hit";
    // 成績へ戻すだけの finish には total がない。指ガイド練習には敵を出さない。
    const impact=battle.key!=="training" && previous>=0 && won>previous && (broken || finish && total>0);
    if(giant && finish) result.prepend(face);
    scene.style.setProperty("--damage",damage);
    if(previous!==won) {
      for(let i=0;i<armor.length;i++) {
        stars[i].classList.toggle("found",i<won);
        armor[i].classList.toggle("broken",i<won);
        cracks[i].classList.toggle("split",giant && i<won);
      }
      previous=won;
    }
    for(let i=won;i<armor.length;i++) {
      armor[i].style.setProperty("--fracture",damage);
    }
    if(quiet.matches || document.hidden || quality?.value==="0" ||
       document.body.classList.contains("lightFX") || !(event==="hit" || finish)) return;
    if(impact) {
      shots.get(face)?.cancel();
      const recoil=bossRecoil(face,won);
      if(recoil) shots.set(face,recoil);
    }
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
