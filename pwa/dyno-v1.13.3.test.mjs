import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hubPull,wheelHP,peak} from '../graphics-overhaul/physics/dyno-v1.13.3.mjs';
import {dynoStore,dynoMeasurement} from './dyno-store-v1.13.3.mjs';
const plate='TST-001',base={plate,engineId:'stock',modelId:'01',transmission:'manual',service:{plate}};
const pull=(overrides={})=>hubPull({...base,...overrides});
const maxHP=s=>wheelHP(peak(s.points,wheelHP));
const stock=pull(),auto=pull({transmission:'automatic'});
for(const modelId of ['01','02','03'])for(const transmission of ['manual','automatic']){
 for(const engineId of modelId==='03'?['stock','k24']:['stock','k24','ls','barra','coyote']){
  const s=pull({modelId,transmission,engineId});
  assert.equal(s.axle,modelId==='03'?'front':'rear');
  assert(s.points.length>30&&s.points.every(p=>p.hub>0&&p.nm>0&&wheelHP(p)>0));
  if(transmission==='manual')assert(s.points.every(p=>Math.abs(p.rpm-p.hub*s.ratio*s.finalDrive)<1e-6));
  else assert(s.points.every(p=>p.rpm>p.hub*s.ratio*s.finalDrive));
 }
}
// At the VX manual's 152 kW calibration point, each gear mesh transmits 96%.
assert(Math.abs(maxHP(stock)-152000*.96*.96/745.69987158227)<.001);
assert(maxHP(auto)<maxHP(stock));
const shorter=pull({work:{diffRatio:[411]}});
assert(Math.abs(maxHP(shorter)-maxHP(stock))<1e-6);
assert(shorter.points[0].nm>stock.points[0].nm&&shorter.points[0].hub<stock.points[0].hub);
const plug={installed:true,appearance:'normal',condition:1,gapMm:1,heatRange:5};
for(const service of [{ignitionTimingOffsetDegrees:10},{sparkPlug:{...plug,gapMm:1.35}},
 {sparkPlug:{...plug,heatRange:1}},{filter:{installed:true,condition:.3}}]){
 assert(maxHP(pull({service:{plate,...service}}))<maxHP(stock));
}
assert(maxHP(pull({conditions:{pistons:.66}}))<maxHP(stock));
assert(maxHP(pull({work:{'stock-head':1}}))>maxHP(stock));
assert.throws(()=>pull({conditions:{gearbox:0}}),/Replace/);
assert.throws(()=>pull({conditions:{coupler:.05}}),/slipped/);
assert.throws(()=>pull({service:{plate:'ABC-123'}}),/selected car/);
assert.throws(()=>pull({service:{plate,sparkPlug:{...plug,installed:false}}}),/spark plugs/);
const info={...base,project:{plate,installed:'stock'},fitted:[]};
assert.deepEqual(dynoMeasurement(info,base.service),stock);
const db=new Map(),auth={currentUser:{uid:'u'}},wallet='profiles/u';
db.set(wallet,{id:'01',transmission:'manual',cash:1000,rep:2});
const snapshot=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const sdk={doc:(_,...keys)=>keys.join('/'),getDocFromServer:snapshot,serverTimestamp:()=>new Date(),
 runTransaction:async(_,fn)=>{
  const batch=new Map();
  const result=await fn({get:key=>{assert.equal(batch.size,0);return snapshot(key)},
   set:(k,v)=>batch.set(k,v),update:(k,v)=>batch.set(k,{...db.get(k),...v})});
  for(const [k,v] of batch)db.set(k,structuredClone(v));
  return result;
 }};
const session={sdk,db,auth,uid:'u',plate};
const store=dynoStore(session);
assert.deepEqual(await store.read(),[]);
const tune={timing:2,gap:95,heatRange:3};
for(const bad of [{timing:22},{heatRange:0},{gap:91}])await assert.rejects(store.tune({...tune,...bad}));
await store.tune(tune);
assert.equal(db.get('vehiclePlugGap/'+plate).gap,95);
assert.equal(db.get('vehicleTune/'+plate).ignitionTimingOffset,2);
db.set('vehicleService/'+plate+'/items/plug',{installed:false});
await assert.rejects(store.tune({...tune,timing:3}));
assert.equal(db.get('vehicleTune/'+plate).ignitionTimingOffset,2);
assert.equal(db.get(wallet).cash,1000);
for(let i=1;i<=4;i++){
 const id='dyno-test-vehicle-'+i;
 await store.save(id,stock);await store.save(id,stock);
 assert.equal(db.get(wallet).cash,1000-250*i);
}
await assert.rejects(store.save('dyno-test-vehicle-5',stock),/cash/);
assert.deepEqual((await store.read()).map(s=>s.number),[4,3,2]);
assert.deepEqual((await store.read())[2].points,stock.points);
assert.deepEqual(await dynoStore({...session,plate:'TST-002'}).read(),[]);
auth.currentUser.uid='z';await assert.rejects(store.read());await assert.rejects(store.save('dyno-test-vehicle-6',stock));
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
assert(rules.includes('after.cash == before.cash - 250')&&rules.includes('s.at == request.time'));
assert(!/frontCutAt|importDonor|cutPayment/.test(rules));
console.log('Wheel dyno, 24 drivetrain builds, timing, plugs, worn parts, receipts, history and vehicle isolation passed.');
