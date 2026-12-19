import {newPart,replacementPlan} from './replacements-v1.13.7.mjs';
import assert from 'node:assert/strict';
import {createWearStore,installEnginePart,takeoffs,wearLabel,currentParts,foundPercent,factorySpares} from './wear-v1.13.7.mjs';
import {toteSpares,partNote} from './engine-store-v1.13.7.mjs';
import {createServiceStore} from './service-v1.13.7.mjs';
import {createRaceworks} from './raceworks-store-v1.13.7.mjs';
import {ALL} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {CATALOG} from '../graphics-overhaul/physics/performance-catalog.mjs';
import {createOfflineRace} from '../graphics-overhaul/physics/offline-race-v1.13.1.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.13.7.mjs';
const plate='TST-777',uid='test',auth={currentUser:{uid}},db=new Map(),cache=new Map();
const storage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
let fail=false;
const sdk={doc:(_,...path)=>path.join('/'),getDocFromServer:snap,serverTimestamp:()=>5,runTransaction:async(_,fn)=>{
 if(fail)throw Error('Disconnected');
 const changes=new Map();
 const value=await fn({get:k=>{assert(!changes.size);return snap(k)},update:(k,v)=>{assert(db.has(k));changes.set(k,{...db.get(k),...v})},set:(k,v)=>changes.set(k,v)});
 for(const [k,v] of changes)db.set(k,structuredClone(v));
 return value;
}};
const options={sdk,auth,db,uid,plate,storage,modelId:'01'};
const projectKey='engineProjects/'+uid,profileKey='profiles/'+uid,wearKey='vehicleWear/'+plate;
db.set(profileKey,{id:'01',transmission:'manual',cash:200000,rep:1});
db.set(projectKey,{plate,parts:[...ALL],installed:'ls',spares:{'ls/block':2,'v8/block':1,'i4/block':1},spareRevision:3});
const project=()=>db.get(projectKey);
assert.equal(wearLabel(100),'0% wear');assert.equal(wearLabel(0),'100% wear');
const parts=toteSpares(project());
for(const p of ALL){assert(foundPercent(plate,p)>=45&&foundPercent(plate,p)<=90);assert.equal(foundPercent(plate,p),foundPercent(plate,p))}
for(const item of CATALOG){assert(partNote(item).length>25);assert(!/[0-9]%|better brand/.test(partNote(item)))}
for(const p of parts)assert(partNote(p).includes('cylinders'));
const wear=createWearStore(options);
const init=await wear.load(project(),88);
assert.equal(init.health.tyres,88000000);
assert.equal(init.health['ls/block'],foundPercent(plate,'ls/block')*1e6);
assert.equal((await wear.load(project(),100)).health.tyres,88000000);
const ctx=(upgrades=[])=>currentParts(db.get(wearKey),project(),upgrades);
const install=item=>installEnginePart({...options,snapshot:ctx(),item});
const previous=ctx().conditions.block;
const pick=part=>toteSpares(project()).find(p=>p.part===part);
await assert.rejects(install(pick('i4/block')),/different engine/);
const spare=pick('v8/block');await install(spare);
assert.equal(ctx().conditions.block,1);assert.equal(project().spares['v8/block'],0);
assert.equal(project().parts.length,ALL.length);
await assert.rejects(install(spare));
const removed=()=>takeoffs(db.get(wearKey));
assert.equal(removed()[0].health,previous*1e8);
await install(removed()[0]);assert.equal(ctx().conditions.block,previous);
const duplicate=pick('ls/block');await install(duplicate);
assert.equal(ctx().conditions.block,duplicate.condition/100);assert.equal(project().spares['ls/block'],1);
assert.equal(removed().length,2);
const original=ctx();
for(const modelId of ['01','02','03']){
 const player={modelId,transmission:'manual',plate,conditions:original.conditions};
 const r=createOfflineRace({mode:'guest',player});
 r.advance({selectReverse:true,throttle:1},.1);
 const abort=r.abort();
 assert(abort.condition.gearbox<1&&abort.condition.gearbox>=.99);
 assert.equal(createOfflineRace({mode:'guest',licenceTraining:true,player:{...player,conditions:null}}).view().condition,null);
 if(modelId==='01'){
  fail=true;await assert.rejects(wear.save(original,abort.condition));assert.equal(cache.size,1);
  fail=false;const second=createWearStore(options);
  await second.load(project());assert.equal(cache.size,0);
  const g=ctx().conditions.gearbox;
  assert(Math.abs(g-abort.condition.gearbox)<1e-8);
  await wear.load(project());await wear.save(original,abort.condition);
  assert.equal(ctx().conditions.gearbox,g);
  const next=createOfflineRace({mode:'guest',player:{...player,conditions:ctx().conditions}});
  assert.equal(next.view().condition.gearbox,g);
  const status=next.advance({selectReverse:true,throttle:1},.1);
  await second.save(ctx(),status.condition);
  assert(ctx().conditions.gearbox<g);
 }
}
const old=ctx(),quote=replacementPlan({...old,plate,modelId:'01',fitted:[],work:{},transmission:'manual'},[],{},true).find(r=>r.key==='gearbox'),cash=db.get(profileKey).cash;
await newPart(options,quote);assert.equal(ctx().conditions.gearbox,1);
assert.equal(db.get(profileKey).cash,cash-quote.total);
await assert.rejects(newPart(options,quote));
await wear.save(old,{gearbox:.5});assert.equal(ctx().conditions.gearbox,1);
const item={...CATALOG.find(p=>p.family==='tyres'),id:'stock-part-12345678',fittedSlot:'tyres',fittedPlate:plate,condition:100};
const path='upgradeStock/'+uid+'/items/'+item.id;db.set(path,item);
await wear.save(ctx([item]),{tyres:.99987342});
assert.equal(db.get(path).health,99987342);assert.equal(ctx([db.get(path)]).conditions.tyres,.99987342);
assert.equal(factorySpares(db.get(wearKey),[db.get(path)],'ls')[0].condition,88);
await wear.save(ctx([db.get(path)]),{tyres:0});assert.equal(db.get(path).condition,0);
const work=createRaceworks(options);
await wear.save(ctx(),{gearbox:.51,diff:.76,coupler:.55});
const order=async slot=>{const q=(await work.order(uid,options)).items.find(x=>x.slot===slot);return work.order(uid,options,{plate,...q})};
await order('swap');assert.equal(ctx().conditions.gearbox,1);assert.equal(ctx().conditions.coupler,1);assert.equal(ctx().conditions.diff,.76);
assert(removed().some(p=>p.kind==='gearbox'&&p.health===51e6&&p.transmission==='manual'));
assert(removed().some(p=>p.kind==='coupler'&&p.health===55e6&&p.transmission==='manual'));
const beforeBillet=removed().length;
await order('ls-block');assert.equal(removed().length,beforeBillet+1);assert.equal(ctx().conditions.block,1);
await install(pick('ls/block'));const billet=removed().find(x=>x.billet==='ls-block');assert(billet);
await install(billet);assert.equal(ctx().conditions.block,1);assert(!removed().some(x=>x.billet));
const service=createServiceStore(options);
for(const kind of ['filter','plug','headgasket']){
 const stockId='shop-'+kind+'-v8',ref='serviceStock/'+uid+'/items/'+stockId;
 db.set(ref,{modelId:'v8',kind,quantity:2,name:'Stock '+kind,appearance:kind==='plug'?'normal':'',condition:100});
 if(kind==='headgasket'){
  await wear.save(ctx(),{headGasket:.56});
  await install({source:'serviceStock',kind,stockId});
  assert.equal(ctx().conditions.headGasket,1);assert(removed().some(p=>p.health===56000000));
 }else{
  const result=await service.operate(uid,plate,'01',kind,'fit',stockId);
  assert.equal(result.returned.condition,100);assert.equal(result.returned.kind,kind);
 }
 assert.equal(db.get(ref).quantity,1);
}
const config={engineId:'ls',modelId:'01',transmission:'manual',laneId:'left',plate};
const used=buildOfflineStarter({...config,conditions:ctx().conditions}).spec,fresh=buildOfflineStarter(config).spec;
assert(used.engine.torqueCurve.at(-2)[1]<fresh.engine.torqueCurve.at(-2)[1]);
assert(used.environment.coolantCoolingWPerC<fresh.environment.coolantCoolingWPerC);
assert(used.engine.dragNmAtReference>fresh.engine.dragNmAtReference);
auth.currentUser=null;await assert.rejects(wear.load());
console.log('PASS: used discoveries, retail and take-off swaps, failed items, per-motor condition, gear changes, saved practice wear, abandon, retries, paid replacements, service items, checkpoint replay and account isolation.');
