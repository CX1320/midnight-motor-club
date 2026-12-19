import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {TIERS,available,stakes,createCashDays} from '../graphics-overhaul/physics/cash-days-v1.13.1.mjs';
import {measured} from '../graphics-overhaul/physics/cash-qualifying-v1.13.1.mjs';
import {createCashDaysStore} from './cash-days-store-v1.13.1.mjs';
const rules=await readFile(new URL('../firestore.rules',import.meta.url),'utf8');
assert.deepEqual(JSON.parse(rules.match(/tier in (\[[0-9,]+\]) && fee/)[1]),TIERS.filter(available).map(t=>t.index));
assert.deepEqual(stakes(3,2500,2500),{fee:2500,pot:20000});
assert.deepEqual(stakes(3,1,1),{fee:1,pot:8});
assert.deepEqual(stakes(3,125e9,125e9),{fee:125e9,pot:1e12});
for(const value of [0,-1,NaN,Infinity,undefined,10.5,2501,'20'])assert.throws(()=>stakes(3,value,2500));
assert.throws(()=>stakes(3,125e9,125e9+1));
const db=new Map([['profiles/u',{id:'02',cash:2500,rep:0}]]),uid='u';
const sdk={doc:(_, ...p)=>p.join('/'),serverTimestamp:()=>1,runTransaction:(_,fn)=>fn({
 get:key=>({exists:()=>db.has(key),data:()=>structuredClone(db.get(key))}),
 update:(key,fields)=>db.set(key,{...db.get(key),...fields}),set:(key,d)=>db.set(key,structuredClone(d))})};
const store=createCashDaysStore({sdk,db,auth:{currentUser:{uid}}});
const id='custom_buy_in_1234';
const original={...measured};
try{
 // In-memory fixture exercises the locked tier without changing real qualifying results.
 for(const key of Object.keys(measured))measured[key]=12;
 assert.deepEqual(TIERS.map(available),[true,false,false,false]);
 await assert.rejects(store.enter(uid,id,3,2500),/No races/);
 assert.equal(db.get('profiles/u').cash,2500);
 const key=Object.keys(measured)[0];
 for(const [time,tier] of [[10,0],[9.999,1],[8.5,1],[8.499,2],[6,2],[5.999,3]]){
  measured[key]=time;
  const field=createCashDays('Nick',()=>0,tier).entrants;
  assert.equal(field.length,8);
  assert(field.some(n=>n.measured===time));
 }
 for(let i=0;i<2;i++){
  const receipt=await store.enter(uid,id,3,2500);
  assert.equal(receipt.profile.cash,0);assert.equal(receipt.event.pot,20000);
 }
 await assert.rejects(store.enter(uid,id,3,1));
 await assert.rejects(store.result(uid,id,2,true));
 for(let i=0;i<3;i++)for(let retry=0;retry<2;retry++){
  const {profile,payout}=await store.result(uid,id,i,true);
  assert.equal(profile.cash,i===2?20000:0);assert.equal(payout,i===2?20000:0);
 }
 await store.enter(uid,id+'b',3,111);
 await store.result(uid,id+'b',0,false);
 await assert.rejects(store.result(uid,id+'b',0,true));
 assert.equal(db.get('profiles/u').cash,19889);
}finally{Object.assign(measured,original)}
console.log('PASS: tier boundaries, matching custom entries, balance, locked entry, final-only payout, retry and elimination.');
