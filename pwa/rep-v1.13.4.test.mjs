import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify,quote,rating,offer,seeds} from '../graphics-overhaul/physics/offline-rep-v1.13.4.mjs';
import {drivers} from '../graphics-overhaul/physics/maccas-v1.13.4.mjs';
import {createOfflineRace} from '../graphics-overhaul/physics/offline-race-v1.13.4.mjs';
import {settleStrip} from './rep-store-v1.13.4.mjs';
import {createMaccasStore} from './maccas-store-v1.13.4.mjs';
import {createCashDaysStore} from './cash-days-store-v1.13.4.mjs';
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
assert.deepEqual(JSON.parse(rules.match(/function repSeed\(id\) \{\s*return (\{[^}]+\})\[id\]/)[1].replaceAll("'",'"')),seeds);
const [nate,ace]=drivers;
assert.equal(offer(nate,{[nate.id]:900}),100);
assert.equal(offer(ace,{[ace.id]:0}),101);
assert.equal(offer(ace,{[ace.id]:5000}),999);
assert.equal(offer({...ace,prize:1000},{[ace.id]:3}),1000);
const player={modelId:'03',transmission:'automatic',driverName:'Test',plate:'TST-001'};
const frame=createOfflineRace({player,venue:'maccas',opponentId:ace.id}).abort();
assert.deepEqual(frame.events,{left:[],right:[]});
assert.equal(classify(frame,ace.id),null);
const run={...frame,underway:true,phase:'results',result:{...frame.result,winnerLaneId:'left'}};
const win=classify(run,ace.id);
assert.equal(win.outcome,'win');
for(const patch of [{mode:'guest'},{licenceTraining:true},{result:{cancelled:true}}])assert.equal(classify({...run,...patch},ace.id),null);
assert.equal(classify({...run,phase:'aborted'},ace.id).outcome,'loss');
assert.equal(classify(run,'mc-1'),null);
const dq=structuredClone(run);
dq.result.slips.forEach(s=>s.dq=true);
dq.result.slips.find(s=>s.laneId==='left').crashed=true;
dq.events.left=[{kind:'great',id:'qte:0'},{kind:'dq',id:'dq'}];
const both=classify(dq,ace.id);
assert.equal(both.outcome,'both');
const penalty=quote({rep:200,repRivals:{[ace.id]:200}},both);
assert.equal(penalty.penalty,31);assert.equal(penalty.after,167);assert.equal(penalty.rivalAfter,188);
assert.equal(quote({rep:0,repRivals:{[ace.id]:0}},win).after,1);
assert.equal(quote({rep:0},both).after,0);
assert.equal(quote({rep:0},win).after,8);
assert.equal(quote({rep:100},{...win,outcome:'tie'}).after,100);
const uid='player',profile='profiles/'+uid,db=new Map([[profile,{id:'01',cash:500,rep:0,transmission:'automatic'}]]);
const sdk={doc:(_, ...p)=>p.join('/'),serverTimestamp:()=>10,runTransaction:async(_,fn)=>{
 const updates=new Map();
 const value=await fn({
  get:k=>{assert.equal(updates.size,0);return {exists:()=>db.has(k),data:()=>structuredClone(db.get(k))};},
  set:(k,v)=>{assert(!db.has(k));updates.set(k,v);},
  update:(k,v)=>{assert(db.has(k));updates.set(k,{...db.get(k),...v});}
 });
 for(const [k,v] of updates)db.set(k,v);
 return value;
}};
const ctx={db,sdk,uid,auth:{currentUser:{uid}}},mc=createMaccasStore(ctx),cd=createCashDaysStore(ctx);
const event='race-0000000000000001';
await mc.enter(uid,event,ace.id,ace.prize);
await assert.rejects(mc.result(uid,event,true,{...win,opponent:nate.id}));
for(let i=0;i<2;i++){
 const r=await mc.result(uid,event,true,win);
 assert.equal(r.payout,ace.prize);assert.equal(r.profile.cash,500+ace.prize);assert.equal(r.profile.rep,8);
 assert.equal(r.rep.rivalAfter,rating(ace.id)-8);
}
const prize=offer(ace,db.get(profile).repRivals);
assert.equal(prize,ace.prize-16);
await assert.rejects(mc.enter(uid,event+'b',ace.id,ace.prize));
await mc.enter(uid,event+'b',ace.id,prize);
const loss=await mc.result(uid,event+'b',false,{...win,outcome:'loss'});
assert.equal(loss.payout,0);assert.equal(loss.profile.rep,7);assert.equal(offer(ace,db.get(profile).repRivals),prize+2);
await cd.enter(uid,event,0,100);
for(let round=0;round<3;round++){
 const report={...win,opponent:'cd-'+(round+1)};
 const heat=await cd.result(uid,event,round,true,report);
 const retry=await cd.result(uid,event,round,true,report);
 assert.equal(heat.profile.rep,retry.profile.rep);assert.equal(heat.profile.cash,retry.profile.cash);
 assert.equal(heat.payout,round===2?800:0);
}
const strip={...ctx,id:event,report:{...win,opponent:'01'}};
const first=await settleStrip(strip),repeat=await settleStrip(strip);
assert.deepEqual(first.profile,repeat.profile);assert.equal(first.profile.cash,1200+ace.prize);
assert.equal(Object.keys(db.get(profile).repRivals).length,5);
assert.equal([...db.keys()].filter(k=>k.startsWith('offlineRep/')).length,6);
await assert.rejects(settleStrip({...strip,auth:{currentUser:{uid:'other'}}}));
console.log('REP scoring, QTE + DQ, solo exemptions, adjusted offers, paired results, six idempotent receipts and generated seeds passed.');
