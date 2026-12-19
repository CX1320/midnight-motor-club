// Local projection of the same entry, result and wear rules used online.
// Only replayable race inputs enter the queue. Payouts and REP are recomputed
// from the confirmed profile when the device reconnects.
import {offer,quote} from '../graphics-overhaul/physics/offline-rep-v1.13.4.mjs';
import {drivers} from '../graphics-overhaul/physics/maccas-v1.13.4.mjs';
import {available,stakes,tierAt} from '../graphics-overhaul/physics/cash-days-v1.13.1.mjs';
import {CATALOG_BY_ID} from '../graphics-overhaul/physics/workshop-catalog-v1.13.10.mjs';

const MAX=1e12,FULL=1e8;
const check=(ok,message)=>{if(!ok)throw Error(message)};
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(id);
function units(v){
 check(Number.isFinite(v)&&v>=0&&v<=1,'Invalid component condition.');
 return Math.round(v*FULL);
}
function ready({player}){
 const failed=Object.entries(player.conditions).find(([,v])=>!units(v));
 if(failed)throw Error(failed[0]+' has failed. Replace it before racing.');
 check(player.upgrades.every(p=>p.condition>0),'A fitted part has failed. Replace it before racing.');
}
function raceReport(input,won){
 // Abandoned or cancelled challenges can be closed without scoring REP.
 if(input===null&&won===false)return null;
 check(object(input)&&typeof input.opponent==='string'&&['win','loss','tie','both'].includes(input.outcome)&&
  (won===undefined||won===(input.outcome==='win')),'Result does not match the race.');
 const events=list=>{
  check(Array.isArray(list),'Missing race events.');
  return list.map(e=>{
   check(object(e)&&typeof e.id==='string'&&e.id.length>0&&['perfect','great','normal','miss','dq','crash'].includes(e.kind),'Invalid race event.');
   return {id:e.id,kind:e.kind,...(typeof e.reason==='string'?{reason:e.reason}:{})};
  });
 };
 return {opponent:input.opponent,outcome:input.outcome,events:events(input.events),rivalEvents:events(input.rivalEvents)};
}
function score(profile,report){
 if(!report)return null;
 const rep=quote(profile,report);
 check(amount(rep.after)&&amount(rep.rivalAfter),'REP limit exceeded.');
 profile.rep=rep.after;
 profile.repRivals={...profile.repRivals,[rep.opponent]:rep.rivalAfter};
 return rep;
}
function applyWear(state,report){
 check(object(report),'Invalid wear report.');
 const {player,bindings,queue}=state,changed={},conditions=player.conditions;
 for(const [slot,value] of Object.entries(report)){
  if(!Object.hasOwn(bindings,slot)||!Object.hasOwn(conditions,slot))continue;
  const n=units(value),binding=bindings[slot];
  if(n>=units(conditions[slot]))continue;
  // A legacy front + rear brake kit has one physical stock record.
  if(object(binding)){
   check(binding.id&&binding.slot,'Missing fitted hardware.');
   const item=player.upgrades.find(p=>p.id?p.id===binding.id:
    (p.fittedSlot??p.slot??CATALOG_BY_ID.get(p.catalogId)?.slot)===binding.slot);
   check(item,'Fitted hardware changed. Refresh the offline car.');
   item.condition=Math.min(item.condition,Math.ceil(n/1e6));
   if(item.health!=null)item.health=Math.min(item.health,n);
   for(const [other,b] of Object.entries(bindings)){
    if(object(b)&&b.id===binding.id&&n<units(conditions[other]))changed[other]=conditions[other]=n/FULL;
   }
  }else changed[slot]=conditions[slot]=n/FULL;
 }
 if(!Object.keys(changed).length)return false;
 if('tyres' in changed)player.tyreCondition=Math.floor(conditions.tyres*100+1e-10);
 const last=queue.at(-1);
 if(last?.kind==='wear'){
  const prior=last.args[0];
  for(const [slot,value] of Object.entries(changed))prior[slot]=Math.min(prior[slot]??1,value);
 }else queue.push({kind:'wear',args:[changed]});
 return true;
}

