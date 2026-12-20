import assert from 'node:assert/strict';
import {lot,bayPosition,boundaryX} from './parking-scale-v1.16.7.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {parking} from './vehicle-mounts-v1.16.21.mjs';

for(const id of modelIds){
 for(let bay=0;bay<5;bay++){
  const {x,y,width,contact,label}=bayPosition(id,bay),scale=width/1024;
  const top=y-contact*608*scale;
  assert(Math.abs(top+label*608*scale-lot.tagY)<1e-6);
  const centre=lot.first+lot.pitch*bay;
  assert(Math.abs(x-centre)+width/2<lot.pitch/2,id+' canvas stays inside its column');
  assert(top>0&&top+608*scale<lot.tagY,id+' clears the driver label');
  for(const [cx,cy,rx,ry] of parking[id].slice(2,5)){
   const tyreX=x+(cx-512)*scale,tyreY=top+(cy+ry)*scale;
   assert(tyreX-rx*scale>boundaryX(bay,tyreY)+6,id+' inside left line');
   assert(tyreX+rx*scale<boundaryX(bay+1,tyreY)-6,id+' inside right line');
  }
 }
}
// Compare the actual painted body widths, excluding the source frame padding.
const ratio=bayPosition('15',1).width*951/(bayPosition('03',2).width*959);
assert(ratio>1.18&&ratio<1.20);
assert(bayPosition('12',0).width<bayPosition('03',0).width);
console.log(modelIds.length*5+' bay positions checked. FG / Excel projected width ratio '+ratio.toFixed(3));

import {range,fits} from './workshop-catalog-v1.16.23.mjs';
import {visibleBuild,stance,tyreMotion} from './visible-build-v1.16.23.mjs';
import {racePose} from './vehicle-art-v1.16.25.mjs';
import {raceCamera,projectRaceCar,visibleTyreContacts} from './race-geometry-v1.16.25.mjs';
import {streetLamp,streetObjects} from './night-road-v1.16.21.mjs';

let configs=0,frames=0;
for(const modelId of modelIds){
 const tyres=range.filter(p=>p.slot==='tyres'&&!p.factory&&fits(p,modelId,'automatic'));
 assert(tyres.some(p=>p.dragUse==='Track')&&tyres.some(p=>p.dragUse==='Street'),modelId);
 for(const tyre of [null,...tyres]){
  const appearance=visibleBuild(modelId,{fitted:tyre?[tyre]:[]});
  configs++;
  for(const laneId of ['left','right']){
   const pose=racePose({id:modelId},'close',laneId);
   const lane={laneId,modelId,appearance,distanceM:0,lateralM:laneId==='left'?-2:2};
   const g=pose.contacts(lane);
   for(const [w,h] of [[1280,800],[844,390],[390,844],[1920,1080]]){
    const cam=raceCamera(lane,w,h),projection=projectRaceCar(cam,lane);
    const contact=visibleTyreContacts(cam,lane,g,projection);
    assert.equal(Object.keys(contact).length,3);
    for(const p of Object.values(contact)){
     assert(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.rx>0);
     assert.equal(p.y,p.point.y);
    }
    frames++;
   }
   for(const key of ['frontRight','rearRight']){
    const load=loadN=>tyreMotion({...lane,wheelContacts:{[key]:{loadN,staticN:3400}}},key);
    assert(load(6000).compression>load(1000).compression);
    assert.equal(load(0).compression,0);
   }
  }
 }
}
assert(stance({pitchRad:.01},'front')<stance({pitchRad:.01},'rear'));
const lamps=streetObjects(true,402.336).filter(o=>o.type==='lamp');
for(const lamp of lamps){
 const light=streetLamp(lamp.z);
 assert.equal(light.side,Math.sign(lamp.x));assert.equal(light.strength,1);
 assert.equal(streetLamp(lamp.z+18).strength,0);
}
console.log({configs,frames,lamps:lamps.length});
