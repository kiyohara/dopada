"use strict";

// 昇格音と同じ通知で、交代した仲間だけを紹介する。再生時も収録時の★で判定。
window.dopadaArrival=(()=>{
  const names={
    dragon:[8,"天空の飛龍"],
    crown:[24,"天冠の飛龍"],
    whale:[15,"天空のクジラ",40,"星海のクジラ"],
    manta:[26,"蒼穹のマンタ",32,"星環のマンタ"]
  };
  const run=document.getElementById("run");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let banner,timer,previous;
  function clear() {
    clearTimeout(timer);
    banner?.remove();
    banner=null;
  }
  document.addEventListener("visibilitychange",clear);
  reduced.addEventListener("change",clear);
  return function dopadaArrival(type,data={}) {
    if(type==="start" || type==="stop" || type==="finish") {
      previous=null;
      return clear();
    }
    if(type==="pause" || type==="resume") return clear();
    if(type!=="hit" || !data.up || !data.arrival) return;
    const {arrival,stars,count,arrivalRank}=data;
    if(!Object.hasOwn(names,arrival) || !Number.isFinite(stars) || run.hidden || document.hidden) return;
    const [min,base,threshold,upgrade]=names[arrival];
    if(stars<min || (arrival==="dragon" && stars>=24)) return;
    const evolved=stars>=threshold && arrivalRank!==1;
    const title=evolved ? upgrade : base;
    const entry=title+count;
    if(entry===previous) return;
    previous=entry;
    clear();
    banner=document.createElement("div");
    banner.id="arrivalName";
    banner.setAttribute("aria-hidden","true");
    banner.dataset.partner=arrival;
    banner.dataset.rank=evolved?"2":"1";
    banner.classList.toggle("simple",document.body.classList.contains("lightFX") ||
      document.getElementById("quality")?.value==="0");
    const ribbon=document.createElement("span");
    ribbon.textContent=title;
    banner.append(ribbon,ribbon.cloneNode(true));
    run.before(banner);
    timer=setTimeout(clear,reduced.matches ? 1250 : 1900);
  };
})();
