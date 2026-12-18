// In-game cash only; owner-specific, immutable race receipts. The race
// simulation is local and the ledger enforces amounts/sequence, not anti-cheat.
import {cleanProfile} from './profile-v1.3.29.mjs';
import {MACCAS_ENTRY,MACCAS_POT,MACCAS_NPCS} from '../graphics-overhaul/physics/maccas.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(id);
export function createMaccasStore({sdk,db,auth}){
 const ref=(...p)=>sdk.doc(db,...p),owner=uid=>check(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const race=(uid,id)=>ref('maccasRaces',uid,'races',id),profile=uid=>ref('profiles',uid);
 const getProfile=s=>{check(s.exists(),'Profile unavailable');return cleanProfile(s.data());};
 const getRace=s=>{check(s.exists(),'Race entry not found');const r=s.data();check(r.entry===MACCAS_ENTRY&&r.pot===MACCAS_POT&&MACCAS_NPCS.some(n=>n.id===r.opponentId)&&['active','win','loss'].includes(r.status),'Invalid race entry');return r;};
 async function enter(uid,id,opponentId){
  owner(uid);check(validId(id)&&MACCAS_NPCS.some(n=>n.id===opponentId),'Invalid challenge');
  return sdk.runTransaction(db,async tx=>{
   owner(uid);const pr=profile(uid),rr=race(uid,id),[ps,rs]=await Promise.all([tx.get(pr),tx.get(rr)]),p=getProfile(ps);
   if(rs.exists()){const r=getRace(rs);check(r.status==='active'&&r.opponentId===opponentId,'Challenge already settled or changed');return {profile:p,race:r};}
   check(p.cash>=MACCAS_ENTRY,'You need $10 to challenge a driver.');
   const t=sdk.serverTimestamp(),r={entry:MACCAS_ENTRY,pot:MACCAS_POT,opponentId,status:'active',createdAt:t,updatedAt:t};
   owner(uid);tx.update(pr,{cash:p.cash-MACCAS_ENTRY,maccasRace:id,maccasAction:'entry',maccasAt:t});tx.set(rr,r);
   return {profile:{...p,cash:p.cash-MACCAS_ENTRY},race:r};
  });
 }
 async function result(uid,id,won){
  owner(uid);check(validId(id)&&typeof won==='boolean','Invalid result');
  return sdk.runTransaction(db,async tx=>{
   owner(uid);const pr=profile(uid),rr=race(uid,id),[ps,rs]=await Promise.all([tx.get(pr),tx.get(rr)]),p=getProfile(ps),r=getRace(rs),status=won?'win':'loss',payout=won?MACCAS_POT:0;
   if(r.status===status)return {profile:p,race:r,payout};
   check(r.status==='active','Challenge already settled');check(p.cash+payout<=1e12,'Profile cash limit reached');
   const t=sdk.serverTimestamp();owner(uid);
   if(won)tx.update(pr,{cash:p.cash+payout,maccasRace:id,maccasAction:'win',maccasAt:t});
   tx.update(rr,{status,updatedAt:t});
   return {profile:{...p,cash:p.cash+payout},race:{...r,status,updatedAt:t},payout};
  });
 }
 return {enter,result};
}
