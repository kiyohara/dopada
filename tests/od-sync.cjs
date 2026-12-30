// node tests/od-sync.cjs [Chrome実行ファイル]
"use strict";
const assert=require("node:assert/strict");
const vm=require("node:vm"), fs=require("node:fs");
const {checkInChrome}=require("./results.cjs");
const {records}=require("./drive-flow.cjs");
const game={};
for (const file of ["drive","boss"])
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/"+file+".js"),"utf8"),game);

// 登場打から次の交代（または完走）までの区間を数える。最後の正解は完走演出。
for (const total of [24,28,30,32,100,200,216]) {
  const arena=total>=100;
  const plan=arena ? game.bossDrive(total) : game.islandDrive(total);
  assert.equal(plan.length,arena?20:8);
  assert.equal(plan[0].at,0);
  assert.ok(plan.every((p,i)=>p.level===i+1 && p.span>0 && p.full===(i===plan.length-1)));
  const spans=[];
  for (let stars=0;stars<=138;stars++) {
    const team=game.driveLineup(stars,arena);
    const expected=stars<8 ? [] : [stars<28?"dragon":"crown"];
    if(stars>=15) expected.push("whale");
    if(stars>=26) expected.push("manta");
    if(stars>=38) expected.push("lion");
    assert.deepEqual(Array.from(team,s=>s.partner),expected);
    const levels=expected.length===4 ? (arena?[2,8,14,19]:[2,4,6,8]) : expected.length===3 ? (arena?[2,10,19]:[2,5,8]) : (arena?[2,14]:[2,6]);
    assert.deepEqual(Array.from(team,s=>s.entryLevel),levels.slice(0,expected.length));
    if(!team.length) continue;
    const lengths=Array.from(team,()=>0);
    for(let i=plan[1].at;i<total;i++) {
      const od=plan.findLast(step=>step.at<=i);
      lengths[team.findLastIndex(s=>s.entryLevel<=od.level)]++;
    }
    // 4体では既存のOD境界を維持する。アリーナは終盤の間隔が短い。
    if(team.length<4) assert.ok(Math.max(...lengths)-Math.min(...lengths)<=2);
    else assert.deepEqual(lengths,arena ?
      [8,56,104,136,200].slice(1).map((n,i)=>Math.round(n*total/200)-Math.round([8,56,104,136][i]*total/200)) :
      [plan[3].at-2,plan[5].at-plan[3].at,plan[7].at-plan[5].at,total-plan[7].at]);
    if(spans[team.length-1]) assert.deepEqual(lengths,spans[team.length-1]);
    spans[team.length-1]=lengths;
  }
  console.log(total+"打",spans.map(ns=>ns.join("+")).join(" / "));
}

checkInChrome(async({seeds,send,load,run})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  // 進化の前後で交代の位置を変えず、登場直後に中断しても登場音を重ねない。
  for(const stars of [7,8,15,23,24,25,26,27,28,31,32,37,38,39,40]) {
    const scores=records(Math.ceil(stars/3));
    scores[Object.keys(scores).at(-1)]=(stars-1)%3+1;
    seeds.splice(0,seeds.length,{name:"Test0",growth:{v:1,floor:{}},world:0,records:scores});
    await load(true);
    const arrivals=await run((ui,stars)=>{
      const entries=[], sound=window.dopadaSound;
      window.dopadaSound=(type,data)=>{
        if(data.arrival) entries.push([type,data.count,data.arrival]);
        sound(type,data);
      };
      const open=()=>{ ui.click("#lab"); ui.click("[data-battle=training]"); };
      open();
      ui.click("#bossModes button");
      for(let n=1;n<=100;n++) {
        ui.press(ui.nextKey());
        if(n===4) {
          ui.click("#back"); ui.click("#bossLeave"); open(); ui.click("#bossContinue");
          if(+ui.text("#count")!==n || document.body.matches(".dragon")!==(stars>=8 && stars<28) ||
            document.body.matches(".crown")!==(stars>=28)) throw Error("中断前の編成 "+stars);
        }
      }
      return entries;
    },stars);
    const expected=stars<8 ? [] : [["hit",4,stars<28?"dragon":"crown"]];
    if(stars>=15) expected.push(["hit",stars>=38?28:stars>=26?36:52,"whale"]);
    if(stars>=26) expected.push(["hit",stars>=38?52:68,"manta"]);
    if(stars>=38) expected.push(["hit",68,"lion"]);
    assert.deepEqual(arrivals,expected);
  }
  console.log("模擬戦の解放・進化・中断と続き OK");
  for(const [battle,total] of [["",24],["training",100],["keys",200],["eclipse1",200],["words",216]]) {
    seeds.splice(0,seeds.length,{name:"Test0",growth:{v:1,floor:{}},world:0,records:records(20)});
    await load(true);
    await run((ui,battle,total)=>{
      const logs=[];
      for(const name of ["dopadaSound","dopadaLight"]) {
        const original=window[name], events=[];
        logs.push(events);
        window[name]=(type,data)=>{
          events.push([type,data.arrival,data.od?.level,data.up]);
          original(type,data);
        };
      }
      if(battle) {
        ui.click("#lab");if(battle!=="training") ui.click("#arenaBoss");ui.click("[data-battle="+battle+"]");ui.click("#bossModes button");
      } else {
        const first=document.querySelector('[data-stage="0-0"]');
        if(first.getAttribute("aria-pressed")!=="true") first.click();
        ui.click("#start");ui.click("#modes button");
      }
      let last=1, armor=0;
      const entries=battle ? {2:"crown",8:"whale",14:"manta",19:"lion"} : {2:"crown",4:"whale",6:"manta",8:"lion"};
      for(let i=1;i<=total;i++) {
        ui.press(ui.nextKey());
        const level=Number(ui.text("#lv").match(/\d+/)[0]);
        const arrived=level!==last && entries[level] || "";
        for(const events of logs) {
          const [type,arrival,od,up]=events.at(-1);
          if(type!==(i===total?"finish":"hit") || arrival!==arrived || od!==level || up!==(level!==last))
            throw Error([battle,i,type,arrival,arrived,od,level,up].join(" "));
        }
        if(i===total) break;
        const lead=Object.keys(entries).filter(k=>k<=level).at(-1);
        const cast=["dragon","crown","whale","manta","lion"].filter(k=>document.body.classList.contains(k));
        if(cast.join()!==(entries[lead]||"")) throw Error("主役 "+battle+i+" "+cast);
        const broken=document.querySelectorAll(".bossPlate.broken").length;
        if(battle && (broken!==[4,9,14,20].filter(v=>v<=level).length || (level===last && broken!==armor)))
          throw Error("装甲 "+battle+i);
        if(arrived) {
          ui.press(ui.nextKey()==="a"?"s":"a");
          if(logs.some(events=>events.at(-1)[0]!=="miss" || events.at(-1)[1]!=="")) throw Error("誤打で再入場");
        }
        last=level;
        armor=broken;
      }
      for(const events of logs) if(events.filter(e=>e[1]).length!==4) throw Error("登場通知の重複");
    },battle,total);
    console.log(battle||"通常","OD・主役・音と光の通知 OK");
  }
});
