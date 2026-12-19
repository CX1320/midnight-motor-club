import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRaceworks} from './raceworks-store-v1.13.0.mjs';
import {raceworksMenu,fittedSafety} from '../graphics-overhaul/physics/raceworks-v1.13.0.mjs';
import {inspectTrackVehicleAutomatic} from './scrutineering-v1.3.29.mjs';
const plate='RAC-123',uid='fixture',vehicle={plate,modelId:'03'},auth={currentUser:{uid}};
const db={profiles:{id:'03',cash:58650,rep:4,transmission:'manual'}};
const snap=key=>({exists:()=>!!db[key],data:()=>structuredClone(db[key])});
const sdk={doc:(_,key,id)=>{assert.equal(id,['raceworks','vehicleBuilds','vehicleWear'].includes(key)?plate:uid);return key},getDocFromServer:snap,serverTimestamp:()=>123,
 runTransaction:async(_,fn)=>{
  const writes=[];
  const r=await fn({get:snap,set:(k,v)=>writes.push([k,v]),update:(k,v)=>writes.push([k,{...db[k],...v}])});
  assert(writes.length===0||[2,4].includes(writes.length));
  for(const [k,v] of writes)db[k]=v;
  return r;
 }};
const store=createRaceworks({sdk,auth,db});
const load=()=>store.order(uid,vehicle),buy=item=>store.order(uid,vehicle,{plate,...item});
const quote=async id=>(await load()).items.find(x=>x.id==='works-'+id);
assert.deepEqual(await store.read(uid,plate),{});
const priceList=work=>Object.fromEntries(raceworksMenu(work,'stock','03','manual').map(item=>[item.id.slice(6),item.price]));
assert.deepEqual(priceList({}),{
 'cage-1':2000,'cage-2':10000,'cage-3':25000,'chutes-1':2500,'chutes-2':4500,
 'frame-1':5000,'frame-2':15000,'frame-4':50000,'stock-head':10000,'stock-block':11000,'manualRatios-5':10000,'diffRatio-diff':1500,swap:8500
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
const order=await quote('frame-1');assert.equal((await load()).items.length,13);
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
await assert.rejects(buy(await quote('stock-head')),/Insufficient/);
db.profiles.cash=150000;
const stock=await quote('stock-head');
db.engineProjects={plate,installed:'k24'};
await assert.rejects(buy(stock));
await buy(await quote('k24-head'));await buy(await quote('k24-block'));
assert.equal(db.profiles.cash,129000);
assert.equal(db.raceworks.work['k24-block'],1);
db.engineProjects.installed='stock';
assert(!(await quote('stock-block')).installed);
for(const [model,motor,head,block] of [['01','stock',15000,16000],['02','stock',10000,11000],['03','stock',10000,11000],['01','ls',15000,17000],['01','coyote',15000,17000],['02','barra',16000,18000],['03','k24',10000,11000]]){
 const jobs=raceworksMenu({stock:3},motor,model,'automatic').filter(x=>x.group==='Engine');
 assert.deepEqual(jobs.map(j=>j.price),[head,block]);
}
const orderRatios=async(id,ratios)=>buy({...await quote(id),ratios});
for(const ratios of [[320,210,150,100],[320,210,210,100,80],[501,210,150,100,80],[340,200,180,150,49],[300,200,150.5,120,80]])await assert.rejects(orderRatios('manualRatios-5',ratios));
for(const ratios of [[199],[601],[350,300]])await assert.rejects(orderRatios('diffRatio-diff',ratios));
await orderRatios('diffRatio-diff',[411]);
await orderRatios('manualRatios-5',[301,200,145,100,80]);
await assert.rejects(orderRatios('manualRatios-5',[301,200,145,100,80]));
const stale=await quote('manualRatios-5');
const swap=await quote('swap');
db.vehicleBuilds={instanceId:'old-coupler'};
db.upgradeStock={fittedPlate:plate,fittedSlot:'coupler',condition:85};
const conversion=await buy(swap);
assert.equal(conversion.returned,'old-coupler');
assert.equal(db.vehicleBuilds.instanceId,'');
assert.equal(db.upgradeStock.fittedSlot,'');assert.equal(db.upgradeStock.condition,85);
assert.equal(db.profiles.transmission,'automatic');
await assert.rejects(buy(swap));
await assert.rejects(buy({...stale,ratios:[300,200,145,100,80]}));
const verifyFresh=()=>{
 const w=db.raceworks.work;
 assert(!('autoRatios' in w)&&!('manualRatios' in w));
 assert.deepEqual(w.diffRatio,[411]);assert.equal(w.frame,4);assert.equal(w.chutes,2);assert.equal(w['k24-head'],1);
};
verifyFresh();
await orderRatios('autoRatios-2',[175,100]);
const changed=await quote('autoRatios-2');
await orderRatios('autoRatios-3',[240,140,100]);
await assert.rejects(buy({...changed,ratios:[185,100]}));
await buy(await quote('swap'));verifyFresh();
assert.equal(db.profiles.transmission,'manual');
await buy(await quote('swap'));verifyFresh();
assert.equal(db.profiles.cash,129000-1500-10000-8500-2500-3500-6500-8500);
auth.currentUser=null;await assert.rejects(load());await assert.rejects(store.read(uid,plate));
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
for(const cost of ['[0,5000,15000,20000,50000]','[0,2000,10000,25000]','[0,2500,4500]','[15000,16000]','[15000,17000]','[16000,18000]','[10000,11000]'])assert(rules.includes(cost));
assert(rules.includes("!d.work.keys().hasAny(['manualRatios','autoRatios'])"));
console.log('Raceworks prices, credits, billet fitment, both conversions, coupler return, stock resets, invalid ratios, replay and diff persistence passed.');
