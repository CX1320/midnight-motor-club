import assert from 'node:assert/strict';
import {createEngineStore} from './engine-store-v1.16.0.mjs';
import {createPerformanceStore,refillOffer} from './performance-store-v1.16.0.mjs';
import {createRaceworks} from './raceworks-store-v1.16.0.mjs';
import {foundPercent} from './wear-v1.16.0.mjs';
import {classifyInventoryPart} from '../graphics-overhaul/physics/part-catalog.mjs';
import {createOfflineRace,neutral} from '../graphics-overhaul/physics/offline-race-v1.16.0.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.16.0.mjs';
import {factoryMotors,SETS,complete} from '../graphics-overhaul/physics/engine-projects-v1.16.0.mjs';
import {bottles,drivetrain,fuelSystem,sprayRequest} from '../graphics-overhaul/physics/cs-hardware-v1.16.0.mjs';
import {raceworksMenu,checkedBuild} from '../graphics-overhaul/physics/raceworks-v1.16.0.mjs';
import {range,fits} from '../graphics-overhaul/physics/workshop-catalog-v1.16.0.mjs';
import {partKg} from '../graphics-overhaul/physics/part-mass-v1.16.0.mjs';
const plate='TST-123',uid='test',auth={currentUser:{uid}},db=new Map();
const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const sdk={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),serverTimestamp:()=>7,getDocFromServer:snap,
 getDocsFromServer:k=>({docs:Array.from(db.keys()).filter(i=>i.startsWith(k+'/')).map(i=>({...snap(i),id:i.split('/').pop()}))}),
 runTransaction:async(_,fn)=>{
  const changes=new Map();
  const r=await fn({get:k=>{assert(!changes.size,'read after write');return snap(k)},delete:k=>changes.set(k,null),
   update:(k,d)=>{assert(db.has(k));changes.set(k,{...db.get(k),...d})},set:(k,d)=>changes.set(k,d)});
  for(const [k,d] of changes)if(d)db.set(k,structuredClone(d));else db.delete(k);
  return r;
 }};

