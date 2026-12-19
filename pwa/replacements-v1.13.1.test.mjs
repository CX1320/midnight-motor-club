import assert from 'node:assert/strict';
import {newPart,dispose,replacementPlan,fitBetter} from './replacements-v1.13.1.mjs';
import {currentParts,takeoffs,factorySpares,foundPercent,stackChoice,removeBest} from './wear-v1.13.1.mjs';
import {toteSpares,offers} from './engine-store-v1.13.1.mjs';
import {createServiceStore} from './service-v1.13.1.mjs';
import {createPerformanceStore} from './performance-store-v1.13.1.mjs';
import {CATALOG} from '../graphics-overhaul/physics/performance-catalog.mjs';
import {vehicleMass,partKg} from '../graphics-overhaul/physics/part-mass-v1.13.1.mjs';
import {raceworksMenu} from '../graphics-overhaul/physics/raceworks-v1.13.0.mjs';
import {artKey,drawing} from './part-art-v1.13.1.mjs';
import {partNote} from './part-guide-v1.13.1.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.13.1.mjs';
const plate='TST-123',uid='test',auth={currentUser:{uid}},db=new Map();
const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const sdk={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),serverTimestamp:()=>7,getDocFromServer:snap,
 getDocsFromServer:k=>({docs:Array.from(db.keys()).filter(i=>i.startsWith(k+'/')).map(i=>({...snap(i),id:i.split('/').pop()}))}),
 runTransaction:async(_,fn)=>{
  const changes=new Map();
  const r=await fn({get:k=>{assert(!changes.size,'read after write');return snap(k)},delete:k=>changes.set(k,null),
   update:(k,d)=>{assert(db.has(k));changes.set(k,{...db.get(k),...d})},set:(k,d)=>changes.set(k,d)});
  for(const [k,d] of changes)if(d)db.set(k,structuredClone(d));else db.delete(k);
  return r;
 }};
const o={uid,plate,sdk,auth,db,modelId:'01',engine:'stock'};
o.performanceStore=createPerformanceStore(o);o.componentStore=createServiceStore(o);
const pr='profiles/'+uid,w='vehicleWear/'+plate,ep='engineProjects/'+uid,vs='vehicleService/'+plate+'/items/';
db.set(pr,{id:'01',transmission:'manual',cash:50000,rep:0});
db.set(w,{epoch:0,health:{tyres:86e6,'stock/bearings':30e6,gearbox:0,diff:46e6},removed:{
 a:{key:'stock/bearings',billet:'',health:67e6},b:{key:'stock/bearings',billet:'',health:88e6},c:{key:'ls/bearings',billet:'',health:99e6}}});
