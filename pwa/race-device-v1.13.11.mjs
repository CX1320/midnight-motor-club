// A device copy may supply a race car, never the online balance or parts.
import {openDeviceLedger} from './device-ledger-v1.13.11.mjs';
import {createLocalRacing,claimRaceSession} from './local-racing-v1.13.10.mjs';
import {syncRaces} from './race-sync-v1.13.11.mjs';
import {fittedSafety} from '../graphics-overhaul/physics/raceworks-v1.13.10.mjs';

// Leave a stalled transaction at the front of the queue. Its original
// receipt ID makes the next attempt safe even if a late write succeeds.
function bounded(promise,ms=8000){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Object.assign(Error('Connection timed out'),{code:'deadline-exceeded'})),ms);
 })]).finally(()=>clearTimeout(timer));
}
function forSync(account){
 const methods=['loadMechanic','startMechanic','finishMechanic','inspectWear','saveWear','settleOfflineRep',
  'enterMaccas','settleMaccas','enterCashDays','settleCashDays'];
 let confirmed;
 const api=Object.fromEntries(methods.map(name=>[name,async(...args)=>{
  const result=await bounded(account[name](...args));
  if(result?.profile)confirmed=result.profile;
  return result;
 }]));
 // An older inspection may finish in the background after a payout.
 api.getProfile=()=>confirmed??account.getProfile();
 return api;
}
let database;
const ledger=()=>database??=openDeviceLedger().catch(e=>{database=null;throw e});
const pending=s=>!!s?.queue?.length;
const leased=s=>s?.syncing&&Date.now()<=s.syncUntil;
const sameOwner=(s,uid)=>s?.uid===uid&&uid;
const available=s=>s&&!s.locked&&!leased(s);
const offline=e=>['unavailable','deadline-exceeded','resource-exhausted','firestore/resource-exhausted'].includes(e?.code)||
 /quota exceeded|connection timed out|client is offline|failed to fetch/i.test(e?.message??'')||navigator.onLine===false;
