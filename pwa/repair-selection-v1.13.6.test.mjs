// Run the signed-in exchange handler against the real part transactions
// and an in-memory Firestore fixture. No production profile is used.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as parts from './replacements-v1.13.1.mjs';
import {currentParts} from './wear-v1.13.1.mjs';
const uid='fixture',plate='TST-123',auth={currentUser:{uid}},db=new Map();
const wallet='profiles/'+uid,wear='vehicleWear/'+plate,engine='engineProjects/'+uid;
const sdk={doc:(_,...path)=>path.join('/'),serverTimestamp:()=>7,runTransaction:async(_,fn)=>{
 const changes=new Map();
 const value=await fn({
  get:key=>{assert(!changes.size);return {exists:()=>db.has(key),data:()=>structuredClone(db.get(key))}},
  set:(key,row)=>changes.set(key,row),
  update:(key,patch)=>changes.set(key,{...db.get(key),...patch})
 });
 for(const [key,row] of changes)db.set(key,structuredClone(row));
 return value;
}};
const context={uid,plate,auth,sdk,db,modelId:'01',engine:'stock'};
function reset(cash){
 db.clear();
 db.set(wallet,{id:'01',cash,rep:2,transmission:'automatic'});
 db.set(wear,{health:{gearbox:0,'stock/bearings':33e6,tyres:86e6},epoch:1,removed:{}});
 db.set(engine,{plate,installed:'stock',parts:[],spares:{}});
}
function quote(paid,keys){
 const ctx={...currentParts(db.get(wear),db.get(engine),[]),plate,modelId:'01',transmission:'automatic',fitted:[],work:{}};
 const rows=parts.replacementPlan(ctx,[],{},paid).filter(r=>!keys||keys.includes(r.key));
 return {paid,context:ctx,rows,total:rows.reduce((v,r)=>v+r.total,0),profile:db.get(wallet)};
}
const source=readFileSync(new URL('./account-v1.13.6.js',import.meta.url),'utf8');
const handler=source.slice(source.indexOf(' async replaceParts('),source.indexOf(' async yardStock('))
 .replace("await import('./replacements-v1.13.1.mjs')",'parts');
const api=runInNewContext('({'+handler+'})',{parts,auth,starterVehicle:{plate},accountProfile:null,
 exclusiveExchange:fn=>fn(context),loadServiceComponents:async()=>{},
 window:{MMCAccount:{replacementQuote:quote,inspectWear:async()=>{}}}});
reset(600);
await assert.rejects(api.replaceParts(quote(true,[])),/Parts changed/);
await assert.rejects(api.replaceParts(quote(true)),/Not enough cash/);
const tyres=quote(true,['tyres']);
await assert.rejects(api.replaceParts({...tyres,total:1}),/Parts changed/);
assert.equal(db.get(wallet).cash,600);
db.get(wear).health.gearbox=10e6;
const result=await api.replaceParts(tyres);
assert.equal(result.completed,1);assert.equal(result.spent,600);assert.equal(db.get(wallet).cash,0);
assert.deepEqual(db.get(wear).health,{gearbox:10e6,'stock/bearings':33e6,tyres:100e6});
assert.deepEqual(Object.values(db.get(wear).removed).map(r=>[r.key,r.health]),[['tyres',86e6]]);
await assert.rejects(api.replaceParts(tyres),/Parts changed/);
reset(4000);
const pair=quote(true,['tyres','gearbox']);
db.get(wear).health.tyres=85e6;
await assert.rejects(api.replaceParts(pair),/Parts changed/);
assert.equal(db.get(wallet).cash,4000);assert.equal(db.get(wear).health.gearbox,0);
const multi=await api.replaceParts(quote(true,['tyres','gearbox']));
assert.equal(multi.spent,3600);assert.equal(multi.completed,2);
assert.equal(db.get(wallet).cash,400);assert.equal(db.get(wear).health['stock/bearings'],33e6);
assert.equal(Object.keys(db.get(wear).removed).length,2);
reset(4000);
const all=await api.replaceParts(quote(true));
assert.equal(all.spent,3624);assert.equal(all.completed,3);assert.equal(db.get(wallet).cash,376);
console.log('Mechanic selection, exact funds, labour, stale quotes, swaps, takeoffs and full replacement passed.');
