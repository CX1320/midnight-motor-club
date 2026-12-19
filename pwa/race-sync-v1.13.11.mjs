import {replayWork} from './local-work-v1.13.11.mjs';
import {stakes} from '../graphics-overhaul/physics/cash-days-v1.13.1.mjs';

// Only the existing owner transactions can change a balance or fitment.
// An entry keeps its event ID through a lost reply or a failed local write.
const leaseMs=60000;
function check(ok,message){
 if(ok)return;
 const error=Error(message);
 if(message===changed)error.code='race/build-changed';
 throw error;
}
const conflict='The offline save changed in another tab. Reopen the game to sync.';
const changed='The car or fitted parts changed. Pending races are still saved on this device.';
const unconfirmed='The cloud receipt did not match. Pending races are still saved on this device.';
function same(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
function owner(state,uid){
 check(uid&&state.uid===uid&&(!globalThis.window||!('MMC_ACCOUNT_UID' in window)||window.MMC_ACCOUNT_UID===uid),
  'Sign in with the account that saved these races.');
}
function current(saved,expected){
 check(saved&&saved.uid===expected.uid&&saved.snapshotId===expected.snapshotId&&saved.rev===expected.rev&&
  saved.syncToken===expected.syncToken&&saved.syncing===expected.syncing&&
  saved.queue.length===expected.queue.length&&same(saved.queue[0],expected.queue[0]),conflict);
}
function release(saved){
 const {syncUntil,syncToken,...rest}=saved;
 return {...rest,rev:saved.rev+1,syncing:false};
}
async function inspect(account,state){
 const info=await account.inspectWear({fittedOnly:true}),{player,profile}=state;
 check(info&&player&&profile&&state.plate&&info.plate===state.plate&&player.plate===info.plate&&
  player.modelId===info.modelId&&profile.id===info.modelId&&player.transmission===info.transmission&&
  profile.transmission===info.transmission&&info.engine===player.engineId&&Number.isSafeInteger(state.epoch)&&
  info.epoch===state.epoch&&info.bindings&&same(info.bindings,state.bindings)&&info.work&&same(info.work,player.work),changed);
 return info;
}
const units=n=>Math.round(n*1e8);
async function wear(account,state,info,report){
 const values=Object.entries(report),delta={};
 for(const [slot,n] of values){
  check(Object.hasOwn(info.bindings,slot)&&Number.isFinite(info.conditions[slot])&&Number.isFinite(n)&&n>=0&&n<=1,changed);
  if(units(n)<units(info.conditions[slot]))delta[slot]=n;
 }
 if(!Object.keys(delta).length)return info;
 await account.saveWear(info,delta);
 // Wear saves may safely skip a replaced component. Only acknowledge the
 // local record when the same installed parts now have at least that wear.
 const after=await inspect(account,state);
 check(values.every(([k,n])=>units(after.conditions[k])<=units(n)),unconfirmed);
 return after;
}
const calls={
 maccasEnter:['enterMaccas',3],maccasResult:['settleMaccas',3],
 cashEnter:['enterCashDays',3],cashResult:['settleCashDays',4],strip:['settleOfflineRep',2]
};
async function replay(account,state,info){
 const {kind,args}=state.queue[0];
 check(Array.isArray(args),'Invalid saved race.');
 if(kind==='wear'&&args.length===1)return wear(account,state,info,args[0]);
 check(Object.hasOwn(calls,kind)&&args.length===calls[kind][1],'Unrecognised saved race.');
 const [,key,amount]=args;
 // The store computes fixed-tier costs itself. Never silently substitute
 // a new fee for the one the driver actually accepted.
 if(kind==='cashEnter')check(stakes(key,amount).fee===amount,'Cash Days entry price changed. Races remain saved.');
 if(kind==='maccasEnter')check(Number.isSafeInteger(amount)&&amount>0,'Missing challenge prize.');
 const receipt=await account[calls[kind][0]](...args);
 check(receipt?.profile?.id===info.modelId&&receipt.profile.transmission===info.transmission,unconfirmed);
 const {race,event,rep}=receipt;
 if(kind==='maccasEnter'){
  check(race?.status==='active'&&race.opponentId===key&&race.entry===0&&race.pot===amount,unconfirmed);
 }else if(kind==='cashEnter'){
  check(event?.status==='active'&&event.wins===0&&(event.tier??0)===key&&event.entryFee===amount,unconfirmed);
 }else{
  const report=args.at(-1);
  if(kind==='maccasResult')check(race?.status===(key?'win':'loss')&&(!report||race.opponentId===report.opponent),unconfirmed);
  if(kind==='cashResult')check(event&&(amount?event.wins>key:event.wins===key&&event.status==='eliminated'),unconfirmed);
  if(report)check(rep?.opponent===report.opponent&&rep.outcome===report.outcome,unconfirmed);
 }
 return info;
}
async function drain(ledger,account,uid){
 let state=await ledger.read();
 if(!state)return 0;
 owner(state,uid);
 check(state.snapshotId&&Number.isSafeInteger(state.rev)&&Array.isArray(state.queue),'Invalid offline save.');
 check(!state.syncing||Number.isFinite(state.syncUntil)&&Date.now()>state.syncUntil,'Race sync is already in progress.');
 if(!state.queue.length){
  if(state.syncing)await ledger.update(s=>{current(s,state);return release(s)});
  return 0;
 }
 const syncToken=crypto.randomUUID();
 state=await ledger.update(s=>{
  current(s,state);
  return {...s,rev:s.rev+1,syncing:true,syncToken,syncUntil:Date.now()+leaseMs};
 });
 let count=0;
 try{
  owner(state,uid);
  let info;
  while(state.queue.length){
   current(await ledger.read(),state);
   owner(state,uid);
   check(Date.now()<=state.syncUntil,conflict);
   let jobId=null;
   if(state.queue[0].kind==='mechanic'){
    // Wages don't depend on a race inspection or any fitted component.
    const receipt=await replayWork(account,state.queue[0],async op=>{
     owner(state,uid);
     state=await ledger.update(s=>{
      current(s,state);
      check(Date.now()<=state.syncUntil,conflict);
      return {...s,rev:s.rev+1,syncUntil:Date.now()+leaseMs,queue:[op,...s.queue.slice(1)]};
     });
    });
    jobId=receipt.job.id;
   }else{
    if(!info){
     info=await inspect(account,state);
     current(await ledger.read(),state);
     owner(state,uid);
     check(Date.now()<=state.syncUntil,conflict);
    }
    info=await replay(account,state,info);
   }
   owner(state,uid);
   state=await ledger.update(s=>{
    current(s,state);
    check(Date.now()<=state.syncUntil,conflict);
    const next={...s,queue:s.queue.slice(1)};
    if(jobId)next.lastMechanicId=jobId;
    // Commit the confirmed wallet with the final acknowledgement. A
    // failed device write must leave the original receipt available.
    if(!next.queue.length&&account.getProfile){
     const p=account.getProfile();
     check(p?.id===s.profile.id&&p.transmission===s.profile.transmission&&
      Number.isSafeInteger(p.cash)&&p.cash>=0&&Number.isSafeInteger(p.rep)&&p.rep>=0,unconfirmed);
     next.profile={...s.profile,cash:p.cash,rep:p.rep};
    }
    return next.queue.length?{...next,rev:s.rev+1,syncUntil:Date.now()+leaseMs}:release(next);
   });
   count++;
  }
  return count;
 }catch(error){
  // Preserve the first uncertain operation and every later one. A dead
  // tab or unavailable IndexedDB cannot hold the lease indefinitely.
  try{await ledger.update(s=>{current(s,state);return release(s)})}catch{}
  throw error;
 }
}
let serial=Promise.resolve();
export async function syncRaces(ledger,account,uid){
 const run=()=>drain(ledger,account,uid);
 if(globalThis.navigator?.locks?.request)return navigator.locks.request('mmc-race-sync-v1',run);
 const pending=serial.then(run);
 serial=pending.catch(()=>{});
 return pending;
}