const ensure=(ok,message)=>{if(!ok)throw Error(message)};
export async function lockDevice(uid){
 const db=await ledger(),state=await db.read();
 if(!state||state.locked||state.uid!==uid)return;
 await db.update(s=>s?.uid===uid?{...s,locked:true,rev:s.rev+1}:s);
}
export async function offerSavedRaces(uid,error){
 if(!offline(error))return false;
 const state=await (await ledger()).read();
 if(!available(state)||state.workOnly||!sameOwner(state,uid))return false;
 location.replace(new URL('../offline-racing-v1.13.10.html',import.meta.url));
 return true;
}
let pack;
export function downloadRaces(){
 if(!navigator.serviceWorker)return Promise.resolve(false);
 return pack??=new Promise(resolve=>{
  const sw=navigator.serviceWorker,ports=[],sent=new Set();
  let done=false;
  const finish=value=>{
   if(done)return;
   done=true;clearTimeout(timer);sw.removeEventListener('controllerchange',changed);
   for(const port of ports)port.close();
   resolve(value);
  };
  const timer=setTimeout(()=>finish(false),120000);
  function send(worker){
   if(done||!worker||sent.has(worker))return;
   sent.add(worker);
   const ch=new MessageChannel();ports.push(ch.port1);
   ch.port1.onmessage=event=>{
    if(event.data?.versionMismatch)return;
    if(!sw.controller||worker===sw.controller)finish(event.data?.ok===true);
   };
   try{worker.postMessage({type:'MMC_CACHE_RACES',version:'1.13.10'},[ch.port2])}catch{}
  }
  function changed(){send(sw.controller)}
  sw.addEventListener('controllerchange',changed);
  sw.ready.then(reg=>send(reg.active)).catch(()=>finish(false));
 }).then(ok=>{if(!ok)pack=null;return ok});
}
export function createRaceDevice({uid,account,driverName,onStatus=()=>{},onProfile=()=>{},onLocal=()=>{},active=()=>false,open=ledger}){
 let releaseSession=null,retryTimer=null;
 let syncing=null,preparing=null,blockedUntil=0,closed=false,conflict=null;
 const check=()=>ensure(!closed&&(!globalThis.window||window.MMC_ACCOUNT_UID===uid),'Player account changed.');
 const report=message=>{if(!closed)onStatus(message)};
 function displayPending(state){
  if(!closed&&pending(state)&&sameOwner(state,uid)&&!state.locked)onLocal(state.profile);
 }
 function retry(delay){
  clearTimeout(retryTimer);
  if(closed)return;
  blockedUntil=Date.now()+delay;
  retryTimer=setTimeout(()=>{if(!closed){blockedUntil=0;void flush()}},delay+50);
  retryTimer.unref?.();
 }
 async function owned(db){
  check();
  let s=await db.read();check();
  if(s&&s.uid!==uid){
   if(!s.locked)await lockDevice(s.uid);
   ensure(!pending(s),'An earlier driver still has unsynced races on this device.');
   return null;
  }
  if(s?.locked)s=await db.update(a=>{check();ensure(a?.uid===uid,'Account changed.');return {...a,rev:a.rev+1,locked:false}});
  return s;
 }
 async function snapshot(db,source){
  const [info,service]=source??await bounded(Promise.all([account.inspectWear({fittedOnly:true}),account.loadOfflineRaceService()]));
  check();
  const profile=account.getProfile(),{plate,modelId,transmission,engine,work,fitted,conditions,bindings,epoch}=info;
  ensure(profile?.id===modelId&&profile.transmission===transmission&&plate===service.plate&&info.project.plate===plate,
   'The selected car changed. Reopen the garage.');
  const tyreCondition=Math.floor(conditions.tyres*100+1e-10);
  const safety=fittedSafety({...info.safety,plate,tyreCondition},work);
  const player={modelId,plate,transmission,engineId:engine,work,conditions,service,driverName,tyreCondition,
   cage:safety.cage,parachutes:safety.parachutes,admission:{mode:'driver',plate,signature:driverName,inspectedSafety:safety},
   upgrades:fitted.map(({id,catalogId,condition,fittedSlot})=>({id,catalogId,condition,fittedSlot}))};
  const fresh={uid,plate,profile:{...profile,repRivals:info.ratings??{}},player,bindings,epoch,rev:0,snapshotId:crypto.randomUUID(),
   savedAt:Date.now(),queue:[],receipts:{},syncing:false,locked:false};
  return db.update(s=>{
   check();
   ensure(!s||s.uid===uid||s.locked&&!pending(s),'Offline save belongs to a different player.');
   ensure(!leased(s),'Saving races. Try again shortly.');
   if(pending(s)){
    ensure(s.plate===plate,'Sync saved progress before changing cars.');
    if(!s.workOnly)return s;
   }
   if(sameOwner(s,uid)&&s.plate===plate){
    for(const key of ['mechanic','lastMechanicId','importedOrder'])if(s[key]!=null)fresh[key]=s[key];
    if(s.workOnly&&pending(s)){
     fresh.profile={...fresh.profile,cash:s.profile.cash,rep:s.profile.rep};
     fresh.queue=s.queue;fresh.receipts=s.receipts;
    }
   }
   return fresh;
  });
 }
 async function flush(){
  if(active()||closed||!navigator.onLine||Date.now()<blockedUntil)return 0;
  if(syncing)return syncing;
  syncing=(async()=>{
   const db=await open(),prior=await owned(db);
   if(!pending(prior)||active())return 0;
   displayPending(prior);
   if(leased(prior)){retry(Math.max(1000,prior.syncUntil-Date.now()+50));return 0}
   const release=await claimRaceSession();
   try{
    report('Syncing progress…');
    const api=forSync(account);
    const n=await syncRaces(db,api,uid);
    check();
    conflict=null;
    if(n){
     onProfile(api.getProfile());
     report('Progress synced');
    }
    return n;
   }finally{await release()}
  })().catch(e=>{
   if(e.code==='race/busy')return 0;
   if(e.code==='race/build-changed')conflict=e;
   const limit=e.code?.endsWith('resource-exhausted')||/quota exceeded/i.test(e.message);
   retry(e.retryMs??(limit?90000:offline(e)?20000:120000));
   report(limit?'Server limit reached · Progress saved on device':offline(e)?'Saved on device · Sync pending':e.message);
   return 0;
  }).finally(()=>{syncing=null});
  return syncing;
 }
 function prepare(initial=null){
  if(preparing)return preparing;
  preparing=(async()=>{
   const db=await open(),s=await owned(db);
   if(pending(s)){
    displayPending(s);
    report('Saved on device · Sync pending');
    // Paint the signed totals before any slow network work. Keep an active
    // job or race usable while waiting for acknowledged server receipts.
    if(!s.workOnly){void flush();return}
   }
   const source=initial?await bounded(initial):null;
   if(!active()&&!closed){
    const release=await claimRaceSession();
    try{await snapshot(db,source)}finally{await release()}
    if(pending(s))void flush();
   }
  })().catch(e=>{
   if(closed)return;
   report(offline(e)?'Using last saved car':e.message);
   // A failed car inspection must never prevent a wage-only replay.
   void flush();
  }).finally(()=>{preparing=null});
  return preparing;
 }
 async function beforeChange(){
  if(preparing)await preparing;
  if(syncing)await syncing;
  let db;
  try{db=await open()}catch{return}
  const release=await claimRaceSession();
  let saved;
  try{saved=await db.read()}finally{await release()}
  if(!sameOwner(saved,uid)||!pending(saved))return;
  await flush();
  if(conflict)throw conflict;
  ensure(!pending(await db.read()),'Progress saved on device. Sync before changing this car or spending cash.');
 }
 async function saveHandoff(race){
  const db=await open();
  await db.update(s=>{
   check();
   ensure(sameOwner(s,uid)&&available(s)&&s.plate===race.plate&&s.receipts?.[race.venue+'-'+race.eventId],
    'The booked race changed.');
   return {...s,rev:s.rev+1,handoff:race};
  });
 }
 async function begin({resume=null,admission=null}={}){
  if(resume?.paid&&!resume.localCareer)return null;
  if(preparing)await preparing;
  if(syncing)await syncing;
  if(conflict)throw conflict;
  const release=await claimRaceSession();
  try{
   const race=await enter(resume,admission);
   releaseSession=release;
   return race;
  }catch(e){await release();throw e}
 }
 async function enter(resume,admission){
  const db=await open();
  let state=await owned(db);
  if(!resume?.paid&&(!pending(state)||state?.workOnly)&&navigator.onLine&&(Date.now()>=blockedUntil||state?.workOnly)){
   try{state=await snapshot(db)}
   catch(e){if(!state||!offline(e))throw e;blockedUntil=Date.now()+90000;}
  }
  check();
  ensure(available(state)&&!state.workOnly&&sameOwner(state,uid),'Connect once to save your race car.');
  const profile=account.getProfile();
  ensure(state.plate===(await account.ensureStarterVehicle()).plate&&profile.id===state.profile.id&&
   profile.transmission===state.profile.transmission,'Your car changed. Reconnect to sync your races.');
  if(resume?.paid)ensure(resume.plate===state.plate&&state.receipts?.[resume.venue+'-'+resume.eventId]&&
   JSON.stringify(resume)===JSON.stringify(state.handoff),
   'The saved race belongs to another car or device.');
  if(admission)ensure(admission.plate===state.plate,'Track check-in changed.');
  const local=createLocalRacing(db,state),player=local.current().player;
  if(admission){player.admission=admission;player.driverName=admission.mode==='guest'?'Guest':admission.signature}
  const show=action=>async(...args)=>{
   const receipt=await action(...args);
   if(!closed)onLocal(receipt.profile);
   return receipt;
  };
  const wallet=w=>({...w,enter:show(w.enter),result:show(w.result)});
  return {player,profile:state.profile,fromTown:true,ratings:{...state.profile.repRivals},localCareer:true,
   maccasWallet:wallet(local.maccasWallet),cashDaysWallet:wallet(local.cashDaysWallet),saveRep:show(local.saveRep),saveCondition:local.saveCondition,
   readService:async()=>{
    check();
    const service=await local.readService();
    if(admission&&player.tyreCondition<50)throw Error('Tyres over 50% wear. Return to the pits.');
    return service;
   }};
 }
 function leave(){const release=releaseSession;releaseSession=null;return release?.()}
 async function finish(){
  await leave();
  void open().then(db=>db.read()).then(s=>{
   if(sameOwner(s,uid)&&pending(s)){displayPending(s);report('Saved on device · Sync pending');void flush()}
  }).catch(e=>report(e.message));
 }
 function listen(){
  const cache=()=>void downloadRaces().then(ok=>{
   if(!closed&&!ok&&navigator.onLine)report('Offline racing download incomplete. Reopen online to retry.');
  });
  cache();
  const online=()=>{blockedUntil=0;cache();void flush()};
  window.addEventListener('online',online);
  const timer=setInterval(()=>{if(!document.hidden)void flush()},120000);
  return ()=>{closed=true;leave();clearTimeout(retryTimer);clearInterval(timer);window.removeEventListener('online',online)};
 }
 async function retryNow(){
  clearTimeout(retryTimer);blockedUntil=0;
  return flush();
 }
 // UI methods are separate from the remote mutations called during replay.
 // The workshop reads the exact same signed balance that street races use.
 async function workshop(method,...args){
  if(preparing)await preparing;
  if(syncing)await syncing;
  const direct=()=>account[method+'Mechanic'](...args);
  let db;
  try{db=await open()}catch{return direct()}
  const release=await claimRaceSession();
  let settle=false;
  try{
   const {createLocalWork}=await import('./local-work-v1.13.11.mjs');
   const {plate,modelId}=await account.ensureStarterVehicle();
   const profile=account.getProfile();
   check();
   let state=await owned(db);
   if(!state){
    // A verified starter may have no race snapshot if loading wear failed.
    // Supply only identity and profile. Never invent a car for racing.
    ensure(plate&&profile?.id===modelId,'Reopen the garage to verify your car.');
    state=await db.update(s=>{
     check();
     ensure(!s||s.locked&&!pending(s),'Device save changed.');
     return {uid,plate,player:{plate,modelId,transmission:profile.transmission},profile,
      snapshotId:crypto.randomUUID(),rev:0,workOnly:true,queue:[],receipts:{},locked:false,syncing:false};
    });
   }
   ensure(state.plate===plate&&available(state),'This car is still syncing. Reopen the workshop.');
   const waiting=state.queue.some(op=>op.kind==='mechanic');
   if(method==='load'&&!waiting&&state.mechanic?.status!=='active'){
    let remote;
    if(navigator.onLine&&Date.now()>=blockedUntil){
     try{remote=await bounded(account.loadMechanic(),3000)}catch(e){if(!offline(e))throw e}
    }
    check();
    state=await db.update(s=>{
     check();
     ensure(sameOwner(s,uid)&&available(s)&&s.rev===state.rev&&s.snapshotId===state.snapshotId,'Workshop changed.');
     const updated={...s,rev:s.rev+1};
     if(!pending(s))updated.profile={...s.profile,...(remote?.profile??profile)};
     if(remote?.job?.status==='active'){
      updated.mechanic=remote.job;updated.importedOrder=remote.job.id;
      delete updated.lastMechanicId;
     }else if(remote?.job){
      updated.mechanic=remote.job;updated.lastMechanicId=remote.job.id;
      delete updated.importedOrder;
     }
     return updated;
    });
   }
   if(method==='finish'&&args[1]===false&&args[0]===state.importedOrder){
    const result=await bounded(account.finishMechanic(args[0],false));
    ensure(result.job?.id===args[0]&&result.job.status==='cancelled','Abandonment unconfirmed.');
   }
   const work=createLocalWork({ledger:db,uid,plate});
   const result=await work[method](...args);
   check();
   const next=await db.read();
   displayPending(next);
   settle=pending(next);
   return {...result,local:true,pending:settle};
  }finally{
   await release();
   if(settle)void flush();
  }
 }
 return {begin,leave,finish,flush,prepare,listen,beforeChange,saveHandoff,retryNow,workshop,isSyncing:()=>!!syncing};
}
