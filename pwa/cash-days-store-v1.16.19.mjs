import {prepareRep} from './rep-store-v1.16.19.mjs';
// Virtual MMC cash; each tournament has a unique, immutable paid entry.
// Transactions are idempotent on retries and only the third consecutive
// win receives the entire eight-driver pot. Races are client-local; this
// store validates settlement sequence, not anti-cheat/replay authenticity.
import {cleanProfile} from './profile-v1.16.3.mjs';
import {CASH_DAYS_NPCS,tierAt,available,stakes} from '../graphics-overhaul/physics/cash-days-v1.16.19.mjs';
const validate=(ok,message)=>{if(!ok)throw Error(message);};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(id);
export function createCashDaysStore({sdk,db,auth}){
 const ref=(...p)=>sdk.doc(db,...p),check=uid=>validate(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const event=(uid,id)=>ref('cashDays',uid,'events',id),profile=uid=>ref('profiles',uid);
 function getProfile(s){validate(s.exists(),'Profile unavailable');return cleanProfile(s.data());}
 function getEvent(s){
  validate(s.exists(),'Cash Days entry not found');
  const e=s.data(),tier=tierAt(e.tier??0);
  // Only pre-update entries had variable Street Kings stakes. Honour
  // their existing receipts without offering old prices on new bookings.
  const legacy=e.pricing==null&&(tier.index===3||e.entryFee===[100,250,500][tier.index]);
  const priced=e.pricing===2&&tier.fee===e.entryFee&&tier.pot===e.pot;
  validate((legacy||priced)&&Number.isSafeInteger(e.entryFee)&&e.entryFee>=1&&Number.isSafeInteger(e.pot)&&
   e.pot===8*e.entryFee&&Number.isInteger(e.wins)&&e.wins>=0&&e.wins<=3&&
   ((e.status==='active'||e.status==='eliminated')&&e.wins<3||e.status==='champion'&&e.wins===3),'Invalid Cash Days event');
  return e;
 }
 async function enter(uid,id,tier=0,amount){
  tierAt(tier);
  check(uid);validate(validId(id),'Invalid event ID');
  return sdk.runTransaction(db,async tx=>{
   check(uid);const pr=profile(uid),er=event(uid,id),[ps,es]=await Promise.all([tx.get(pr),tx.get(er)]),p=getProfile(ps);
   if(es.exists()){const prior=getEvent(es);validate((prior.tier??0)===tier&&(amount===undefined||prior.entryFee===amount)&&prior.status==='active'&&prior.wins===0,'Tournament already started or completed');return {profile:p,event:prior};}
   validate(available(tierAt(tier),{...ps.data().repRivals,scRivals:ps.data().scRivals}),'No races available');
   const {fee,pot}=stakes(tier,amount,p.cash);
   validate(p.cash>=fee,'You need $'+fee+' to enter Cash Days.');
   const t=sdk.serverTimestamp(),e={pricing:2,tier,entryFee:fee,pot,wins:0,status:'active',createdAt:t,updatedAt:t};
   check(uid);tx.update(pr,{cash:p.cash-fee,cashDaysEvent:id,cashDaysAction:'entry',cashDaysAt:t});tx.set(er,e);
   return {profile:{...p,cash:p.cash-fee},event:e};
  });
 }
 async function result(uid,id,round,won,report=null){
  check(uid);validate(validId(id)&&Number.isInteger(round)&&round>=0&&round<3&&typeof won==='boolean','Invalid heat result');
  return sdk.runTransaction(db,async tx=>{
   check(uid);const pr=profile(uid),er=event(uid,id),[ps,es]=await Promise.all([tx.get(pr),tx.get(er)]),p=getProfile(ps),e=getEvent(es);
   // Identical retry after a committed response cannot pay twice.
   const replay=(won&&e.wins>round)||(!won&&e.status==='eliminated'&&e.wins===round);
   if(report)validate(CASH_DAYS_NPCS.some(n=>n.id===report.opponent)&&won===(report.outcome==='win'),'Invalid opponent or heat result');
   validate(replay||e.status==='active'&&e.wins===round,'Heat out of sequence');
   const {patch,rep}=await prepareRep({sdk,db,tx,uid,venue:'cash-days',id,round,report,raw:ps.data(),replay});
   if(replay)return {rep,profile:p,event:e,payout:e.status==='champion'&&round===2&&won?e.pot:0};
   const wins=e.wins+Number(won),status=won?(wins===3?'champion':'active'):'eliminated',payout=status==='champion'?e.pot:0,t=sdk.serverTimestamp();
   validate(p.cash+payout<=1e12,'Profile cash limit reached');
   check(uid);
   if(payout||rep)tx.update(pr,{...patch,...(payout?{cash:p.cash+payout,cashDaysEvent:id,cashDaysAction:'champion',cashDaysAt:t}:{})});
   tx.update(er,{wins,status,updatedAt:t});
   return {rep,profile:{...p,rep:patch.rep??p.rep,cash:p.cash+payout},event:{...e,wins,status,updatedAt:t},payout};
  });
 }
 return {enter,result};
}
