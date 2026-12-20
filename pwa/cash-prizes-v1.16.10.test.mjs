import assert from 'node:assert/strict';
import {createCashDaysStore} from './cash-days-store-v1.16.10.mjs';
import {TIERS,available,stakes} from '../graphics-overhaul/physics/cash-days-v1.16.10.mjs';
import {measured} from '../graphics-overhaul/physics/cash-qualifying-v1.16.6.mjs';

const uid='test',db=new Map(),key='profiles/'+uid;
const sdk={doc:(_, ...path)=>path.join('/'),serverTimestamp:()=>1,
 runTransaction:async(_,fn)=>fn({
  get:k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))}),
  update:(k,patch)=>db.set(k,{...db.get(k),...patch}),set:(k,v)=>db.set(k,v)
 })};
const store=createCashDaysStore({sdk,db,auth:{currentUser:{uid}}});
const saved=Object.entries(measured).slice(0,7);
console.log('Qualified fields',TIERS.map(available));
try{
 for(const [tier,pot] of [10000,25000,50000,100000].entries()){
  const fee=pot/8,id='test-prize-000000'+tier,prior=[100,250,500,1234][tier];
  // Simulate a full field in every class, including classes still waiting on cars.
  for(const [k] of saved)measured[k]=[11,9,7,5][tier];
  assert.deepEqual(stakes(tier),{fee,pot});
  db.set(key,{id:'01',cash:fee-1,rep:0});
  await assert.rejects(store.enter(uid,id,tier,fee),/Not enough cash/);
  assert.equal(db.get(key).cash,fee-1);
  db.get(key).cash=fee;
  await assert.rejects(store.enter(uid,id,tier,prior),/Buy-in changed/);
  for(let n=0;n<2;n++){
   const booking=await store.enter(uid,id,tier,fee);
   assert.equal(booking.profile.cash,0);
   assert.equal(booking.event.pot,pot);
  }
  for(let round=0;round<3;round++)for(let n=0;n<2;n++){
   const result=await store.result(uid,id,round,true);
   assert.equal(result.payout,round===2?pot:0);
   assert.equal(db.get(key).cash,result.payout);
  }
  await store.enter(uid,id+'lost',tier,fee);
  assert.equal((await store.result(uid,id+'lost',0,false)).payout,0);
  assert.equal(db.get(key).cash,pot-fee);
  const legacy=id+'old';
  db.set('cashDays/'+uid+'/events/'+legacy,{entryFee:prior,pot:prior*8,tier,wins:2,status:'active'});
  assert.equal((await store.result(uid,legacy,2,true)).payout,prior*8);
  assert.equal(db.get(key).cash,pot-fee+prior*8);
 }
}finally{Object.assign(measured,Object.fromEntries(saved))}
console.log('All four prizes, short balances, retries, losses and legacy pots passed.');
