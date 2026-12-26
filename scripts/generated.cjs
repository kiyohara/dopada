// 既存の生成物と対応する入力のずれをオフラインで検出する。
// 更新時は両ジェネレーターの --check で再現を確認してから該当行だけを更新する。
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {createHash} = require("node:crypto");
const read = file => fs.readFileSync(path.resolve(__dirname, "..", file));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const pins = {
  "hands/glass.rs": "093ce594bae1365de5800a9c7194926438091d64b6275bbb5ed8151a05d3e311",
  "hands/build.sh": "d0d7fe86161e8ec7ccbadd8c68a7d393bdbc5856d5632c45c5f321d1fc3cb0b0",
  "public/wasm/glass.wasm.js": "8a261f2d40e2ed8cb4da39e452ecfad29f1d48335320863535570787150e99a6",
  "vendor/pack.cjs": "f37786f032ee3b442a26106e59eab5281ca59957ce03801a25a0477668ae1666",
  "public/vendor/three.min.js": "c8f4e74c3994eb3ab996e8e7609b76180b33c92af7ef06d71b68295ec3bdb392",
};
const licenseHash = "bfe119ea4fd413f5f7ca3fcd63adb0c4a073ed39daa2fe7d3e6b769e21272601";

function verify() {
  const wasm = read("public/wasm/glass.wasm.js").toString();
  const match = wasm.match(/^\/\/ Generated from hands\/glass.rs by hands\/build.sh\nconst glassBinary = "([A-Za-z0-9+/]+=*)";\n$/);
  if (!match || !WebAssembly.validate(Buffer.from(match[1], "base64"))) {
    throw Error("glass.wasm.js の形式または Wasm が不正です");
  }

  const three = read("public/vendor/three.min.js").toString();
  const header = three.match(/^\/\*! Three\.js r180\n([\s\S]*?)\*\/\n/);
  if (!header || digest(header[1]) !== licenseHash) throw Error("Three.js r180 の MIT 許諾文が一致しません");
  // コードは照合済みのバイト列だけを読み込む。
  for (const [file, hash] of Object.entries(pins)) {
    if (digest(read(file)) !== hash) throw Error(file+" の変更を検出。生成手順と成果物を再照合してください");
  }
  if (vm.runInNewContext(three+"\nTHREE.REVISION", {AbortController}, {timeout:5000}) !== "180") {
    throw Error("THREE.REVISION が一致しません");
  }
  console.log("生成元・生成手順・同梱ファイルの固定値、Wasm 形式、Three.js の版・許諾文 OK");
}

try {
  verify();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
