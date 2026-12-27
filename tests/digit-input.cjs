"use strict";
const {checkInChrome}=require("./results.cjs");

checkInChrome(async({load,run,send})=>{
  for (const [width,height] of [[1194,834],[834,1194],[390,844],[568,320]]) {
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await load(true);
    await run(ui=>{
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      const groups=["12345","67890","j7","sky90","f456","m23"];
      Object.assign(stage(),{groups});
      startStage();
      const press=(n,extra={})=>document.body.dispatchEvent(new KeyboardEvent("keydown",{
        bubbles:true,cancelable:true,code:"Digit"+n,key:n,...extra
      }));
      for(const options of [{repeat:true},{shiftKey:true},{ctrlKey:true},{altKey:true},{metaKey:true},
        {isComposing:true},{code:"Numpad1",location:3},{code:"Unidentified"}]) press("1",options);
      check(!round.count && !round.mistakes,"対象外の入力");
      const bases=";ASDFFJJKL", names=["小指","薬指","中指","人さし指","人さし指","中指","薬指","小指"];
      for(const group of groups) for(const k of group) {
        check(document.querySelector("#returnGuide").hidden && ui.text("#target.groupKeys")===group &&
          ui.text("#target .current")===k,"数列 "+group);
        if(/[0-9]/.test(k)) {
          const from=bases[k],i="ASDFJKL;".indexOf(from);
          const label=(i<4?"左手の":"右手の")+names[i];
          check(ui.text("#finger")===label && keys.get(from).classList.contains("base") &&
            keys.get(k).classList.contains("active") && lastMotion.join("")==="D"+from+k,"運指 "+k);
          const bad=String((Number(k)+1)%10),before=round.count;
          press(bad);
          check(round.count===before && keys.get(bad).classList.contains("mistyped"),"訂正 "+bad);
          press(k);
        } else ui.press(k);
        check(!$(".key.mistyped"),"誤打解除");
      }
      check(round.finished && round.count===24 && !round.log,"入力の完了・録画の分離");
    });
    console.log(width+"×"+height,"数字段10キー・運指・英数・対象外・誤打 OK");
  }
});
