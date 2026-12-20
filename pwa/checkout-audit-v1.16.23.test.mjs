// Exercise real order validation and wallet deductions on isolated in-memory accounts.
import assert from 'node:assert/strict';
import {createPerformanceStore} from './performance-store-v1.16.23.mjs';
import {createShopStore,shopCatalog,plugOffer} from './ripco-v1.16.23.mjs';
import {createEngineStore,offers} from './engine-store-v1.16.23.mjs';
import {createRaceworks} from './raceworks-store-v1.16.23.mjs';
import {range,fits} from '../graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs';
import {modelIds} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {factoryMotors,ALL} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {allKits,piecesFor,allPieces} from '../graphics-overhaul/physics/kit-pieces-v1.16.20.mjs';
import {supplier} from '../graphics-overhaul/physics/progression-v1.16.20.mjs';
import {ratioDefaults} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
const db=new Map(),uid='audit',plate='TST-101',auth={currentUser:{uid}},wallet='profiles/'+uid,project='engineProjects/'+uid,budget=100000000;
const tx={get:k=>({exists:()=>db.has(k),data:()=>db.get(k)}),set:(k,v)=>db.set(k,v),update:(k,v)=>{assert(db.has(k));db.set(k,{...db.get(k),...v})},delete:k=>db.delete(k)};
const sdk={doc:(_, ...path)=>path.join('/'),getDocFromServer:tx.get,runTransaction:(_,fn)=>fn(tx),serverTimestamp:()=>1};
const config={sdk,db,auth},store=createPerformanceStore(config),parts=createShopStore(config),works=createRaceworks(config);
function reset(id,transmission='automatic',d={}){
 db.clear();db.set(wallet,{id,rep:100,cash:budget,transmission});db.set(project,{plate,installed:'stock',parts:[],...d});
}
const errors=[],unique=new Set();let bought=0,assembled=0,service=0,spares=0,jobs=0;
const cash=()=>db.get(wallet).cash;
async function check(id,fn){
 try{await fn()}catch(e){if(errors.length<100)console.log(id,e.message,e.stack.split('\n')[1]);errors.push(id)}
}
for(const p of new Map([...range.filter(supplier),...allKits].map(p=>[p.id,p])).values())await check(p.id,async()=>{
 const box=modelIds.some(m=>fits(p,m,'automatic'))?'automatic':'manual',model=modelIds.find(m=>fits(p,m,box));
 const shop=supplier(p);
 reset(model,box,p.requiredMotor?{swapBlock:{motor:p.requiredMotor},installed:p.requiredMotor}:{});
 if(!p.adderKind){
  await store.purchase(uid,{id:p.id,expectedPrice:p.price,shop});
  assert.equal(cash(),budget-p.price);bought++;return;
 }
 let cost=0;
 for(const part of piecesFor(p)){
  await store.buyPiece(uid,plate,shop,p.id,part.key);unique.add(part.key);cost+=part.price;
  assert.equal(cash(),budget-cost);
 }
 assert((await store.installKit(uid,plate,shop,p.id)).installed);assert.equal(cash(),budget-cost);assembled++;
});
const sellers=['vanta','overpass','rookline','raceworks'];
for(const model of modelIds){
 const engine=createEngineStore({...config,modelId:model});
 for(const [id,m] of Object.entries(factoryMotors))await check(id,async()=>{
  reset(model);await engine(uid,plate,'crate',id,m.price);assert.equal(cash(),budget-m.price);
 });
 reset(model,'automatic',{parts:ALL});
 for(const item of offers(db.get(project),model))await check(item.id,async()=>{
  const start=cash();await engine(uid,plate,'buy',item.part,db.get(project).spareRevision??0);assert.equal(cash(),start-item.price);spares++;
 });
 for(const shop of ['town',...sellers]){
  const d=db.get(project);
  for(const item of shop==='town'?shopCatalog(model,shop,d):[plugOffer(model,d,shop),plugOffer(model,d,shop,true)])await check(item.id,async()=>{
   const start=cash();await parts.purchase(uid,model,item.id,shop,item.price);assert.equal(start-cash(),item.price);service++;
  });
 }
 for(const transmission of ['automatic','manual'])for(const shop of sellers){
  reset(model,transmission);const vehicle={plate,modelId:model};
  const {items}=await works.order(uid,vehicle,null,shop);
  for(const item of items.filter(i=>!i.installed))await check(item.id,async()=>{
   reset(model,transmission);
   const required={lockup:'coupling',boostMode:'boostRamp',nitrousStart:'nitrousRamp',nitrousTime:'nitrousRamp'}[item.slot];
   if(required)db.set('raceworks/'+plate,{work:{},controllers:{[required]:required==='coupling'?85:55}});
   const ratios=item.editor?[...ratioDefaults[item.editor]]:undefined;
   if(ratios)ratios[0]+=item.editor==='stall'?100:1;
   await works.order(uid,vehicle,{...item,ratios,plate},shop);assert.equal(budget-cash(),item.price);jobs++;
  });
 }
}
console.log({bought,assembled,uniquePieces:unique.size,service,spares,jobs,errors:errors.length});
assert.equal(errors.length,0);assert.equal(unique.size,allPieces.size);
import {currentParts,createWearStore} from './wear-v1.16.23.mjs';
import {replacementPlan,newPart} from './replacements-v1.16.23.mjs';
import {cleanComponent} from './service-v1.16.23.mjs';
reset('01');
const vehicle={...config,uid,plate,modelId:'01'},wear=createWearStore(vehicle);
const context=()=>({...currentParts(db.get('vehicleWear/'+plate)??{health:{},epoch:0,removed:{}},db.get(project),[],{frame:4},'automatic'),mode:'driver',engine:'stock',modelId:'01',plate,transmission:'automatic',fitted:[],work:{frame:4}});
const coolant='vehicleService/'+plate+'/items/coolant';
const report={chassis:0,coolantLevel:.52,coolantQuality:.3,coolantRevision:0};
await wear.save(context(),report);
assert.equal(context().conditions.chassis,0);
assert.equal(cleanComponent('coolant',db.get(coolant)).quality,30);
db.set(coolant,{...db.get(coolant),revision:2,quality:100,condition:100});
await wear.save(context(),report);
assert.equal(db.get(coolant).quality,100);
const row=replacementPlan(context(),[],{},'garage').find(r=>r.slot==='chassis');
await newPart(vehicle,row);
assert.equal(context().conditions.chassis,1);
assert.deepEqual(db.get('vehicleWear/'+plate).removed,{});
assert.equal(cash(),budget-2500);
console.log('Chassis failure and repair, coolant ageing and replay passed');
import {cleanOilState} from './oil-v1.16.23.mjs';
import {support} from '../graphics-overhaul/physics/support-systems-v1.16.20.mjs';
reset('01');
const serviceRun={...context(),runId:'a',service:{filter:{installed:true}}};
await wear.save(serviceRun,{rings:.4},60);
const reading=()=>cleanOilState(db.get('vehicleOil/'+plate));
assert(reading().oilPercent<100&&reading().oilCondition<100);
assert.equal(cleanComponent('plug',db.get('vehicleService/'+plate+'/items/plug')).appearance,'oil-fouled');
assert.equal(cleanComponent('filter',db.get('vehicleService/'+plate+'/items/filter')).condition,99);
const oil=reading();
await wear.save(serviceRun,{rings:.4},60);
assert.deepEqual(reading(),oil);
for(const slot of Object.keys(support)){
 reset('01');
 const upgrades=[{id:'blower',fittedSlot:'induction',adderKind:'supercharger',condition:100}];
 const ctx=()=>({...context(),...currentParts(db.get('vehicleWear/'+plate)??{health:{},epoch:0,removed:{}},db.get(project),upgrades,{},'automatic','01')});
 await wear.save(ctx(),{[slot]:0});
 assert.equal(ctx().conditions[slot],0,slot);
 const quote=replacementPlan(ctx(),[],{},'garage').find(r=>r.slot===slot);
 await newPart(vehicle,quote);
 assert.equal(ctx().conditions[slot],1,slot);
}
console.log('Oil, filter, plug ageing and all support repairs passed');
