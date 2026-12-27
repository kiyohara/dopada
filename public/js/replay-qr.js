"use strict";

// QR Code Model 2。URL専用のバイトモード、誤り訂正L。
// 画面で読み取るため20型まで。外部サービスにURLを渡さない。
const replayQR=(()=>{
  // 型、データ語数、ブロック数、ブロックごとの訂正語数、位置合わせの中心
  const sizes=[
    [4,80,1,20,[6,26]],
    [8,194,2,24,[6,24,42]],
    [12,370,4,24,[6,32,58]],
    [16,589,6,24,[6,26,50,74]],
    [20,861,8,28,[6,34,62,90]],
  ];

  function multiply(a,b) {
    let result=0;
    while(b) {
      if(b&1) result^=a;
      b>>=1;
      a=(a<<1)^((a&128) ? 0x11d : 0);
    }
    return result;
  }

  function codewords(text,[version,capacity,blocks,ecc]) {
    // ヘッダと終端は合わせて2または3バイト。
    const data=version<10 ? [64] : [64,text.length>>4];
    if(version<10) data[0]|=text.length>>4;
    let carry=text.length&15;
    for(const ch of text) {
      const byte=ch.charCodeAt(0);
      data.push(carry<<4 | byte>>4);
      carry=byte&15;
    }
    data.push(carry<<4);
    for(let i=0;data.length<capacity;i++) data.push(i%2 ? 0x11 : 0xec);

    // Reed–Solomon。短いブロックから並べ、データと剰余を別々に交互配置する。
    const divisor=[1];
    for(let i=0,root=1;i<ecc;i++,root=multiply(root,2)) {
      divisor.push(0);
      for(let j=i+1;j>0;j--) divisor[j]^=multiply(root,divisor[j-1]);
    }
    const parts=[],parity=[],out=[];
    for(let b=0;b<blocks;b++) {
      const len=Math.floor(capacity/blocks)+Number(b>=blocks-capacity%blocks);
      const part=data.splice(0,len);
      const buffer=part.concat(Array(ecc).fill(0));
      for(let i=0;i<len;i++) {
        const factor=buffer[i];
        for(let j=1;j<=ecc;j++) buffer[i+j]^=multiply(divisor[j],factor);
      }
      parts.push(part);
      parity.push(buffer.slice(len));
    }
    for(const group of [parts,parity]) {
      for(let i=0;i<group[blocks-1].length;i++)
        for(const block of group) if(i<block.length) out.push(block[i]);
    }
    return out;
  }

  function bch(value,width,polynomial) {
    const shifted=value<<width;
    let rem=shifted;
    for(let i=31-Math.clz32(rem);i>=width;i--)
      if(rem&(1<<i)) rem^=polynomial<<(i-width);
    return shifted | rem;
  }
  const bit=(x,i)=>Boolean(x&(1<<i));
  function layout([version,,,,centers]) {
    const n=17+4*version;
    const grid=Array.from({length:n},()=>Array(n).fill(null));
    function square(x,y,radius,dark) {
      for(let j=-radius;j<=radius;j++) for(let i=-radius;i<=radius;i++) {
        if(grid[y+j] && x+i>=0 && x+i<n) grid[y+j][x+i]=dark(Math.max(Math.abs(i),Math.abs(j)));
      }
    }
    for(const [x,y] of [[3,3],[3,n-4],[n-4,3]]) square(x,y,4,d=>d!==2 && d!==4);
    for(const y of centers) for(const x of centers)
      if(grid[y][x]===null) square(x,y,2,d=>d!==1);
    for(let i=0;i<n;i++) {
      grid[6][i]??=i%2===0;
      grid[i][6]??=i%2===0;
    }
    if(version>=7) {
      const v=bch(version,12,0x1f25);
      for(let i=0;i<18;i++) {
        const x=n-11+i%3, y=Math.floor(i/3);
        grid[y][x]=grid[x][y]=bit(v,i);
      }
    }
    grid[n-8][8]=true;
    return grid;
  }

  const masks=[
    (x,y)=>(x+y)%2, (x,y)=>y%2, x=>x%3, (x,y)=>(x+y)%3,
    (x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2,
    (x,y)=>x*y%2+x*y%3, (x,y)=>(x*y%2+x*y%3)%2, (x,y)=>((x+y)%2+x*y%3)%2,
  ];
  function fill(grid,words,mask) {
    const n=grid.length, format=bch(8|mask,10,0x537)^0x5412;
    for(let i=0;i<15;i++) {
      const dark=bit(format,i);
      if(i<8) {
        grid[i<6 ? i : i+1][8]=dark;
        grid[8][n-1-i]=dark;
      } else {
        grid[8][i===8 ? 7 : 14-i]=dark;
        grid[n-15+i][8]=dark;
      }
    }
    let at=0,up=true;
    for(let right=n-1;right>0;right-=2) {
      if(right===6) right--;
      for(let row=0;row<n;row++) {
        const y=up ? n-1-row : row;
        for(let x=right;x>=right-1;x--) {
          if(grid[y][x]!==null) continue;
          grid[y][x]=bit(words[at>>3] ?? 0,7-at%8)!==(masks[mask](x,y)===0);
          at++;
        }
      }
      up=!up;
    }
    if(Math.floor(at/8)!==words.length) throw Error("QRの容量が一致しません");
  }

  function penalty(grid) {
    const n=grid.length;
    let cost=0,dark=0;
    for(let y=0;y<n;y++) {
      for(const line of [grid[y],grid.map(row=>row[y])]) {
        let run=0,pattern=0;
        for(let i=0;i<n;i++) {
          run=line[i]===line[i-1] ? run+1 : 1;
          if(run>=5) cost+=run===5 ? 3 : 1;
          pattern=((pattern<<1)|Number(line[i]))&2047;
          if(i>=10 && (pattern===0x05d || pattern===0x5d0)) cost+=40;
        }
      }
      for(let x=0;x<n;x++) {
        const cell=grid[y][x];
        if(cell) dark++;
        if(x && y && cell===grid[y][x-1] && cell===grid[y-1][x] && cell===grid[y-1][x-1]) cost+=3;
      }
    }
    return cost+10*Math.floor(Math.abs(20*dark/(n*n)-10));
  }

  function encode(text) {
    if(typeof text!=="string" || !text || text.length>858 || /[^\x21-\x7e]/.test(text)) return null;
    const size=sizes.find(([v,capacity])=>text.length+(v<10 ? 2 : 3)<=capacity);
    const base=layout(size),words=codewords(text,size);
    let best,cost=Infinity;
    for(let mask=0;mask<masks.length;mask++) {
      const grid=base.map(row=>row.slice());
      fill(grid,words,mask);
      const score=penalty(grid);
      if(score<cost) { best=grid; cost=score; }
    }
    return best;
  }
  function draw(canvas,text) {
    const grid=encode(text);
    if(!grid) return false;
    const scale=8;
    canvas.width=canvas.height=(grid.length+8)*scale;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="white";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="black";
    grid.forEach((row,y)=>row.forEach((dark,x)=>{
      if(dark) ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
    }));
    return true;
  }
  return {encode,draw};
})();
