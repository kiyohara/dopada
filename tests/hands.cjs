// node tests/hands.cjs   ブラウザや GPU を使わず、同じ姿勢の全頂点・断面・接続を照合する。
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const read = name => fs.readFileSync(path.join(__dirname,name),"utf8");
const perfLab = {gameGPU(){}, build(...args){this.engine.build(...args); return this.engine;}};
const {createGlass,createJsHands,createWasmHands} = new Function("perfLab",
  read("../public/wasm/glass.wasm.js")+read("../public/js/glass.js")+"\nreturn {createGlass,createJsHands,createWasmHands}"
)(perfLab);

const anchors = {};
const lowerRow = ["ZXCVBNM","ASDFFJJ"];
const horizontal = ["GH","FJ"];
const numbers = ["1234567890","ASDFFJJKL;"];
const rows = [["ASDFJKL;","ASDFJKL;"],horizontal,["QWERTYUIOP","ASDFFJJKL;"],lowerRow,numbers];
for (const [row,x,y] of [["1234567890",120,84],["ASDFGHJKL;",182,278],["QWERTYUIOP",161,180],[lowerRow[0],230,376]]) {
  [...row].forEach((key,i)=>anchors[key]=[(x+40.5+i*95)/98,(y+40.5)/98]);
}

// 金色の指の先端断面を本番の頂点シェーダーと同じ角度で投影する。
function checkReach(mesh,from,to) {
  mesh.build(anchors,from,from,0,0,0);
  const home=mesh.points.slice();
  let tip=0;
  while (tip<home.length && home[tip+5]!==1) tip+=8;
  assert.ok(tip<home.length,from+" の指先が見つからない");
  if (to==="G" || to==="H") {
    assert.equal(tip<home.length/2,to==="G",to+" の左右");
    assert.equal(Math.sign(anchors[to][0]-anchors[from][0]),to==="G" ? 1 : -1,to+" の移動方向");
  }
  assert.ok(Math.abs(home[tip]-anchors[from][0])<.001,from+" の出発位置");
  // ホームでは印字の下に待機。小指の先はキーの下縁にかかる。
  const rest=home[tip+1]-.145*home[tip+2]-anchors[from][1];
  assert.ok(rest>.2 && rest<40.5/98+(from==="A" ? .02 : 0),from+" の待機位置");
  for (const [reach,press] of [[0,0],[.25,0],[.5,0],[.75,0],[1,0],[1,1],[.75,0],[.5,0],[.25,0],[0,0]]) {
    mesh.build(anchors,from,to,reach,Math.sin(Math.PI*reach),press);
    const p=mesh.points;
    if (!reach) assert.deepEqual(p,home,to+" の出発・復帰姿勢");
    assert.equal(p[tip+5],1,to+" の指の強調");
    const [x,y]=anchors[to];
    const expectedX=home[tip]+(x-home[tip])*reach;
    assert.ok(Math.abs(p[tip]-expectedX)<.001,to+" の横位置");
    if (to==="G" || to==="H") {
      const projected=p[tip+1]-.145*p[tip+2]-y;
      assert.ok(projected>.17 && projected<40.5/98,to+" の横移動中の刻印と下縁 "+projected);
    }
    if (reach!==1) continue;
    const offset=p[tip+1]-.145*p[tip+2]-y;
    // キーの中心から下端までが 40.5/98。押下時は接触の光輪と重なる。
    assert.ok(offset>.2 && offset<40.5/98,to+" の縦位置 "+offset);
    if (press) assert.ok(Math.abs(offset-.32)<.02,to+" の接触位置 "+offset);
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

// 通常の描画入口を通り、WebGLに渡す直前のバッファを照合する。
function checkFollow(meshes) {
  const draws=meshes.map(()=>createGlass({}, {begin(){}, draw(){}}));
  const base=createJsHands(meshes[0].sides,true);
  for (const [letters,bases] of rows) {
    for (const [k,to] of [...letters].entries()) {
      const from=bases[k], right="JKL;".includes(from);
      const active=(right ? ";LKJ" : "ASDF").indexOf(from);
      const start=(right ? 132 : 0)+21;
      const offsets=Array.from({length:4},(_,i)=>8*(start+i*22+(i>active ? 4 : 0)));
      let approach, peak;
      for (const phase of [0,.025,.14,.29,.32,.42,.48,.61,.76,.94,.97,1]) {
        const smooth=x=>(1-Math.cos(Math.PI*Math.max(0,Math.min(1,x))))/2;
        const reach=smooth(phase/.29)-smooth((phase-.66)/.28);
        const pressure=smooth((phase-.3)/.12)-smooth((phase-.56)/.1);
        base.build(anchors,from,to,reach,Math.sin(reach*Math.PI),pressure);
        draws.forEach((draw,i)=>{
          perfLab.engine=meshes[i];
          assert.equal(draw(anchors,from,to,phase,0,1,16,12),pressure);
          assert.deepEqual(meshes[i].faces,base.faces);
        });
        const [js,wasm,jsGPU,wasmGPU]=meshes;
        compare(js.points,wasm.points,to);
        compare(jsGPU.points,wasmGPU.points,to);
        const p=jsGPU.points;
        // 変更を許すのは同じ手の非担当3指の中心だけ。半径・材質・接続も固定。
        const expected=base.points.slice();
        for (const [i,offset] of offsets.entries()) {
          if (i===active || from===to || phase===0 || phase===1) continue;
          if (phase===.025) assert.equal(p[offset+2]>expected[offset+2],Math.abs(i-active)===1);
          if (phase===.48) {
            assert.ok(p[offset+2]>expected[offset+2] && p[offset+2]<.72);
            if (letters===numbers[0]) assert.ok(p[offset+1]<expected[offset+1]);
          }
          for (let j=offset;j<offset+22*8;j+=8) expected.set(p.subarray(j,j+3),j);
        }
        assert.deepEqual(p,expected);
        if (from===to) continue;
        const near=offsets[active===0?1:active-1];
        if (phase===.29) approach=p.slice(near,near+2);
        if (phase===.32) assert.notDeepEqual(approach,p.slice(near,near+2));
        if (phase===.42) peak=p.slice(near,near+3);
        if (phase===.61) assert.deepEqual(peak,p.slice(near,near+3));
        if (phase===.97) assert.ok(p[near+2]>.32);
      }
    }
  }
}

async function check(sides) {
  const js=createJsHands(sides), wasm=await createWasmHands(sides);
  const jsGPU=createJsHands(sides,true), wasmGPU=await createWasmHands(sides,true);
  let maxError=0,poses=0;
  for (const [letters,bases] of rows) {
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
  for (const [letters,bases] of [lowerRow,horizontal]) {
    for (const [i,to] of [...letters].entries()) {
      for (const mesh of [jsGPU,wasmGPU]) checkReach(mesh,bases[i],to);
    }
  }
  checkFollow([js,wasm,jsGPU,wasmGPU]);
  console.log(poses+" poses, "+js.points.length/7+" vertices, "+js.faces.length/3+" triangles, max error "+maxError);
}
(async()=>{for (const sides of [12,24,48,96,192]) await check(sides);})()
  .catch(e=>{console.error(e);process.exitCode=1});
