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
    const {connect,start,stop,disconnect}=proto;
    const wire=GainNode.prototype.connect;
    GainNode.prototype.connect=function(dest){
      this.targetBus=dest;
      return wire.apply(this,arguments);
    };
    const test=window.audioProbe={events:[],live:new Set(),curves:new WeakMap()};
    const setCurve=AudioParam.prototype.setValueCurveAtTime;
    AudioParam.prototype.setValueCurveAtTime=function(values,at,duration){
      test.curves.set(this,{values,at,duration});
      return setCurve.apply(this,arguments);
    };
    proto.connect=function(out){
      this.bus=out;
      return connect.apply(this,arguments);
    };
    proto.start=function(at,offset=0){
      const result=start.apply(this,arguments);
      this.began=at;
      test.ctx=this.context;
      test.events.push({node:this,offset});
      test.live.add(this);
      this.addEventListener("ended",()=>test.live.delete(this),{once:true});
      return result;
    };
    proto.stop=function(at){
      this.until=at;
      return stop.apply(this,arguments);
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
    const tones=["blade","cat","classic","mechanical","pulse","wood"];
    check([...dopadaTones].sort().join()===tones.join(),"打鍵音の一覧");
    const bank=window.dopadaSamples;
    try {
      window.dopadaSamples={wood:"!!!",woodSoft:"QQ=="};
      check(!clip("wood") && !clip("woodSoft"),"壊れた正誤音を記憶しない");
      cue("preview",{tone:"wood"});
      check(events.at(-1).node.buffer===dopadaTide.get(ctx,"wood"),"木の粒の代替音");
      cue("stop");
    } finally { window.dopadaSamples=bank; }
    // 木の響きが打撃の高域に埋もれず、連打の間に十分減衰するかを実波形で測る。
    function checkWood(buffer,hz,duration){
      check(buffer.duration===duration,"木の粒の長さ");
      const x=buffer.getChannelData(0);
      let peak=0,energy=0,tail=0;
      for(let i=0;i<x.length;i++){
        peak=Math.max(peak,Math.abs(x[i]));
        energy+=x[i]**2;
        if(i>=.08*buffer.sampleRate) tail+=x[i]**2;
      }
      check(peak<.32 && tail<.01*energy,"木の粒のピークと80ミリ秒以降の余韻");
      let strongest=0,fundamental=0;
      for(let f=100;f<=2000;f+=4){
        const w=2*Math.PI*f/buffer.sampleRate;
        let re=0,im=0;
        for(let i=0;i<x.length;i++){
          re+=x[i]*Math.cos(w*i);
          im+=x[i]*Math.sin(w*i);
        }
        const strength=re*re+im*im;
        if(strength>strongest){ strongest=strength; fundamental=f; }
      }
      check(Math.abs(fundamental-hz)<=4,"木の粒の主成分 "+fundamental);
      return Math.sqrt(energy/(.2*buffer.sampleRate));
    }
    const base=checkWood(clip("wood"),264,.16);
    const miss=checkWood(clip("woodSoft"),218,.18);
    check(base>.05 && base<.065 && miss/base>.66 && miss/base<.78,"木の粒の正誤音量");
    for(const tone of tones){
      const normal=clip(tone),soft=clip(tone+"Soft");
      const power=b=>b.getChannelData(0).reduce((s,x)=>s+x*x,0);
      check(normal.sampleRate===32000 && power(normal)>0 && power(soft)>0 &&
        soft.length>normal.length,tone+" 正誤の波形");
      const length={mechanical:3840,blade:39840}[tone];
      if(length) check(normal.length===length,tone+" 正解の長さ");
      function one(type,options={},expected=normal,step=0){
        const at=events.length;
        cue(type,{tone,...options});
        const nodes=events.slice(at).map(e=>e.node).filter(n=>n.buffer.sampleRate===32000);
        const n=nodes[0];
        const speed=2**(step/12);
        const curve=audioProbe.curves.get(n.playbackRate);
        if(tone==="blade"){
          check(curve?.at===n.began && curve.duration===.12 && curve.values.length===121 &&
            curve.values.every((v,i)=>Math.abs(v-speed*2**((1+Math.cos(Math.PI*i/120))/8))<1e-6),
            "光剣の立ち上がり "+type+" "+step);
        } else check(!curve && Math.abs(n.playbackRate.value-speed)<1e-6,"音程 "+tone);
        check(nodes.length===1 && n.buffer===expected &&
          Math.abs(n.until-n.began-expected.duration/speed)<1e-6 &&
          n.detune.value===0 && Math.abs(n.bus.gain.value-.76)<.001,type+" "+tone+" "+options.combo);
        return n;
      }
      one("preview",{combo:100});one("preview",{miss:true,combo:100},soft);
      one("encore",{combo:100});one("encore",{miss:true,combo:100},soft);
      cue("start",{world:6});
      let prev;
      for(const [step,end] of [2,6,11,15,39,99,200].entries()){
        const first=[1,3,7,12,16,40,100][step];
        for(const i of [first,end]){
          const n=one("hit",{count:i,combo:i,od:{level:4,intensity:.5}},normal,step);
          if(tone==="blade" && prev) check(prev.until<=n.began+.074001,"光剣の余韻");
          prev=n;
        }
      }
      one("miss",{combo:100},soft);one("hit",{combo:1,count:201});
      one("finish",{combo:100},normal,6);
      cue("stop");check(live.size===0,"停止");
    }
    cue("start",late);
    cue("pause");
    const track=await dopadaTideSound.night(ctx);
    check(!live.size,"復号中の中断");
    check(track.numberOfChannels===2 && Math.abs(track.duration-42.85)<.04,"夜光急行の周回長");
    // 再生ゲインをかける前の音源を検査。拍だけでなく、冒頭の通信音も残す。
    const rate=track.sampleRate,left=track.getChannelData(0),right=track.getChannelData(1);
    function amplitude(start,hz){
      const first=Math.round(rate*start),length=Math.round(rate*.12);
      let re=0,im=0;
      for(let i=0;i<length;i++){
        const a=2*Math.PI*hz*i/rate;
        const x=(left[first+i]+right[first+i])/2;
        re+=x*Math.cos(a);
        im+=x*Math.sin(a);
      }
      return 2*Math.hypot(re,im)/length;
    }
    check(amplitude(.08,65)>.03 && amplitude(1.456,65)>.03,"冒頭と次小節の低い拍");
    check(amplitude(.24,1741)>.01,"冒頭の通信音");
    let energy=0;
    for(let i=0;i<8*rate;i++) energy+=left[i]**2+right[i]**2;
    const db=10*Math.log10(energy/(16*rate));
    check(db> -26 && db< -24.5,"冒頭8秒の音源レベル "+db);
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
    return "装備6種・試聴・全音程・誤打・復帰・連打・全登場声・第7/8世界・通信戦 OK";
  }));
});
