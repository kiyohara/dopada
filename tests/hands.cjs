// node tests/hands.cjs   ブラウザや GPU を使わず、同じ姿勢の全頂点・断面・接続を照合する。
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const read = name => fs.readFileSync(path.join(__dirname,name),"utf8");
const {createJsHands,createWasmHands} = new Function(
  read("../public/wasm/glass.wasm.js")+read("../public/js/glass.js")+"\nreturn {createJsHands,createWasmHands}"
)();

const anchors = {};
["ASDFGHJKL;","QWERTYUIOP"].forEach((row,n)=>[...row].forEach((key,i)=>{
  anchors[key] = [(222.5-21*n+i*95)/98,3.25-n];
}));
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
  for (const [letters,bases] of [["ASDFJKL;","ASDFJKL;"],["QWERTYUIOP","ASDFFJJKL;"]]) {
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
  console.log(poses+" poses, "+js.points.length/7+" vertices, "+js.faces.length/3+" triangles, max error "+maxError);
}
(async()=>{for (const sides of [12,24,48,96,192]) await check(sides);})()
  .catch(e=>{console.error(e);process.exitCode=1});
