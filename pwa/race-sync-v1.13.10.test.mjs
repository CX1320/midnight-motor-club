import assert from 'node:assert/strict';
import {syncRaces} from './race-sync-v1.13.10.mjs';
import {createLocalRacing} from './local-racing-v1.13.10.mjs';
import {createMaccasStore} from './maccas-store-v1.13.4.mjs';
import {createCashDaysStore} from './cash-days-store-v1.13.4.mjs';
import {settleStrip} from './rep-store-v1.13.4.mjs';
import {createWearStore,currentParts} from './wear-v1.13.7.mjs';
import {drivers} from '../graphics-overhaul/physics/maccas-v1.13.4.mjs';

// Real store logic backed by isolated transaction and device storage doubles.
const uid='driver',plate='TST-019',modelId='01',transmission='automatic';
const profile='profiles/'+uid,wear='vehicleWear/'+plate,id='upgrade-123456789',item='upgradeStock/'+uid+'/items/'+id;
const m='challenge-123456789',c='cash-days-123456789',r='strip-1234567890';
const rival=drivers[1],win=opponent=>({opponent,outcome:'win',events:[],rivalEvents:[]});
const op=(kind,...args)=>({kind,args});
const queue=[
 op('maccasEnter',m,rival.id,rival.prize),op('wear',{block:.65,tyres:.9}),
 op('maccasResult',m,true,win(rival.id)),op('cashEnter',c,0,100),
 ...[0,1,2].map(n=>op('cashResult',c,n,true,win('cd-'+(n+1)))),
 op('strip',r,win('01')),op('wear',{tyres:.7,block:.72})
];
function fixture(ops=queue){
 const db=new Map([
  [profile,{id:modelId,transmission,cash:500,rep:0}],
  [wear,{epoch:2,health:{tyres:8e7},removed:{}}],
  [item,{fittedPlate:plate,fittedSlot:'block',condition:100}]
 ]);
 const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
 const sdk={doc:(_,...p)=>p.join('/'),serverTimestamp:()=>7,getDocFromServer:snap,runTransaction:async(_,fn)=>{
  const writes=new Map();
  const receipt=await fn({
   get:k=>{assert.equal(writes.size,0);return snap(k)},
   set:(k,v)=>writes.set(k,v),
   update:(k,v)=>{assert(db.has(k));writes.set(k,{...db.get(k),...v})}
  });
  assert(ledger.state.syncing);
  for(const [k,v] of writes)db.set(k,structuredClone(v));
  return receipt;
 }};
 const ctx={db,sdk,uid,plate,auth:{currentUser:{uid}}};
 const mc=createMaccasStore(ctx),cd=createCashDaysStore(ctx),wearStore=createWearStore(ctx);
 const work={diffRatio:[360],cage:1};
 const inspection=()=>({...currentParts(db.get(wear),{installed:'stock',parts:[]},[{id,...db.get(item)}],work,transmission),
  modelId,plate,transmission,work:structuredClone(work)});
 const account={
  inspectWear:async options=>{assert.deepEqual(options,{fittedOnly:true});return inspection()},
  enterMaccas:(...a)=>mc.enter(uid,...a),settleMaccas:(...a)=>mc.result(uid,...a),
  enterCashDays:(...a)=>cd.enter(uid,...a),settleCashDays:(...a)=>cd.result(uid,...a),
  settleOfflineRep:(id,report)=>settleStrip({...ctx,id,report}),saveWear:wearStore.save
 };
 const ledger={
  state:{uid,plate,snapshotId:'snapshot-1',profile:{id:modelId,transmission,cash:9e6,rep:1e6,repRivals:{}},
   player:{modelId,transmission,plate,engineId:'stock',work:{cage:1,diffRatio:[360]},conditions:{},upgrades:[]},
   bindings:inspection().bindings,epoch:2,rev:0,syncing:false,queue:structuredClone(ops),receipts:{r:4},baseInfo:{a:2}},
  async read(){return structuredClone(this.state)},
  async update(fn){
   const prior=structuredClone(this.state);
   const saved=fn(prior);
   assert.equal(saved.rev,prior.rev+1);
   this.state=structuredClone(saved);
   return this.read();
  }
 };
 return {db,ledger,account,sync:()=>syncRaces(ledger,account,uid)};
}
const balances=db=>{
 assert.equal(db.get(profile).cash,1200+rival.prize);
 assert(db.get(profile).rep>0&&db.get(profile).rep<1000);
 assert.equal([...db.keys()].filter(k=>k.startsWith('offlineRep/')).length,5);
 assert.equal(db.get(wear).health.tyres,7e7);
 assert.equal(db.get(item).health,65e6);
};
const once=fixture();
assert.deepEqual(await Promise.all([once.sync(),once.sync()]),[queue.length,0]);
balances(once.db);
assert.deepEqual(once.ledger.state.receipts,{r:4});
assert.deepEqual(once.ledger.state.baseInfo,{a:2});
assert.equal(once.ledger.state.syncing,false);
assert.equal(once.ledger.state.syncToken,undefined);
assert.equal(once.ledger.state.syncUntil,undefined);
assert.equal(once.ledger.state.rev,queue.length+1);
assert.equal(await syncRaces({read:async()=>null},{},uid),0);
{
 const {ledger,account,sync,db}=fixture([]);
 const s=ledger.state;
 s.player.service={plate};
 s.profile={...db.get(profile),repRivals:{}};
 s.player.conditions=(await account.inspectWear({fittedOnly:true})).conditions;
 s.player.upgrades=[{id,condition:100}];
 const local=createLocalRacing(ledger,s);
 await local.maccasWallet.enter(m,rival.id,rival.prize);
 await local.saveCondition({block:.65,tyres:.9});
 await local.maccasWallet.result(m,true,win(rival.id));
 const enter=account.enterMaccas;
 account.enterMaccas=async()=>{throw Error('Retry later')};
 await assert.rejects(sync,/Retry later/);
 await local.cashDaysWallet.enter(c,0,100);
 for(let round=0;round<3;round++)await local.cashDaysWallet.result(c,round,true,win('cd-'+(round+1)));
 await local.saveRep(r,win('01'));
 await local.saveCondition({tyres:.7,block:.72});
 account.enterMaccas=enter;
 assert.equal(await sync(),queue.length);
 balances(db);
 assert.equal(db.get(profile).cash,local.current().profile.cash);
 assert.equal(db.get(profile).rep,local.current().profile.rep);
 assert.deepEqual(db.get(profile).repRivals,local.current().profile.repRivals);
}
// Disconnect immediately AFTER each cloud transaction but BEFORE the
// receipt is accepted. No duplicate credits, REP, fees, or restored wear.
for(const index of queue.keys()){
 const {db,ledger,account,sync}=fixture();
 const key=['enterMaccas','saveWear','settleMaccas','enterCashDays','settleCashDays','settleCashDays','settleCashDays','settleOfflineRep','saveWear'][index];
 const perform=account[key];
 account[key]=async(...a)=>{
  const fail=ledger.state.queue.length===queue.length-index;
  const receipt=await perform(...a);
  if(fail)throw Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'});
  return receipt;
 };
 await assert.rejects(sync,{code:'resource-exhausted'});
 assert.equal(ledger.state.syncing,false);
 assert.deepEqual(ledger.state.queue,queue.slice(index));
 account[key]=perform;
 assert.equal(await sync(),queue.length-index);
 balances(db);
}
for(const mutate of [
 s=>s.plate='NEW-001',s=>s.player.plate='NEW-002',s=>s.profile.id='03',
 s=>s.player.modelId='02',s=>s.player.transmission='manual',s=>s.player.engineId='ls',
 s=>s.epoch++,s=>s.bindings.block.id='another',s=>s.bindings.tyres='old',s=>s.player.work.diffRatio[0]++
]){
 const {db,ledger,sync}=fixture();
 mutate(ledger.state);
 await assert.rejects(sync,/changed/);
 assert.equal(db.size,3);
 assert.deepEqual(ledger.state.queue,queue);
 assert.equal(ledger.state.syncing,false);
}
{
 const {ledger,account,sync}=fixture();
 await assert.rejects(syncRaces(ledger,account,'another'),/account/);
 assert.equal(ledger.state.rev,0);
 account.inspectWear=async()=>{throw Error('Network unavailable')};
 await assert.rejects(sync,/Network unavailable/);
 assert(!ledger.state.syncing);
 assert.deepEqual(ledger.state.queue,queue);
 ledger.read=async()=>{throw Error('Offline save could not be verified')};
 await assert.rejects(sync,/verified/);
}
{
 const {ledger,account,sync,db}=fixture();
 const original=account.inspectWear;
 account.inspectWear=async opts=>{
  Object.assign(ledger.state,{snapshotId:'replaced',syncToken:'another'});
  return original(opts);
 };
 await assert.rejects(sync,/another tab/);
 assert.equal(ledger.state.syncToken,'another');
 assert.equal(db.size,3);
}
{
 const {ledger,sync,db}=fixture();
 Object.assign(ledger.state,{syncing:true,syncUntil:Date.now()+30000,syncToken:'other'});
 await assert.rejects(sync,/in progress/);
 assert.equal(ledger.state.rev,0);
 ledger.state.syncUntil=Date.now()-1;
 assert.equal(await sync(),queue.length);
 balances(db);
}
{
 const {ledger,sync,db}=fixture();
 const update=ledger.update.bind(ledger);
 let fail=true;
 ledger.update=async fn=>{
  if(fail&&ledger.state.queue[0]?.kind==='maccasResult'){
   fail=false;throw Error('Could not store receipt');
  }
  return update(fn);
 };
 await assert.rejects(sync,/store receipt/);
 assert.deepEqual(ledger.state.queue,queue.slice(2));
 assert.equal(await sync(),queue.length-2);
 balances(db);
}
for(const [ops,problem] of [
 [[op('cashEnter',c,0,50)],/price changed/],
 [[op('maccasEnter',m,rival.id,rival.prize+1)],/Prize changed/],
 [[op('wear',{block:-1})],/changed/],
 [[op('purchase',1)],/Unrecognised/]
]){
 const {db,ledger,sync}=fixture(ops);
 await assert.rejects(sync,problem);
 assert.equal(db.get(profile).cash,500);
 assert.deepEqual(ledger.state.queue,ops);
}
{
 const {db,ledger,sync}=fixture([queue[3]]);
 db.get(profile).cash=50;
 await assert.rejects(sync,/Not enough cash/);
 assert.equal(db.get(profile).cash,50);
 assert.deepEqual(ledger.state.queue,[queue[3]]);
}
{
 const {account,ledger,sync}=fixture([queue[1]]);
 account.saveWear=async()=>{};
 await assert.rejects(sync,/receipt/);
 assert.deepEqual(ledger.state.queue,[queue[1]]);
}
{
 const {ledger,sync,db}=fixture([queue[0],op('maccasResult',m,false,null),queue[3],op('cashResult',c,0,false,null)]);
 assert.equal(await sync(),4);
 assert.equal(db.get(profile).cash,400);
 assert.equal(db.get(profile).rep,0);
 assert.deepEqual(ledger.state.queue,[]);
}
console.log('Race sync passed all venues, lost replies, cash and REP, wear, conflicts, concurrent attempts and expired leases.');
