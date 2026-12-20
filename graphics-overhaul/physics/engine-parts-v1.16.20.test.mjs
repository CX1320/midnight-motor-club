import assert from 'node:assert/strict';
import {range,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.20.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.20.mjs';
import {swapSlots} from './swap-fitment-v1.16.16.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
const slots=['block',...swapSlots,'intake','exhaust','radiator','engine-cooling','nitrous','induction'];
const parts=range.filter(p=>!p.factory&&slots.includes(p.slot));
const tested=new Set(),missed=[];
for(const part of parts){
 const modelId=modelIds.find(id=>fits(part,id,'automatic'));
 const engineId=part.requiredMotor||'stock';
 const assembly=engineId==='stock'?[]:['block',...swapSlots].filter(k=>k!==part.slot).map(slot=>
  [...CATALOG_BY_ID.values()].find(p=>p.requiredMotor===engineId&&p.slot===slot&&fits(p,modelId,'automatic')));
 const work=part.modular?{jet:100,nozzle:'Plate',solenoid:'Wet',button:1}:{};
 function sample(condition){
  const upgrades=[...assembly,part].map(p=>({catalogId:p.id,condition:p===part?condition:100}));
  const {spec}=buildOfflineStarter({plate:'TST-100',laneId:'left',modelId,transmission:'automatic',engineId,work,upgrades});
  const e=spec.engine;
  if(part.slot==='induction'||part.slot==='nitrous')return e.adders[part.adderKind??'nitrous'].health;
  if(['radiator','engine-cooling'].includes(part.slot))return spec.environment.coolantCoolingWPerC;
  if(part.slot==='block')return e.designBmepPa;
  if(part.slot==='crankshaft')return e.inertiaKgM2;
  if(e.damage[part.slot])return e.damage[part.slot].limit;
  return e.torqueCurve;
 }
 try{assert.notDeepEqual(sample(100),sample(55));tested.add(part.id)}catch(e){missed.push([part.id,e.message.slice(0,80)])}
}
console.log(tested.size,'unique fitted engine components tested at two conditions',missed.length,'failures',missed.slice(0,15));
assert.equal(missed.length,0);
