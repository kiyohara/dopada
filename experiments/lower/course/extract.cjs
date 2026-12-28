// node extract.cjs [--write]  出題定義のみを読み、保存処理やゲームループは起動しない。
"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const code=name=>read("public/js/"+name+".js");
const game=code("game");
function part(begin,end){
  const i=game.indexOf(begin),j=game.indexOf(end,i);
  assert.ok(i>=0 && j>i,begin+" の抽出範囲");
  return game.slice(i,j);
}
const definitions=["phrases","voyage","story","romaji","twin-world"].map(code);
const setup=`
  const buttonStub={cloneNode(){return this},dataset:{},querySelector(){return {}},append(){}};
  const $=()=>buttonStub,selected=0,won=()=>false;
  let seed=7;
  Math.random=()=> (seed=seed*16807%2147483647)/2147483647;
`;
function collect(){
  return worlds.flatMap(({name:world,stages},index)=>stages.map(stage=>{
    const s=stage.pool?romaji.recall({},stage):stage;
    const display=v=>s.twin?v:v.toLowerCase();
    const input=display(questions(s).join(""));
    let units,groups;
    if(s.romaji){
      groups=s.readings;
      units=s.romaji==="phrase"
        ? phrases.course(s).sentences.flatMap(line=>line.units.flatMap(word=>word.letters.map(t=>t.kana)))
        : Array.from(groups.join(""));
    }else{
      units=Array.from(input);
      groups=s.groups || (s.steps ? [...s.steps,...(s.solo||"")] : units);
      groups=groups.map(display);
    }
    return {id:s.id,w:index+1,world,name:s.name,skill:s.practice||s.intro||s.tip,
      n:lengthOf(stage),input,groups,units,focus:s.focus,recall:!!(s.pool||s.recall),
      spell:s.romaji?s.steps.map(display):undefined,random:!!s.pool||s.keys?.length===10};
  }));
}
const data=vm.runInNewContext([setup,...definitions,part("const sky =","const atlas ="),
  part("function lengthOf(","let hintTimer"),"("+collect+")()"].join("\n"),{},{timeout:2000});
const table=[...read("docs/game/progression.md").matchAll(/^\| (\d+) \| ([^|]+) \| (\d+) \|/gm)];
assert.equal(data.length,46);
assert.equal(table.length,46);
assert.equal(new Set(data.map(s=>s.id)).size,46);
data.forEach((s,i)=>{
  assert.deepEqual([i+1,s.name,s.n],[+table[i][1],table[i][2],+table[i][3]]);
  assert.equal(s.input.length,s.n);
  assert.equal((s.spell||s.groups).join(""),s.input);
  if(s.spell){
    assert.equal(s.units.length,s.spell.length);
    assert.equal(s.units.join(""),s.groups.join("").replaceAll(" ",""));
  }
});
const bundle='"use strict";\n// extract.cjs で生成。1行1島。\nconst courseData=[\n'+
  data.map(row=>"  "+JSON.stringify(row)).join(",\n")+"\n];\n";
const target=path.join(__dirname,"data.js");
if(process.argv.includes("--write")) fs.writeFileSync(target,bundle);
assert.ok(fs.readFileSync(target,"utf8")===bundle,"出題が変わりました。内容を確認して --write で再生成してください");
console.log("46島の名称・規定打数・出題列 OK",data.reduce((n,s)=>n+s.n,0),"打");
