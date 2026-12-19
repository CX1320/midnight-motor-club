import {openDeviceLedger} from './device-ledger-v1.13.11.mjs';
import {HOLD_MS} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const fail=code=>Object.assign(Error(code),{code});
const scope=r=>JSON.stringify([r.uid,r.plate]);
const code=e=>e?.code?.split('/').pop();
export function searchIssue(e){
 if(code(e)==='permission-denied')return 'blocked';
 if(code(e)==='resource-exhausted'||/quota exceeded/i.test(e?.message))return 'quota';
 if(code(e)==='search-replaced')return 'replaced';
 if(code(e)==='storage')return 'storage';
 if(['unauthenticated','account-changed'].includes(code(e))||/account changed|inventory unavailable|vehicle changed/i.test(e?.message))return 'account';
 return 'network';
}
function owner(r){
 if(!r.uid||window.MMC_ACCOUNT_UID!==r.uid)throw fail('account-changed');
}
async function timed(task){
 let timer;
 try{return await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail('deadline-exceeded')),7000)})])}
 finally{clearTimeout(timer)}
}
// The device stores only a finished hold and a request ID. No rolled part,
// inventory, cash or success receipt is accepted from browser storage.
export function createPileSaves(account){
 let opening;
 async function device(fn){
  try{
   opening??=openDeviceLedger('search');
   return await fn(await opening);
  }catch(e){
   if(code(e)==='search-replaced'||code(e)==='account-changed')throw e;
   opening=null;throw fail('storage');
  }
 }
 async function load(){
  const uid=window.MMC_ACCOUNT_UID;
  const {plate}=await account.ensureStarterVehicle();
  const ref={uid,plate};owner(ref);
  const data=await device(db=>db.read());
  owner(ref);
  const saved=data?.[scope(ref)];
  if(saved&&(saved.uid!==uid||saved.plate!==plate||!saved.id||!saved.created))throw fail('storage');
  return {uid,plate,saved};
 }
 async function save(r,remove=false){
  owner(r);
  await device(db=>db.update(data=>{
   owner(r);
   const key=scope(r),previous=data?.[key];
   if(previous&&previous.id!==r.id)throw fail('search-replaced');
   const copy={...data};
   if(remove)delete copy[key];
   else copy[key]={uid:r.uid,plate:r.plate,id:r.id,created:r.created,previous:r.previous,due:r.due};
   return copy;
  }));
 }
 async function send(r,action,...args){
  owner(r);
  if(navigator.onLine===false)throw fail('unavailable');
  const d=await timed(account.engineProject(action,...args));
  owner(r);
  if(d&&d.plate!==r.plate)throw fail('account-changed');
  return d;
 }
 async function retry(r,attempt,active){
  try{return await attempt()}
  catch(e){
   if(searchIssue(e)!=='network'||navigator.onLine===false||!active())throw e;
   await wait(1200);owner(r);
   if(!active())throw e;
   return attempt();
  }
 }
 async function begin(r,active,abandoned){
  if(r.due)return;
  await retry(r,async()=>{
   // A transaction compares this exact prior search again. A late
   // response or another tab cannot silently replace a newer search.
   const d=await send(r,'load');
   if(!active())throw fail('cancelled');
   const old=d.search??'',started=d.startedAt?.toMillis?.()??0;
   if(old===r.id){
    r.due=d.claimed?1:Math.min(Date.now(),started||Date.now())+HOLD_MS+80;
    return;
   }
   if(r.previous!==undefined&&old!==r.previous)throw fail('search-replaced');
   if(old&&old!==abandoned&&(started>r.created||(!d.claimed&&started>r.created-HOLD_MS)))throw fail('search-replaced');
   r.previous=old;
   const ack=await send(r,'begin',r.id,old);
   // Start the conservative deadline from receipt of a fresh server
   // acknowledgement. Device and server clocks can have different offsets.
   r.due=ack?.claimed?1:Date.now()+HOLD_MS+80;
  },active);
 }
 async function claim(r){
  if(!r.due||Date.now()<r.due)throw fail('waiting');
  return retry(r,async()=>{
   const d=await send(r,'claim',r.id);
   if(d?.search!==r.id||d.claimed!==true||!d.parts?.length)throw fail('unconfirmed');
   return d;
  },()=>true);
 }
 return {load,save,begin,claim};
}
