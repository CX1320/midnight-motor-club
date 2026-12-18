import assert from 'node:assert/strict';
import {createMaccasStore} from './maccas-store.mjs';
const uid='tester',auth={currentUser:{uid}},data=new Map([['profiles/tester',{id:'01',cash:500,rep:0,transmission:'automatic'}]]);
let tick=0;
const snap=r=>({exists:()=>data.has(r),data:()=>structuredClone(data.get(r))});
let q=Promise.resolve();
const sdk={doc:(_, ...p)=>p.join('/'),serverTimestamp:()=>++tick,runTransaction:(_,fn)=>{
 const next=q.then(async()=>{const writes=[];const tx={get:async r=>{assert.equal(writes.length,0);return snap(r);},update:(r,d)=>writes.push([r,{...data.get(r),...d}]),set:(r,d)=>writes.push([r,d])};const result=await fn(tx);for(const [r,d] of writes)data.set(r,d);return result;});q=next.catch(()=>{});return next;
}};

const store=createMaccasStore({sdk,db:{},auth});
const a='test-maccas-000001',b='test-maccas-000002',cash=()=>data.get('profiles/tester').cash;
await assert.rejects(store.result(uid,a,true),/entry not found/);
await Promise.all([store.enter(uid,a,'mc-1'),store.enter(uid,a,'mc-1')]);assert.equal(cash(),490);
await assert.rejects(store.enter(uid,a,'mc-2'),/changed/);
const receipts=await Promise.all([store.result(uid,a,true),store.result(uid,a,true)]);
assert.ok(receipts.every(r=>r.payout===20));assert.equal(cash(),510);
await assert.rejects(store.result(uid,a,false),/settled/);
await assert.rejects(store.enter(uid,a,'mc-1'),/settled/);
await store.enter(uid,b,'mc-3');assert.equal(cash(),500);
await store.result(uid,b,false);await store.result(uid,b,false);assert.equal(cash(),500);
await assert.rejects(store.result(uid,b,true),/settled/);
data.set('profiles/tester',{...data.get('profiles/tester'),cash:9});
await assert.rejects(store.enter(uid,'test-maccas-000003','mc-2'),/need \$10/);assert.equal(cash(),9);
await assert.rejects(store.enter('other','test-maccas-000004','mc-1'),/account changed/);
await assert.rejects(store.enter(uid,'test-maccas-000005','cd-1'),/Invalid challenge/);
console.log('Macca’s wallet: atomic debits, ownership, exact $20 payout once, loss, replays and insufficient cash passed.');
