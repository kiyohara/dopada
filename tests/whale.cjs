// node tests/whale.cjs [Chrome実行ファイル]  実機の保存データを使わずに検査する。
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {execFileSync} = require("node:child_process");
const site = path.resolve(__dirname,"../public");
const read = name => fs.readFileSync(path.join(site,name),"utf8");
const {THREE,buildWhale,createWhaleMotion} = new Function("document",
  ["vendor/three.min.js","js/whale.js","js/whale-motion.js"].map(read).join("\n")+
  "\nreturn {THREE,buildWhale,createWhaleMotion};"
)({body:{classList:{contains:()=>false}}});

const model = buildWhale(THREE);
const size = new THREE.Box3().setFromObject(model.root,true).getSize(new THREE.Vector3());
assert.ok(Math.abs(size.z-1)<.04 && size.x<size.z && size.y<size.x,"全長と水平尾の向き");
const motion = createWhaleMotion(model);
assert.equal(motion.duration,8);
function pose(time,still) {
  motion.swim("practice",time,4/3,.5,still);
  model.root.updateMatrixWorld();
  const result = [...model.root.matrixWorld.elements];
  model.root.traverse(node=>{
    if (!node.isMesh) return;
    result.push(...node.matrixWorld.elements);
    const p = node.geometry.attributes.position;
    for (const n of p.array) result.push(n);
  });
  assert.ok(result.every(Number.isFinite));
  return result;
}
assert.deepEqual(pose(0,true),pose(5,true),"動きの低減");
assert.notDeepEqual(pose(0,false),pose(1,false),"遊泳");
assert.deepEqual(pose(0,false),pose(0,false),"姿勢の再現性");
console.log("造形・遊泳・静止 OK");

// 下の関数は一時コピーのゲーム内で実行。通常のプロファイルにはアクセスしない。
function exercise(gl) {
  const check = (ok,name)=>{ if (!ok) throw Error(name); };
  const has = key=>document.body.classList.contains(key);
  const typeTo = n=>{
    while (round.count<n) {
      const i = round.count;
      const key = round.sequence[i];
      const code = key===";" ? "Semicolon" : "Key"+key;
      window.dispatchEvent(new KeyboardEvent("keydown",{key,code}));
      check(round.count===i+1,"キー入力 "+i);
    }
  };
  check(starCount()===14,"旧セーブ");
  openCollection();
  check(!$("#whaleWatch") && $$("#showcase > *").length===4,"未解放");
  $("#collection").close();
  showMap(0);
  startStage(false,"none");
  typeTo(17);
  check(has("fireworks") && !has("whale"),"★14 花火");
  typeTo(24);
  check(starCount()===16 && $("#prizeResult").textContent.includes("天空のクジラ 解放"),"★14→16");
  $("#prizeResult").click();
  $("#whaleWatch").click();
  check(gl ? $("#cinema").open && $("#showLabel").textContent==="天空のクジラ" :
    $("#whaleStill").open,"単独鑑賞");
  if (gl) $("#flyAgain").click();
  $(gl ? "#cinema" : "#whaleStill").close();
  $("#collection").close();
  finish.close();
  switchPlayer(1);
  check(starCount()===15,"既到達");
  openCollection();
  check($("#whaleWatch"),"★15 鑑賞");
  $("#collection").close();
  showMap(0);
  startStage(false,"none");
  typeTo(16);
  check(round.lv===4 && !has("whale"),"OD4");
  typeTo(17);
  check(round.lv===5 && has("whale") && round.sequence.length-round.count===7,"OD5 残り7文字");
  check(has("whale3d")===gl && (getComputedStyle($("#whaleSky")).display==="none")===gl,"3D・SVG切替");
  typeTo(24);
  check(!has("whale") && !has("whale3d") && !$("#prizeResult").classList.contains("discovered"),"終了・再解放なし");
  finish.close();
  switchPlayer(2);
  check(starCount()===0,"別プレイヤー");
  startStage(true);
  typeTo(round.sequence.length);
  check(starCount()===0 && $("#prizeResult").hidden,"体験の記録除外");
  finish.close();
  switchPlayer(3);
  showMap(0);
  startStage();
  typeTo(17);
  check(starCount()===12 && has("fireworks") && !has("whale"),"★12の既存演出");
  showMap(0);
  switchPlayer(4);
  showMap(0);
  startStage(false,"delay");
  typeTo(24);
  check(starCount()===15 && $("#prizeResult").classList.contains("discovered"),"★14→15");
}

function browser(chrome,gl) {
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"dopada-whale-"));
  try {
    const root=path.join(dir,"public");
    fs.cpSync(site,root,{recursive:true});
    const profiles=[[1,3,3,3,3,1],[3,3,3,3,3],[],[3,3,3,3],[1,3,3,3,3,1]].map((scores,i)=>({
      name:"test"+i,world:0,style:i===1?"D":"A",
      records:Object.fromEntries(scores.map((n,j)=>[Math.floor(j/5)+"-"+j%5,n]))
    }));
    const index=path.join(root,"index.html");
    const script='<script>localStorage.setItem("dopada.profiles.v4",'+
      JSON.stringify(JSON.stringify({profiles,current:0}))+');'+
      'window.addEventListener("load",()=>{try{('+exercise.toString()+')('+gl+');document.title="PASS"}'+
      'catch(e){document.title="FAIL "+e.message}});</script>';
    fs.writeFileSync(index,read("index.html").replace("</body>",()=>script+"</body>"));
    const html=execFileSync(chrome,["--headless=new","--no-first-run","--disable-background-networking",
      "--user-data-dir="+path.join(dir,"profile"),"--window-size=1194,834","--dump-dom",
      ...(gl?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--disable-webgl"]),
      pathToFileURL(index).href],{encoding:"utf8",timeout:45000,stdio:["ignore","pipe","pipe"]});
    assert.equal(html.match(/<title>(.*?)<\/title>/)?.[1],"PASS");
    console.log(gl?"WebGL 2":"SVG","解放・鑑賞・入力・交代・終了・記録分離 OK");
  } finally {
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}
if (process.argv[2]) for (const gl of [false,true]) browser(process.argv[2],gl);
