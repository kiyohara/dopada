// node tests/replay-qr.cjs [Chrome]
// 独立したQRリーダーで復号を確認した型ごとの境界。架空の文字列のみ。
"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const fixtures=[
  [78,33,"34cc80e0b9129a08e18ff6078629820e9a8e5880cb13818dbbc7645f088f9a28"],
  [192,49,"8dc3eae16174670c71b087960f19bb1c35280a91420ebe228b9660b1c5f14a9c"],
  [367,65,"561ec99cec951e159ea2fdfffcb485c02f8ab814e50de2d4b14e36f941c7ab96"],
  [586,81,"3e69f13fed88802f938e9611aac692ae5e8eca1d6bce6d55447f2cde27695332"],
  [858,97,"bbc13f11e53ed9326aadf82a8ff3ddc30cb1b0f2acdcb7f0ef1106f0f885bba7"],
];
require("./results.cjs").checkInChrome(async ({send,load,run,read,tap,delay})=>{
  await load(true);
  for(const [length,side,hash] of fixtures) {
    const cells=await run((ui,n)=>{
      const text="https://example.invalid/#replay="+"A_b-17bc".repeat(110).slice(0,n-32);
      const canvas=document.createElement("canvas");
      if(text.length!==n || !replayQR.draw(canvas,text)) throw Error("容量");
      const w=canvas.width;
      const pixels=canvas.getContext("2d").getImageData(0,0,w,w).data;
      let cells="";
      for(let y=0;y<w;y+=8) for(let x=0;x<w;x+=8) {
        const dark=pixels[4*(y*w+x)]===0;
        if(x<32 || y<32 || x>=w-32 || y>=w-32) {
          if(dark) throw Error("余白不足");
        } else cells+=Number(dark);
      }
      return cells;
    },length);
    assert.equal(cells.length,side*side);
    assert.equal(createHash("sha256").update(cells).digest("hex"),hash);
  }
  assert.ok(await read('[null,"","あ","a".repeat(859)].every(s=>!replayQR.encode(s))'));
  await run(ui=>{
    battle.showMenu("training");
    ui.click("#bossModes [data-mode=always]");
    for(const letter of trainingKeys()) ui.press(letter.toLowerCase());
    ui.click("#bossResult .shareReplay");
    ui.click("#makeLink");
    if($("#linkText").value || !$("#linkStatus").textContent.includes("配信版")) throw Error("直接起動");
    // ローカルファイルの検査ではURLの配信元だけを架空のものに置換。
    replayLink.url=(key,data)=>"https://example.invalid/"+replayLink.encode(key,data);
    ui.click("#makeLink");
  });
  const press=async selector=>{
    await run((ui,s)=>document.querySelector(s).scrollIntoView({block:"center"}),selector);
    await delay(60);
    await tap(selector);
    await delay(80);
  };
  for(const [width,height] of [[1194,834],[834,1194],[375,667],[667,375]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:2,mobile:true});
    await press("#showLinkQR");
    await run(()=>{
      const share=$("#replayShare"),qr=$("#linkQR"),r=qr.getBoundingClientRect();
      const dialog=share.getBoundingClientRect();
      if(qr.hidden || r.width<200 || Math.abs(r.width-r.height)>1 ||
        r.top<dialog.top || r.bottom>dialog.bottom+1 || share.scrollWidth>share.clientWidth)
        throw Error("表示領域 "+innerWidth+"×"+innerHeight);
      if(!replayLink.decode(new URL($("#linkText").value).hash)) throw Error("リンク");
      const reference=document.createElement("canvas");
      if(!replayQR.draw(reference,$("#linkText").value) || reference.toDataURL()!==qr.toDataURL())
        throw Error("表示中のQRと共有リンクが不一致");
    });
    await press("#showLinkQR");
    assert.ok(await read('$("#linkQR").hidden && !$("#linkQR").width'));
  }
  await run(ui=>{
    const field=$("#linkText");
    field.value="https://example.invalid/#replay="+"A".repeat(827);
    const before=field.value;
    ui.click("#showLinkQR");
    if(!$("#linkQR").hidden || field.value!==before || !$("#linkStatus").textContent.includes("長い"))
      throw Error("長いURLの保持");
    ui.click("#closeLink");
  });
  await delay(80);
  assert.ok(await read('!$("#linkText").value && $("#linkActions").hidden'));
  console.log("再生用QR 5型・余白・タップ・縦横と狭幅・直接起動・上限と消去 OK");
});
