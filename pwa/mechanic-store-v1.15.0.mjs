// Single current work order per account. Atomic profile credit, idempotent
// retry, fixed payout and elapsed time; client puzzles are not anti-cheat proof.
import {cleanProfile} from './profile-v1.15.0.mjs';
import {JOBS,validJobId,MIN_JOB_MS} from './mechanic-jobs-v1.10.0.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
export function createMechanicStore({sdk,db,auth}){
 const ref=(...parts)=>sdk.doc(db,...parts);
 const owner=uid=>check(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const profile=s=>{check(s.exists(),'Player profile unavailable');return cleanProfile(s.data());};
 const job=s=>{
  if(!s.exists())return null;const d=s.data();
  check(validJobId(d.id)&&Object.hasOwn(JOBS,d.kind)&&['active','paid','cancelled'].includes(d.status),'Invalid work order');
  const startedAt=d.startedAt?.toMillis?.()??0;
  check(Number.isFinite(startedAt)&&startedAt>0,'Workshop timestamp unavailable');
  return {id:d.id,kind:d.kind,status:d.status,startedAt,pay:JOBS[d.kind].pay};
 };
 async function load(uid){
  owner(uid);const [p,w]=await Promise.all([sdk.getDocFromServer(ref('profiles',uid)),sdk.getDocFromServer(ref('mechanicWork',uid))]);owner(uid);
  return {profile:profile(p),job:job(w)};
 }
 async function start(uid,id,kind){
  owner(uid);check(validJobId(id)&&Object.hasOwn(JOBS,kind),'Invalid work order');
  await sdk.runTransaction(db,async tx=>{
   owner(uid);const wr=ref('mechanicWork',uid),ps=await tx.get(ref('profiles',uid)),ws=await tx.get(wr);profile(ps);
   const old=job(ws);if(old?.status==='active'||old?.id===id)return;
   const t=sdk.serverTimestamp();owner(uid);tx.set(wr,{id,kind,status:'active',startedAt:t,updatedAt:t});
  });return load(uid);
 }
 async function finish(uid,id,claim){
  owner(uid);check(validJobId(id)&&typeof claim==='boolean','Invalid work order');
  await sdk.runTransaction(db,async tx=>{
   owner(uid);const pr=ref('profiles',uid),wr=ref('mechanicWork',uid);
   const [ps,ws]=await Promise.all([tx.get(pr),tx.get(wr)]),p=profile(ps),w=job(ws);
   check(w&&w.id===id,'Work order changed on another device');
   const status=claim?'paid':'cancelled';if(w.status===status)return;
   check(w.status==='active','Work order already closed');
   const t=sdk.serverTimestamp();
   if(claim){
    // Firestore rules use request.time and enforce this independently.
    check(Date.now()-w.startedAt>=MIN_JOB_MS,'Finish the minimum work period before clocking out.');
    check(p.cash+w.pay<=1e12,'Profile cash limit reached');
    owner(uid);tx.update(pr,{cash:p.cash+w.pay,mechanicJob:id,mechanicAt:t});
   }
   owner(uid);tx.update(wr,{status,updatedAt:t});
  });return load(uid);
 }
 return {load,start,finish};
}
