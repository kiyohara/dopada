// 原版のカメラと照明を専用シーンに閉じ、投影後に演出全体を配置する。
(() => {
  "use strict";
  const clamp = v => Math.max(0,Math.min(1,v));
  const ease = v => .5-.5*Math.cos(Math.PI*clamp(v));

  window.createSkyStage = function createSkyStage({T,kind,rank,rig,renderer}) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(45,1,.01,1000);
    scene.add(rig.root);
    const dragon = kind==="dragon", whale = kind==="whale";
    // 第四形態も第三形態の骨格・光源・技を保持する。
    const base=rank===4 ? 3 : rank;
    const stage = (dragon ? window.stageDragon : window.stageOcean)({
      T,kind,rank:base,rig,renderer,scene,camera
    });
    const tide=!dragon && window.createSkyTide?.({T,kind,rank:base,rig,scene});
    const crest=rank===4 && window.createSkyAscend({T,kind,rig,scene});
    const anchor = rig.root.getObjectByName(dragon ? "Thorax" : whale ? "Rostrum" : "Core");
    const point = new T.Vector3();
    const duration = rig.duration;
    // 飛龍とマンタの末尾は次のフレームの直前。クジラは先頭を末尾にも持つ。
    const period = whale ? duration : duration+1/30;
    let disposed = false;
    let stillBounds;

    // 静止時だけ変形済みの輪郭を一度採寸。指定された空き枠の中心に収める。
    function measure() {
      const box = new T.Box2(), vertex = new T.Vector3();
      rig.root.traverse(mesh=>{
        if (!mesh.isSkinnedMesh) return;
        for (let i=0; i<mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).project(camera);
          box.expandByPoint(vertex);
        }
      });
      const {min,max} = box;
      return {aspect:camera.aspect, width:max.x-min.x, height:max.y-min.y,
        x:(max.x+min.x)/2, y:(max.y+min.y)/2};
    }

    function draw({time,aspect,view,x=0,y=0,scale=1,mirror=false,still=false,quality=2,kick=0,technique=false}) {
      if (disposed) throw Error("終了したシーンです");
      const cinema = view==="cinema", practice = view==="practice";
      // 短い登場でも正面の姿を見せ、同じ骨格の動きをそこから順に再生する。
      const lead = practice ? (dragon ? 3.28 : whale ? 4.55 : 7.24) : dragon ? 1.2 : 0;
      const elapsed = Math.max(0,time);
      const orbit=dragon && view==="show" && !still;
      const phase = cinema ? elapsed : (elapsed+lead)%period;
      const t = still ? (dragon ? 3.18 : whale ? 5.22 : 7.35) :
        orbit ? phase : Math.min(duration,phase);
      camera.aspect = aspect;
      // 飛龍の翼が同じ位相に戻るのは7.4秒後。末尾の約0.56秒で次の
      // 羽ばたきに渡し、先行した0.6秒を次の接近までに滑らかに戻す。
      const overlap=7.4;
      if (orbit && t>=overlap) {
        rig.seek(t,t-overlap,ease((t-overlap)/(duration-overlap)));
      } else if (orbit && t<2) {
        rig.seek(t+(period-overlap)*(1-ease(t/2)));
      } else rig.seek(t);
      const fire = !!stage.frame(t,mirror,quality===0,orbit ? period : 0);
      // 外側の移動は各シーンの遠近とボーンを変えない。前回の倍率を累積させない。
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      let dx=0, dy=0, zoom=1;
      if (!cinema) {
        anchor.getWorldPosition(point).project(camera);
        if (still) {
          if (stillBounds?.aspect!==aspect) stillBounds=measure();
          zoom=1.92/Math.max(stillBounds.width,stillBounds.height);
          dx=-stillBounds.x*zoom;
          dy=-stillBounds.y*zoom;
        } else if (practice) {
          const tall = ease((1.12-aspect)/.6);
          const pulse = 1+.034*clamp(kick);
          if (dragon) {
            // 上端中央のお題から離れた側で吐き、横切る間は鍵盤の奥へ沈む。
            zoom = (1.78-.46*ease((t-4.7)/1.7))*pulse;
            dy = .44-.45*ease((t-5.05)/.87)+.18*ease((t-6.25)/.76)
              -.53*point.y*zoom;
            const bank = ease((t-2.2)/.9)*(1-ease((t-4.95)/.87));
            dx = (.19+.07*tall)*bank+3.6*(ease((t-6.85)/.93)+1-ease(t/.87));
            if (t<2.9) dy -= .44*ease((2.9-t)/.84);
          } else if (whale) {
            zoom = 1.53*pulse;
            dx = -.38*point.x;
            dy = .12+.36*ease(Math.abs(point.x)/.51)-.88*point.y*zoom;
          } else {
            zoom = 1.39*pulse;
            // 翼を広げて手前へ滑空。奥へ回る間も鼻先の進む側に余白を設ける。
            dx = -.29*Math.cos((t-.6)*Math.PI/4);
            dy = .18+.4*ease(Math.abs(point.x*zoom+dx)/.41)-.6*point.y;
          }
          // 縦長ではお題が画面の中ほどに下がるので上空を横切る。
          dy += tall*(.59-.5*point.y*zoom-dy);
          // 第四形態は接近の冒頭だけ翼端と背の装飾にも余白を残す。
          if (crest) {
            const reveal=1-ease((elapsed-1.12)/.82);
            zoom*=1-(dragon ? .16 : whale ? .12 : .26)*reveal;
            dy-=(dragon ? .42 : whale ? .15 : .27)*reveal;
            if (!dragon && !whale) dx*=1-.8*reveal;
          }
          // 潮柱が上端から切れないよう、登場時に噴気孔の上に余白を確保。
          if (whale && technique && tide) {
            const space=ease((t-3.8)/.75)*(1-ease((t-5.72)/.92));
            dy-=(.21+.06*tall)*space;
          }
        } else {
          // 集合時は各枠の中で旋回。奥へ回る間も投影倍率を保つ。
          if (dragon) {
            const turn=t<2 ? t+period : t;
            // 横長では翼を振り上げる高さ、縦長では旋回後の尾に余白を残す。
            const tall=ease((1.25-aspect)/.7);
            const margin=.24+.115*tall+.14*ease((aspect-1.19)/.61);
            const retreat=.79*ease((turn-3.5)/3.1)+margin*ease((turn-5.8)/.73);
            zoom = 1.52-retreat*(1-ease((turn-7.35)/2.65)**(1+.85*tall));
            dx = -.78*point.x*zoom;
            dy = -.72*point.y*zoom;
          } else {
            dx = -(whale ? .58 : .68)*point.x;
            dy = -.54*point.y;
          }
        }
      }
      if (scale*zoom<.001) return {fire:false};
      const sx = scale*(mirror ? -1 : 1);
      const p = camera.projectionMatrix.elements;
      p[0] *= sx*zoom;
      p[5] *= scale*zoom;
      p[8] -= x+dx*sx;
      p[9] -= y+dy*scale;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if (crest) crest.frame(orbit ? t*duration/period : t,quality);
      const wave=tide && tide.frame(camera,elapsed,view,sx,quality,technique && !still);

      // 個体ごとに別のカメラを使うので、色とステンシルを保ち深度だけ初期化。
      const {autoClear,autoClearColor,autoClearDepth,autoClearStencil} = renderer;
      try {
        renderer.autoClear = renderer.autoClearDepth = true;
        renderer.autoClearColor = renderer.autoClearStencil = false;
        renderer.render(scene,camera);
      } finally {
        Object.assign(renderer,{autoClear,autoClearColor,autoClearDepth,autoClearStencil});
      }
      return {fire,wave};
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (crest) crest.dispose();
      if (tide) tide.dispose();
      stage.dispose();
      scene.remove(rig.root);
    }
    return {duration,draw,dispose};
  };
})();
