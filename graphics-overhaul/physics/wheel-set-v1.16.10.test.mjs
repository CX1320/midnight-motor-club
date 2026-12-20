import assert from 'node:assert/strict';
import {modelIds} from './showroom-v1.16.3.mjs';
import {drivetrain,awdModels} from './cs-hardware-v1.16.3.mjs';
import {range,fits} from './workshop-catalog-v1.16.3.mjs';
import {stockFit} from './factory-stance-v1.16.3.mjs';
import {visibleBuild} from './visible-build-v1.16.6.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {opponentSetup} from './opponent-setup-v1.16.8.mjs';
import {drivers} from './maccas-v1.16.10.mjs';

let sets=0;
for(const modelId of modelIds){
 const native=drivetrain(modelId);
 const layouts=[native,...(native!=='RWD'?['RWD']:[]),...(native!=='AWD'&&awdModels.includes(modelId)?['AWD']:[])];
 const parts=range.filter(p=>p.slot==='tyres'&&fits(p,modelId,'automatic'));
 for(const drive of layouts)for(const tyre of parts){
  const work={tubs:1,...(native!==drive?{drivetrain:drive}:{})};
  const upgrades=[{catalogId:tyre.id,condition:100}],app=visibleBuild(modelId,{upgrades,work});
  assert.deepEqual(app,visibleBuild(modelId,{work,fitted:[tyre]}));
  if(tyre.factory){assert.deepEqual(app,visibleBuild(modelId,{work}));continue}
  assert(app.front.mark&&app.front.mark===app.rear.mark);
  assert.equal(app.front.drag,app.rear.drag);
  if(tyre.dragUse)for(const axle of [app.front,app.rear]){
   const radius=stockFit(modelId).radius;
   if(axle.skinny)assert.equal(axle.scale,Math.min(1,tyre.diameterIn*12.7/radius*.94));
   else{
    assert.equal(axle.depth,tyre.widthMm/205);
    assert(Math.abs(radius*axle.scale*axle.rim/12.7-tyre.rimIn)<.001);
    const smaller=parts.find(p=>p.dragUse===tyre.dragUse&&p.diameterIn<tyre.diameterIn);
    if(smaller)assert(visibleBuild(modelId,{work,fitted:[smaller]})[drive==='RWD'?'rear':'front'].scale<axle.scale);
   }
  }
  if(drive==='AWD')assert.deepEqual(app.front,app.rear);
  else{
   const [skinny,main]=drive==='RWD'?[app.front,app.rear]:[app.rear,app.front];
   assert(skinny.skinny&&!main.skinny&&skinny.depth<main.depth);
   assert.equal(skinny.treadPattern,'runner');
  }
  const {spec}=buildOfflineStarter({modelId,upgrades,work,transmission:'automatic',laneId:'left',plate:'TST-001'});
  for(const [key,corner] of Object.entries(spec.launch.chassis.corners)){
   const axle=key.startsWith('front')?'front':'rear';
   if(app[axle].skinny)assert.equal(corner.tyreHalfWidthM,.115/2);
   else assert(corner.tyreHalfWidthM>.115/2);
   assert.equal(spec.tyreDefinitions[key].tyreSpec.treadPattern,app[axle].treadPattern);
  }
  sets++;
 }
}
const setup={modelId:'01',engineId:'jz',transmission:'automatic'};
for(const [work,expected] of [[{},'GM 4L60-E'],[{autoRatios:[180,100]},'Powerglide'],[{autoRatios:[248,148,100]},'T400'],[{autoRatios:[180,100],customBox:1},'C&S custom'],[{autoRatios:[235,146,100]},'C&S custom']]){
 const {engine,gearbox}=opponentSetup({...setup,work});
 assert(engine==='2JZ-GTE'&&gearbox.startsWith(expected)&&gearbox.endsWith('auto'));
}
assert.match(opponentSetup({...setup,transmission:'manual',work:{manualRatios:[320,210,148,110,85]}}).gearbox,/C&S custom · 5-speed manual/);
for(const [engineId,name] of Object.entries({rb:'RB26DETT',rew:'13B-REW',evo:'4G63T',oem10:'351 Cleveland',oem17:'EJ257',stock:'L36 Ecotec',hemi:'Pro Line 588 Hemi'})){
 assert.equal(opponentSetup({...setup,engineId}).engine,name);
}
for(const n of drivers){
 const info=opponentSetup(n.build);
 assert(info.engine&&info.gearbox&&!JSON.stringify(info).includes('undefined'));
}
console.log(sets+' aftermarket sets across factory and converted layouts, plus '+drivers.length+' opponent summaries passed.');