const modelId='01',transmission='automatic',car={plate,modelId},opts={auth,modelId,db,sdk};
const wallet='profiles/'+uid,works=createRaceworks(opts),motors=createEngineStore(opts),parts=createPerformanceStore(opts);
db.set(wallet,{id:modelId,cash:1e6,rep:0,transmission});
const work=()=>db.get('raceworks/'+plate).work;
async function order(slot,level,ratios){
 const offer=(await works.order(uid,car)).items.find(p=>p.slot===slot&&p.level===level&&(!ratios||p.editor));
 assert(offer,slot+' '+level);
 await works.order(uid,car,{...offer,plate,ratios});
}
assert.equal(Object.keys(factoryMotors).length,16);
for(const [id,m] of Object.entries(factoryMotors)){
 const old=db.get(wallet).cash;
 const d=await motors(uid,plate,'crate',id,m.price);
 assert(complete(d.parts,id)&&SETS[id].every(k=>foundPercent(plate,k)===100));
 assert.equal(d.installed,'stock');assert.equal(d.cash,old-m.price);
 await assert.rejects(motors(uid,plate,'crate',id,m.price));
 assert.equal(db.get(wallet).cash,d.cash);
 const jobs=raceworksMenu({},'stock',m.model,transmission);
 assert.equal(jobs.some(p=>p.slot==='drivetrain'&&p.level==='AWD'),['04','14','15'].includes(m.model));
 assert.equal(jobs.some(p=>p.slot==='drivetrain'&&p.level==='RWD'),m.drive!=='RWD');
 assert.equal(fuelSystem('01',id),fuelSystem(m.model,'stock'));
 const stock=range.filter(p=>p.shopId==='raceworks'&&fits(p,m.model,transmission));
 assert.equal(new Set(stock.filter(p=>p.type==='Drag tyres').map(p=>p.widthMm)).size,6);
 assert(!stock.some(p=>p.blockMotor==='ls'||['gearbox','diff'].includes(p.slot)));
}
await order('fuel-stock','Carby');
await motors(uid,plate,'fit','oem02','stock');
await order('fuel-oem02','EFI');
await motors(uid,plate,'fit','stock','oem02');
assert.equal(fuelSystem(modelId,'stock',work()),'Carby');
assert.equal(fuelSystem(modelId,'oem02',work()),'EFI');
await order('fuel-stock','EFI');
for(const [level,ratios] of [[2,[180,100]],[3,[248,148,100]]]){
 await order('autoRatios',level);assert.deepEqual(work().autoRatios,ratios);
}
await order('autoRatios',2,[190,100]);
await order('diffRatio','diff',[411]);
assert.throws(()=>drivetrain('01',{drivetrain:'AWD'}));
for(const modelId of ['04','14','15','16','03']){
 const drive=modelId==='03'?'RWD':'AWD';
 const {spec}=buildOfflineStarter({modelId,transmission,plate,laneId:'left',work:{drivetrain:drive}});
 assert.equal(spec.powertrain.centreShare,drive==='AWD'?.5:null);
 if(drive==='RWD')assert.equal(spec.powertrain.axle,'rear');
}
for(const bottle of bottles){
 assert(classifyInventoryPart(bottle));
 assert(Math.abs(partKg(bottle)-partKg({...bottle,bottleRemaining:0})-bottle.physics.bottleLb*.45359237)<.001);
 const instanceId=crypto.randomUUID();
 await parts.purchase(uid,{id:bottle.id,expectedPrice:bottle.price,shop:'raceworks',instanceId});
 await parts.fit(uid,plate,instanceId);
 const item=(await parts.load(uid,plate)).fitted.find(x=>x.id===instanceId);
 assert(item&&item.modular);
 const key='upgradeStock/'+uid+'/items/'+instanceId;
 db.get(key).bottleRemaining=.5;
 const offer=refillOffer({...item,bottleRemaining:.5});
 assert.equal(offer.price,9*bottle.physics.bottleLb);
 await parts.refill(uid,plate,'raceworks',offer);assert.equal(db.get(key).bottleRemaining,1);
 await assert.rejects(parts.refill(uid,plate,'raceworks',offer));
}
for(const [slot,value] of Object.entries({button:1,wot:1,timer:1,jet:50,solenoid:'Dry',nozzle:'Fogger'}))await order(slot,value);
await order('delay','delay',[125]);
const before=db.get(wallet).cash;await order('timer',0);await order('timer',1);assert.equal(db.get(wallet).cash,before);
assert.throws(()=>checkedBuild({delay:[3001]}));
const full={throttle:1,nitrous:true};
assert(!sprayRequest(work(),full,null)&&!sprayRequest(work(),full,1.24)&&sprayRequest(work(),full,1.25));
assert(!sprayRequest(work(),{throttle:.95,nitrous:true},2)&&!sprayRequest(work(),{throttle:1},2));
const player={...car,transmission,work:{...work(),chutes:2},upgrades:[{catalogId:bottles[0].id,condition:100}]};
const carby=buildOfflineStarter({...player,laneId:'left',work:{...player.work,'fuel-stock':'Carby'}});
assert(!carby.spec.engine.adders.nitrous);
const race=createOfflineRace({player,mode:'guest'});
let s=race.view(),l=s.lanes[0],launch=null;
assert.equal(l.canopies.length,2);assert(l.canopies.every(p=>p.phase==='packed'));
for(let i=0;i<440&&!l.nitrousActive;i++){
 const v=l.speedMps;
 const input=l.tree.green||s.underway?{...neutral(),...full,footBrake:0,clutchPedal:0}:l.tree.stage?neutral():
  {...neutral(),clutchPedal:0,throttle:v<.27?.09:0,footBrake:Math.max(0,Math.min(.35,(v-.24)*.75))};
 s=race.advance(input,.05);l=s.lanes[0];if(s.underway)launch??=s.clockS;
 if(!launch||s.clockS-launch<1.249)assert.equal(l.nitrousRemaining,1);
}
assert(launch&&l.nitrousActive&&l.nitrousRemaining<1);
console.log('Factory assemblies, fuel swaps, driven axles, C&S hardware, bottle inventory, refill, chute packs and timed race spray passed.');
// Refit a converted donor after switching cars, leaving each original alone.
const projectKey='engineProjects/'+uid,otherPlate='TST-002',otherId='05';
db.get(projectKey).plate=otherPlate;
db.get(wallet).id=otherId;
const otherEngines=createEngineStore({...opts,modelId:otherId});
await otherEngines(uid,otherPlate,'fit','oem02','stock');
const otherWork=await works.read(uid,otherPlate);
assert.equal(fuelSystem(otherId,'oem02',otherWork),'EFI');
assert.equal(otherWork['fuel-stock'],undefined);
assert.equal(otherWork.chutes,undefined);
assert.equal(work().jet,50);
const ref={modelId,plate,transmission,laneId:'left'};
const mass=work=>buildOfflineStarter({...ref,work}).weights.kg;
for(const [build,delta] of [[{reduction:3},-62],[{cage:3},72],[{frame:1},-11.34],[{frame:2},-9.07],[{frame:4},-68],[{chutes:2},10],[{'fuel-stock':'Carby'},-2]]){
 assert(Math.abs(mass(build)-mass({})-delta)<.001);
}
console.log('Converted donor retained EFI on another plate. Chassis, fuel and parachute mass deltas passed.');
