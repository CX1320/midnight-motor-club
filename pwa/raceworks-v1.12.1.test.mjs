import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRaceworks} from './raceworks-store-v1.12.1.mjs';
import {raceworksMenu,fittedSafety} from '../graphics-overhaul/physics/raceworks-v1.12.1.mjs';
import {inspectTrackVehicleAutomatic} from './scrutineering-v1.3.29.mjs';
const plate='RAC-123',uid='fixture',vehicle={plate,modelId:'03'},auth={currentUser:{uid}};
const db={profiles:{id:'03',cash:58650,rep:4,transmission:'manual'}};
const snap=key=>({exists:()=>!!db[key],data:()=>structuredClone(db[key])});
const sdk={doc:(_,key,id)=>{assert.equal(id,key==='raceworks'?plate:uid);return key},getDocFromServer:snap,serverTimestamp:()=>123,
 runTransaction:async(_,fn)=>{
  const writes=[];
  const r=await fn({get:snap,set:(k,v)=>writes.push([k,v]),update:(k,v)=>writes.push([k,{...db[k],...v}])});
  assert(writes.length===0||writes.length===2);
  for(const [k,v] of writes)db[k]=v;
  return r;
 }};
const store=createRaceworks({sdk,auth,db});
const load=()=>store.order(uid,vehicle),buy=item=>store.order(uid,vehicle,{plate,...item});
const quote=async id=>(await load()).items.find(x=>x.id==='works-'+id);
assert.deepEqual(await store.read(uid,plate),{});
const priceList=work=>Object.fromEntries(raceworksMenu(work,'stock').map(item=>[item.id.slice(6),item.price]));
assert.deepEqual(priceList({}),{
 'cage-1':2000,'cage-2':10000,'cage-3':25000,'chutes-1':2500,'chutes-2':4500,
 'frame-1':5000,'frame-2':15000,'frame-4':50000,'engine-1':600,'engine-2':1800,'engine-3':3800
});
assert.equal(priceList({chutes:1})['chutes-2'],2000);
assert.equal(priceList({cage:1})['cage-2'],8000);
assert.equal(priceList({cage:2})['cage-3'],15000);
for(const [frame,frameValue] of [0,5000,15000,20000].entries()){
 for(const [cage,cageValue] of [0,2000,10000,25000].entries()){
  const prior={...(frame&&{frame}),...(cage&&{cage})};
  assert.equal(priceList(prior)['frame-4'],50000-frameValue-cageValue);
 }
}
await assert.rejects(buy({...await quote('frame-4'),price:6000}),/Order changed/);
const order=await quote('frame-1');assert.equal((await load()).items.length,11);
await assert.rejects(buy({...order,price:0}));await assert.rejects(buy({...order,plate:'OLD-104'}));
assert.equal(db.profiles.cash,58650);
await buy(order);await assert.rejects(buy(order));assert.equal(db.profiles.cash,53650);
const pro=await quote('frame-4');
await buy(await quote('frame-2'));assert.equal(db.raceworks.work.frame,3);
await assert.rejects(buy(pro));
await buy(await quote('cage-2'));
assert.equal((await quote('frame-4')).price,20000);
await buy(await quote('frame-4'));
assert.equal(db.profiles.cash,8650);
assert((await quote('cage-3')).installed);
await buy(await quote('chutes-1'));await buy(await quote('chutes-2'));
assert.equal(db.profiles.cash,4150);
const before={plate,cage:'none',parachutes:0,tyreCondition:83,flag:{etHundredths:585,trapMph:207}};
const after=fittedSafety(before,await store.read(uid,plate));
assert(!inspectTrackVehicleAutomatic('driver',before).cage.pass);
assert(Object.values(inspectTrackVehicleAutomatic('driver',after)).every(v=>v.pass));
assert.equal(after.tyreCondition,83);assert.deepEqual(after.flag,before.flag);
const stock=await quote('engine-3');
db.engineProjects={plate,installed:'k24'};
await assert.rejects(buy(stock));
await buy(await quote('engine-2'));await buy(await quote('engine-3'));
assert.equal(db.profiles.cash,350);
assert.equal(db.raceworks.work.k24,3);
db.engineProjects.installed='stock';
assert(!(await quote('engine-3')).installed);
await assert.rejects(buy(await quote('engine-1')),/Insufficient/);
assert.equal(db.profiles.cash,350);
auth.currentUser=null;await assert.rejects(load());await assert.rejects(store.read(uid,plate));
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
for(const cost of ['[0,5000,15000,20000,50000]','[0,2000,10000,25000]','[0,2500,4500]','[0,600,1800,3800]'])assert(rules.includes(cost));
for(const key of ['ownsOilVehicle(plate) && validFabrication','raceworksPayment(plate,request.resource.data)','d.work.diff(old).affectedKeys().hasOnly([slot])','d.cash == resource.data.cash - job.paid'])assert(rules.includes(key));
for(const frame of [0,1,2,3,4])for(const cage of [0,1,2,3]){
 const work={...(frame?{frame}:{}),...(cage?{cage}:{})};
 for(const q of raceworksMenu(work,'stock')){
  if(q.installed)assert.equal(q.price,0);
  else assert(q.price>0&&q.level>(work[q.slot]??0));
 }
}
console.log('Raceworks order, credit, replay, motor change, funds, safety flags and owner checks passed.');
