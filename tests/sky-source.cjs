// node tests/sky-source.cjs [Chrome実行ファイル]
"use strict";
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const vm = require("node:vm");
const {checkInChrome} = require("./results.cjs");
const root = path.resolve(__dirname, "../public");
const read = name => fs.readFileSync(path.join(root, name), "utf8");

// 採用した GLB 原本の SHA-256。配信用 JS から期待値を作り直さない。
const originals = [
  ["dragon", 1, "08bace505b9df15045839ca8966f7eb53f0067f45cca9d0ac6830dc73cb3bce9"],
  ["dragon", 2, "0f39846b03b3b93fcdf4f164d468e1197bb5041ccd8d33c73853803c605a5637"],
  ["dragon", 3, "de423639e7db2759cad7bd8cbd030a9a4957f6649338e19639844a6ce4bfc59a"],
  ["whale", 1, "7a896f2e46d68dbfa89a14a2a3424fefa1c367acf70da0b03187d4e726dce799"],
  ["whale", 2, "390d0f26654df945ba5754d9ea835895b56b29f98d499344091af1d87b0c8586"],
  ["whale", 3, "8faa487146908440313781f30a927759cda78787fa27ba62a11139453289c849"],
  ["manta", 1, "e4c592cce087eefb2ad3c92e8a55e1604d7937816a3ae8cc15abcc3700aacb05"],
  ["manta", 2, "3cd75a980da43f6bf536f7069f4bf651a5e09996a4ad3f1aac3660693f65a8d0"],
  ["manta", 3, "616b2db0b1e302efaacd0bf0346ad27e5ce73c3b852a47968eb055440cb32e80"],
];
const paths = originals.map(([kind, rank]) => kind + "-" + rank + ".js");
assert.deepEqual(fs.readdirSync(path.join(root, "assets/companions")).sort(), [...paths].sort());
for (const [i, [, , hash]] of originals.entries()) {
  const text = read("assets/companions/" + paths[i]);
  const encoded = text.match(/^document\.currentScript\.skyBytes="([A-Za-z0-9+/]+=*)";\n$/);
  assert.ok(encoded, "データ以外のコードを含めない");
  const bytes = Buffer.from(encoded[1], "base64");
  assert.ok(bytes.toString("base64") === encoded[1], "正規のBase64");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, paths[i]);
}
const html = read("index.html");
const order = [...html.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(m => m[1]);
const modules = ["rig","source","fire","ocean","stage","meter","cast"].map(name => "js/sky-" + name + ".js");
const relevant = ["vendor/three.min.js", ...modules, "js/sky3d.js"];
assert.deepEqual(order.filter(name => relevant.includes(name)), relevant);
assert.ok(html.includes('<link rel="stylesheet" href="css/sky-meter.css">'));
assert.ok(!html.includes("assets/companions/"), "起動時に原版を一括取得しない");

// 実時間を待たずに時間切れを発生させ、先の応答が再試行に混ざらないことを確認。
async function timeout() {
  const calls = [], window = {};
  let expire;
  const context = vm.createContext({window, atob, Uint8Array, document:{
    head:{appendChild:node => calls.push(node)}, createElement:() => ({remove(){ this.removed = true; }})
  }, setTimeout(fn, ms) { assert.ok(ms > 0 && ms <= 30000); expire = fn; }, clearTimeout(){}});
  vm.runInContext(read("js/sky-source.js"), context);
  const {load} = window.skySource;
  for (const args of [["crown",1],["__proto__",2],["dragon",4],["whale",0],["manta","1"],["dragon",1.5]]) {
    await assert.rejects(load(...args), {name:"RangeError"});
  }
  assert.equal(calls.length, 0);
  const first = load("dragon", 1);
  assert.equal(first, load("dragon", 1));
  expire();
  await assert.rejects(first, /時間切れ/);
  assert.ok(calls[0].removed && !calls[0].onload);
  const second = load("dragon", 1);
  assert.equal(calls.length, 2);
  context.document.currentScript = calls[0];
  vm.runInContext(read(calls[0].src), context);
  assert.equal(calls[1].skyBytes, undefined);
  context.document.currentScript = calls[1];
  vm.runInContext(read(calls[1].src), context);
  calls[1].onload();
  assert.equal(createHash("sha256").update(new Uint8Array(await second)).digest("hex"), originals[0][2]);
}

async function inspect(_ui, models, retry) {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const {load} = window.skySource;
  if (retry) {
    // このページの先頭2要求は404、次いで同じ長さの破損データ。
    for (let i = 0; i < 2; ++i) {
      const failed = await load("dragon", 1).then(() => false, () => true);
      check(failed, "取得失敗を成功として記憶");
    }
    // 従来の Safari と同じ atob 経路も通す。
    Object.defineProperty(Uint8Array, "fromBase64", {value:undefined, configurable:true});
  }
  const jobs = models.map(([kind, rank]) => {
    const first = load(kind, rank);
    check(first === load(kind, rank), "並行取得が重複");
    return first;
  });
  const buffers = await Promise.all(jobs);
  for (const [i, [kind, rank, expected]] of models.entries()) {
    const bytes = buffers[i];
    check(bytes instanceof ArrayBuffer && bytes === await load(kind, rank), "キャッシュ");
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,"0")).join("");
    check(hex === expected, "読込後の原版不一致 " + kind + rank);
    const rig = readCinemaRig(THREE, bytes);
    const scene = new THREE.Scene();
    scene.add(rig.root);
    const meshes = [];
    rig.root.traverse(node => { if (node.isSkinnedMesh) meshes.push(node); });
    check(meshes.length && rig.duration > 7.9, "リグの生成");
    const bones = () => meshes[0].skeleton.boneMatrices.slice();
    const start = bones();
    rig.seek(rig.duration / 2);
    check(bones().some((v, j) => Math.abs(v - start[j]) > 0.001), "骨の移動");
    rig.seek(0);
    check(bones().every((v, j) => v === start[j]), "姿勢の復元");
    rig.dispose();
    check(!scene.children.length, "シーンからの解放");
  }
  check(!document.querySelector('script[src*="assets/companions/"]'), "要素の残留");
}

