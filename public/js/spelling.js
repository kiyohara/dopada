"use strict";

// 出題側の readings と steps が正本。録画から受け取るのは照合する英字列だけ。
const spelling=(()=>{
  const variants={
    ふ:["FU"],し:["SHI"],ち:["CHI"],つ:["TSU"],じ:["JI"],
    しゃ:["SHA"],しゅ:["SHU"],しょ:["SHO"],
    ちゃ:["CHA","CYA"],ちゅ:["CHU","CYU"],ちょ:["CHO","CYO"],
    じゃ:["JA","JYA"],じゅ:["JU","JYU"],じょ:["JO","JYO"],
  };
  const unique=list=>[...new Set(list)];

  function tokensFor(readings,steps,literals) {
    if(!Array.isArray(readings) || !Array.isArray(steps) || !readings.length)
      throw Error("出題がありません");
    const tokens=[];
    let end=0;
    for(const text of readings) {
      for(const word of text.split(" ")) {
        if(!word) throw Error("空の文節");
        for(let i=0;i<word.length;) {
          const kana=word.slice(i,i+(/[ゃゅょ]/.test(word[i+1]) ? 2 : 1));
          const base=steps[tokens.length];
          if(typeof base!=="string" || (!/^[A-Z]{1,3}$/.test(base) && !(base===kana && literals.includes(kana))))
            throw Error("規定の綴りがありません");
          end+=base.length;
          i+=kana.length;
          tokens.push({kana,base,end,word:i===word.length,forms:[base,...(variants[kana] || [])]});
        }
      }
    }
    if(tokens.length!==steps.length) throw Error("読みと綴りの数が一致しません");
    for(const [i,token] of tokens.entries()) {
      const next=tokens[i+1];
      if(token.kana==="っ") {
        if(token.word || !next || /[AIUEONY]/.test(next.base[0]))
          throw Error("促音の後ろに子音が必要です");
        token.forms=unique(next.forms.map(form=>form[0]));
      }
      // 文節や表示の切替も空白入力を挟まない。連続して打つ次の音で判定する。
      if(token.kana==="ん" && next && next.forms.every(form=>!/[AIUEONY]/.test(form[0])))
        token.forms=["N"];
    }
    return tokens;
  }

  function create(readings,steps,{legacy=false,literals=""}={}) {
    const tokens=tokensFor(readings,steps,literals);
    // 旧録画では F などが過去の誤打になりうる。NN の1打目の時刻も当時のまま。
    if(legacy) for(const token of tokens) token.forms=[token.base];
    let at=0, progress=0, typed="", prefix="", optionalN=false;
    let forms=tokens[0].forms;
    function status() {
      return {progress,hits:typed.length,done:at===tokens.length};
    }
    // 採点・録画は従来のかな単位。表示と押下位置だけ「っ」を次の音に含める。
    const doubled=i=>tokens[i-1]?.kana==="っ";
    function view() {
      const i=Math.min(at,tokens.length-1);
      let index=prefix.length, keys=forms[0];
      const choices=unique(forms.map(form=>form[index]).filter(Boolean));
      if(tokens[i].kana==="っ") keys+=tokens[i+1].forms[0];
      if(doubled(i)) {
        keys=typed[typed.length-index-1]+keys;
        index++;
      }
      if(optionalN) choices.push("N");
      return {...status(),kana:tokens[i].kana,
        keys,index,next:keys[index] || "",choices,optionalN};
    }
    function hit(input) {
      if(at===tokens.length || typeof input!=="string" || input.length!==1 ||
         (!/^[A-Za-z]$/.test(input) && !literals.includes(input))) return null;
      const key=input.toUpperCase();
      if(optionalN && key==="N") {
        // 直前の「ん」はすでに完成。実打数だけを進め、文節の効果を重ねない。
        optionalN=false;
        typed+=key;
        return {...status(),key,strike:1,kana:false,word:false};
      }
      const strike=prefix.length+Number(doubled(at));
      const matches=forms.filter(form=>form[prefix.length]===key);
      if(!matches.length) return null;
      const token=tokens[at];
      typed+=key;
      prefix+=key;
      optionalN=false;
      forms=matches;
      const kana=matches.includes(prefix);
      if(kana) {
        progress=token.end;
        optionalN=token.kana==="ん" && prefix==="N";
        at++;
        if(at<tokens.length) {
          forms=tokens[at].forms;
          if(token.kana==="っ") {
            // 同じ子音を重ねる。ち・ちゃ行では tchi / tcha も許す。
            forms=forms.filter(form=>form[0]===key || (key==="T" && form.startsWith("CH")));
          }
          prefix="";
        }
      } else {
        // 例：SHI の H で規定の SI を完了させない。末尾の1打は完成まで残す。
        progress=token.end-token.base.length+Math.min(prefix.length,token.base.length-1);
      }
      return {...status(),key,strike,kana,word:kana && token.word};
    }
    return {view,hit,get typed(){return typed;}};
  }

  // 旧録画は規定の questions、新録画は実際の正解列を渡す。未完や余分な打鍵も拒否。
  function restore(readings,steps,typed,options) {
    if(typeof typed!=="string" || !Array.isArray(steps) ||
       typed.length<steps.length || typed.length>3*steps.length || /[^A-Z]/.test(typed)) return null;
    if(!Array.isArray(readings) || !readings.every(s=>typeof s==="string")) return null;
    let state;
    try { state=create(readings,steps,options); }
    catch { return null; }
    for(const key of typed) if(!state.hit(key)) return null;
    return state.view().done ? state : null;
  }
  return {create,restore};
})();
