"use strict";

// キーの半径は50。軽量時の最初の2本だけでも左右に広がる構図にする。
window.CosmicArt=(()=>{
  const art=window.KeyArt;
  art.register("frost",[
    "M-48-42L-89-81 -141-72 -177-101 -136-93 -89-81 -108-127 -48-42",
    "M48 42L89 81 141 72 177 101 136 93 89 81 108 127 48 42",
    "M-51 18L-113 65 -178 49 -113 44 -51 18M-104 48L-125 99 -91 40",
    "M51-18L113-65 178-49 113-44 51-18M104-48L125-99 91-40"
  ],[
    "M-46-43L-57-63 -62-54 -46-43M46 43L57 63 62 54 46 43",
    "M-47 40L-62 55 -51 58 -47 40M47-40L62-55 51-58 47-40"
  ]);
  art.register("plasma",[
    "M-50 21C-184 37-108-125-223-51M-62 24Q-114 108-159 35T-227 30",
    "M50-21C184-37 108 125 223 51M62-24Q114-108 159-35T227-30",
    "M-45-40Q-133-136-137-54T-219-69M45 40Q133 136 137 54T219 69",
    "M-25 51Q-117 136-107 51M25-51Q117-136 107-51"
  ],[
    "M-50 21C-84-5-29-43-48-59M50-21C84 5 29 43 48 59",
    "M23-51Q-60-74-44-40M-23 51Q60 74 44 40"
  ]);
  art.register("nebula",[
    "M-49-36C-258-57-232 101-79 68Q-9 52-22 97",
    "M49 36C258 57 232-101 79-68Q9-52 22-97",
    "M-66-46Q-211-78-240 32M66 46Q211 78 240-32",
    "M-98 81L-98 82M-151-70L-151-69M183-47L183-46M78 78L78 79M-209 47L-209 48"
  ],[
    "M-51 11Q-71-70 8-51M51-11Q71 70-8 51",
    "M-57 42L-56 43M-23 56L-22 56M57-42L56-43M23-56L22-56"
  ]);
  art.register("quasar",[
    "M-46 35Q-238 112-244 68Q-250 6-69-21M-169 35L-145 59 -169 82 -193 59Z",
    "M46-35Q238-112 244-68Q250-6 69 21M169-35L145-59 169-82 193-59Z",
    "M-50-28L-232-96M50 28L232 96M-32 53L-97 128M32-53L97-128",
    "M-46 43L-281 101M46-43L281-101"
  ],[
    "M-40 46L-60 58 -52 35M-46-39Q-69-65-12-55",
    "M40-46L60-58 52-35M46 39Q69 65 12 55"
  ]);

  // セットの両方を同じ展示台に載せる。購入判断と装備の反映は呼び出し側が行う。
  function present(method,options) {
    if(options?.group!=="set" || options.id!=="quasar") return art[method](options);
    if(!art[method]({...options,group:"keyboard"})) return false;
    const stage=document.querySelector("#customize .itemReveal .itemStage");
    if(stage) {
      stage.parentElement.classList.add("twinSet");
      if(!stage.querySelector(".kiiboArt") && window.KiiboArt) {
        const model=KiiboArt.create(options.level);
        model.dataset.motion="hello";
        stage.append(model);
      }
    }
    return true;
  }
  return {preview:options=>present("preview",options),acquired:options=>present("acquired",options),clear:art.clear};
})();