export function createLocalRacing(ledger,initialState){
 const {uid,plate,snapshotId,epoch}=initialState;
 const {id:model,transmission}=initialState.profile;
 check(uid&&snapshotId&&/^[A-Z]{3}-[0-9]{3}$/.test(plate)&&['01','02','03'].includes(model)&&
  ['automatic','manual'].includes(transmission),'Invalid offline car.');
 let state=structuredClone(initialState);
 // The track holds this object across rematches. The durable version is
 // always read from the ledger, never reconstructed from the UI object.
 const player=state.player;
 function verify(s){
  check(s&&s.uid===uid&&s.plate===plate&&s.snapshotId===snapshotId&&s.epoch===epoch&&
   s.profile?.id===model&&s.profile.transmission===transmission&&s.player?.plate===plate&&
   s.player.modelId===model&&s.player.transmission===transmission&&
   (!s.player.service?.plate||s.player.service.plate===plate),'Offline car changed. Reopen offline racing.');
  check(!s.locked,'Offline save locked. Sign back in before racing.');
  check(!s.syncing||(Number.isFinite(s.syncUntil)&&Date.now()>s.syncUntil),'Offline save is syncing. Try again shortly.');
  check(amount(s.profile.cash)&&amount(s.profile.rep)&&Array.isArray(s.queue)&&Number.isSafeInteger(s.rev)&&s.rev>=0&&
   object(s.player.service)&&object(s.bindings)&&object(s.player.conditions)&&Object.keys(s.player.conditions).length&&
   Array.isArray(s.player.upgrades),'Invalid offline save.');
 }
 verify(state);
 function refresh(saved){
  verify(saved);
  const next=structuredClone(saved);
  for(const key of ['conditions','upgrades','tyreCondition','service'])if(Object.hasOwn(next.player,key))player[key]=next.player[key];
  state={...next,player};
 }
 // Serialize checkpoint writes and result retries in this tab. Cross-tab
 // conflicts and failed commits leave the displayed wallet untouched.
 let pending=Promise.resolve();
 function enqueue(task){
  const job=pending.then(task);
  pending=job.catch(()=>{});
  return job;
 }
 function transact(apply){
  return enqueue(async()=>{
   let response;
   const saved=await ledger.update(old=>{
    verify(old);
    const draft=structuredClone(old);
    if(old.syncing){draft.syncing=false;delete draft.syncUntil;delete draft.syncToken}
    draft.receipts??={};
    const {changed,receipt}=apply(draft);
    response=receipt;
    if(!changed&&!old.syncing)return old;
    draft.rev=old.rev+1;
    return draft;
   });
   refresh(saved);
   return response===undefined?undefined:{...structuredClone(response),profile:structuredClone(state.profile)};
  });
 }
 function readService(){
  return enqueue(async()=>{
   refresh(await ledger.read());ready(state);
   return structuredClone(player.service);
  });
 }
 async function saveCondition(report){
  const snapshot=structuredClone(report);
  return transact(s=>({changed:applyWear(s,snapshot)}));
 }
 function enter(venue,id,choice,price){
  return transact(s=>{
   check(validId(id),'Invalid race ID.');
   ready(s);
   const key=venue+'-'+id,prior=s.receipts[key],p=s.profile;
   if(venue==='maccas'){
    const opponent=drivers.find(n=>n.id===choice);
    check(opponent,'Invalid challenge.');
    if(prior){
     const {race}=prior;
     check(race.status==='active'&&race.opponentId===choice&&(price===undefined||price===race.pot),'Challenge already settled or changed.');
     return {changed:false,receipt:{race}};
    }
    const prize=offer(opponent,p.repRivals);
    check(price===undefined||price===prize,'Prize changed. Reopen Macca’s for the latest lineup.');
    check(amount(p.cash+prize),'Winnings would exceed the garage cash limit.');
    const race={entry:0,pot:prize,opponentId:choice,status:'active'};
    s.receipts[key]={race};
    s.queue.push({kind:'maccasEnter',args:[id,choice,prize]});
    return {changed:true,receipt:{race}};
   }
   const {fee,pot}=stakes(choice,price);
   check(price===undefined||price===fee,'Entry fee changed.');
   if(prior){
    const {event}=prior;
    check(event.status==='active'&&event.wins===0&&event.tier===choice&&event.entryFee===fee,'Tournament already started or changed.');
    return {changed:false,receipt:{event}};
   }
   check(available(tierAt(choice)),'No races available.');
   stakes(choice,fee,p.cash);
   const event={tier:choice,entryFee:fee,pot,wins:0,status:'active'};
   p.cash-=fee;
   s.receipts[key]={event,heats:[]};
   s.queue.push({kind:'cashEnter',args:[id,choice,fee]});
   return {changed:true,receipt:{event}};
  });
 }
 async function settle(venue,id,round,won,input){
  const strip=venue==='strip',cash=venue==='cash-days';
  check(validId(id)&&(strip||typeof won==='boolean')&&Number.isInteger(round)&&round>=0&&round<3,'Invalid race result.');
  const report=raceReport(input,won);
  return transact(s=>{
   const key=venue+'-'+id,prior=s.receipts[key],p=s.profile;
   const previous=cash?prior?.heats[round]:prior?.result;
   if(previous){
    check(JSON.stringify(previous.report)===JSON.stringify(report)&&previous.won===(won??null),'Race already scored.');
    return {changed:false,receipt:previous.receipt};
   }
   let receipt={},payout=0;
   if(strip){
    check(['01','02','03'].includes(report.opponent),'Invalid strip opponent.');
    s.receipts[key]={};
    s.queue.push({kind:'strip',args:[id,report]});
   }else if(cash){
    const event=prior?.event;
    check(event?.status==='active'&&event.wins===round,'Heat out of sequence.');
    check(!report||/^cd-[1-7]$/.test(report.opponent),'Invalid Cash Days opponent.');
    if(won)event.wins++;
    event.status=!won?'eliminated':event.wins===3?'champion':'active';
    payout=event.status==='champion'?event.pot:0;
    receipt={event:{...event},payout};
    s.queue.push({kind:'cashResult',args:[id,round,won,report]});
   }else{
    const race=prior?.race;
    check(race?.status==='active'&&(!report||report.opponent===race.opponentId),'Result does not match challenge.');
    race.status=won?'win':'loss';
    payout=won?race.pot:0;
    receipt={race:{...race},payout};
    s.queue.push({kind:'maccasResult',args:[id,won,report]});
   }
   check(amount(p.cash+payout),'Profile cash limit reached.');
   p.cash+=payout;
   receipt.rep=score(p,report);
   const saved={won:won??null,report,receipt};
   if(cash)prior.heats.push(saved);else s.receipts[key].result=saved;
   return {changed:true,receipt};
  });
 }
 const wallet={makeId:()=>crypto.randomUUID(),balance:()=>state.profile.cash};
 const maccasWallet={...wallet,enter:(id,opponent,prize)=>enter('maccas',id,opponent,prize),
  result:(id,won,report=null)=>settle('maccas',id,0,won,report)};
 const cashDaysWallet={...wallet,enter:(id,tier=0,fee)=>enter('cash-days',id,tier,fee),
  result:(id,round,won,report=null)=>settle('cash-days',id,round,won,report)};
 return {maccasWallet,cashDaysWallet,saveRep:(id,report)=>settle('strip',id,0,undefined,report),
  saveCondition,readService,current:()=>state};
}

// One live session across the installed PWA and normal tabs. Browser teardown
// releases the lock automatically. The ledger also checks save revisions.
export async function claimRaceSession(){
 if(!globalThis.navigator?.locks?.request)return ()=>{};
 return new Promise((resolve,reject)=>{
  const holding=navigator.locks.request('mmc-racing-device',{ifAvailable:true},lock=>{
   if(!lock){
    reject(Object.assign(Error('Finish racing in the other MMC window first.'),{code:'race/busy'}));
    return;
   }
   return new Promise(release=>resolve(()=>{release();return holding}));
  }).catch(reject);
 });
}
