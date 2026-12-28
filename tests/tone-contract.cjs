"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = name => fs.readFileSync(require.resolve("../public/js/"+name+".js"),"utf8");

// 実際に作られる商品と試聴ボタンをすべて集める。無効な行も検査対象。
function shop(withTide) {
  const elements = [], ids = new Map(), starts = [], warnings = [];
  let purchase;
  function element() {
    const el = {
      dataset:{}, lastChild:{}, attributes:{},
      setAttribute(key,value) { this.attributes[key] = String(value); },
      getAttribute(key) { return this.attributes[key]; },
      replaceChildren(child) { this.lastChild = child; },
      append() {},
      style:{}, focus(){}, remove(){}, close(){this.open=false;}, showModal(){this.open=true;},
      querySelector(selector) {
        const child=element();
        if(selector==="#purchaseConfirm") purchase=child;
        return child;
      },
      querySelectorAll(selector) {
        assert.equal(selector,"[data-item]");
        return elements.filter(e => "item" in e.dataset);
      },
    };
    elements.push(el);
    return el;
  }
  const document = Object.assign(new EventTarget(),{
    body:element(), hidden:false, createElement:element,
    getElementById(id) {
      if (!ids.has(id)) ids.set(id,element());
      return ids.get(id);
    },
  });
  document.getElementById("customize").open = true;

  // 出力先と時計だけを置き換え、合成と再生の分岐は本体を通す。
  const window = new EventTarget();
  window.AudioContext = class {
    state = "running";
    currentTime = 0;
    createWaveShaper() { return {connect(){}}; }
    createGain() { return {connect(){}, gain:{setValueAtTime(){}, linearRampToValueAtTime(){}}}; }
    createBufferSource() {
      return {connect(node){return node;}, disconnect(){}, start(){starts.push(this.buffer);}, stop(){}};
    }
    createBuffer(n,length,rate) {
      const channels = Array.from({length:n},()=>new Float32Array(length));
      return {duration:length/rate, getChannelData:i=>channels[i]};
    }
  };
  if (withTide) new Function("window",source("star-tide"))(window);
  new Function("window","document","setInterval","clearInterval","console",source("sound"))(
    window,document,()=>1,()=>{},{warn:message=>warnings.push(message)});
  const cue = window.dopadaSound;
  const player = {dopa:{balance:1000,owned:[]}};
  const dopa = new Function("window","document","profiles","current","writeProfiles","soundOnly",
    source("dopa")+"\nreturn dopa;")(window,document,[player],0,()=>true,cue);
  dopa.sync();
  dopa.soundState(true);
  cue("enable");
  const items = elements.filter(e=>e.dataset.group==="tone");
  const previews = elements.filter(e=>"preview" in e.dataset);
  return {window,dopa,player,cue,items,previews,starts,warnings,buy:()=>purchase.onclick()};
}

const {window:win,dopa,player,cue,items,previews,starts,warnings,buy} = shop(true);
const ids = items.map(b=>b.dataset.item);
const expected = ["classic",...win.dopadaTide.tones].sort();
assert.equal(new Set(expected).size,expected.length,"打鍵音の重複");
assert.deepEqual([...win.dopadaTones].sort(),expected,"再生できる打鍵音");
assert.deepEqual([...ids].sort(),expected,"打鍵音商品と音源の過不足");
assert.deepEqual(previews.map(b=>b.dataset.preview).sort(),expected,"試聴の過不足");
assert.equal(dopa.tone(),"wood");
assert.deepEqual(Object.fromEntries(items.map(b=>[b.dataset.item,Number(b.dataset.cost)])),
  {wood:0,mechanical:0,classic:0,pulse:60,blade:120,cat:90});
