import {modelIds} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {quote} from '../graphics-overhaul/physics/offline-rep-v1.16.24.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';

// Run after reading the player and any entry, before any transaction writes.
// One immutable receipt per strip pass, challenge or tournament heat.
export async function prepareRep({sdk,db,tx,uid,venue,id,round=0,report,raw,replay=false}){
 const empty={patch:{},rep:null};
 if(!report)return empty;
 const key=venue+'-'+id+(venue==='cash-days'?'-'+round:'');
 const ref=sdk.doc(db,'offlineRep',uid,'runs',key);
 const prior=await tx.get(ref);
 if(prior.exists()){
  const rep=prior.data();
  if(report.opponent!==rep.opponent||report.outcome!==rep.outcome)throw Error('Race already scored');
  return {patch:{},rep};
 }
 if(replay)return empty;
 const rep=quote(raw,report);
 if(Math.max(rep.after,rep.rivalAfter)>1e12)throw Error('REP limit exceeded');
 const at=sdk.serverTimestamp();
 tx.set(ref,{...rep,venue,event:id,round,at});
 return {rep,patch:{rep:rep.after,repRun:key,repAt:at,repRivals:{...raw.repRivals,[rep.opponent]:rep.rivalAfter}}};
}

export async function settleStrip({sdk,db,auth,uid,id,report}){
 if(!uid||!/^[-a-zA-Z0-9_]{16,80}$/.test(id)||!modelIds.includes(report?.opponent))throw Error('Invalid strip result');
 return sdk.runTransaction(db,async tx=>{
  const profile=sdk.doc(db,'profiles',uid),raw=(await tx.get(profile)).data();
  const {rep,patch}=await prepareRep({sdk,db,tx,uid,venue:'strip',id,report,raw});
  if(auth.currentUser?.uid!==uid)throw Error('Player account changed');
  if(patch.repRun)tx.update(profile,patch);
  return {profile:cleanProfile({...raw,...patch}),rep};
 });
}
