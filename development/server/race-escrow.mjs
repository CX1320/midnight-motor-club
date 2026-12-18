// Local reference ledger. All calls are INTERNAL to the trusted coordinator.
// No client writes. The durable adapter must use an atomic database transaction
// with unique challenge/race keys and compare-and-set revisions before release.
import {validRaceStake} from '../../graphics-overhaul/physics/race-queue.mjs';
import {quoteTrackRaceRewards} from '../../graphics-overhaul/physics/race-rewards.mjs';
import {quotedStreetCredSettlement,quotedMissedCallStreetCred} from '../../graphics-overhaul/physics/street-cred.mjs';
import {adjudicateLobbyChatAttempt,initialAccountChatConduct} from '../../graphics-overhaul/physics/chat-attempt.mjs';
import {appendTimingRuns} from '../../graphics-overhaul/physics/timing-booth.mjs';
const clone=structuredClone;
const money=v=>{if(!Number.isSafeInteger(v)||v<0)throw new RangeError('Invalid account balance');return v;};
export function createRaceEscrow(accounts,{storage=null}={}){
 let wallets=new Map(),escrows=new Map(),locked=new Map(),usedRaces=new Set(),conduct=new Map(),journal=[],revision=0;
 for(const a of accounts){
  if(typeof a.accountId!=='string'||!a.accountId||wallets.has(a.accountId))throw new RangeError('Invalid account');
  wallets.set(a.accountId,{accountId:a.accountId,cash:money(a.cash),rating:money(a.rating)});
 }
 const state=()=>clone({wallets:[...wallets],escrows:[...escrows],locked:[...locked],usedRaces:[...usedRaces],conduct:[...conduct],journal});
 const restore=s=>{wallets=new Map(s.wallets);escrows=new Map(s.escrows);locked=new Map(s.locked);usedRaces=new Set(s.usedRaces);conduct=new Map(s.conduct??[]);journal=s.journal??[];};
 if(storage){
  const stored=storage.read();
  if(stored){restore(stored.value);revision=stored.revision;}
  else revision=storage.replace(0,state());
 }
 // Every mutation is rolled back locally if the durable compare-and-swap
 // fails. Production Firestore/account migration uses a separate adapter.
 function atomic(fn){
  const before=state();
  try{const result=fn();if(storage)revision=storage.replace(revision,state());return clone(result);}
  catch(e){restore(before);throw e;}
 }
 const account=id=>{const a=wallets.get(id);if(!a)throw new RangeError('Unknown account');return a;};
 const escrow=id=>{const e=escrows.get(id);if(!e)throw new RangeError('Escrow not found');return e;};
 const release=(e,updates,receipt)=>{
  // Validate EVERY account before modifying ANY account.
  const next=updates.map(u=>({...account(u.accountId),cash:money(u.cash),rating:money(u.rating)}));
  for(const a of next){wallets.set(a.accountId,a);locked.delete(a.accountId);}
  e.status='closed';e.receipt=clone(receipt);return clone(receipt);
 };
 const api={
  account(id){return clone(account(id));},
  reserve(challenge){
   const {challengeId,status,format,stakeCash,drivers}=challenge;
   if(typeof challengeId!=='string'||!challengeId||status!=='accepted'||format!=='heads-up'||!validRaceStake(stakeCash)||!Array.isArray(drivers)||drivers.length!==2||drivers[0].accountId===drivers[1].accountId||escrows.has(challengeId))throw new RangeError('Invalid or duplicate accepted challenge');
   const rows=drivers.map(d=>{
    const a=account(d.accountId);
    if(locked.has(d.accountId)||a.cash<stakeCash)throw new RangeError('Driver locked or insufficient game cash');
    if(typeof d.setupRevision!=='string'||!d.setupRevision||typeof d.plate!=='string')throw new RangeError('Missing locked car');
    return {...clone(d),stakeCash,rating:a.rating};
   });
   if(rows[0].plate===rows[1].plate)throw new RangeError('Duplicate car');
   for(const d of rows){const a=account(d.accountId);wallets.set(d.accountId,{...a,cash:a.cash-stakeCash});locked.set(d.accountId,challengeId);}
   escrows.set(challengeId,{challengeId,status:'held',stakeCash,drivers:rows});
  },
  start(challengeId,raceId,entries){
   const e=escrow(challengeId);
   if(e.status!=='held'||typeof raceId!=='string'||!raceId||usedRaces.has(raceId)||entries.length!==2||e.drivers.some(d=>!entries.some(x=>x.accountId===d.accountId&&x.plate===d.plate&&x.setupRevision===d.setupRevision&&x.stakeCash===e.stakeCash&&x.challengeId===challengeId&&x.format==='heads-up')))throw new RangeError('Race does not match held escrow');
   e.status='running';e.raceId=raceId;usedRaces.add(raceId);
  },
  cancelBeforeStart(challengeId,{missedAccountIds=[]}={}){
   const e=escrow(challengeId);
   if(e.status==='closed'){if(e.receipt.kind!=='pre-start-cancel')throw new RangeError('Already settled race');return clone(e.receipt);}
   if(e.status!=='held'||!Array.isArray(missedAccountIds)||missedAccountIds.some(id=>!e.drivers.some(d=>d.accountId===id)))throw new RangeError('Invalid pre-start cancellation');
   const sc=missedAccountIds.length?quotedMissedCallStreetCred({drivers:e.drivers.map(d=>({...d,missedCall:missedAccountIds.includes(d.accountId)}))}):e.drivers.map(d=>({accountId:d.accountId,change:0}));
   return release(e,e.drivers.map(d=>({accountId:d.accountId,cash:account(d.accountId).cash+e.stakeCash,rating:Math.max(0,account(d.accountId).rating+sc.find(x=>x.accountId===d.accountId).change)})),{kind:'pre-start-cancel',challengeId,sc,refundCash:e.stakeCash});
  },
  // Result and SC events are obtained from the running server meeting only,
  // not a wire endpoint. Duplicate finalization returns the same receipt.
  settle(challengeId,raceId,assignments,result,eventsByLane,{timingRows=[],vehicleReports=null}={}){
   const e=escrow(challengeId);
   if(e.raceId!==raceId)throw new RangeError('Wrong race escrow');
   if(e.status==='closed')return clone(e.receipt);
   if(e.status!=='running'||!result.finalSlipReady||!result.decided)throw new RangeError('Physical shutdown unfinished');
   const drivers=e.drivers.map(d=>({...d,laneId:assignments[d.accountId]}));
   if(new Set(drivers.map(d=>d.laneId)).size!==2||drivers.some(d=>!result.slips.some(s=>s.laneId===d.laneId&&s.plate===d.plate&&s.driverName===d.driverName)))throw new RangeError('Final race identity mismatch');
   const cash=quoteTrackRaceRewards({mode:'driver',drivers,result});
   const sc=result.cancelled?quotedMissedCallStreetCred({drivers:drivers.map(d=>({...d,missedCall:result.missedStagingLaneIds.includes(d.laneId)}))}):
    quotedStreetCredSettlement({mode:'driver',drivers:drivers.map(d=>({...d,outcome:result.driverOutcomes[d.laneId].outcome,events:eventsByLane[d.laneId]}))});
   // Chat penalties may occur during an accepted match. Use the match's
   // original rating for risk, but apply against current SC without negative.
   const appliedSC=sc.map(q=>{const before=account(q.accountId).rating,after=Math.max(0,before+q.change);return {...q,before,after,change:after-before};});
   journal=appendTimingRuns(journal,timingRows);
   e.vehicleReports=clone(vehicleReports);
   return release(e,drivers.map(d=>({accountId:d.accountId,cash:account(d.accountId).cash+cash.find(x=>x.accountId===d.accountId).cashCreditAfterEscrow,rating:appliedSC.find(x=>x.accountId===d.accountId).after})),{kind:'race',challengeId,raceId,cancelled:result.cancelled,cash,sc:appliedSC});
  },
  chatAttempt(room,{accountId,attemptId,text,nowMs}){
   const a=account(accountId);
   if(typeof attemptId!=='string'||!(/^[A-Za-z0-9_-]{1,80}$/).test(attemptId)||!Number.isSafeInteger(nowMs)||nowMs<0||typeof text!=='string'||text.length>240)throw new RangeError('Invalid chat attempt');
   const old=conduct.get(accountId)??initialAccountChatConduct(accountId);
   const previous=old.attempts.find(x=>x.attemptId===attemptId);
   if(!previous&&old.lastAttemptMs!=null&&nowMs-old.lastAttemptMs<1000)throw new RangeError('Please wait before sending another message');
   const result=adjudicateLobbyChatAttempt(room,old,{accountId,attemptId,text,nowMs,rating:a.rating});
   if(!result.outcome.duplicate){
    // Persist every adjudicated attempt (including blocked messages) without
    // rejected text. Bounded retention avoids unbounded memory/disk usage;
    // token/attempt IDs are connection-scoped at the transport layer.
    conduct.set(accountId,{...result.conduct,lastAttemptMs:nowMs,attempts:result.conduct.attempts.slice(-2048)});
    if(result.scDebit)wallets.set(accountId,{...a,rating:result.scDebit.after});
   }
   return {room:result.room,outcome:result.outcome};
  },
  timingJournal(){return clone(journal);},
  pendingRecovery(){return clone([...escrows.values()].filter(e=>e.status!=='closed').map(e=>({challengeId:e.challengeId,raceId:e.raceId??null,status:e.status})));},
  // Operator-only recovery, exclusively after confirming the old race
  // process is gone; an interrupted unsolved race never creates results.
  refundInterrupted(challengeId){
   const e=escrow(challengeId);
   if(e.status==='closed'){if(e.receipt.kind!=='server-interrupted')throw new RangeError('Race already settled');return clone(e.receipt);}
   return release(e,e.drivers.map(d=>({accountId:d.accountId,cash:account(d.accountId).cash+e.stakeCash,rating:account(d.accountId).rating})),{kind:'server-interrupted',challengeId,raceId:e.raceId??null,refundCash:e.stakeCash});
  }
 };
 const mutations=['reserve','start','cancelBeforeStart','settle','chatAttempt','refundInterrupted'];
 return Object.freeze(Object.fromEntries(Object.entries(api).map(([k,fn])=>[k,mutations.includes(k)?(...args)=>atomic(()=>fn(...args)):fn])));
}