// HTTP はループバックに限定。サブパスの読込に必要なファイルだけを返す。
checkInChrome(async ({send, read:evaluate, run, delay}) => {
  await timeout();
  await run(inspect, originals, false);
  const prefix = "/test/dopada/";
  const counts = new Map();
  const scripts = relevant.slice(0, 3);
  const server = http.createServer(({url}, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (url === prefix) {
      res.setHeader("Content-Type", "text/html");
      return res.end(scripts.map(s => '<script defer src="' + s + '"></script>').join(""));
    }
    const name = url.slice(prefix.length);
    const model = paths.find(file => name === "assets/companions/" + file);
    if (!url.startsWith(prefix) || (!model && !scripts.includes(name))) return res.writeHead(404).end();
    let body = read(name);
    if (model) {
      const n = (counts.get(model) || 0) + 1;
      counts.set(model, n);
      if (model === paths[0] && n === 1) return res.writeHead(404).end();
      if (model === paths[0] && n === 2) body = body.replace(/="./, '="A');
    }
    res.setHeader("Content-Type", "text/javascript");
    res.end(body);
  });
  try {
    await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port + prefix;
    await send("Page.navigate", {url});
    const ready = 'location.href === ' + JSON.stringify(url) + ' && document.readyState === "complete" && !!window.skySource';
    for (let i=0; i<100 && !await evaluate(ready); i++) await delay(30);
    assert.ok(await evaluate(ready), "サブパスの起動");
    assert.equal(counts.size, 0, "要求前の取得");
    await run(inspect, originals, true);
    assert.deepEqual(paths.map(name => counts.get(name)), [3,1,1,1,1,1,1,1,1]);
    console.log("原版9形態のSHA-256・直接起動・サブパス・遅延取得・再試行・リグ OK");
  } finally {
    server.close();
  }
});