for(const id of ids){
  const restored=dopa.wallet({balance:5,owned:["pulse","cat","blade"],tone:id});
  assert.equal(dopa.outfit({dopa:restored}).tone,id,"保存済みの音色 "+id);
}
assert.equal(dopa.outfit({dopa:{tone:"unknown"}}).tone,"wood");
const waves = [];
for (const item of items) {
  const id = item.dataset.item;
  const listen = previews.find(b=>b.dataset.preview===id);
  assert.ok(!item.disabled && !listen.disabled,id);
  const before = JSON.stringify(player);
  starts.length = 0;
  listen.onclick();
  assert.equal(JSON.stringify(player),before,"無料試聴 "+id);
  const sample = starts.slice();
  if (id==="classic") {
    assert.deepEqual(sample.map(b=>b.duration),[.148,.115],"ベルと弦");
  } else {
    assert.equal(sample.length,1,id);
    assert.equal(sample[0],win.dopadaTide.get(new win.AudioContext(),id),"試聴の音源 "+id);
  }
  for (const buffer of sample) {
    const pcm = [0,1].map(ch=>buffer.getChannelData(ch));
    assert.ok(pcm.every(ch=>ch.every(Number.isFinite) && ch.some(x=>x!==0)),"有効な波形 "+id);
    for (const other of waves) assert.notDeepEqual(pcm,other,"同じ波形 "+id);
    waves.push(pcm);
  }

  const balance = player.dopa.balance;
  item.onclick();
  assert.equal(player.dopa.balance,balance);
  if(Number(item.dataset.cost)) buy();
  assert.equal(player.dopa.balance,balance-Number(item.dataset.cost),id);
  assert.equal(dopa.tone(),id);
  cue("start");
  for (const type of ["hit","finish"]) {
    starts.length = 0;
    // クラシックの音程を試聴と同じ位置にそろえる。最終打の後に祝奏が始まる。
    cue(type,{tone:dopa.tone(),count:1});
    assert.equal(starts.length,sample.length+Number(type==="finish"),type+" "+id);
    sample.forEach((buffer,i)=>{
      if(type==="hit") return assert.equal(starts[i],buffer,"試聴と通常打 "+id);
      const final=starts[i];
      if(id!=="classic") assert.equal(final,win.dopadaTide.get(new win.AudioContext(),id,"final"));
      for(const c of [0,1]){
        const dry=buffer.getChannelData(c),ch=final.getChannelData(c);
        assert.equal(ch.length,dry.length+2880,"最終打だけ余韻 "+id);
        assert.ok(ch.every(Number.isFinite) && ch.subarray(dry.length).some(v=>Math.abs(v)>.0001));
        // 余韻を足しても選択した音のアタックが残る。
        const dot=(a,b)=>a.subarray(0,720).reduce((sum,v,j)=>sum+v*b[j],0);
        assert.ok(dot(dry,ch)>.35*Math.sqrt(dot(dry,dry)*dot(ch,ch)),"最終打の音色 "+id);
      }
    });
  }
  cue("stop");
}

// 旧形式は無警告で継続。未知の指定は打鍵ごとに警告を繰り返さない。
cue("start");
cue("hit");
assert.equal(warnings.length,0);
const unknown = "unregistered";
assert.ok(!ids.includes(unknown));
function checkFallback(play,buffers,id) {
  function hit(tone) {
    buffers.length=0;
    play("hit",{tone,count:1});
    return buffers.slice();
  }
  // 固定時計で2打目以降はすべて連打用。代替音も同じ条件で比較する。
  hit("classic");
  const classic=hit("classic");
  assert.deepEqual(classic.map(b=>b.duration),[.148,.115]);
  for (let i=0;i<2;i++) {
    const actual=hit(id);
    assert.equal(actual.length,classic.length);
    classic.forEach((b,j)=>assert.equal(actual[j],b,"代替音 "+id));
  }
}
checkFallback(cue,starts,unknown);
assert.equal(warnings.length,1);
cue("stop");

// 音源が欠けた商品は購入・試聴できず、購入済みの記録は残る。
const missing = shop(false);
for (const b of missing.items.concat(missing.previews)) {
  if ((b.dataset.item ?? b.dataset.preview)==="classic") {
    assert.ok(!b.disabled);
    continue;
  }
  assert.ok(b.disabled);
  if (b.dataset.item) assert.equal(b.lastChild.textContent,"音源なし");
  missing.starts.length = 0;
  b.onclick();
  assert.equal(missing.starts.length,0);
  assert.deepEqual(missing.player.dopa,{balance:1000,owned:[]});
}
const saved = {balance:10,owned:["cat"],tone:"cat"};
const restored = missing.dopa.wallet(saved);
assert.equal(restored.tone,saved.tone);
assert.deepEqual(restored.owned,saved.owned);
missing.player.dopa=restored;
missing.cue("start");
checkFallback(missing.cue,missing.starts,missing.dopa.tone());
missing.cue("stop");
console.log("全打鍵音の音源・試聴・装備・通常打・最終打と音源欠落時の保護 OK",ids);
