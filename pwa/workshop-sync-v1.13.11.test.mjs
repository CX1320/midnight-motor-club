import assert from 'node:assert/strict';
import {createRaceDevice} from './race-device-v1.13.11.mjs';
import {createMechanicStore} from './mechanic-store-v1.10.0.mjs';
import {jobSetup,MIN_JOB_MS} from './mechanic-jobs-v1.10.0.mjs';

const uid='work-driver',plate='WRK-101',modelId='01',transmission='automatic';
const jobId=crypto.randomUUID(),pay=20,initial={id:modelId,transmission,cash:200,rep:76};
const order=jobSetup(jobId,'torque');
const actions=['plus','plus','verify',...order.order.map(n=>'bolt-'+n)];
const quota=()=>Object.assign(Error('Quota exceeded'),{code:'firestore/resource-exhausted'});
const link={onLine:true},originalNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
const originalClock=Date.now;
let clock=originalClock();
Object.defineProperty(globalThis,'navigator',{configurable:true,value:link});
Date.now=()=>clock;
try{
 // One durable device record survives disposal and recreation of every UI adapter.
 let state=null;
 const ledger={
  read:async()=>structuredClone(state),
  async update(fn){
   const before=structuredClone(state),next=fn(before);
   assert.deepEqual(before,state);
   assert(!next?.then);
   state=JSON.parse(JSON.stringify(next));
   return structuredClone(state);
  }
 };
 const profileKey='profiles/'+uid,workKey='mechanicWork/'+uid;
 const db=new Map([[profileKey,{...initial}]]);
 let denyVehicle=true,denyWorkshop=true,lostAck=false,payments=0,opens=0,inspections=0,orderLoads=0;
 const snap=k=>({exists:()=>db.has(k),data:()=>db.get(k)});
 const sdk={
  doc:(_,...parts)=>parts.join('/'),getDocFromServer:snap,
  serverTimestamp(){const ms=Date.now();return {toMillis:()=>ms}},
  async runTransaction(_,fn){
   const writes=new Map();
   await fn({get:key=>{assert.equal(writes.size,0);return snap(key)},
    set:(k,v)=>writes.set(k,v),update:(k,v)=>writes.set(k,{...db.get(k),...v})});
   if(writes.get(workKey)?.status==='active')opens++;
   if(writes.has(profileKey)){
    assert(Date.now()-db.get(workKey).startedAt.toMillis()>=MIN_JOB_MS);
    payments++;
   }
   for(const [k,v] of writes)db.set(k,v);
   if(writes.has(profileKey)&&lostAck){
    lostAck=false;
    throw Object.assign(Error('Lost acknowledgement'),{code:'unavailable'});
   }
  }
 };
 const store=createMechanicStore({sdk,db,auth:{currentUser:{uid}}});
 const status=[],local=[],confirmed=[];
 function launch(){
  let profile={...initial};
  async function remote(method,...args){
   if(method==='load')orderLoads++;
   if(denyWorkshop||!link.onLine)throw quota();
   const response=await store[method](uid,...args);
   profile=response.profile;
   return response;
  }
  const account={
   getProfile:()=>structuredClone(profile),
   ensureStarterVehicle:async()=>({plate,modelId}),
   loadOfflineRaceService:async()=>({plate}),
   async inspectWear(){
    inspections++;
    if(denyVehicle)throw quota();
    return {plate,modelId,transmission,engine:'stock',work:{},project:{plate},fitted:[],
     conditions:{tyres:.9},bindings:{},epoch:0,safety:{cage:'none',parachutes:0}};
   },
   loadMechanic:()=>remote('load'),startMechanic:(...args)=>remote('start',...args),
   finishMechanic:(...args)=>remote('finish',...args)
  };
  return createRaceDevice({uid,driverName:'Tester',account,open:async()=>ledger,
   onLocal:p=>local.push({...p}),onProfile:p=>confirmed.push({...p}),onStatus:s=>status.push(s)});
 }
 const first=launch();
 await first.prepare();
 assert(inspections>0);
 assert(!state?.player?.conditions);
 const before=await first.workshop('load');
 assert.equal(before.job,null);
 assert.equal(before.profile.cash,initial.cash);
 assert.equal(state.workOnly,true);
 assert.equal(orderLoads,1);
 const job=await first.workshop('start',jobId,'torque');
 assert.equal(job.job.status,'active');
 link.onLine=false;
 clock+=MIN_JOB_MS-1;
 await assert.rejects(first.workshop('finish',jobId,true,actions),/minimum/i);
 clock++;
 const receipt=await first.workshop('finish',jobId,true,actions);
 assert(receipt.local&&receipt.pending);
 assert.equal(receipt.job.status,'paid');
 const checkPending=()=>{
  assert.equal(state.queue.length,1);
  assert.equal(state.queue[0].kind,'mechanic');
  assert.equal(state.queue[0].args[0],jobId);
  assert.equal(state.profile.cash,initial.cash+pay);
  assert.equal(state.profile.rep,initial.rep);
  assert.equal(state.syncing,false);
 };
 checkPending();
 assert.equal(local.at(-1).cash,220);
 assert.equal(db.get(profileKey).cash,200);
 await assert.rejects(first.beforeChange());
 link.onLine=true;
 assert.equal(await first.retryNow(),0);
 checkPending();
 assert.equal(opens,0);
 // A restart restores provisional wages before any network response.
 link.onLine=false;
 const second=launch(),previous=local.length;
 await second.prepare();
 assert(local.length>previous);
 assert.equal(local.at(-1).cash,220);
 checkPending();
 const restored=await second.workshop('load');
 assert.equal(restored.job.id,jobId);
 assert.equal(restored.profile.cash,220);
 await assert.rejects(second.begin(),/connect/i);
 // Wage sync must work even while loading fitted parts still fails.
 link.onLine=true;denyWorkshop=false;
 assert.equal(await second.retryNow(),0);
 assert.equal(opens,1);
 assert.equal(state.queue[0].previous,null);
 checkPending();
 clock+=MIN_JOB_MS-1;
 assert.equal(await second.retryNow(),0);
 assert.equal(payments,0);
 clock++;lostAck=true;
 assert.equal(await second.retryNow(),0);
 assert.equal(db.get(profileKey).cash,220);
 assert.equal(payments,1);
 checkPending();
 // The lost response leaves the receipt queued. The new adapter reads
 // the committed server order without issuing another start or payment.
 const third=launch();
 assert.equal(await third.retryNow(),1);
 assert.equal(await third.retryNow(),0);
 assert.equal(opens,1);
 assert.equal(payments,1);
 assert.equal(state.queue.length,0);
 assert.equal(state.lastMechanicId,jobId);
 assert.equal(state.profile.cash,220);
 assert.deepEqual(confirmed.at(-1),{...initial,cash:220});
 await third.beforeChange();
 denyVehicle=false;
 await third.prepare();
 assert(!state.workOnly&&state.player.conditions.tyres===.9);
 assert.equal(state.profile.cash,220);
 // A pre-existing remote order can be resumed and abandoned without pay.
 const existing=crypto.randomUUID();
 await store.start(uid,existing,'electrical');
 const recovered=await third.workshop('load');
 assert.equal(recovered.job.id,existing);
 assert.equal((await third.workshop('finish',existing,false)).job.status,'cancelled');
 assert.equal(db.get(workKey).status,'cancelled');
 assert.equal(payments,1);
 assert.equal(state.queue.length,0);
 assert.equal(state.profile.cash,220);
 assert(status.length>0);
 console.log('Race device workshop passed failed inspection, quota, restart, timed payment, lost acknowledgement, recovery and cancellation.');
}finally{
 Date.now=originalClock;
 if(originalNavigator)Object.defineProperty(globalThis,'navigator',originalNavigator);
 else delete globalThis.navigator;
}
