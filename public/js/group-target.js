"use strict";

// 組の中の半角空白は実際に押すキー。再開・最終打も正解数だけで同じまとまりを復元する。
window.groupTarget=(()=>{
  function draw({groups,count,sequence},strike) {
    const target=document.getElementById("target");
    if (!groups) {
      if (target.classList.contains("groupKeys")) {
        target.classList.remove("groupKeys");
        delete target.dataset.groupStrike;
        target.style.removeProperty("--hit-x");
      }
      return false;
    }
    const guide=document.getElementById("returnGuide");
    guide.hidden=true;
    guide.replaceChildren();
    delete target.dataset.phase;
    target.classList.remove("pair","threeSlots","fourSlots");
    target.classList.add("groupKeys");

    const index=Math.min(count,sequence.length-1);
    let start=0, previous=0;
    for (const group of groups) {
      if (index<start+group.length) {
        const pos=count-start;
        const row=document.createDocumentFragment();
        for (let i=0;i<group.length;i++) {
          const face=document.createElement("span");
          face.className="glyph "+(i<pos ? "done" : i===pos ? "current" : "upcoming");
          setGlyph(face,group[i]===" " ? "␣" : group[i]);
          if (group[i]===" ") face.setAttribute("aria-label","スペース");
          if (i!==pos) face.setAttribute("aria-hidden","true");
          row.append(face);
        }
        delete target.dataset.groupStrike;
        target.style.removeProperty("--hit-x");
        if (strike!=null && count>0) {
          // 次の組への切替は即時。直前の右端にだけ光を残す。
          if (!pos) {
            const slot=document.createElement("span");
            slot.className="strikeSlot";
            slot.setAttribute("aria-hidden","true");
            row.append(slot);
          }
          const at=pos ? pos-1 : group.length;
          const offset=pos ? at : (group.length+previous-2)/2;
          target.style.setProperty("--hit-x","calc("+offset+" * (var(--cap) + var(--space)))");
          target.dataset.groupStrike=at;
          row.children[at].classList.add("pressed");
        }
        target.replaceChildren(row);
        return true;
      }
      previous=group.length;
      start+=previous;
    }
    return false;
  }
  return {draw};
})();
