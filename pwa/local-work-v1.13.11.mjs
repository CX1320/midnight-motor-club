// Job completion, provisional wages and the replay record share a single
// signed ledger commit with race winnings. Server time governs actual pay.
import {JOBS,MIN_JOB_MS,validJobId,replayJob} from './mechanic-jobs-v1.10.0.mjs';

const validCash=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
const validOrder=(id,kind)=>validJobId(id)&&typeof kind==='string'&&Object.hasOwn(JOBS,kind);
const check=(ok,message)=>{if(!ok)throw Error(message)};
const validTime=n=>Number.isFinite(n)&&n>0;
const matching=(job,id,kind)=>job?.id===id&&job.kind===kind;
function completed(id,kind,start,end,actions){
 check(validOrder(id,kind)&&validTime(start)&&validTime(end),'Invalid work order.');
 check(end-start>=MIN_JOB_MS,'Finish the minimum work period before clocking out.');
 check(Array.isArray(actions)&&actions.length<=300&&actions.every(a=>typeof a==='string'&&a.length<=32)&&
  replayJob(id,kind,actions).done,'Complete the job before collecting payment.');
}
function progress(uid,id){
 try{
  const saved=JSON.parse(globalThis.sessionStorage.getItem('mmc-mechanic-order:'+uid));
  if(saved?.id===id)return saved.actions;
 }catch{}
}
export function createLocalWork({ledger,uid,plate,clock=()=>Date.now()}){
 let pending=Promise.resolve();
 function serial(action){
  const next=pending.then(action);
  pending=next.catch(()=>{});
  return next;
 }
 function verify(s){
  check(uid&&s?.uid===uid&&!s.locked&&(!globalThis.window||!('MMC_ACCOUNT_UID' in window)||window.MMC_ACCOUNT_UID===uid),
   'Sign in again to open this work order.');
  check(plate&&s.plate===plate&&s.snapshotId&&s.player?.plate===plate&&s.profile?.id===s.player.modelId&&
   s.profile.transmission===s.player.transmission,'Your car changed. Reopen the workshop.');
  check(validCash(s.profile.cash)&&Number.isSafeInteger(s.rev)&&Array.isArray(s.queue),'Invalid device balance.');
  const job=s.mechanic;
  if(job)check(validOrder(job.id,job.kind)&&validTime(job.startedAt)&&['active','paid','cancelled'].includes(job.status),'Invalid saved work order.');
 }
 function result(s){
  verify(s);
  return structuredClone({job:s.mechanic??null,profile:s.profile});
 }
 function change(apply){
  return serial(async()=>result(await ledger.update(s=>{
   verify(s);
   check(!s.syncing||validTime(s.syncUntil)&&Date.now()>s.syncUntil,'Saving progress. Try again shortly.');
   const next=apply(s);
   if(next===s)return s;
   const {syncToken,syncUntil,...rest}=next;
   return {...rest,syncing:false,rev:s.rev+1};
  })));
 }
 const load=()=>serial(async()=>result(await ledger.read()));
 function start(id,kind){
  return change(s=>{
   check(validOrder(id,kind),'Invalid work order.');
   if(matching(s.mechanic,id,kind))return s;
   check(s.mechanic?.status!=='active','Finish or abandon your current job first.');
   check(s.mechanic?.id!==id&&s.lastMechanicId!==id&&!s.receipts?.['mechanic-'+id]&&
    !s.queue.some(op=>op.kind==='mechanic'&&op.args[0]===id),'Work order already used.');
   const startedAt=clock();
   check(validTime(startedAt),'Workshop timestamp unavailable.');
   return {...s,mechanic:{id,kind,status:'active',startedAt,pay:JOBS[kind].pay}};
  });
 }
 function finish(id,claim,actions){
  const steps=actions===undefined?progress(uid,id):Array.isArray(actions)?actions.slice():null;
  return change(s=>{
   const job=s.mechanic;
   check(validJobId(id)&&typeof claim==='boolean'&&id===job?.id,'Work order changed. Reopen the workshop.');
   const status=claim?'paid':'cancelled';
   if(job.status===status)return s;
   check(job.status==='active','Work order already closed.');
   const {kind,startedAt}=job,pay=JOBS[kind].pay,mechanic={id,kind,startedAt,status,pay};
   const key='mechanic-'+id;
   check(!s.receipts?.[key]&&s.lastMechanicId!==id,'Work order already closed.');
   const receipts={...s.receipts,[key]:{job:mechanic}};
   if(!claim)return {...s,mechanic,receipts};
   const finishedAt=clock();
   completed(id,kind,startedAt,finishedAt,steps);
   const cash=s.profile.cash+pay;
   check(validCash(cash),'Profile cash limit reached.');
   const op={kind:'mechanic',args:[id,kind,startedAt,finishedAt,steps]};
   return {...s,mechanic,receipts,profile:{...s.profile,cash},queue:[...s.queue,op]};
  });
 }
 return {load,start,finish};
}

function conflict(){
 throw Object.assign(Error('The online work order changed. Your payment stays saved on this device.'),{code:'work/conflict'});
}
function waitForServer(ms){
 const retryMs=Math.ceil(Math.min(MIN_JOB_MS,ms))+250;
 throw Object.assign(Error('Job saved on device. Waiting for workshop payment.'),{code:'work/pending',retryMs});
}
// The cloud keeps only the latest order. Save the ID observed before
// creating a job, so a retry cannot recreate a replaced paid job.
export async function replayWork(account,op,checkpoint){
 check(op?.kind==='mechanic'&&Array.isArray(op.args)&&op.args.length===5,'Invalid saved work order.');
 const [id,kind,startedAt,finishedAt,actions]=op.args;
 completed(id,kind,startedAt,finishedAt,actions);
 const known=Object.hasOwn(op,'previous');
 check(!known||op.previous===null||validJobId(op.previous),'Invalid saved workshop receipt.');
 let receipt=await account.loadMechanic();
 const prior=receipt.job;
 if(prior&&(!validOrder(prior.id,prior.kind)||!validTime(prior.startedAt)||
  !['active','paid','cancelled'].includes(prior.status)))conflict();
 const needsStart=prior?.id!==id;
 if(needsStart){
  if(prior?.status==='active'||known&&op.previous!==(prior?.id??null))conflict();
  if(!known&&!checkpoint&&prior&&prior.startedAt>=finishedAt)conflict();
 }
 if(!known&&checkpoint)await checkpoint({...op,previous:prior?.id??null});
 if(needsStart)receipt=await account.startMechanic(id,kind);
 const job=receipt.job;
 if(!matching(job,id,kind)||!validTime(job.startedAt))conflict();
 if(job.status==='active'){
  // The existing Firestore transaction independently checks request.time.
  if(needsStart)waitForServer(MIN_JOB_MS);
  const remaining=MIN_JOB_MS-(Date.now()-job.startedAt);
  if(remaining>0)waitForServer(remaining);
  receipt=await account.finishMechanic(id,true);
 }
 if(!matching(receipt.job,id,kind)||receipt.job.status!=='paid'||receipt.job.pay!==JOBS[kind].pay||
  !validCash(receipt.profile?.cash))conflict();
 return receipt;
}
