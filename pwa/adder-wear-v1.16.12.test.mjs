import assert from 'node:assert/strict';
import {currentParts,createWearStore,factorySpares} from './wear-v1.16.11.mjs';
import {replacementPlan} from './replacements-v1.16.12.mjs';
import {vehicleMass,partKg} from '../graphics-overhaul/physics/part-mass-v1.16.7.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.16.7.mjs';
import {initialRaceSimulation} from '../graphics-overhaul/physics/race-simulation-v1.16.7.mjs';
import {passCondition} from '../graphics-overhaul/physics/pass-condition-v1.16.0.mjs';

const uid='driver',plate='ABC-001',modelId='01',transmission='automatic';
const vehicle={plate,modelId,transmission,laneId:'left'};
const project={installed:'stock',parts:[],plate};
const make=(slot,family,massDelta)=>({slot,condition:100,price:1000,name:family,
 family,id:'instance-'+family,fittedPlate:plate,fittedSlot:slot,massDelta});
const turbo=make('induction','turbo',14),kit=make('nitrous','nitrous',9);
const db=new Map();
const sdk={
 doc:(_, ...parts)=>parts.join('/'),
 runTransaction:async(_,fn)=>{
  const writes=[];
  const result=await fn({
   get:key=>{assert.equal(writes.length,0);return {exists:()=>db.has(key),data:()=>structuredClone(db.get(key))}},
   update:(key,changes)=>writes.push([key,{...db.get(key),...changes}]),set:(key,d)=>writes.push([key,d])
  });
  for(const [key,d] of writes)db.set(key,d);
  return result;
 },
 serverTimestamp:()=>1
};
const key=p=>'upgradeStock/'+uid+'/items/'+p.id;
const gas=()=>db.get(key(kit));
for(const item of [turbo,kit])db.set(key(item),item);
const wear=createWearStore({uid,plate,auth:{currentUser:{uid}},db,sdk});
const record={epoch:0,health:{},removed:{}};
function inspect(){
 const fitted=[...db.values()].filter(p=>p.fittedPlate===plate);
 return {...vehicle,fitted,work:{},...currentParts(record,project,fitted,{},transmission)};
}
const first=inspect();
assert.deepEqual(factorySpares(record,first.fitted,'stock'),[]);
assert.equal(first.bottleRemaining,1);
assert.equal(first.bindings.nitrous.bottleEpoch,0);
assert.equal(partKg({...turbo,family:'supercharger'}),14);
const fitted=vehicleMass(first),stock=vehicleMass(vehicle);
assert.equal(fitted.kg,stock.kg+23);
assert.equal(fitted.engineMass,stock.engineMass+14);

// Specialised engine kits still use ordinary slots and their factory spares.
const components=['pistons','cam','intake'].map((slot,i)=>({
 ...make(slot,'special-'+slot,(i+1)*.25),revision:'mm11',retail:true,type:slot
}));
const parts=currentParts(record,project,components);
assert.equal(vehicleMass({...vehicle,fitted:components}).kg,stock.kg+1.5);
assert.equal(factorySpares(record,components,'stock').length,3);
for(const p of components)assert.equal(parts.bindings[p.slot==='cam'?'cams':p.slot].id,p.id);

// Isolate the maintenance report from the compressor and spray controller.
const build=buildOfflineStarter({...vehicle,conditions:first.conditions});
const car=initialRaceSimulation(build.spec,build.initial);
const spec={...build.spec,engine:{...build.spec.engine,adders:{turbo:{},nitrous:{}}}};
car.cycles=700;car.pressureCycles=220;car.heatSeconds=2;
Object.assign(car.powertrain,{sprayedLb:2,nitrousRemaining:.8});
assert.deepEqual(passCondition({spec,car:{...car,mode:'guest'}}),{});
const report=passCondition({spec,car});
assert.equal(report.bottleRemaining,.8);
assert(report.induction>0&&report.induction<1&&report.nitrous>0&&report.nitrous<1);
assert.deepEqual(passCondition({spec,car}),report);
for(const k of ['pistons','cams','intake'])assert(report[k]>0&&report[k]<1);
const result={induction:report.induction,nitrous:report.nitrous,bottleRemaining:report.bottleRemaining};
await wear.save({...first,mode:'guest'},result);
assert.equal(inspect().bottleRemaining,1);
await wear.save(first,result);
assert.equal(gas().bottleRemaining,.8);
assert.equal(inspect().conditions.nitrous,.998);
assert.equal(replacementPlan(inspect(),[],{},true).length,2);
await wear.save(first,{bottleRemaining:.47});
await wear.save(first,result);
assert.equal(gas().bottleRemaining,.47);
await wear.save(first,{bottleRemaining:0});
assert.equal(inspect().bottleRemaining,0);
assert.equal(inspect().conditions.nitrous,.998);
assert(!Object.hasOwn(inspect().conditions,'bottleRemaining'));

// An already queued report cannot drain a refill. Mechanical wear persists.
db.set(key(kit),{...gas(),bottleRemaining:1,bottleEpoch:1});
await wear.save(first,{bottleRemaining:.2,nitrous:.99});
assert.equal(gas().bottleRemaining,1);
assert.equal(inspect().conditions.nitrous,.99);
const second=inspect();
await wear.save(second,{bottleRemaining:.45});
assert.equal(gas().bottleRemaining,.45);
db.set(key(kit),{...gas(),fittedPlate:'',fittedSlot:''});
assert(!Object.hasOwn(inspect().bindings,'nitrous'));
const replacement={...kit,id:'other-nitrous-kit'};
db.set(key(replacement),replacement);
await wear.save(second,{bottleRemaining:.1,nitrous:.9});
assert.equal(gas().bottleRemaining,.45);
assert.equal(inspect().bottleRemaining,1);
assert.equal(inspect().conditions.nitrous,1);
console.log('Adder mass, guest mode, fitted wear, separate bottle level, refills and stale pass reports passed.');
