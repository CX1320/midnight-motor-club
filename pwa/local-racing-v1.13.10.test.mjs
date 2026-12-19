import assert from 'node:assert/strict';
import {createLocalRacing} from './local-racing-v1.13.10.mjs';
import {currentParts} from './wear-v1.13.7.mjs';
import {createMaccasStore} from './maccas-store-v1.13.4.mjs';
import {createCashDaysStore} from './cash-days-store-v1.13.4.mjs';
import {settleStrip} from './rep-store-v1.13.4.mjs';
import {drivers} from '../graphics-overhaul/physics/maccas-v1.13.4.mjs';
import {offer,quote} from '../graphics-overhaul/physics/offline-rep-v1.13.4.mjs';
import {CATALOG} from '../graphics-overhaul/physics/performance-catalog.mjs';

const uid='driver',plate='CAR-001',modelId='01',transmission='automatic';
const report=(opponent,outcome='win')=>({opponent,outcome,events:[],rivalEvents:[]});
const [nate,ace]=drivers;
function snapshot(cash=500,rep=0){
 const fitted=[
  {id:'first',catalogId:'mm9_raceworks_01_tyres',fittedSlot:'tyres',condition:88},
  {id:'second',catalogId:CATALOG.find(p=>p.slot==='brake-pads'&&p.fitmentModelIds.includes(modelId)).id,fittedSlot:'brake-pads',condition:97},
  {id:'third',catalogId:'mm9_raceworks_01_cam',fittedSlot:'cam',condition:100}
 ];
 const {conditions,bindings}=currentParts({epoch:0,health:{}},{installed:'stock',parts:[]},fitted);
 return {uid,plate,snapshotId:crypto.randomUUID(),profile:{id:modelId,transmission,cash,rep,repRivals:{}},
  player:{modelId,transmission,plate,engineId:'stock',work:{},conditions,tyreCondition:88,upgrades:fitted.map(({catalogId,condition})=>({catalogId,condition})),service:{plate}},
  epoch:0,bindings,queue:[],syncing:false,rev:0};
}
const copy=s=>JSON.parse(JSON.stringify(s));
function fixture(cash,rep){
 let state=snapshot(cash,rep);
 const ledger={read:async()=>copy(state),async update(fn){
  const old=copy(state),rev=old.rev;
  const next=fn(old);
  assert.deepEqual(old,state,'mutator changed committed data');
  assert(!next.then&&next.rev>=rev);
  if(this.fail){this.fail=false;throw Error('Storage full')}
  await Promise.resolve();
  if(rev!==state.rev)throw Error('Concurrent change');
  state=copy(next);return copy(state);
 }};
 const reopen=()=>createLocalRacing(ledger,copy(state));
 return {ledger,reopen,get:()=>state,racing:reopen()};
}
{
 const {racing,ledger,get,reopen}=fixture(0);
 const mc=racing.maccasWallet,id=mc.makeId(),win=report(ace.id);
 await assert.rejects(racing.cashDaysWallet.enter(id,0,100),/cash/i);
 await assert.rejects(mc.enter(id,'bad',100));
 await assert.rejects(mc.enter(id,ace.id,ace.prize-1));
 ledger.fail=true;await assert.rejects(mc.enter(id,ace.id,ace.prize),/Storage/);
 assert.equal(mc.balance(),0);assert.equal(get().queue.length,0);
 await Promise.all([mc.enter(id,ace.id,ace.prize),mc.enter(id,ace.id,ace.prize)]);
 assert.equal(mc.balance(),0);assert.deepEqual(get().queue,[{kind:'maccasEnter',args:[id,ace.id,ace.prize]}]);
 await assert.rejects(mc.enter(id,nate.id,nate.prize));
 await assert.rejects(mc.result(id,true,report(nate.id)));
 await assert.rejects(mc.result(id,true,null));
 await assert.rejects(mc.result(id,false,win));
 await assert.rejects(mc.result(id,true,{...win,events:[{kind:'bogus',id:'bad'}]}));
 const before=copy(get());
 ledger.fail=true;await assert.rejects(mc.result(id,true,win),/Storage/);
 assert.deepEqual(get(),before);assert.equal(mc.balance(),0);
 const scored=await mc.result(id,true,{...win,payout:1e9});
 assert.equal(scored.profile.cash,ace.prize);assert.deepEqual(scored.rep,quote(before.profile,win));
 assert.equal(scored.profile.repRivals[ace.id],scored.rep.rivalAfter);
 const duplicate=await reopen().maccasWallet.result(id,true,win);
 assert.deepEqual(scored,duplicate);assert.equal(get().queue.length,2);
 assert.deepEqual(get().queue[1],{kind:'maccasResult',args:[id,true,win]});
 await assert.rejects(mc.result(id,false,report(ace.id,'loss')));
 await assert.rejects(mc.result(id,true,{...win,events:[{id:'dq',kind:'dq'}]}));
 const next=mc.makeId(),price=offer(ace,get().profile.repRivals);
 assert.notEqual(price,ace.prize);
 await assert.rejects(mc.enter(next,ace.id,ace.prize));
 await mc.enter(next,ace.id,price);
 const loss=await mc.result(next,false,null);
 assert.equal(loss.payout,0);assert.equal(loss.rep,null);assert.equal(mc.balance(),ace.prize);
 assert.deepEqual(get().queue.at(-1),{kind:'maccasResult',args:[next,false,null]});
}
{
 const {get,reopen,racing}=fixture(),cd=racing.cashDaysWallet,id=cd.makeId();
 await assert.rejects(cd.enter(id,0,1));
 await assert.rejects(cd.enter(id,9,100));
 await assert.rejects(cd.enter(id,3,0));
 await assert.rejects(cd.result(id,0,true,report('cd-1')));
 const paid=await cd.enter(id,0,100);
 assert.equal(paid.profile.cash,400);assert.equal(paid.event.pot,800);
 assert.deepEqual(await reopen().cashDaysWallet.enter(id,0,100),paid);
 assert.deepEqual(get().queue,[{kind:'cashEnter',args:[id,0,100]}]);
 await assert.rejects(cd.result(id,1,true,report('cd-2')));
 await assert.rejects(cd.result(id,0,true,report('01')));
 await assert.rejects(cd.result(id,0,false,report('cd-1')));
 for(let i=0;i<3;i++){
  const input=report('cd-'+(i+1));
  const receipt=await cd.result(id,i,true,input);
  assert.equal(receipt.payout,i===2?800:0);assert.equal(receipt.event.wins,i+1);
  assert.equal(receipt.profile.cash,i===2?1200:400);
  assert.deepEqual(await reopen().cashDaysWallet.result(id,i,true,input),receipt);
  assert.deepEqual(get().queue.at(-1),{kind:'cashResult',args:[id,i,true,input]});
 }
 assert.equal(get().queue.length,4);assert.equal(cd.balance(),1200);
 await assert.rejects(cd.result(id,3,true,report('cd-4')));
 const abandoned=cd.makeId();
 await cd.enter(abandoned,0,100);await cd.result(abandoned,0,false);
 assert.equal(cd.balance(),1100);
 await assert.rejects(cd.result(abandoned,1,true,report('cd-2')));
 const stripId=crypto.randomUUID(),strip={...report('01','both'),events:[{kind:'dq',id:'dq'}]};
 await assert.rejects(racing.saveRep(stripId,report(nate.id)));
 const slip=await racing.saveRep(stripId,strip);
 assert.deepEqual(await reopen().saveRep(stripId,strip),slip);
 assert.deepEqual(get().queue.at(-1),{kind:'strip',args:[stripId,strip]});
 assert.equal(slip.profile.cash,1100);assert.equal(get().queue.length,7);
}
{
 const {racing,ledger,get,reopen}=fixture(),player=racing.current().player;
 const report1={tyres:.801110009,'front-brake':.71,block:.9,cams:.905};
 const pending=racing.saveCondition(report1);report1.tyres=0;
 await pending;
 assert.equal(player.tyreCondition,80);
 assert.deepEqual(player.upgrades.map(x=>x.condition),[81,71,91]);
 await Promise.all([racing.saveCondition({tyres:.875,block:.87}),racing.saveCondition({'rear-brake':.35})]);
 assert.equal(player.conditions['front-brake'],.35);assert.equal(player.conditions['rear-brake'],.35);
 assert.deepEqual(get().queue,[{kind:'wear',args:[{tyres:.80111001,'front-brake':.35,'rear-brake':.35,block:.87,cams:.905}]}]);
 assert.deepEqual(await reopen().readService(),{plate});
 const original=copy(get());
 await racing.saveCondition({block:1});assert.deepEqual(get(),original);
 for(const bad of [-.1,1.5,Infinity,NaN])await assert.rejects(racing.saveCondition({block:bad}));
 assert.deepEqual(get(),original);
 const mc=racing.maccasWallet,id=mc.makeId();
 await mc.enter(id,nate.id,nate.prize);
 ledger.fail=true;await assert.rejects(racing.saveCondition({tyres:0}));assert.equal(player.tyreCondition,80);
 await racing.saveCondition({tyres:0});
 assert.equal(get().queue.length,3);assert.deepEqual(get().queue[2],{kind:'wear',args:[{tyres:0}]});
 assert.equal(player.upgrades[0].condition,0);assert.equal(player.tyreCondition,0);
 await assert.rejects(racing.readService(),/failed/);
 await mc.result(id,false,report(nate.id,'loss'));
 await assert.rejects(mc.enter(mc.makeId(),nate.id,nate.prize),/failed/);
 await assert.rejects(racing.cashDaysWallet.enter(mc.makeId(),0,100),/failed/);
}
for(const stale of [{uid:'elsewhere'},{plate:'NEW-000'},{snapshotId:'other'},{epoch:1},{locked:true},
 {profile:{id:'03',transmission}},{player:{plate,modelId,transmission:'manual'}},{syncing:true,syncUntil:Date.now()+120000}]){
 const {get,racing}=fixture();
 Object.assign(get(),stale);
 await assert.rejects(racing.readService());
 await assert.rejects(racing.saveCondition({tyres:.5}));
 await assert.rejects(racing.saveRep(crypto.randomUUID(),report('01')));
 assert.equal(get().queue.length,0);
}
{
 const {get,racing}=fixture();
 Object.assign(get(),{syncing:true,syncUntil:Date.now()-10,syncToken:'expired'});
 await racing.saveCondition({gearbox:.9});
 assert.equal(get().syncing,false);assert(!('syncUntil' in get()));assert(!('syncToken' in get()));
}
// Send only the actual queued arguments through the existing cloud stores,
// replacing Firestore with the local transaction fixture.
{
 const {get,racing}=fixture(700,300),mc=racing.maccasWallet,cd=racing.cashDaysWallet;
 const wallet='profiles/'+uid,db=new Map([[wallet,copy(get().profile)]]);
 const sdk={doc:(_, ...p)=>p.join('/'),serverTimestamp:()=>10,runTransaction:async(_,fn)=>{
  const pending=new Map();
  const result=await fn({get:k=>({exists:()=>db.has(k),data:()=>db.get(k)}),set:(k,v)=>pending.set(k,v),update:(k,v)=>pending.set(k,{...db.get(k),...v})});
  for(const [k,v] of pending)db.set(k,v);
  return result;
 }};
 const ctx={uid,db,sdk,auth:{currentUser:{uid}}},m=createMaccasStore(ctx),c=createCashDaysStore(ctx);
 const replay={maccasEnter:m.enter,maccasResult:m.result,cashEnter:c.enter,cashResult:c.result,strip:(_,id,report)=>settleStrip({...ctx,id,report})};
 const first=mc.makeId(),event=cd.makeId();
 await mc.enter(first,ace.id,ace.prize);await mc.result(first,true,report(ace.id));
 await cd.enter(event,0,100);
 for(let round=0;round<3;round++)await cd.result(event,round,true,report('cd-'+(round+1)));
 await racing.saveRep(crypto.randomUUID(),{...report('02','loss'),events:[{id:'qte:0',kind:'miss'}]});
 for(const {kind,args} of get().queue)await replay[kind](uid,...args);
 const {cash,rep,repRivals}=db.get(wallet);
 assert.deepEqual({cash,rep,repRivals},{cash:get().profile.cash,rep:get().profile.rep,repRivals:get().profile.repRivals});
}
console.log('Local Macca’s, Cash Days, strip, REP, replay, sync lock, interrupted commits, shared wear and failed parts passed.');
