import assert from 'node:assert/strict';
import {JOBS,createJob,performJobAction,replayJob,requiredSteps} from './mechanic-jobs-v1.10.0.mjs';
import {createMechanicStore} from './mechanic-store-v1.10.0.mjs';
import {readFileSync} from 'node:fs';
const id='1234567890abcdef1234567890abcdef';
function solve(kind){
 let s=createJob(id,kind),log=[];
 const doIt=a=>{s=performJobAction(s,a);log.push(a);};
 const set=target=>{while(s.value!==target)doIt(s.value<target?'plus':'minus');};
 if(kind==='torque'){doIt('verify');assert.equal(s.step,0);set(s.spec.target);doIt('verify');doIt('bolt-'+s.spec.order[1]);assert.equal(s.checked.length,0);for(const x of s.spec.order)doIt('bolt-'+x);}
 if(kind==='oil'){doIt('filter-X');assert.equal(s.step,0);doIt('filter-'+s.spec.filter);set(s.spec.target);doIt('verify');doIt('verify');}
 if(kind==='tyres'){for(let i=0;i<4;i++){set(s.spec.target);doIt('verify');}}
 if(kind==='electrical'){doIt('circuit-'+s.spec.fault);assert.equal(s.step,0);for(let i=0;i<3;i++)doIt('test-'+i);doIt('circuit-'+s.spec.fault);doIt('fuse-5');assert.equal(s.step,1);doIt('fuse-'+s.spec.ratings[s.spec.fault]);doIt('verify');}
 assert.equal(s.done,true);assert.deepEqual(replayJob(id,kind,log),s);assert.deepEqual(requiredSteps(s),[1,1]);assert.equal(performJobAction(s,'plus'),s);
 return log;
}
for(const kind of Object.keys(JOBS))solve(kind);
for(let i=0;i<50;i++)for(const kind of Object.keys(JOBS)){const a=createJob('unique-work-order-'+i,kind);assert.equal(a.done,false);assert(!performJobAction(a,'claim').done);}
const now=Date.now(),docs=new Map([['profiles/u',{id:'01',cash:0,rep:4,transmission:'manual'}]]),stamp=ms=>({toMillis:()=>ms});
let txTail=Promise.resolve();
const snap=key=>({exists:()=>docs.has(key),data:()=>docs.get(key)});
const sdk={doc:(_, ...parts)=>parts.join('/'),serverTimestamp:()=>stamp(now-20000),getDocFromServer:async key=>snap(key),runTransaction:(_,fn)=>{
 const run=txTail.then(async()=>{const writes=[];const tx={get:async key=>snap(key),set:(key,value)=>writes.push(()=>docs.set(key,value)),update:(key,value)=>writes.push(()=>docs.set(key,{...docs.get(key),...value}))};const r=await fn(tx);writes.forEach(w=>w());return r;});txTail=run.catch(()=>{});return run;
}};
const auth={currentUser:{uid:'u'}},store=createMechanicStore({sdk,db:{},auth});
assert.equal((await store.load('u')).job,null);
const a=await store.start('u',id,'oil');assert.equal(a.job.status,'active');assert.equal(a.profile.cash,0);
const b=await store.start('u','different-valid-id-01','tyres');assert.equal(b.job.id,id);assert.equal(b.job.kind,'oil');
docs.get('mechanicWork/u').startedAt=stamp(Date.now()+10000);
await assert.rejects(store.finish('u',id,true),/minimum/);assert.equal(docs.get('profiles/u').cash,0);
docs.get('mechanicWork/u').startedAt=stamp(now-20000);
const results=await Promise.all([store.finish('u',id,true),store.finish('u',id,true)]);
assert.equal(results[0].profile.cash,25);assert.equal(results[1].profile.cash,25);assert.equal(docs.get('profiles/u').rep,4);
await assert.rejects(store.finish('u',id,false),/already closed/);
const newId='another-valid-job-id-1';await store.start('u',newId,'tyres');
await assert.rejects(store.finish('u',id,true),/changed/);
await store.finish('u',newId,false);assert.equal(docs.get('profiles/u').cash,25);
await assert.rejects(store.finish('u',newId,true),/closed/);
auth.currentUser={uid:'other'};await assert.rejects(store.load('u'),/account changed/);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),game=readFileSync(new URL('../graphics-overhaul/game-v1.10.0.js',import.meta.url),'utf8'),input=readFileSync(new URL('./input-v1.10.0.js',import.meta.url),'utf8'),rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
assert(html.includes('id="mechanic-map"'));assert(html.includes('id="mechanic"'));assert(html.includes('mechanic-v1.10.0.css'));
assert(game.includes("mechanicUI?.isBusy()"));assert(game.includes("previous==='mechanic'"));assert(game.includes("'mechanic-map',...Object.keys(performanceShops)"));
assert(input.includes("scene==='mechanic'")&&input.includes("activate($('mechanic-back'))"));
assert(rules.includes("before.status == 'active' && after.status == 'paid'"));assert(rules.includes("duration.value(12,'s')"));assert(rules.includes("d.cash == resource.data.cash + mechanicPay(before.kind)"));
console.log('PASS: four original puzzles, progression replay, fixed payouts, minimum duration, single work order, same-job concurrent idempotence, cancellation, owner checks and release hooks');
