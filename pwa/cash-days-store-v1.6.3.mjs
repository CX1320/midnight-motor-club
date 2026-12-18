// Virtual MMC cash; each tournament has a unique, immutable paid entry.
// Transactions are idempotent on retries and only the third consecutive
// win receives the entire eight-driver pot. Races are client-local; this
// store validates settlement sequence, not anti-cheat/replay authenticity.
import {cleanProfile} from './profile-v1.3.29.mjs';
import {CASH_DAYS_ENTRY,CASH_DAYS_POT} from '../graphics-overhaul/physics/cash-days-v1.6.3.mjs';
const validate=(ok,message)=>{if(!ok)throw Error(message);};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(id);
export function createCashDaysStore({sdk,db,auth}){
 const ref=(...p)=>sdk.doc(db,...p),check=uid=>validate(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const event=(uid,id)=>ref('cashDays',uid,'events',id),profile=uid=>ref('profiles',uid);
 function getProfile(s){validate(s.exists(),'Profile unavailable');return cleanProfile(s.data());}
 function getEvent(s){validate(s.exists(),'Cash Days entry not found');const e=s.data();validate(e.entryFee===CASH_DAYS_ENTRY&&e.pot===CASH_DAYS_POT&&Number.isInteger(e.wins)&&e.wins>=0&&e.wins<=3&&((e.status==='active'||e.status==='eliminated')&&e.wins<3||e.status==='champion'&&e.wins===3),'Invalid Cash Days event');return e;}
 async function enter(uid,id){
  check(uid);validate(validId(id),'Invalid event ID');
  return sdk.runTransaction(db,async tx=>{
   check(uid);const pr=profile(uid),er=event(uid,id),[ps,es]=await Promise.all([tx.get(pr),tx.get(er)]),p=getProfile(ps);
   if(es.exists()){const prior=getEvent(es);validate(prior.status==='active'&&prior.wins===0,'Tournament already started or completed');return {profile:p,event:prior};}
   validate(p.cash>=CASH_DAYS_ENTRY,'You need $100 to enter Cash Days.');
   const t=sdk.serverTimestamp(),e={entryFee:CASH_DAYS_ENTRY,pot:CASH_DAYS_POT,wins:0,status:'active',createdAt:t,updatedAt:t};
   check(uid);tx.update(pr,{cash:p.cash-CASH_DAYS_ENTRY,cashDaysEvent:id,cashDaysAction:'entry',cashDaysAt:t});tx.set(er,e);
   return {profile:{...p,cash:p.cash-CASH_DAYS_ENTRY},event:e};
  });
 }
 async function result(uid,id,round,won){
  check(uid);validate(validId(id)&&Number.isInteger(round)&&round>=0&&round<3&&typeof won==='boolean','Invalid heat result');
  return sdk.runTransaction(db,async tx=>{
   check(uid);const pr=profile(uid),er=event(uid,id),[ps,es]=await Promise.all([tx.get(pr),tx.get(er)]),p=getProfile(ps),e=getEvent(es);
   // Identical retry after a committed response cannot pay twice.
   if((won&&e.wins>round)||(!won&&e.status==='eliminated'&&e.wins===round))return {profile:p,event:e,payout:e.status==='champion'&&round===2&&won?CASH_DAYS_POT:0};
   validate(e.status==='active'&&e.wins===round,'Heat out of sequence');
   const wins=e.wins+Number(won),status=won?(wins===3?'champion':'active'):'eliminated',payout=status==='champion'?CASH_DAYS_POT:0,t=sdk.serverTimestamp();
   validate(p.cash+payout<=1e12,'Profile cash limit reached');
   check(uid);
   if(payout)tx.update(pr,{cash:p.cash+payout,cashDaysEvent:id,cashDaysAction:'champion',cashDaysAt:t});
   tx.update(er,{wins,status,updatedAt:t});
   return {profile:{...p,cash:p.cash+payout},event:{...e,wins,status,updatedAt:t},payout};
  });
 }
 return {enter,result};
}
