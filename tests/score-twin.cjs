// Chromeで実際の合成を通し、音声時計だけを進めて遅打ちと連打を再現。
"use strict";
const {checkInChrome}=require("./results.cjs");
const fs=require("node:fs");
function inspect(source){
  function check(ok,label){if(!ok) throw Error(label);}
  const win=new EventTarget(),doc=new EventTarget(),ticks=new Set(),live=new Set(),played=[];
  let now=0;
  const ctx=new OfflineAudioContext(2,1,24000);
  win.AudioContext=function(){
    return {state:"running",get currentTime(){return now;},destination:ctx.destination,
      createBuffer:(...args)=>ctx.createBuffer(...args),
      createGain:()=>ctx.createGain(),createWaveShaper:()=>ctx.createWaveShaper(),
      createBufferSource(){
        return {
          connect(node){this.level=node.gain?.value ?? 1;return node;},
          start(at){this.at=at;live.add(this);played.push(this);},
          stop(end=now){this.end=end;},
          disconnect(){live.delete(this);}
        };
      }
    };
  };
  function advance(seconds){
    const until=now+seconds;
    while(now<until){
      now=Math.min(until,now+.045);
      for(const node of live) if(node.end<=now){live.delete(node);node.onended?.();}
      for(const fn of ticks) fn();
      check(live.size<=24 && ticks.size<=1,"重複");
    }
  }
  new Function("window","document","setInterval","clearInterval",source)(
    win,doc,fn=>{ticks.add(fn);return fn;},fn=>ticks.delete(fn));
  const cue=win.dopadaSound,score=win.dopadaScore;
  const quiet=()=>check(!ticks.size && !live.size,"停止後の残音");
  cue("start",{world:6});advance(.2);quiet();
  cue("enable",{active:false});
  function song(name,settings,frames,bars){
    const peak={level:5,od:{level:settings.boss?20:8,intensity:1}};
    const run=drive=>{
      const next=score.music(ctx,name);
      let energy=0,max=0,stereo=0;
      for(let i=0;i<bars*16*2;i++){
        const b=next(drive);
        check(b.length===frames && b.sampleRate===24000,"テンポ");
        const l=b.getChannelData(0),r=b.getChannelData(1);
        let sum=0;
        for(let j=0;j<frames;j++){
          sum+=l[j]**2+r[j]**2;
          stereo+=(l[j]-r[j])**2;
          max=Math.max(max,Math.abs(l[j]),Math.abs(r[j]));
        }
        check(sum>0,"途切れ");
        energy+=sum;
      }
      check(max<.62 && stereo>1,"波形");
      return energy;
    };
    check(run(8)>run(1)*1.2,"ODの展開");
    played.length=0;
    cue("start",settings);
    advance(1);
    for(let i=1;i<=64;i++){
      cue("hit",{...peak,up:i===1,combo:i,tone:"mechanical",word:i%3===0});
      advance(.04);
    }
    const blocks=played.filter(v=>v.buffer.length===frames);
    check(blocks.length>32,"伴奏が未接続");
    const first=score.music(ctx,name)(1).getChannelData(0);
    check(first.every((x,i)=>x===blocks[0].buffer.getChannelData(0)[i]),"選曲");
    for(let i=1;i<blocks.length;i++)
      check(Math.abs(blocks[i].at-blocks[i-1].at-frames/24000)<1e-6,"拍のずれ");
    cue("pause");quiet();
    cue("resume",{active:true,...peak,...settings});advance(.4);
    check([...live].some(v=>v.buffer.length===frames),"再開");
    cue("disable");quiet();
    cue("enable",{active:true,...peak,...settings});advance(.4);
    check([...live].some(v=>v.buffer.length===frames),"音ON");
    cue("finish",{tone:"blade"});cue("finish",{tone:"blade"});
    const ends=played.filter(v=>v.buffer===score.get(ctx,name+"Finish"));
    check(ends.length===1 && ends[0].at-now>=.21 && !ticks.size,"最後の打鍵と終止");
    advance(2);quiet();
    cue("start",{music:name});advance(.25);
    check([...live].some(v=>v.buffer.length===frames),"再挑戦");
    doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));quiet();
    doc.hidden=false;cue("stop");quiet();
  }
  song("twin",{world:6},2400,4);
  song("orrery",{boss:true,music:"orrery"},2250,8);

  // 通知だけ差し替え、編成と音の境界を独立に検査する。
  const voice=score.get(ctx,"lion");
  const calls=()=>played.filter(v=>v.buffer===voice);
  const promote={level:5,od:{level:19,intensity:18/19},up:true,arrival:"lion",stars:117,levels:{lion:4}};
  for(const music of ["orrery","twin","amber",""]){
    const settings={music,boss:music==="orrery",world:2};
    played.length=0;
    cue("start",settings);
    advance(.3);
    cue("hit",{...promote,stars:104,levels:{lion:0}});
    cue("miss",promote);
    cue("hit",{...promote,up:false});
    cue("pause");
    cue("resume",{...settings,...promote,active:true});
    check(!calls().length,"解放前・誤打・継続・再開");
    for(const [stars,lion] of [[38,1],[117,4]]){
      cue("start",settings);advance(.25);
      const data={...promote,stars,levels:{lion}};
      cue("hit",data);advance(.07);cue("hit",data);
      check(calls().length===(stars===38?1:2),"登場の重複 "+music);
      check([...live].some(v=>v.buffer===voice),"登場直後の音切れ");
      cue("stop");quiet();
    }
    check(calls()[1].level>calls()[0].level,"日食咆哮");
  }
  return "練習曲・総合戦・OD・獅子・連打・中断・終止 OK";
}
checkInChrome(async({read})=>{
  const source="function drivePartners(){return ['lion']}\n"+["star-tide","score-twin","sound"].map(name=>
    fs.readFileSync(require.resolve("../public/js/"+name+".js"),"utf8")).join("\n");
  console.log(await read("("+inspect+")("+JSON.stringify(source)+")"));
});
