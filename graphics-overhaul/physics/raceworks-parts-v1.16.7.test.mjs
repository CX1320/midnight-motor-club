import assert from 'node:assert/strict';
import {range,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.3.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {hubPull} from './dyno-v1.16.7.mjs';
import {brakeThermalStep} from './brakes-and-controls.mjs';
import {stepTyreCondition,tyreVerticalProperties} from './tyre.mjs';
import {DAMAGE_PARTS,interpolateTorque} from './engine.mjs';
import {converterStallRpm} from './drivetrain.mjs';

const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' differs from '+b);
const tyre=spec=>spec.tyreDefinitions[spec.powertrain.axle+'Left'].tyreSpec;
const grip=(spec,surface)=>Math.max(...tyre(spec).surfaces[surface].intact.driveMu.map(([,mu])=>mu));
const slipWear=spec=>stepTyreCondition(tyre(spec),{condition:1,treadTempC:30,carcassTempC:30},
 {frictionEnergyJ:10000,rollingLossJ:0,distanceM:0,gaugePressurePa:200000,normalLoadN:3000,ambientC:20},.1).wearLost;
const brake=spec=>spec.launch.brakeSystem;
const hotFriction=pad=>brakeThermalStep(pad,{temperatureC:300,wear:0},{ambientC:20,heatJ:0},0).frictionMultiplier;
const part=(catalogId,condition=100)=>({catalogId,condition});
const plate='TST-139';
let motors=0;
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const vehicle={modelId,transmission,plate,laneId:'left',engineId:'stock',service:{plate}};
 const rangeForCar=range.filter(p=>p.shopId==='raceworks'&&p.revision==='mm9'&&fits(p,modelId,transmission));
 assert.equal(rangeForCar.length,16);
 assert(!rangeForCar.some(p=>['gearbox','diff','tyres'].includes(p.slot)));
 for(const p of CATALOG_BY_ID.values())if(p.revision==='mm9'&&['gearbox','diff','tyres'].includes(p.slot)&&fits(p,modelId,transmission))rangeForCar.push(p);
 assert.equal(rangeForCar.length,19);
 const id=slot=>rangeForCar.find(p=>p.slot===slot).id;
 const build=(upgrades=[],work={})=>buildOfflineStarter({...vehicle,upgrades,work}).spec;
 const run=(...slots)=>build(slots.map(s=>part(id(s))),slots.includes('tyres')?{tubs:1}:{});
 const older=(key,supplier='raceworks')=>part('mm7_'+supplier+'_'+modelId+'_'+key);
 const base=build(),all=run(...rangeForCar.map(p=>p.slot));
 const wide=[part(id('tyres'))],axle=modelId==='03'?'front':'rear';
 const width={'01':.275,'02':.235,'03':.225}[modelId];
 assert.throws(()=>build(wide),/tubs/i);
 assert.throws(()=>build(wide,{frame:1}),/tubs/i);
 for(const frame of [2,3,4]){
  if(axle==='front'&&frame!==4)assert.throws(()=>build(wide,{frame}),/tubs/i);
  else close(build(wide,{frame}).launch.chassis.corners[axle+'Left'].tyreHalfWidthM,width/2);
 }
 assert.deepEqual(build([],{tubs:1}).tyreDefinitions,base.tyreDefinitions);
 for(const [key,stock] of Object.entries(base.tyreDefinitions)){
  const fitted=all.tyreDefinitions[key],corner=all.launch.chassis.corners[key];
  if(!key.startsWith(axle)){
   assert.equal(fitted.tyreSpec.treadPattern,'runner');
   assert.deepEqual(fitted.tyreSpec.surfaces,stock.tyreSpec.surfaces);
   close(corner.tyreHalfWidthM,.115/2);
   continue;
  }
  close(corner.tyreHalfWidthM,width/2);
  close(fitted.referenceUnloadedRadiusM,stock.referenceUnloadedRadiusM);
  close(fitted.tyreSpec.surfaces.prepped.intact.rollingRadiusM,stock.tyreSpec.surfaces.prepped.intact.rollingRadiusM);
  const contact=def=>tyreVerticalProperties(def.tyreSpec,{condition:1,carcassTempC:20},{gaugePressurePa:200000,normalLoadN:3300}).footprint;
  close(contact(fitted).effectiveWidthM,width*.85);
  close(contact(fitted).areaM2,contact(stock).areaM2);
  assert(contact(fitted).meanLengthM<contact(stock).meanLengthM);
 }
 for(const [block,margin] of [['block',1.18],['race-block',1.32],['billet',1.45]]){
  const spec=block==='billet'?build([],{'stock-block':1}):build([older(block)]);
  close(spec.engine.designBmepPa,base.engine.designBmepPa*margin);
  assert.deepEqual(spec.engine.torqueCurve,base.engine.torqueCurve);
 }
 const rotating=run('pistons','rods','crankshaft','headGasket','valvetrain');
 assert.deepEqual(rotating.engine.torqueCurve,base.engine.torqueCurve);
 close(rotating.engine.inertiaKgM2,.94*base.engine.inertiaKgM2);
 for(const key of DAMAGE_PARTS){
  const fresh=all.engine.damage[key],half=build([part(id(key),50)]).engine.damage[key],stock=base.engine.damage[key];
  assert(fresh.limit>half.limit&&half.limit>stock.limit&&fresh.ultimate>stock.ultimate);
  assert(fresh.fatiguePerCycle<half.fatiguePerCycle&&half.fatiguePerCycle<stock.fatiguePerCycle);
 }
 const bearings=run('bearings'),pump=run('engine-cooling');
 assert(bearings.engine.dragNmAtReference<base.engine.dragNmAtReference);
 assert(pump.engine.dragNmAtReference>base.engine.dragNmAtReference);
 assert(bearings.engine.torqueCurve.at(-2)[1]>base.engine.torqueCurve.at(-2)[1]);
 assert(pump.engine.torqueCurve.at(-2)[1]<base.engine.torqueCurve.at(-2)[1]);
 close(all.environment.coolantCoolingWPerC,1.46*base.environment.coolantCoolingWPerC);
 for(const path of ['cylinder-head','cam','valve-springs','intake','exhaust']){
  const torques=run(path).engine.torqueCurve;
  assert(torques[2][1]<base.engine.torqueCurve[2][1],path);
  assert(torques.at(-2)[1]>base.engine.torqueCurve.at(-2)[1],path);
 }
 const mixed=build([older('cam','vanta'),part(id('cylinder-head')),part(id('exhaust'))]);
 assert(mixed.engine.torqueCurve[2][1]>all.engine.torqueCurve[2][1]);
 assert(mixed.engine.torqueCurve.at(-2)[1]<all.engine.torqueCurve.at(-2)[1]);
 const box=all.powertrain.transmission,original=base.powertrain.transmission;
 close(box.shiftTimeS,original.shiftTimeS*.72);
 close(box.gearboxThermal.designInputNm,original.gearboxThermal.designInputNm*1.62);
 close(box.gearboxThermal.ultimateInputNm,original.gearboxThermal.ultimateInputNm*1.52);
 if(transmission==='automatic'){
  close(box.converter.driveMap[0].capacity,original.converter.driveMap[0].capacity/1.25**2);
  close(box.converter.driveMap[0].tr,original.converter.driveMap[0].tr*1.02);
  assert.equal(box.converter.driveMap.at(-1).tr,1);
  const stall=t=>converterStallRpm({driveMap:t.converter.driveMap,idleRpm:base.engine.idleRpm,maxRpm:base.engine.designRpm,
   netEngineTorqueAtRpm:rpm=>interpolateTorque(base.engine.torqueCurve,rpm)});
  assert(stall(box).reachable&&stall(box).rpm>stall(original).rpm);
 }else{
  close(box.clutch.clampForceN,original.clutch.clampForceN*1.62);
  close(box.clutch.thermalCapacityJPerC,original.clutch.thermalCapacityJPerC*1.48);
 }
 close(box.finalDrive,original.finalDrive*1.13);
 const worn=build([part(id('diff'),40)]).powertrain.transmission;
 close(worn.finalDrive,box.finalDrive);
 assert(worn.finalDriveEfficiency<box.finalDriveEfficiency);
 close(build([part(id('diff'))],{diffRatio:[411]}).powertrain.transmission.finalDrive,4.11);
 const legacy=build([older('tyres'),older('front-brake'),older('rear-brake'),older('crankshaft')]);
 close(legacy.engine.inertiaKgM2,base.engine.inertiaKgM2*.92);
 assert(grip(legacy,'dry')>grip(all,'dry')&&grip(legacy,'prepped')<grip(all,'prepped'));
 assert(slipWear(legacy)<slipWear(all));
 for(const axle of ['front','rear']){
  const slot=axle+'-brake',near=axle+'Left',far=axle==='front'?'rearLeft':'frontLeft';
  const replacement=brake(run(slot)),stock=brake(base);
  assert.deepEqual(replacement.wheels[far],stock.wheels[far]);
  assert(hotFriction(replacement.wheels[near])>hotFriction(stock.wheels[near]));
  const bias=b=>b.hardware[axle+'ServiceNmPerWheel']/b.hardware.rearParkingNmPerWheel;
  assert(bias(brake(legacy))>bias(replacement)&&bias(replacement)>bias(stock));
 }
 const kit=brake(build([part('pads-'+modelId+'-bravex-r1')]));
 assert.deepEqual(kit.wheels.frontLeft,kit.wheels.rearLeft);
 for(const engineId of modelId==='03'?['stock','k24']:['stock','k24','ls','coyote','barra']){
  const full={...vehicle,engineId,work:{tubs:1},upgrades:rangeForCar.map(p=>part(p.id))};
  const pull=hubPull(full);
  assert(pull.points.length>=5&&pull.points.every(p=>Number.isFinite(p.nm)&&p.nm>0));
  close(pull.finalDrive,box.finalDrive);
  motors++;
 }
 // Separate engine builds must never inherit previous parts' calibrations.
 assert.deepEqual(build().engine,base.engine);
}
console.log('C&S component, torque, wear, mixed-brand, wheel tub and driven-axle checks passed, including',motors,'full dyno pulls.');