db.set(ep,{installed:'stock',plate,parts:[],spareRevision:1,spares:{'i4/bearings':1}});
const ctx=(fitted=[])=>({...currentParts(db.get(w),db.get(ep),fitted),modelId:'01',plate,transmission:'manual',work:{},fitted});
const spare=()=>[...takeoffs(db.get(w)),...toteSpares(db.get(ep))];
const rows=(x=ctx(),extra=[],paid=false)=>replacementPlan(x,[...spare(),...extra],{},paid);
let best=rows().find(r=>r.slot==='bearings');
assert.equal(best.next,88e6);assert.equal(rows().find(r=>r.slot==='tyres').reason,'Not in totes');
await fitBetter(o,ctx(),best);assert.equal(db.get(w).health['stock/bearings'],88e6);
assert.equal(rows().find(r=>r.slot==='bearings').reason,'No better spare');assert.equal(db.get(pr).cash,50000);
assert(spare().some(p=>p.health===30e6));await assert.rejects(fitBetter(o,ctx(),best));
const q=rows(ctx(),[],true);assert.equal(q.length,4);
const balance=db.get(pr).cash;db.get(pr).cash=0;
await assert.rejects(newPart(o,q[0]),/cash/);db.get(pr).cash=balance;
for(const r of q)await newPart(o,r);
assert.equal(rows().length,0);assert.equal(db.get(pr).cash,balance-q.reduce((a,r)=>a+r.total,0));
const failed=spare().find(p=>p.wearKey==='gearbox'),cash=db.get(pr).cash;
await dispose(o,failed);assert.equal(db.get(pr).cash,cash);await assert.rejects(dispose(o,failed));
assert.equal(sdk.getDocsFromServer('scrapStock/test/items').docs[0].data().grams,47000);
const used=spare().find(p=>p.wearKey==='tyres');assert.equal(used.condition,86);
await dispose(o,used);assert.equal(db.get(pr).cash,cash+10);await assert.rejects(dispose(o,used));
for(const slot of ['plug','filter']){
 db.set(vs+slot,{installed:true,condition:20,appearance:slot==='plug'?'worn':'',action:'wear',stockId:''});
 const v=await o.componentStore.load(uid,plate,'01');
 const r=replacementPlan(ctx(),[],v.inspection,true).find(r=>r.slot===slot);
 await newPart(o,r);assert.equal(db.get(vs+slot).condition,100);
 const prior=(await o.componentStore.load(uid,plate,'01')).stock.find(p=>p.kind===slot);
 assert.equal(prior.condition,20);await dispose(o,prior);await assert.rejects(dispose(o,prior));
}
const cat=CATALOG.find(c=>c.family==='tyres'&&c.fitmentModelIds.includes('01'));
db.set('partsCatalog/'+cat.id,cat);
const stock='upgradeStock/test/items/',item='abcd-upgrade-12345678';
db.set(stock+item,{catalogId:cat.id,condition:93,health:92500000,fittedPlate:'',fittedSlot:''});
db.get(w).health.tyres=86e6;
const inventory=async()=>o.performanceStore.load(uid,plate);
const offer=rows(ctx(),(await inventory()).inventory).find(x=>x.slot==='tyres');
await fitBetter(o,ctx(),offer);
const fitted=(await inventory()).fitted;
assert.equal(fitted.length,1);
const original=factorySpares(db.get(w),fitted,'stock')[0];assert.equal(original.condition,86);
await dispose(o,original);assert.equal(factorySpares(db.get(w),fitted,'stock').length,0);
await assert.rejects(dispose(o,original));
await assert.rejects(o.performanceStore.fit(uid,plate,item,true));
const paid=rows(ctx(fitted),[],true)[0];
await newPart(o,paid);
const fresh=await inventory();assert.equal(fresh.fitted.length,1);assert.notEqual(fresh.fitted[0].id,item);
assert.equal(fresh.fitted[0].condition,100);assert.equal(db.get(stock+item).health,92500000);
await dispose(o,fresh.inventory.find(p=>p.id===item));assert(!db.has(stock+item));
const project={plate},part='k24/rods',all=Array.from({length:50},(_,i)=>foundPercent(plate,part,i+1)).sort((a,b)=>b-a);
for(let n=50;n>0;n--){const choice=stackChoice(project,part,n);assert.equal(choice.condition,all.shift());Object.assign(project,removeBest(project,part,n,choice.index))}
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const context={modelId,transmission,plate,laneId:'left'};
 const stock=vehicleMass(context);
 const engine=modelId==='03'?'k24':'coyote';
 const v=vehicleMass({...context,engine});
 assert.notEqual(stock.kg,v.kg);
 const race=buildOfflineStarter({...context,engineId:engine});
 assert(Math.abs(race.spec.launch.chassis.massKg-v.kg-78)<.001);
 for(const p of [...CATALOG,...offers({parts:[]},modelId),...raceworksMenu({},engine,modelId,transmission),...spare()]){
  assert(partKg(p,context)>0,p.name+' mass');
  assert(drawing(artKey(p)),p.name+' art');assert(partNote(p),p.name+' description');
 }
}
console.log('PASS: stack grades, garage exchanges, dealer replacement, upgrade identity, sales, scrap, service, mass and illustrated parts.');
