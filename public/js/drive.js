"use strict";

// 表示するLvは正解数。音・光・3Dで共有する強度は従来の5段階。
const driveSteps = [0,3,7,12,17];
function driveLevel(prize) {
  // 通常の島で主役になる打数。強度5の開始とは区別する。
  return prize.effect === "crown" ? 20 : driveSteps[prize.level-1];
}

function drawCombo(r) {
  $("#combo").textContent = r.combo+" COMBO";
}

function drawDrive(r) {
  const {count,sequence} = r;
  const max = sequence.length;
  $("#count").textContent = count;
  $("#progress").setAttribute("aria-valuenow",count);
  $("#drive").dataset.count = count;
  $("#lv").textContent = "Lv."+count+(count === max ? " MAX" : "");
  $("#gauge").setAttribute("aria-valuemax",max);
  $("#gauge").setAttribute("aria-valuenow",count);
  $("#gauge i").style.width = (count/max*100)+"%";
  drawCombo(r);
  const strength = driveSteps.filter(n => count >= n).length;
  document.body.dataset.lv = strength;
  if (r.lv && strength > r.lv) {
    jump($("#drive"));
    jump($("#levelUp"));
  }
  return strength;
}
