// 本番の先読みで Image に渡す全パスを取得。ネットワークも DOM も使わない。
"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(process.argv[2], "utf8");
const paths = vm.runInNewContext(source + `
  const paths = [];
  const $ = () => null;
  class Image { set src(path) { paths.push(path); } }
  const course = createRomaji();
  for (const id of Object.keys(course.lessons)) course.preload(id);
  paths;
`, {}, {timeout: 2000});
if (new Set(paths).size < 18 || paths.some(p => !/^assets\/romaji-[a-z]+\.svg$/.test(p))) {
  throw Error("語の先読み画像が不足しているかパスが不正です");
}
console.log(JSON.stringify(paths));
