"use strict";

// バイト列は skySource、展開済みの骨格と描画資源はこのレンダラーの編成だけが持つ。
(() => {
  window.createSkyCast=(T,renderer)=>{
    const slots=new Map();
    let serial=0;
    function later(kind,job) {
      if (kind==="dragon") return setTimeout(job,0);
      if (window.requestIdleCallback) window.requestIdleCallback(job,{timeout:180});
      else setTimeout(job,0);
    }
    function release(slot) {
      try { slot.stage?.dispose(); }
      finally { slot.rig?.dispose(); }
      slot.stage=slot.rig=null;
    }
    function drop(slot) {
      if (slots.get(slot.kind)===slot) slots.delete(slot.kind);
      slot.done(null);
      try { release(slot); } catch { /* 他の個体の解放を続ける */ }
    }
    function clear() {
      serial++;
      for (const slot of slots.values()) drop(slot);
    }
    function warm(slot,bytes) {
      if (slots.get(slot.kind)!==slot) return;
      const {kind,rank}=slot;
      const target=renderer.getRenderTarget();
      // 待機中は本番と同じ出力先で色空間別のシェーダーまで準備する。
      const small=renderer.domElement.hidden ? null : new T.WebGLRenderTarget(16,16);
      const viewport=renderer.getViewport(new T.Vector4());
      try {
        slot.rig=window.readCinemaRig(T,bytes);
        slot.stage=window.createSkyStage({T,kind,rank,rig:slot.rig,renderer});
        // 表示先を変更せず、初回の頂点転送、ボーンテクスチャと炎の準備を済ませる。
        if (small) renderer.setRenderTarget(small);
        else renderer.setViewport(0,0,8,8);
        for (const time of kind==="dragon" ? [0,4.3] : [kind==="whale" ? 4.55 : 7.24]) {
          slot.stage.draw({time,aspect:1.5,view:"cinema",quality:2,technique:true});
        }
        if (renderer.getContext().isContextLost()) throw Error("WebGL");
        slot.ready=true;
        slot.done(slot.stage);
      } finally {
        renderer.setRenderTarget(target);
        renderer.setViewport(viewport);
        small?.dispose();
      }
    }
    function load(kind,rank) {
      const slot={kind,rank,ready:false};
      slot.wait=new Promise(resolve=>{slot.done=resolve;});
      slots.set(kind,slot);
      Promise.resolve().then(()=>window.skySource.load(kind,rank===4 ? 3 : rank)).then(bytes=>{
        later(kind,()=>{
          try { warm(slot,bytes); }
          catch { drop(slot); }
        });
      },()=>drop(slot));
      return slot;
    }
    function select(forms,only) {
      const ticket=++serial;
      for (const slot of slots.values()) {
        if (forms[slot.kind]!==slot.rank) drop(slot);
      }
      const jobs=Object.entries(forms).filter(([kind])=>!only || only===kind).map(([kind,rank])=>
        (slots.get(kind) || load(kind,rank)).wait);
      return Promise.all(jobs).then(()=>ticket===serial);
    }
    function get(kind,rank) {
      const slot=slots.get(kind);
      return slot?.ready && slot.rank===rank ? slot.stage : null;
    }
    function pending(kind,rank) {
      const slot=slots.get(kind);
      return slot?.rank===rank && !slot.ready;
    }
    function reject(stage) {
      for (const slot of slots.values()) if (slot.stage===stage) drop(slot);
    }
    return {select,get,pending,reject,clear};
  };
})();
