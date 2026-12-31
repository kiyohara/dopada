"use strict";

// 呼び出し時だけ動作する。保存データ全体や自由入力をシリアライズしない。
const replayLink=(()=>{
  const prefix="#replay=", maxBytes=24576, maxEvents=4096, day=86400000;
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ;";
  // リンクの版ごとに番号と規定打数を固定。現在のプレイヤーの解放状態は使わない。
  const battles=["training","keys","words","story","eclipse1","orrery","signal"];
  const lengths=[100,200,216,431,200,144,144], minimum=[0,12,20,30,10,114,46];
  const modes=["always","delay","none"];
  function check(ok) {
    if(!ok) throw Error("録画リンクの形式が不正です");
  }
  function integer(n,min,max) {
    check(Number.isSafeInteger(n) && n>=min && n<=max);
    return n;
  }

  // 通信上の順序は店の陳列順から独立。既存の番号を並べ替えない。
  const keyboards=["default","aurora","bolt","frost","plasma","nebula","quasar"];
  const partners=["default","sun","lilac","ember","prism","orbit","quasar"];
  const legacyTones=["mechanical","classic","pulse","blade","cat"];
  const woodStart=7*7*5*10;
  const calls=Object.freeze(["匿名","青い彗星","星の渡り鳥","光の航海士","銀河のしずく","月の探検家","流星の翼"]);
  // 語順もリンクの仕様。旧番号1〜6は1バイトのまま、組み合わせは128からの連番。
  const skies=Object.freeze([
    "蒼天","月影","銀河","星雲","星雨","彗星","新星","極光",
    "夜明け","黄昏","白夜","星空","朝焼け","夕凪","満月","三日月",
    "北極星","一番星","双子星","天の川","星砂","星環","星屑","星海",
    "太陽","日食","月光","陽炎","黎明","残光","閃光","薄明",
    "深海","潮風","波間","大空","雲海","天空","風花","雪原",
    "紅蓮","紺碧","翡翠","琥珀","瑠璃","白銀","黄金","漆黒",
    "虹色","真紅","紫電","青磁","白金","水晶","氷晶","黒曜石",
    "疾風","雷鳴","稲妻","旋風","音速","光速","時空","無限"
  ]);
  const emblems=Object.freeze([
    "雷獅子","飛龍","クジラ","マンタ","火の鳥","白虎","天馬","麒麟",
    "隼","鷲","フクロウ","燕","カワセミ","白鳥","孔雀","風切羽",
    "銀狼","黒猫","雪豹","白狐","子熊","山猫","野うさぎ","赤リス",
    "イルカ","シャチ","ウミガメ","トビウオ","クラゲ","海鳥","帆船","灯台",
    "探検家","航海士","観測者","冒険家","旅人","案内人","伝令","開拓者",
    "騎士","剣士","弓使い","守護者","魔法使い","調律師","楽士","詩人",
    "翼","羽衣","王冠","宝珠","紋章","結晶","羅針盤","望遠鏡",
    "矢","盾","剣","風車","時計塔","方舟","飛行船","宇宙船"
  ]);
  function callCode(sky,emblem) {
    return Number.isInteger(sky) && sky>=0 && sky<skies.length &&
      Number.isInteger(emblem) && emblem>=0 && emblem<emblems.length ? 128+sky*64+emblem : -1;
  }
  const lastCall=callCode(skies.length-1,emblems.length-1);
  function callParts(code) {
    if (Number.isInteger(code) && code>=128 && code<=lastCall)
      return [Math.floor((code-128)/64),code%64];
  }
  function callName(code) {
    if(!Number.isInteger(code) || code<0 || code>lastCall) return "";
    if(code<128) return calls[code] || "";
    const [sky,emblem]=callParts(code);
    return skies[sky]+"の"+emblems[emblem];
  }
  // 旧5音の基数を変えず、木の粒は最後に鍵盤・相棒・外周の490通りを追加。
  function outfitCode({outfit,dayStage}) {
    if(!outfit || typeof outfit!=="object" || Array.isArray(outfit) ||
       Object.keys(outfit).length!==3 || !["keyboard","partner","tone"].every(k=>Object.hasOwn(outfit,k)) ||
       !Number.isInteger(dayStage) || dayStage<0 || dayStage>9) return -1;
    const k=keyboards.indexOf(outfit.keyboard), p=partners.indexOf(outfit.partner);
    if(k<0 || p<0) return -1;
    const pair=k*7+p;
    if(outfit.tone==="wood") return woodStart+pair*10+dayStage;
    const t=legacyTones.indexOf(outfit.tone);
    return t<0 ? -1 : (pair*5+t)*10+dayStage;
  }
  function unpackOutfit(code) {
    integer(code,0,woodStart+7*7*10-1);
    const wood=code>=woodStart;
    const pair=wood ? Math.floor((code-woodStart)/10) : Math.floor(code/50);
    return {dayStage:code%10,outfit:{
      keyboard:keyboards[Math.floor(pair/7)],partner:partners[pair%7],
      tone:wood ? "wood" : legacyTones[Math.floor(code/10)%5]
    }};
  }
  function validate(key,data) {
    const id=integer(battles.indexOf(key),0,battles.length-1);
    const {v,mode,stars,questions,events,typed}=data;
    check([1,2,3,4].includes(v) && modes.includes(mode));
    check(v===4 ? outfitCode(data)>=0 : data.outfit===undefined && data.dayStage===undefined);
    integer(stars,minimum[id],v<3?120:138);
    if(v===1) check(data.levels===undefined);
    else {
      const plan=growthPlan.code(stars,data.levels);
      check(v===2 ? plan>=0 : plan===0);
    }
    check(typeof questions==="string" && questions.length===lengths[id]);
    if(key==="signal") check(v>=3 && questions===signalSequence);
    else if(key==="orrery") check(questions===orrery.sequence);
    else check(!/[^A-Z;]/.test(questions));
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
        check(spell ? !spell.view().choices.includes(miss) : key==="signal" || miss!==questions[at]);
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

  // 2版の別綴りは規定列との差分。将来の入力候補の順序には依存しない。
  // 同じ文字の数 → 削除(0)・挿入(1〜26)・置換(27〜52)を交互に並べる。
  function writeChanges(out,base,text) {
    writeInt(out,text.length);
    // 最大431打と検証済みの実打列だけが対象。編集距離を末尾から計算し、
    // TI→CHI や NN→N の前後で同じ文字が続いても余計な差分を残さない。
    const stride=text.length+1;
    const cost=new Uint16Array((base.length+1)*stride);
    for(let i=base.length;i>=0;i--) {
      for(let j=text.length;j>=0;j--) {
        const k=i*stride+j;
        if(i===base.length) cost[k]=text.length-j;
        else if(j===text.length) cost[k]=base.length-i;
        else if(base[i]===text[j]) cost[k]=cost[k+stride+1];
        else cost[k]=1+Math.min(cost[k+1],cost[k+stride],cost[k+stride+1]);
      }
    }
    let i=0,j=0;
    while(j<text.length) {
      const start=i;
      while(j<text.length && base[i]===text[j]) { i++; j++; }
      writeInt(out,i-start);
      if(j===text.length) break;
      const k=i*stride+j;
      if(i<base.length && cost[k]===1+cost[k+stride]) { out.push(0); i++; }
      else {
        const insert=cost[k]===1+cost[k+1];
        out.push((insert ? 1 : 27)+alphabet.indexOf(text[j++]));
        if(!insert) i++;
      }
    }
  }

  function encodeVersion(key,data,version,call=0) {
    try {
      const id=validate(key,data);
      const {mode,stars,questions,events,typed}=data;
      const kind=typed===undefined ? 0 : typed===questions ? 1 : 2;
      // 第3版は総合戦専用。出題は固定で、数字を従来の英字符号表に混ぜない。
      check((key==="orrery" || key==="signal")===(version===3));
      const compact=version!==1;
      const bytes=version===3 ? [3,modes.indexOf(mode)+(key==="signal"?3:0),stars] : compact ? [2,id+5*(modes.indexOf(mode)+3*kind),stars] :
        [1,id,modes.indexOf(mode),stars,kind];
      // 4〜6版は1〜3版の圧縮形式に実効段階の番号を1バイトだけ追加。
      // 7〜9版から新しい★配分。固定問題の番号は総合戦と通信戦で分ける。
      if(data.v>=2) {
        bytes[0]+=3*(data.v-1);
        bytes.push(growthPlan.code(stars,data.levels));
      }
      // 10〜12版は見た目と打鍵音の2バイト。任意の呼び名は共有時だけ付ける。
      if(data.v===4) {
        const code=outfitCode(data);
        bytes.push(code&255,code>>8);
      }
      check(callName(call));
      if(call) {
        bytes[0]|=128;
        writeInt(bytes,call);
      }
      const letters=text=>pack(bytes,Array.from(text,c=>alphabet.indexOf(c)),5);
      if(compact && key==="story") {
        bytes.push(integer(story.replayRoutes.indexOf(questions),0,5));
      } else if(compact && key==="words") {
        pack(bytes,questions.match(/.{6}/g).map(word=>integer(romaji.replayWords.indexOf(word),0,17)),5);
      } else if(key!=="training" && version!==3) letters(questions);
      if(compact && kind===2) writeChanges(bytes,questions,typed);
      else if(kind===2) {
        writeInt(bytes,typed.length);
        letters(typed);
      }
      writeInt(bytes,events.length);
      // 2版は64打単位。長い停止などでかえって大きければ1版を使う。
      const block=compact ? 64 : 16;
      let last=0;
      for(let i=0;i<events.length;i+=block) {
        const deltas=events.slice(i,i+block).map(([ms])=>{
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

  function encode(key,data,call=0) {
    if(key==="orrery" || key==="signal") return encodeVersion(key,data,3,call);
    const legacy=encodeVersion(key,data,1,call);
    if(!legacy) return null;
    const compact=encodeVersion(key,data,2,call);
    return compact && compact.length<legacy.length ? compact : legacy;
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
    function changes(base) {
      const length=readInt(base.length*3);
      let i=0,text="";
      while(text.length<length) {
        const n=readInt(Math.min(base.length-i,length-text.length));
        text+=base.slice(i,i+n);
        i+=n;
        if(text.length===length) break;
        const code=integer(read(),0,52);
        if(code===0 || code>26) check(i++<base.length);
        if(code) text+=alphabet[(code-1)%26];
      }
      return text;
    }
    const tag=read(), wire=integer(tag&127,1,12), v=Math.ceil(wire/3);
    const version=(wire-1)%3+1, compact=version!==1;
    // 第2版は戦い5種を基数としたまま。既存リンクの難度と別綴りを変えない。
    const header=integer(read(),0,version===3 ? (v>=3?5:2) : version===2 ? 44 : 4);
    const id=version===3 ? 5+Math.floor(header/3) : header%5, key=battles[id];
    const mode=modes[version===3 ? header%3 : version===2 ? Math.floor(header/5)%3 : integer(read(),0,2)];
    const stars=read(),kind=version===3 ? 0 : version===2 ? Math.floor(header/15) : integer(read(),0,2);
    const levels=wire>3 ? growthPlan.decode(stars,read()) : undefined;
    check(wire<=3 || levels);
    const look=v===4 ? unpackOutfit(read()+256*read()) : {};
    const call=tag&128 ? integer(readInt(lastCall),1,lastCall) : 0;
    check(callName(call));
    const letters=n=>values(n,5).map(i=>alphabet[integer(i,0,alphabet.length-1)]).join("");
    let questions;
    if(version===3) questions=key==="signal" ? signalSequence : orrery.sequence;
    else if(compact && key==="story") questions=story.replayRoutes[integer(read(),0,5)];
    else if(compact && key==="words")
      questions=values(36,5).map(i=>romaji.replayWords[integer(i,0,17)]).join("");
    else questions=key==="training" ? trainingKeys() : letters(lengths[id]);
    const data={v,mode,stars,questions,events:[],...look,...(levels ? {levels} : {})};
    if(kind===1) data.typed=questions;
    if(kind===2) data.typed=compact ? changes(questions) : letters(readInt(lengths[id]*3));
    const count=readInt(maxEvents);
    let ms=0;
    while(data.events.length<count) {
      const min=readInt(day), width=integer(read(),0,27);
      for(const diff of values(Math.min(compact ? 64 : 16,count-data.events.length),width)) {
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
    return call ? {key,data,call} : {key,data};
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
      check(encodeVersion(result.key,result.data,((body[0]&127)-1)%3+1,result.call)===hash);
      return result;
    } catch {
      return null;
    }
  }
  function url(key,data,call=0) {
    const hash=encode(key,data,call);
    if(!hash || typeof location==="undefined") return null;
    const page=new URL(location.href);
    if(page.protocol!=="https:" && page.protocol!=="http:") return null;
    page.username=page.password=page.search="";
    page.hash=hash;
    return page.href;
  }
  return {encode,decode,url,calls,skies,emblems,callCode,callName,callParts,outfitCode};
})();
