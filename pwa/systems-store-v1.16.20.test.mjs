import assert from 'node:assert/strict';
import {snapshot,serviceMenu,saveSystems,workshop} from './systems-store-v1.16.20.mjs';
import {parts,groups,equipment,channels,initialiseSystems,systemReport,startChecks} from '../graphics-overhaul/physics/systems-v1.16.20.mjs';
import {createWearStore} from './wear-v1.16.20.mjs';
const uid='test',plate='TST-101',db=new Map(),player='profiles/test',vehicle='vehicleSystems/'+plate;
const tx={get:k=>({exists:()=>db.has(k),data:()=>db.get(k)}),set:(k,v)=>db.set(k,v),update:(k,v)=>db.set(k,{...db.get(k),...v})};
const sdk={doc:(_, ...path)=>path.join('/'),runTransaction:(_,fn)=>fn(tx),serverTimestamp:()=>1};
const opts={db,sdk,uid,plate,auth:{currentUser:{uid}}};
db.set(player,{id:'01',cash:100000,rep:100,transmission:'automatic'});
const ctx={plate,engine:'stock',modelId:'01',transmission:'automatic',work:{},fitted:[],conditions:{},bindings:{},mode:'driver',epoch:0};
const call=(shop='',order)=>workshop({...opts,ctx,shop,order});
for(const shop of ['vanta','overpass','rookline','raceworks']){
 const data=await call(shop);
 assert(data.actions.some(x=>x.section==='delivery'));
 assert(!data.actions.some(x=>x.section==='stick'||x.section==='wankel'));
}
const first=(await call('vanta')).actions.find(x=>x.id==='build-lube-1');
await call('vanta',first);
await assert.rejects(call('vanta',first));
const next=(await call('overpass')).actions.find(x=>x.id==='build-lube-2');
assert.equal(first.price+next.price,Math.ceil(groups.lube.price*2.5));
const {record,fit}=await call('overpass',next);
assert.equal(record.upgrades.lube,2);
const sys=initialiseSystems(record,fit);
Object.assign(sys,{litres:12,charge:.25,time:4,failure:'rim',events:['rim']});
sys.health.rim=0;
const store=createWearStore(opts),entry={...ctx,runId:'test',service:{filter:{installed:true}}};
await store.save(entry,{systems:systemReport(sys)},4);
let data=await call();
assert.equal(data.record.health.rim,0);assert.equal(data.record.litres,12);
assert.throws(()=>startChecks(data.record,fit),/Bent rim/);
data=await call('',data.actions.find(x=>x.id==='fix-rim'));
data=await call('',data.actions.find(x=>x.id==='charge'));
data=await call('',data.actions.find(x=>x.id==='fuel-regular'));
startChecks(data.record,fit);
await store.save(entry,{systems:systemReport(sys)},4);
assert.equal((await call()).record.litres,40);
assert.equal((await call()).record.health.rim,1);
const reached=new Set(),upgrades=new Set();
for(const modelId of ['01','02','03','13'])for(const auto of [true,false])for(const induction of ['turbo','supercharger'])for(const drive of ['AWD','FWD','RWD']){
 const hardware=equipment({modelId,auto,drive,induction,nitrous:true,carb:auto,chute:true,bars:true,transbrake:auto,spool:auto,lsd:!auto});
 const sample=snapshot(),rows=channels(hardware);
 for(const row of rows)sample.health[row.id]=0;
 for(const x of serviceMenu(sample,hardware)){
  if(!x.id.startsWith('fix-'))continue;
  const k=x.id.slice(4),d={};x.apply(d);assert(x.price>0);
  assert.equal(Object.values(d.health)[0],1);reached.add(k);
 }
 for(const x of serviceMenu(sample,hardware,'raceworks')){
  const d={};x.apply(d);assert(x.price>0);upgrades.add(x.id);
 }
}
assert.deepEqual(Object.keys(parts).filter(k=>!reached.has(k)),[]);
assert.equal(upgrades.size,2*Object.keys(groups).length);
console.log(reached.size,'repairs and',upgrades.size,'packages, wallet, duplicate checkout, failure gate and replay passed');
import {createOilStore,DAD_OIL_ID} from './oil-v1.16.20.mjs';
import {createServiceStore} from './service-v1.16.20.mjs';
const fluids=createOilStore(opts),supplies=createServiceStore(opts);
await fluids.operate(uid,plate,'drain');
await fluids.operate(uid,plate,'fill',DAD_OIL_ID);
await supplies.operate(uid,plate,'01','coolant','drain');
assert.deepEqual((await call()).history.slice(0,3).map(e=>e.description),['Coolant · drain','Filled engine oil · 0% condition','Drained engine oil']);
import {reviewSale} from './car-sale-v1.16.20.mjs';
const sale=()=>reviewSale({doc:(...p)=>p.join('/'),tx:{...tx,delete:k=>db.delete(k)},uid,car:ctx,project:{},active:true});
db.set(vehicle,{upgrades:{'stock/lube':2,'other/lube':1}});
const offer=await sale();
assert.equal(offer.quote.parts,Math.round(Math.ceil(groups.lube.price*2.5)*.7));
offer.commit();
assert(!db.has(vehicle));
