// node tests/companion-forms.cjs [Chrome実行ファイル]
// 同時刻のカードで輪郭と描画量を比較し、通常・ボス・個別・集合で同じ部品を追う。
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {instrumentedSite}=require("./whale.cjs");
const {checkInChrome}=require("./results.cjs");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"dopada-forms-"));
process.once("exit",()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
instrumentedSite(root);
const file=path.join(root,"js/sky3d.js");
fs.writeFileSync(file,fs.readFileSync(file,"utf8").replace("window.skyTest={",
  "window.skyTest={get models(){return {crown,whale,manta}},"));

// 成長表が2段階の枝で単独検査するときだけ FORM_FIXTURE=1 を指定。
// テストページで解放と編成の入力を代用する。統合検査では本編の判定を使う。
function setupFixture() {
  if(itemSteps.dragon.length!==2 || itemSteps.whale.length!==2 || itemSteps.manta.length!==2)
    throw Error("本編の成長表で検査してください");
  itemSteps.dragon.push(60);
  itemSteps.whale.push(75);
  itemSteps.manta.push(90);
  const lineup=driveLineup;
  driveLineup=(stars,boss)=>lineup(Math.min(59,stars),boss);
}

async function exercise(ui,light,still,exportImage) {
  const sky=window.skyTest;
  const check=(pass,message)=>{if(!pass) throw Error(message);};
  const forms=[
    ["crown","watchCrown","dragon-sun"],
    ["whale","watchWhale","whale-aurora"],
    ["manta","watchManta","manta-fans"]
  ];
  const parts=new Map();
  function verify(id,third) {
    const node=sky.models[id].root;
    const name=forms.find(f=>f[0]===id)[2];
    const mesh=node.getObjectByName(name);
    check(!!mesh===third,id+" 形態 "+third);
    if(id==="manta") check(!!node.getObjectByName("manta-globe")===third,"星環");
    if(!third) return;
    check(mesh.visible && (!parts.has(id)||parts.get(id)===mesh),id+" 部品の再利用");
    parts.set(id,mesh);
  }
  const quality=$("#quality");
  quality.value=light?"0":"1";
  quality.dispatchEvent(new Event("change"));
  const w=420,h=254;
  const sheet=document.createElement("canvas"),ctx=sheet.getContext("2d");
  sheet.width=w*2; sheet.height=h*3;
  const before=[],stats=[];
  for(const [col,total] of [59,90].entries()) {
    switchPlayer(col);
    showMap(0);
    check(starCount()===total,"架空の進捗 "+starCount());
    for(const [row,[id,watch]] of forms.entries()) {
      if(!col) check(!skyShow[watch](3),"解放前 "+id);
      const card=document.createElement("canvas"),pen=card.getContext("2d");
      card.width=w; card.height=h;
      check(skyShow.preview(pen,id,.55),id+" カード");
      verify(id,!!col);
      ctx.drawImage(card,col*w,row*h);
      const pixels=pen.getImageData(0,0,w,h).data;
      const {calls,triangles}=sky;
      if(!col) { before.push({pixels,calls,triangles}); continue; }
      const old=before[row];
      let added=0,area=0;
      for(let i=3;i<pixels.length;i+=4) {
        if(old.pixels[i]>127) area++;
        if(old.pixels[i]<32 && pixels[i]>127) added++;
      }
      if(id==="manta") {
        for(let x=0;x<w;x++) check(!pixels[4*x+3] && !pixels[4*((h-1)*w+x)+3],"星環の見切れ");
      }
      const draws=calls-old.calls,faces=triangles-old.triangles;
      check(area>1000 && added>area*.025,id+" 輪郭 "+added+"/"+area);
      check(draws>=1 && draws<=(id==="manta"?2:1) && faces>0 && faces<=2400,id+" 追加描画 "+draws+"/"+faces);
      stats.push({id,area,added,draws,faces});
    }
  }
  const close=async()=>{
    const cinema=$("#cinema");
    const closed=new Promise(resolve=>cinema.addEventListener("close",resolve,{once:true}));
    cinema.close();
    await closed;
    check(!sky.pending && !sky.cast,"終了後の残留");
  };
  for(const [id,watch] of forms) {
    for(const rank of [3,2]) {
      check(skyShow[watch](rank),id+" 鑑賞 "+rank);
      sky.tick(150);
      check(sky.cast===id && sky.pending===Number(!still),id+" 単独表示");
      verify(id,rank===3);
      if(id==="whale" && rank===3) {
        for(const next of ["0","1"]) {
          quality.value=next;
          quality.dispatchEvent(new Event("change"));
          verify(id,true);
          check(!!sky.models.whale.root.getObjectByName("whale-stardust")===(next==="1"),"画質変更時の星の尾");
        }
        quality.value=light?"0":"1";
        quality.dispatchEvent(new Event("change"));
      }
      await close();
    }
  }
  check(skyShow.watchAll(),"集合");
  for(const [id] of forms) {
    check(sky.cast.split(" ").includes(id),"集合 "+id);
    verify(id,true);
  }
  await close();
  for(const boss of [false,true]) {
    showMap(0);
    if(boss) {
      $("#bossGate").click();
      $("#bossModes button[data-mode=none]").click();
    } else startStage(false,"always");
    check(!!round?.boss===boss && round?.stars===90,"開始");
    for(const [i,n] of (boss?[8,72,136]:[2,9,16]).entries()) {
      for(let k=round.count;k<n;k++) {
        answer(round.sequence[k]);
        check(round.count===k+1,"正解の反映 "+k);
      }
      sky.tick(100);
      sky.enter();
      const id=forms[i][0];
      check(sky.cast===id && sky.pending===Number(!still),n+"打 "+id+" "+sky.cast+" "+round.partner+" "+sky.pending+" "+world+" "+selected);
      verify(id,true);
    }
    showMap(0);
    check(!sky.pending && !sky.cast,"地図へ復帰");
  }
  // 録画時と現在の進化状態が逆の場合も、代替絵は録画時の形態を使う。
  for(const [player,stars] of [[1,59],[0,90]]) {
    switchPlayer(player);
    showMap(0);
    check(starCount()!==stars,"録画と現在の区別");
    const questions=bossQuestions(battle.key);
    startStage(false,"always",false,true,{stars,questions,events:questions.map((_,k)=>[100*(k+1),0])});
    check(round.playback && round.stars===stars,"録画の開始");
    for(const [id] of forms)
      check($("#"+id+"Sky").style.backgroundImage.includes("-iii.svg")===(stars===90),id+" 録画の代替絵");
    for(const [i,n] of [8,72,136].entries()) {
      for(let k=round.count;k<n;k++) {
        round.playback.index=k+1;
        answer(round.sequence[k],null,round.since+100);
        check(round.count===k+1,"再生の反映");
      }
      // 再生の経過時刻を進め、退場中の個体と次の主役を区別する。
      round.time+=1000;
      sky.tick(100);
      sky.enter();
      check(sky.target===forms[i][0],"録画の交代 "+n+" "+sky.target+" "+round.partner+" "+battle.key);
      verify(forms[i][0],stars===90);
    }
    showMap(0);
  }
  return {stats,image:exportImage?sheet.toDataURL():null};
}

checkInChrome(async({read,run,load,seeds,send})=>{
  const ids=await read("worlds.flatMap(w=>w.stages.map(s=>s.id))");
  seeds.splice(0,seeds.length,...[59,90].map((total,i)=>({name:"Test"+i,world:0,lastIsland:"0-0",
    records:Object.fromEntries(ids.slice(0,Math.ceil(total/3)).map((key,j)=>[key,Math.min(3,total-3*j)]))})));
  for(const [width,height,light,still] of [[1194,834,false,false],[834,1194,true,false],[390,844,true,true]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:still?"reduce":"no-preference"}]});
    await load(true);
    if(process.env.FORM_FIXTURE==="1") {
      console.log("単独検査用の成長表・編成を使用");
      await run(setupFixture);
    }
    const {stats,image}=await run(exercise,light,still,!!process.env.FORM_SHOTS);
    console.log(width,height,{light,still},stats);
    if(image) fs.writeFileSync(path.join(process.env.FORM_SHOTS,"forms-"+width+".png"),Buffer.from(image.split(",")[1],"base64"));
  }
},true,path.join(root,"index.html"));
