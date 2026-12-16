// node tests/hands.cjs   ブラウザや GPU を使わず、同じ姿勢の全頂点・断面・接続を照合する。
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const read = name => fs.readFileSync(path.join(__dirname,name),"utf8");
const {createJsHands,createWasmHands} = new Function(
  read("../public/wasm/glass.wasm.js")+read("../public/js/glass.js")+"\nreturn {createJsHands,createWasmHands}"
)();

const anchors = {};
for (const [row,x,y] of [["ASDFGHJKL;",182,278],["QWERTYUIOP",161,180],["ZXCVBNM",230,376]]) {
  [...row].forEach((key,i)=>anchors[key]=[(x+40.5+i*95)/98,(y+40.5)/98]);
}

// 金色の指の先端断面を本番の頂点シェーダーと同じ角度で投影する。
function checkLowerRow(mesh,from,to) {
  for (const [reach,press,key] of [[0,0,from],[1,0,to],[1,1,to],[0,0,from]]) {
    mesh.build(anchors,from,to,reach,0,press);
    const p=mesh.points;
    let tip=0;
    while (tip<p.length && p[tip+5]!==1) tip+=8;
    assert.ok(tip<p.length,from+" の指先が見つからない");
    const [x,y]=anchors[key];
    const offset=p[tip+1]-.145*p[tip+2]-y;
    assert.ok(Math.abs(p[tip]-x)<.001,key+" の横位置");
    // キーの中心から下端までが 40.5/98。押下時は接触の光輪と重なる。
    assert.ok(offset>.2 && offset<40.5/98,key+" の縦位置 "+offset);
    if (press) assert.ok(Math.abs(offset-.32)<.02,key+" の接触位置");
  }
}
function compare(a,b,key) {
  assert.equal(a.length,b.length);
  let max=0;
  for (let j=0;j<a.length;j++) {
    const diff=Math.abs(a[j]-b[j]);
    if (!(diff<=0.00001)) assert.fail(key+" position="+j+" error="+diff);
    max=Math.max(max,diff);
  }
  return max;
}

async function check(sides) {
  const js=createJsHands(sides), wasm=await createWasmHands(sides);
  const jsGPU=createJsHands(sides,true), wasmGPU=await createWasmHands(sides,true);
  let maxError=0,poses=0;
  for (const [letters,bases] of [["ASDFJKL;","ASDFJKL;"],["QWERTYUIOP","ASDFFJJKL;"],["VM","FJ"]]) {
    for (const [i,to] of [...letters].entries()) {
      for (const [reach,press] of [[0,0],[0.2,0],[0.5,0],[0.8,0],[1,0],[1,0.6],[1,1]]) {
        const args = [anchors,bases[i],to,reach,Math.sin(reach*Math.PI),press];
        for (const mesh of [js,wasm,jsGPU,wasmGPU]) mesh.build(...args);
        for (const mesh of [wasm,jsGPU,wasmGPU]) assert.deepEqual(mesh.faces,js.faces);
        assert.equal(jsGPU.points.byteLength,8576);
        assert.equal(js.points.length,268*sides*7);
        maxError=Math.max(maxError,compare(js.points,wasm.points,to),compare(jsGPU.points,wasmGPU.points,to));
        poses++;
      }
    }
  }
  for (const mesh of [jsGPU,wasmGPU]) {
    checkLowerRow(mesh,"F","V");
    checkLowerRow(mesh,"J","M");
  }
  console.log(poses+" poses, "+js.points.length/7+" vertices, "+js.faces.length/3+" triangles, max error "+maxError);
}
(async()=>{for (const sides of [12,24,48,96,192]) await check(sides);})()
  .catch(e=>{console.error(e);process.exitCode=1});
