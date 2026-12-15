// node hands/check.cjs   ブラウザや GPU を使わず、同じ姿勢の全頂点を照合する。
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const read = name => fs.readFileSync(path.join(__dirname,name),"utf8");
const {createJsHands,createWasmHands} = new Function(
  read("glass.wasm.js")+read("../glass.js")+"\nreturn {createJsHands,createWasmHands}"
)();

async function check() {
  const js = createJsHands(), wasm = await createWasmHands();
  const rows = ["ASDFGHJKL;","QWERTYUIOP"];
  const anchors = {};
  rows.forEach((row,n)=>[...row].forEach((key,i)=>{
    anchors[key] = [(222.5-21*n+i*95)/98,3.25-n];
  }));
  let maxError=0,poses=0;
  for (const [letters,bases] of [["ASDFJKL;","ASDFJKL;"],[rows[1],"ASDFFJJKL;"]]) {
    for (const [i,to] of [...letters].entries()) {
      for (const [reach,press] of [[0,0],[0.2,0],[0.5,0],[0.8,0],[1,0],[1,0.6],[1,1]]) {
        const args = [anchors,bases[i],to,reach,Math.sin(reach*Math.PI),press];
        js.build(...args);
        wasm.build(...args);
        assert.deepEqual(wasm.faces,js.faces);
        assert.equal(wasm.points.length,js.points.length);
        for (let j=0;j<js.points.length;j++) {
          const diff = Math.abs(wasm.points[j]-js.points[j]);
          if (!(diff <= 0.00001)) assert.fail(to+" reach="+reach+" position="+j+" error="+diff);
          maxError=Math.max(diff,maxError);
        }
        poses++;
      }
    }
  }
  console.log(poses+" poses, "+js.points.length/7+" vertices, "+js.faces.length/3+" triangles, max error "+maxError);
}
check().catch(e=>{console.error(e);process.exitCode=1});
