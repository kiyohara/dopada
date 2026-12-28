"use strict";
// ローカルの本編を直接開き、合成音に代替されても見逃さないよう発音元を照合する。
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({seeds,read,load,run,tap})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,{name:"Test0",course:2,newRoute:true,lastIsland:"symbol-41",world:7,
    records:Object.fromEntries(ids.slice(0,40).map(id=>[id,1]))});
  await load(true,{mute:false});
  await run(()=>{
    const proto=AudioBufferSourceNode.prototype;
    const {connect,start,disconnect}=proto;
    const wire=GainNode.prototype.connect;
    GainNode.prototype.connect=function(dest){
      this.targetBus=dest;
      return wire.apply(this,arguments);
    };
    const test=window.audioProbe={events:[],live:new Set()};
    proto.connect=function(out){
      this.bus=out;
      return connect.apply(this,arguments);
    };
    proto.start=function(at,offset=0){
      const result=start.apply(this,arguments);
      test.ctx=this.context;
      test.events.push({node:this,offset});
      test.live.add(this);
      this.addEventListener("ended",()=>test.live.delete(this),{once:true});
      return result;
    };
    proto.disconnect=function(){
      test.live.delete(this);
      return disconnect.apply(this,arguments);
    };
    dopadaSound("preview",{tone:"cat"});
    if(test.events.length) throw Error("初回消音");
  });
  await tap("#sound");
  console.log(await run(async ui=>{
    dopadaSound("preview",{tone:"cat"});
    const {events,ctx,live}=window.audioProbe;
    const cue=window.dopadaSound, clip=id=>dopadaTideSound.clip(ctx,id);
    const check=(ok,msg)=>{if(!ok) throw Error(msg)};
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const loops=()=>[...live].filter(n=>n.loop);
    const late={world:7,music:"twin"};
    cue("stop");
    for(const tone of ["cat","mechanical","blade","classic","pulse"]){
      const normal=clip(tone),soft=clip(tone+"Soft");
      const power=b=>b.getChannelData(0).reduce((s,x)=>s+x*x,0);
      check(normal.sampleRate===32000 && power(normal)>0 && power(soft)>0 &&
        soft.length>normal.length,tone+" 正誤の波形");
      function one(type,options={},expected=normal){
        const at=events.length;
        cue(type,{tone,...options});
        const nodes=events.slice(at).map(e=>e.node).filter(n=>n.buffer.sampleRate===32000);
        const n=nodes[0];
        check(nodes.length===1 && n.buffer===expected && n.playbackRate.value===1 &&
          n.detune.value===0 && Math.abs(n.bus.gain.value-.76)<.001,type+" "+tone);
      }
      one("preview");one("preview",{miss:true},soft);
      cue("start",{world:6});
      for(let i=1;i<=12;i++) one("hit",{count:i,combo:i,od:{level:i,intensity:i/12}});
      one("miss",{},soft);one("hit");one("finish");
      cue("stop");check(live.size===0,"停止");
    }
    cue("start",late);
    cue("pause");
    const track=await dopadaTideSound.night(ctx);
    check(!live.size && Math.abs(track.duration-44)<.08,"復号中の中断");
    cue("resume",{...late,active:true});
    await wait(150);
    const song=loops()[0];
    check(loops().length===1 && song.buffer===track,"第8世界");
    for(const [arrival,stars] of [["dragon",8],["whale",15],["manta",26],["lion",38]]){
      const data={tone:"cat",arrival,stars,up:true,level:4};
      const sample=clip(arrival);
      const count=()=>events.filter(e=>e.node.buffer===sample).length;
      cue("hit",data);cue("hit",data);
      check(count()===1 && loops()[0]===song,"一度だけ登場 "+arrival);
      check([...live].some(n=>n.buffer===sample),"登場声 "+arrival);
    }
    check(Math.abs(clip("lion").duration-2.98)<.01,"低い唸り");
    const until=async seconds=>{
      const t=ctx.currentTime;
      for(let i=0;ctx.currentTime<t+seconds && i<220;i++) await wait(40);
      check(ctx.currentTime>=t+seconds,"音声時計");
    };
    await until(.25);
    check(Math.abs(song.bus.gain.value-.68)<.001,"曲自体の音量は固定");
    const duck=song.bus.targetBus.gain;
    check(Math.abs(duck.value-.42)<.01,"声の間は伴奏だけ抑える");
    await until(3.1);
    check(Math.abs(duck.value-1)<.01,"声の後に音量を戻す");
    cue("pause");check(!live.size,"休止");
    cue("resume",{...late,active:true});await wait(80);
    check(loops().length===1 && events.at(-1).offset>0,"途中から再開");
    cue("finish",{tone:"blade"});check(!loops().length,"終止");
    cue("start",late);cue("disable");await wait(100);
    check(!live.size,"再挑戦後の消音");
    cue("enable",{active:true,...late});await wait(80);
    check(loops().length===1 && events.at(-1).offset===0,"冒頭から");
    for(const settings of [{world:6,music:"twin"},{boss:true,world:7,music:"signal"}]){
      cue("start",settings);
      check(!loops().length && [...live].some(n=>n.buffer.length===2400),"双星の回廊");
    }
    cue("stop");
    // 地図へ中断した後は同じ練習の続きだけが位置を引き継ぐ。
    const position=async()=>{
      for(let n=0;n<100 && !loops().some(node=>node.buffer===track);n++) await wait(30);
      const active=loops().filter(node=>node.buffer===track);
      check(active.length===1,"地図経由の曲数");
      return events.find(e=>e.node===active[0]).offset;
    };
    ui.click("#start");ui.click("#modes button");
    check(await position()===0,"新しい練習");
    await until(.25);
    ui.press(ui.nextKey());
    ui.click("#back");
    check(!loops().some(node=>node.buffer===track),"地図で停止");
    ui.click("#start");ui.click("#continue");
    check(round.count===1 && await position()>=.24,"地図から同じ一打と再生位置に復帰");
    return "装備5種・試聴・誤打・復帰・連打・全登場声・第7/8世界・通信戦 OK";
  }));
});
