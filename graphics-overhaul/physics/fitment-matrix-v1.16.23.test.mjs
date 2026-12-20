// Full catalogue matrix. Use independent workers so race data and caches stay isolated.
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import assert from 'node:assert/strict';
import {range,CATALOG_BY_ID,fits} from './workshop-catalog-v1.16.23.mjs';
import {allKits,piecesFor,allPieces} from './kit-pieces-v1.16.20.mjs';
import {motorFits,swapSlots} from './swap-fitment-v1.16.16.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {MOTORS,SETS} from './engine-projects-v1.16.3.mjs';
import {canSwap} from '../../pwa/engine-store-v1.16.23.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.23.mjs';
import {initialRaceSimulation,advanceRaceSimulationStep} from './race-simulation-v1.16.23.mjs';
import {neutral} from './offline-race-v1.16.23.mjs';
const stock=[...new Map([...range,...allKits].map(p=>[p.id,p])).values()];
const configs=[];
for(const modelId of modelIds)for(const transmission of ['automatic','manual']){
 for(const engineId of ['stock',...Object.keys(MOTORS).filter(id=>canSwap(modelId,id))]){
  if(engineId==='stock'||SETS[engineId])configs.push({modelId,transmission,engineId,block:false});
  if([...CATALOG_BY_ID.values()].some(p=>p.blockMotor===engineId&&fits(p,modelId,transmission)))configs.push({modelId,transmission,engineId,block:true});
 }
}
if(isMainThread){
 const checked=new Set(),pieces=new Set(),errors=new Map();let tests=0,pairs=0,done=0;
 const n=6;
 console.log('Setups',configs.length,'parts',stock.length);
 await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:configs.filter((_,j)=>j%n===i)});
  w.on('message',m=>{
   tests+=m.tests;pairs+=m.pairs;done++;
   for(const id of m.ids)checked.add(id);
   for(const [name,value] of m.errors){
    if(!errors.has(name)){console.log('First failure',name,value);errors.set(name,0)}
    errors.set(name,errors.get(name)+value.count);
   }
   if(done%100===0)console.log(done,tests,pairs,errors.size);
  });
  w.once('error',reject);w.once('exit',code=>code?reject(Error('Worker '+code)):resolve());
 })));
 for(const kit of allKits){
  const items=piecesFor(kit);assert(items.length>0);
  for(const item of items){assert(allPieces.has(item.key)&&item.price>0);pieces.add(item.key)}
 }
 const missing=stock.filter(p=>!checked.has(p.id)).map(p=>p.id);
 console.log({tests,pairs,done,parts:checked.size,kits:allKits.length,pieces:pieces.size,missing,errors});
 assert.equal(errors.size,0);assert.equal(missing.length,0);assert.equal(pieces.size,allPieces.size);
}else for(const cfg of workerData){
 const {modelId,transmission,engineId,block}=cfg,auto=transmission==='automatic';
 const options=stock.filter(p=>fits(p,modelId,transmission)&&(p.blockMotor?block&&p.blockMotor===engineId:motorFits(p,block?engineId:null)));
 const base=block?['block',...swapSlots].map(slot=>options.find(p=>p.slot===slot&&p.requiredMotor===engineId)??[...CATALOG_BY_ID.values()].find(p=>p.slot===slot&&p.requiredMotor===engineId&&fits(p,modelId,transmission))):[];
 const errors=new Map(),ids=[];let tests=0,pairs=0;
 function check(extra){
  try{
   const parts=[...base.filter(b=>!extra.some(p=>p.slot===b.slot)),...extra];
   const work=extra.some(p=>p.modular)?{jet:100,nozzle:'Plate',solenoid:'Wet',button:1}:extra.some(p=>p.requiresTubs||p.csSize)?{frame:4,tubs:1}:{};
   const upgrades=parts.map(p=>({catalogId:p.id,condition:100,bottleRemaining:1}));
   const {spec,initial}=buildOfflineStarter({service:extra.length?null:{systems:{}},modelId,transmission,engineId,work,upgrades,laneId:'left',plate:'TST-100',mode:'driver'});
   const t=spec.powertrain.transmission;
   const hold=auto&&extra.some(p=>p.slot==='gearbox'&&!p.factory);
   assert.equal(!!t.transbrakeFitted,hold);
   let s=initialRaceSimulation(spec,{...initial,engineRpm:2500,gear:1});
   const controls={...neutral(),throttle:1,handbrake:0,footBrake:1,atStage:true,clutchPedal:auto?0:1,transbrake:hold,twoStep:!auto};
   s=advanceRaceSimulationStep(spec,s,controls);
   assert.equal(s.powertrain.transbrakeActive,hold);
   if(!auto)assert(s.powertrain.launchLimit>0);
   s=advanceRaceSimulationStep(spec,s,{...controls,footBrake:0,clutchPedal:0,transbrake:false,twoStep:false});
   const p=s.powertrain;
   assert(!p.transbrakeActive&&Number.isFinite(p.engine.omega)&&Number.isFinite(p.coupler.temperatureC)&&p.gearbox.wear<1&&p.coupler.wear<1);
   tests++;if(extra.length===2)pairs++;
   else if(extra.length)ids.push(extra[0].id);
  }catch(e){
   if(!errors.has(e.message))errors.set(e.message,{cfg,extra:extra.map(p=>p.id),count:0,trace:e.stack.split('\n')[1]});
   errors.get(e.message).count++;
  }
 }
 check([]);
 for(const p of options)check([p]);
 for(const g of options.filter(p=>p.slot==='gearbox'))for(const c of options.filter(p=>p.slot==='coupler'))check([g,c]);
 parentPort.postMessage({ids,tests,pairs,errors});
}
