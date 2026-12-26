// 展開済みの npm パッケージを使う。--check では配信用ファイルを書き換えない。
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function read(root, file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function requireVersion(root, name, version) {
  const pkg = JSON.parse(read(root, "package.json"));
  if (pkg.name !== name || pkg.version !== version) throw Error(name+"@"+version+" が必要です");
}

async function pack(args) {
  const check = args[0] === "--check";
  if (check) args.shift();
  if (args.length !== 2 || args.some(arg => arg.startsWith("-"))) {
    throw Error("usage: node vendor/pack.cjs [--check] THREE_DIR TERSER_DIR");
  }
  const [three, terser] = args;
  requireVersion(three, "three", "0.180.0");
  requireVersion(terser, "terser", "5.44.1");
  const license = read(three, "LICENSE");
  const context = {};
  vm.runInNewContext(read(terser, "dist/bundle.min.js"), context);
  const source = "const THREE=(()=>{const exports={};"+read(three, "build/three.cjs")+"\nreturn exports;})();";
  const {code} = await context.Terser.minify(source, {compress:false, mangle:true, format:{comments:false}});
  const output = Buffer.from("/*! Three.js r180\n"+license+"*/\n"+code+"\n");
  const file = path.join(__dirname, "../public/vendor/three.min.js");
  if (check) {
    if (!fs.readFileSync(file).equals(output)) throw Error("three.min.js が許諾文を含めて一致しません");
    console.log("three.min.js 一致");
  } else {
    fs.writeFileSync(file, output);
  }
}

pack(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
