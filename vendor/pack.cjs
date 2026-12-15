// Usage: node vendor/pack.cjs /path/to/three /path/to/terser
// The arguments are extracted npm package directories. No install or build is needed to play.
const fs = require("node:fs");
const vm = require("node:vm");
const [three,terser] = process.argv.slice(2);
const read = f => fs.readFileSync(f,"utf8");
const context = {};
vm.runInNewContext(read(terser+"/dist/bundle.min.js"),context);
const source = "const THREE=(()=>{const exports={};"+read(three+"/build/three.cjs")+"\nreturn exports;})();";
context.Terser.minify(source,{compress:false,mangle:true,format:{comments:false}}).then(({code})=>{
  const license = read(three+"/LICENSE");
  fs.writeFileSync(__dirname+"/../public/vendor/three.min.js","/*! Three.js r180\n"+license+"*/\n"+code+"\n");
});
