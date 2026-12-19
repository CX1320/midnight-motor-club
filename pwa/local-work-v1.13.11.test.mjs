import assert from 'node:assert/strict';
import {createLocalWork,replayWork} from './local-work-v1.13.11.mjs';
import {JOBS,jobSetup,MIN_JOB_MS} from './mechanic-jobs-v1.10.0.mjs';
import {createMechanicStore} from './mechanic-store-v1.10.0.mjs';
import {syncRaces} from './race-sync-v1.13.11.mjs';

const uid='driver',plate='TST-123',profile={id:'01',transmission:'automatic',cash:500,rep:66};
const ids=Array.from({length:7},()=>crypto.randomUUID());
function solve(id,kind){
 const setup=jobSetup(id,kind);
 if(kind==='torque')return ['plus','plus','verify',...setup.order.map(x=>'bolt-'+x)];
 if(kind==='oil')return ['filter-'+setup.filter,...Array(setup.target).fill('plus'),'verify','verify'];
 if(kind==='tyres')return setup.initial.flatMap(x=>[...Array(Math.abs(x-setup.target)).fill(x<setup.target?'plus':'minus'),'verify']);
 return ['test-0','test-1','test-2','circuit-'+setup.fault,'fuse-'+setup.ratings[setup.fault],'verify'];
}
function device(overrides={}){
 const ledger={
  state:{uid,plate,profile:{...profile,repRivals:{rival:42}},snapshotId:crypto.randomUUID(),rev:0,
   player:{plate,modelId:profile.id,transmission:profile.transmission},queue:[],receipts:{},syncing:false,...overrides},
  async read(){return structuredClone(this.state)},
  async update(fn){
   const old=await this.read(),next=fn(old);
   assert.deepEqual(old,this.state,'Never mutate a partially persisted balance');
   assert(!next.then&&!Object.hasOwn(next,'actions'));
   if(this.fail){this.fail=false;throw Error('Storage full')}
   this.state=JSON.parse(JSON.stringify(next));
   return this.read();
  }
 };
 return {ledger,work:createLocalWork({ledger,uid,plate})};
}
// Exercise the actual remote store against an isolated clock and transaction fixture.
function server(){
 const db=new Map([['profiles/'+uid,{...profile}]]);
 const snapshot=path=>({exists:()=>db.has(path),data:()=>db.get(path)});
 const sdk={doc:(_,...parts)=>parts.join('/'),getDocFromServer:snapshot,
  serverTimestamp(){const t=Date.now();return {toMillis:()=>t}},
  async runTransaction(_,fn){
   const writes=new Map();
   await fn({get:path=>{assert.equal(writes.size,0);return snapshot(path)},
    update:(path,value)=>writes.set(path,{...db.get(path),...value}),set:(path,value)=>writes.set(path,value)});
   for(const [path,value] of writes)db.set(path,value);
  }};
 const store=createMechanicStore({sdk,db,auth:{currentUser:{uid}}});
 return {loadMechanic:()=>store.load(uid),startMechanic:(...args)=>store.start(uid,...args),
  finishMechanic:(...args)=>store.finish(uid,...args)};
}
const originalNow=Date.now;
let now=originalNow();
Date.now=()=>now;
try{
 const race={kind:'wear',args:[{tyres:.94}]};
 const {ledger,work}=device({queue:[race]});
 const remote=server();
 assert.equal((await work.load()).job,null);
 await assert.rejects(work.start('short','oil'));
 await assert.rejects(work.start(ids[0],'__proto__'));
 let cash=profile.cash;
 for(const [i,kind] of Object.keys(JOBS).entries()){
  const id=ids[i],actions=solve(id,kind);
  const active=await work.start(id,kind);
  assert.equal(active.job.status,'active');
  assert.deepEqual(await work.start(id,kind),active);
  await assert.rejects(work.start(ids[5],kind));
  await assert.rejects(work.finish(ids[4],true,actions));
  now+=MIN_JOB_MS-1;
  await assert.rejects(work.finish(id,true,actions),/minimum/);
  now++;
  await assert.rejects(work.finish(id,true,actions.slice(0,-1)),/Complete/);
  await assert.rejects(work.finish(id,42,actions));
  await assert.rejects(work.finish(id,true,{payout:9e6}));
  const reopened=createLocalWork({uid,plate,ledger});
  assert.deepEqual(await reopened.load(),active);
  ledger.fail=true;
  await assert.rejects(reopened.finish(id,true,actions),/Storage/);
  assert.deepEqual(await reopened.load(),active);
  const [paid,retry]=await Promise.all([work.finish(id,true,actions),work.finish(id,true,actions)]);
  assert.deepEqual(paid,retry);
  cash+=JOBS[kind].pay;
  assert.deepEqual(paid.profile,{...profile,repRivals:{rival:42},cash});
  assert.equal(paid.job.status,'paid');
  await assert.rejects(work.finish(id,false));
  assert.equal(ledger.state.queue.length,i+2);
  assert.deepEqual(ledger.state.queue[0],race);
  assert.deepEqual(ledger.state.queue[i+1],{kind:'mechanic',args:[id,kind,active.job.startedAt,now,actions]});
  paid.profile.cash=1e12;
  assert.equal((await work.load()).profile.cash,cash);
 }
 await work.start(ids[4],'oil');
 assert.equal((await work.finish(ids[4],false)).job.status,'cancelled');
 assert.equal((await work.finish(ids[4],false)).profile.cash,cash);
 await assert.rejects(work.finish(ids[4],true,solve(ids[4],'oil')));
 await assert.rejects(work.start(ids[0],'torque'));
 assert.equal(ledger.state.queue.length,5);
 const blocked=device({locked:true});
 await assert.rejects(blocked.work.load());
 await assert.rejects(device({uid:'other'}).work.start(ids[5],'torque'));
 await assert.rejects(device({plate:'XYZ-002'}).work.load());
 await assert.rejects(device({syncing:true,syncUntil:now+5000}).work.start(ids[5],'oil'));
 const limit=device({profile:{...profile,cash:1e12}});
 await limit.work.start(ids[5],'electrical');now+=MIN_JOB_MS;
 await assert.rejects(limit.work.finish(ids[5],true,solve(ids[5],'electrical')),/limit/);
 assert.equal(limit.ledger.state.queue.length,0);
 // The optional session fallback must belong to this exact order.
 const fallback=device(),id=ids[6];
 await fallback.work.start(id,'oil');now+=MIN_JOB_MS;
 globalThis.sessionStorage={getItem:()=>JSON.stringify({id:ids[5],actions:solve(id,'oil')})};
 await assert.rejects(fallback.work.finish(id,true));
 globalThis.sessionStorage={getItem:key=>key==='mmc-mechanic-order:'+uid?JSON.stringify({id,actions:solve(id,'oil')}):null};
 assert.equal((await fallback.work.finish(id,true)).profile.cash,525);
 delete globalThis.sessionStorage;
 // Checkpoint failure cannot start a remote order. A lost server reply
 // must never result in a second credit, even after a newer job is paid.
 const ops=ledger.state.queue.slice(1);
 const first=ops[0],incomplete=first.args.slice();
 incomplete[4]=[];
 await assert.rejects(replayWork(remote,{...first,args:incomplete}));
 await assert.rejects(replayWork(remote,first,async()=>{throw Error('Checkpoint failed')}),/Checkpoint/);
 assert.equal((await remote.loadMechanic()).job,null);
 const pending=e=>e.code==='work/pending'&&e.retryMs>0&&e.retryMs<=MIN_JOB_MS+250;
 let seen=profile.cash;
 for(const [i,original] of ops.entries()){
  let saved;
  const persist=async op=>{saved=structuredClone(op)};
  await assert.rejects(replayWork(remote,original,persist),pending);
  assert(!Object.hasOwn(original,'previous'));
  assert.equal(saved.previous,i?ops[i-1].args[0]:null);
  ops[i]=saved;
  assert.equal((await remote.loadMechanic()).profile.cash,seen);
  now+=MIN_JOB_MS-1;
  await assert.rejects(replayWork(remote,saved,persist),pending);
  now++;
  if(i===0)await assert.rejects(replayWork({...remote,finishMechanic:async(...a)=>{
   await remote.finishMechanic(...a);throw Error('Lost reply');
  }},saved,persist),/Lost reply/);
  const result=await replayWork(remote,saved,persist);
  seen+=JOBS[saved.args[1]].pay;
  assert.equal(result.profile.cash,seen);
  assert.equal(result.job.status,'paid');
  assert.deepEqual(await replayWork(remote,saved,persist),result);
 }
 assert.equal(seen,cash);
 await assert.rejects(replayWork(remote,ops[0]),e=>e.code==='work/conflict');
 assert.equal((await remote.loadMechanic()).profile.cash,cash);
 const current=await remote.startMechanic(ids[5],'oil');
 await assert.rejects(replayWork(remote,ops[0]),e=>e.code==='work/conflict');
 assert.equal((await remote.loadMechanic()).job.id,ids[5]);
 // Reopening a cloud job uses its original timestamp. Do not open a
 // second server order or make an already completed job wait twice.
 const resumed=device({mechanic:current.job,profile:current.profile});
 assert.deepEqual(await resumed.work.load(),current);
 now+=MIN_JOB_MS;
 const ready=await resumed.work.finish(ids[5],true,solve(ids[5],'oil'));
 let checkpoint;
 const paid=await replayWork({...remote,startMechanic:()=>assert.fail('Unexpected start')},
  resumed.ledger.state.queue[0],async op=>{checkpoint=op});
 assert.equal(checkpoint.previous,ids[5]);
 assert.deepEqual(paid,ready);
 assert.equal(paid.profile.cash,cash+25);
 await remote.startMechanic(ids[6],'electrical');
 await assert.rejects(replayWork(remote,checkpoint),e=>e.code==='work/conflict');
 assert.equal((await remote.loadMechanic()).job.id,ids[6]);
 // Exercise the real shared queue and sync lease, including the case
 // where no race inspection is available on this device.
 const local=device({workOnly:true}),cloud=server();
 await local.work.start(ids[0],'tyres');now+=MIN_JOB_MS;
 await local.work.finish(ids[0],true,solve(ids[0],'tyres'));
 await assert.rejects(syncRaces(local.ledger,cloud,uid),pending);
 assert.equal(local.ledger.state.queue[0].previous,null);
 assert.equal(local.ledger.state.syncing,false);
 assert.equal(local.ledger.state.profile.cash,515);
 now+=MIN_JOB_MS;
 await assert.rejects(syncRaces(local.ledger,{...cloud,finishMechanic:async(...a)=>{
  await cloud.finishMechanic(...a);throw Error('Lost reply');
 }},uid),/Lost reply/);
 assert.equal(local.ledger.state.queue.length,1);
 assert.equal(await syncRaces(local.ledger,cloud,uid),1);
 assert.equal(local.ledger.state.lastMechanicId,ids[0]);
 assert.equal(local.ledger.state.queue.length,0);
 assert.equal((await cloud.loadMechanic()).profile.cash,515);
 assert.equal(await syncRaces(local.ledger,cloud,uid),0);
 console.log('All four mechanic jobs, clocks, race queue, local commits, server receipts, cancellation, retry and duplicate prevention passed.');
}finally{Date.now=originalNow}
