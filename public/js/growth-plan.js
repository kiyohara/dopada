"use strict";

// 録画の版ごとに配分を固定する。旧版は獅子の登場も旧条件、鍵盤の波紋なし。
const growthPlan=(()=>{
  const old={
    kiibo:[0,6,20], rainbow:[2], disco:[5,18,30,42,54], dragon:[8,24,60],
    whale:[15,40,75], manta:[26,32,90], lion:[105,108,111,117],
    confetti:[0,10,21,33,45,57], sticks:[0,13,27,39,51], fireworks:[12,36,48], pulse:[],
  };
  const items=Object.keys(old);
  const ranks=(table,stars,floor={})=>Object.fromEntries(items.map(id=>
    [id,Math.max(floor[id] || 0,table[id].filter(at=>at<=stars).length)]));
  const legacy=stars=>ranks(old,stars);
  const levels=(stars,floor)=>ranks(itemSteps,stars,floor);

  // 共有に移行時の★やプロフィールを含めない。実現可能な組み合わせに
  // 旧配分の解放順で番号を振り、同じ実効段階は1通りにまとめる。
  const steps=[...new Set(Object.values(old).flat())].sort((a,b)=>a-b);
  const cache=new Map();
  function variants(stars) {
    if(!Number.isInteger(stars) || stars<0 || stars>138) return [];
    if(cache.has(stars)) return cache.get(stars);
    const rows=[];
    for(const at of steps) {
      if(at>stars) break;
      const row=levels(stars,legacy(at)), last=rows.at(-1);
      if(!last || items.some(id=>last[id]!==row[id])) rows.push(Object.freeze(row));
    }
    cache.set(stars,rows);
    return rows;
  }
  function code(stars,row) {
    if(!row || typeof row!=="object" || Array.isArray(row) || Object.keys(row).length!==items.length) return -1;
    return variants(stars).findIndex(v=>items.every(id=>Object.hasOwn(row,id) && v[id]===row[id]));
  }
  function decode(stars,index) {
    return Number.isInteger(index) ? variants(stars)[index] : undefined;
  }
  return {legacy,levels,code,decode};
})();
