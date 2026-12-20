import {eligible} from '../graphics-overhaul/physics/npc-access-v1.16.20.mjs';
import {prepareRep} from './rep-store-v1.16.20.mjs';
import {offer} from '../graphics-overhaul/physics/offline-rep-v1.16.20.mjs';
// Only a win credits the balance. Never charge a player for entering.
import {cleanProfile} from './profile-v1.16.3.mjs';
import {drivers,MACCAS_NPCS} from '../graphics-overhaul/physics/maccas-v1.16.20.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(id);
export function createMaccasStore({sdk,db,auth}){
 const ref=(...p)=>sdk.doc(db,...p),owner=uid=>check(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const race=(uid,id)=>ref('maccasRaces',uid,'races',id),profile=uid=>ref('profiles',uid);
 const getProfile=s=>{check(s.exists(),'Profile unavailable');return cleanProfile(s.data())};
 function getRace(s){
  check(s.exists(),'Race entry not found');
  const r=s.data(),driver=MACCAS_NPCS.find(n=>n.id===r.opponentId);
  check(driver&&(driver.legacy?r.entry===10&&r.pot===20:r.entry===0&&Number.isInteger(r.pot)&&r.pot>=100&&r.pot<=1000)&&
    ['active','win','loss'].includes(r.status),'Invalid race entry');
  return r;
 }
 async function enter(uid,id,opponentId,price){
  owner(uid);
  const n=drivers.find(d=>d.id===opponentId);
  check(validId(id)&&n,'Invalid challenge');
  return sdk.runTransaction(db,async tx=>{
   const rr=race(uid,id),[ps,rs]=await Promise.all([tx.get(profile(uid)),tx.get(rr)]),p=getProfile(ps);
   owner(uid);
   if(rs.exists()){
    const r=getRace(rs);check(r.status==='active'&&r.opponentId===opponentId,'Challenge already settled or changed');
    return {profile:p,race:r};
   }
   check(eligible(n,Math.floor(n.prize/2),{...ps.data().repRivals,scRivals:ps.data().scRivals}),'Opponent changed. Reopen the meet.');
   const prize=offer(n,ps.data().repRivals);
   check(price===undefined||price===prize,'Prize changed. Reopen Macca’s for the latest lineup.');
   check(p.cash+prize<=1e12,'Winnings would exceed the garage cash limit.');
   const t=sdk.serverTimestamp(),r={entry:0,pot:prize,opponentId,status:'active',createdAt:t,updatedAt:t};
   tx.set(rr,r);return {profile:p,race:r};
  });
 }
 async function result(uid,id,won,report=null){
  owner(uid);check(validId(id)&&typeof won==='boolean','Invalid result');
  return sdk.runTransaction(db,async tx=>{
   const pr=profile(uid),rr=race(uid,id),[ps,rs]=await Promise.all([tx.get(pr),tx.get(rr)]),p=getProfile(ps),r=getRace(rs),status=won?'win':'loss',payout=won?r.pot:0;
   owner(uid);
   const replay=r.status===status;
   check(replay||r.status==='active','Challenge already settled');
   if(report)check(report.opponent===r.opponentId&&won===(report.outcome==='win'),'Result does not match challenge');
   const {patch,rep}=await prepareRep({sdk,db,tx,uid,venue:'maccas',id,report,raw:ps.data(),replay});
   owner(uid);
   if(replay)return {profile:p,race:r,payout,rep};
   check(p.cash+payout<=1e12,'Profile cash limit reached');
   const t=sdk.serverTimestamp();
   if(won||rep)tx.update(pr,{...patch,...(won?{cash:p.cash+payout,maccasRace:id,maccasAction:'win',maccasAt:t}:{})});
   tx.update(rr,{status,updatedAt:t});
   return {rep,profile:{...p,rep:patch.rep??p.rep,cash:p.cash+payout},race:{...r,status,updatedAt:t},payout};
  });
 }
 return {enter,result};
}
