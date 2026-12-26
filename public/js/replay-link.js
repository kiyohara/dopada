"use strict";

// 呼び出し時だけ動作する。保存データ全体や自由入力をシリアライズしない。
const replayLink=(()=>{
  const prefix="#replay=", maxBytes=24576, maxEvents=4096, day=86400000;
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ;";
  // リンクの版ごとに番号と規定打数を固定。現在のプレイヤーの解放状態は使わない。
  const battles=["training","keys","words","story","eclipse1"];
  const lengths=[100,200,216,431,200], minimum=[0,12,20,30,10];
  const modes=["always","delay","none"];
  function check(ok) {
    if(!ok) throw Error("録画リンクの形式が不正です");
  }
  function integer(n,min,max) {
    check(Number.isSafeInteger(n) && n>=min && n<=max);
    return n;
  }

  function validate(key,data) {
    const id=integer(battles.indexOf(key),0,battles.length-1);
    const {v,mode,stars,questions,events,typed}=data;
    check(v===1 && modes.includes(mode));
    integer(stars,minimum[id],typeof maxStars==="number" ? maxStars : 102);
    check(typeof questions==="string" && questions.length===lengths[id] && !/[^A-Z;]/.test(questions));
    let lesson;
    if(key==="training") check(questions===trainingKeys());
    if(key==="keys") {
      for(const letter of alphabet) integer(questions.split(letter).length-1,7,8);
    }
    if(key==="eclipse1") check(validLegacyDeck(questions));
    if(key==="words" || key==="story") {
      lesson=key==="words" ? romaji.wordBattle(questions) : story.battle(questions);
      check(lesson);
    }
    let spell;
    if(typed!==undefined) {
      check(lesson && typeof typed==="string");
      integer(typed.length,lesson.steps.length,lesson.steps.length*3);
      check(!/[^A-Z]/.test(typed));
      spell=spelling.create(lesson.readings,lesson.steps);
    }
    const hits=typed ?? questions;
    check(Array.isArray(events));
    integer(events.length,hits.length,maxEvents);
    let at=0, last=0, previous;
    for(const event of events) {
      check(Array.isArray(event) && event.length===2 && at<hits.length);
      const [ms,code]=event;
      integer(ms,last,day);
      integer(code,-2,replayCaps.length-1);
      if(code===-1) check(key==="eclipse1" && previous===0 && at%40===0 && last===ms);
      if(code>1) {
        const miss=replayCaps[code];
        check(spell ? !spell.view().choices.includes(miss) : miss!==questions[at]);
      }
      if(code===0) {
        if(spell) check(spell.hit(hits[at]));
        at++;
      }
      previous=code;
      last=ms;
    }
    check(at===hits.length && (!spell || spell.view().done));
    return id;
  }

  // CRC32 は転記ミスの検出専用。リンクの中身は公開情報として扱う。
  function checksum(bytes) {
    let crc=-1;
    for(const byte of bytes) {
      crc^=byte;
      for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1) ? 0xedb88320 : 0);
    }
    return ~crc;
  }
  function writeInt(out,n) {
    while(n>=128) {
      out.push((n&127)|128);
      n>>>=7;
    }
    out.push(n);
  }
  // 1値は最大27ビット。端数の7ビットを足すと32を超えるため算術演算で詰める。
  function pack(out,values,width) {
    let buffer=0,bits=0;
    for(const n of values) {
      buffer+=n*2**bits;
      bits+=width;
      while(bits>=8) {
        out.push(buffer%256);
        buffer=Math.floor(buffer/256);
        bits-=8;
      }
    }
    if(bits) out.push(buffer);
  }

  function encode(key,data) {
    try {
      const id=validate(key,data);
      const {mode,stars,questions,events,typed}=data;
      const kind=typed===undefined ? 0 : typed===questions ? 1 : 2;
      const bytes=[1,id,modes.indexOf(mode),stars,kind];
      const letters=text=>pack(bytes,Array.from(text,c=>alphabet.indexOf(c)),5);
      if(key!=="training") letters(questions);
      if(kind===2) {
        writeInt(bytes,typed.length);
        letters(typed);
      }
      writeInt(bytes,events.length);
      // 16打ごとの最小間隔と差分。長い停止の影響をその区間だけに抑える。
      let last=0;
      for(let i=0;i<events.length;i+=16) {
        const deltas=events.slice(i,i+16).map(([ms])=>{
          const gap=ms-last;
          last=ms;
          return gap;
        });
        const min=Math.min(...deltas), width=32-Math.clz32(Math.max(...deltas)-min);
        writeInt(bytes,min);
        bytes.push(width);
        pack(bytes,deltas.map(d=>d-min),width);
      }
      // 正解は連続数だけを記録。誤打・中断・旧休憩だけ個別に書く。
      let run=0;
      for(const [,code] of events) {
        if(code===0) run++;
        else {
          writeInt(bytes,run);
          bytes.push(code+2);
          run=0;
        }
      }
      writeInt(bytes,run);
      const crc=checksum(bytes);
      for(let i=0;i<4;i++) bytes.push((crc>>>(8*i))&255);
      check(bytes.length<=maxBytes);
      return prefix+btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    } catch {
      return null;
    }
  }

  function unpack(bytes) {
    let offset=0;
    function read() {
      check(offset<bytes.length);
      return bytes[offset++];
    }
    function readInt(max) {
      let n=0;
      for(let shift=0;shift<=21;shift+=7) {
        const byte=read();
        n+=(byte&127)*2**shift;
        if(byte<128) return integer(n,0,max);
      }
      throw Error("録画の数値が長すぎます");
    }
    function values(count,width) {
      let buffer=0,bits=0;
      const range=2**width;
      return Array.from({length:count},()=>{
        while(bits<width) {
          buffer+=read()*2**bits;
          bits+=8;
        }
        const n=buffer%range;
        buffer=Math.floor(buffer/range);
        bits-=width;
        return n;
      });
    }
    check(read()===1);
    const id=integer(read(),0,battles.length-1), key=battles[id];
    const mode=modes[integer(read(),0,modes.length-1)], stars=read(), kind=integer(read(),0,2);
    const letters=n=>values(n,5).map(i=>alphabet[integer(i,0,alphabet.length-1)]).join("");
    const questions=key==="training" ? trainingKeys() : letters(lengths[id]);
    const data={v:1,mode,stars,questions,events:[]};
    if(kind) data.typed=kind===1 ? questions : letters(readInt(lengths[id]*3));
    const count=readInt(maxEvents);
    let ms=0;
    while(data.events.length<count) {
      const min=readInt(day), width=integer(read(),0,27);
      for(const diff of values(Math.min(16,count-data.events.length),width)) {
        ms=integer(ms+min+diff,0,day);
        data.events.push([ms,0]);
      }
    }
    let pos=0;
    while(pos<count) {
      pos+=readInt(count-pos);
      if(pos<count) data.events[pos++][1]=read()-2;
    }
    check(offset===bytes.length);
    return {key,data};
  }
  function decode(hash) {
    try {
      check(typeof hash==="string" && hash.length<=prefix.length+maxBytes*4/3 && hash.startsWith(prefix));
      const text=hash.slice(prefix.length);
      check(text.length>=12 && !/[^A-Za-z0-9_-]/.test(text));
      const raw=atob(text.replaceAll("-","+").replaceAll("_","/"));
      const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      const body=bytes.subarray(0,-4);
      check(checksum(body)===new DataView(bytes.buffer).getInt32(body.length,true));
      const result=unpack(body);
      // 再検証し、余分な符号・非最短の整数・埋め草ビットも拒否する。
      check(encode(result.key,result.data)===hash);
      return result;
    } catch {
      return null;
    }
  }
  function url(key,data) {
    const hash=encode(key,data);
    if(!hash || typeof location==="undefined") return null;
    const page=new URL(location.href);
    if(page.protocol!=="https:" && page.protocol!=="http:") return null;
    page.username=page.password=page.search="";
    page.hash=hash;
    return page.href;
  }
  return {encode,decode,url};
})();
