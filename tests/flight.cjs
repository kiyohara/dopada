// node tests/flight.cjs  実際の飛行姿勢と、前後のフレームから求めた進行方向を照合。
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {T,approach,flyOrbit,departFlight,buildDragon,buildManta,buildWhale,createWhaleMotion}=new Function(
  ["vendor/three.min","js/dragon","js/encounter","js/manta","js/whale","js/whale-motion"].map(file=>
    fs.readFileSync(path.join(__dirname,"../public",file+".js"),"utf8")).join("\n")+
  "\nreturn {T:THREE,approach,flyOrbit,departFlight,buildDragon,buildManta,buildWhale,createWhaleMotion}"
)();
const point=()=>new T.Vector3();
const forward=node=>point().set(0,0,1).applyQuaternion(node.quaternion);
let minDot=1,maxAngle=0,frames=0,departures=0;
for(const id of ["dragon","crown","manta","whale"]) {
  const ray=id==="manta",water=id==="whale";
  const model=water ? createWhaleMotion(buildWhale(T)) : ray ? buildManta(T) : buildDragon(T,id);
  const node=ray ? model.body : model.root;
  for(const aspect of [390/844,834/1194,1194/834,844/390]) {
    for(const view of ["practice","cinema","show"]) {
      const play=view==="practice",group=view==="show";
      const move=(t,route=0,reverse=false)=>{
        if(ray) model.glide(view,t,aspect,0,false,false,group,route,reverse);
        else if(play) approach(model,id,t,null,aspect,0,false,false,route,reverse);
        else if(water) model.swim(view,t,aspect,0,false,group ? 3 : 1);
        else flyOrbit(node,id,view,t,aspect,group,route,reverse);
      };
      const sample=i=>{
        move(i/60);
        return {position:node.position.clone(),nose:forward(node),roll:node.rotation.z};
      };
      const length=(view==="cinema" ? 8 : 15)*60;
      const track=Array.from({length:length+1},(_,i)=>sample(i));
      const label=[id,view,aspect].join(" ");
      for(let i=1;i<length;i++) {
        const {position,nose}=track[i];
        const velocity=point().subVectors(track[i+1].position,track[i-1].position);
        const dot=velocity.normalize().dot(nose);
        // 15 fps 相当。後半の幕の加速も含むよう、5フレーム離して比較する。
        const angle=nose.angleTo(track[Math.max(0,i-5)].nose);
        minDot=Math.min(minDot,dot);
        maxAngle=Math.max(maxAngle,angle);
        assert.ok(dot>.99 && angle<Math.PI/2,label+" "+i+" 方向 "+dot+" 旋回 "+angle);
        assert.ok(position.z<12,label+" カメラ通過");
        frames++;
      }
      const rolls=track.map(f=>f.roll);
      assert.ok(Math.max(...rolls)-Math.min(...rolls)>.2,label+" バンク");
      // 同じ時刻へ直接シークしても直前に再生した経路に依存しない。
      for(const i of [245,2,91,66]) {
        move(i/60,2,true);
        move(i/60);
        assert.deepEqual(node.position,track[i].position);
        assert.deepEqual(forward(node),track[i].nose);
      }
      if(!play) continue;
      // 低速の打鍵では周回の任意の位置が交代地点になる。前後左右と上昇・下降を含める。
      for(let i=1;i<=48;i++) {
        const age=i*.14;
        move(age,i%3,i%2===1);
        const flight=departFlight(model,id,age,aspect,1);
        const position=node.position.clone(), nose=forward(node);
        flight.draw(0);
        assert.ok(node.position.equals(position) && forward(node).dot(nose)>.9999,label+" 退場開始");
        for(let step=1;step<=6;step++) {
          flight.draw(step*flight.duration/6);
          assert.ok(node.position.z<11.9 && nose.dot(point().subVectors(node.position,position))>0,
            label+" 退場 "+age+" "+step);
          position.copy(node.position);
          nose.copy(forward(node));
        }
        assert.ok(node.position.x*flight.sign*1.2>(12-node.position.z)*aspect*.5,label+" 退場完了");
        departures++;
      }
      const heights=new Set();
      for(let route=0;route<3;route++) {
        move(.52,route);
        heights.add(node.position.y.toFixed(3));
        const {x,y,z}=node.position;
        move(.52,route,true);
        assert.deepEqual([node.position.x,node.position.y,node.position.z],[-x,y,z]);
      }
      assert.equal(heights.size,3,label+" 経路の違い");
      const lap=ray ? 4.5 : water ? 3.6 : id==="dragon" ? 2.9 : 3.1;
      for(let i=0;i<2;i++) {
        const offset=Math.round(lap*60);
        const pass=track.slice(offset*i,offset*(i+1));
        assert.ok(pass.some((f,j)=>Math.abs(f.position.y-track[offset*(i+1)+j].position.y)>.5),label+" 同一周回");
      }
    }
  }
}
console.log(frames+" frames",departures+" exits", "最小内積",minDot.toFixed(4),"最大旋回角",Math.round(maxAngle*180/Math.PI)+"°");
