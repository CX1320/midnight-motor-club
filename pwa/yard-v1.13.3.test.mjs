import assert from 'node:assert/strict';
import {inventory,cutOptions,setMinimum,wornInventory,sellScrap,sellWorn,importCut,CUTS} from './yard-store-v1.13.3.mjs';
import {toteSpares,createEngineStore} from './engine-store-v1.13.1.mjs';
import {currentParts,takeoffs} from './wear-v1.13.1.mjs';
import {SETS} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {shopCatalog} from './ripco-v1.13.2.mjs';
const uid='test',plate='TST-123',auth={currentUser:{uid}},db=new Map();
const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const sdk={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),serverTimestamp:()=>7,getDocFromServer:snap,
 setDoc:(k,d)=>db.set(k,d),
 getDocsFromServer:k=>({docs:Array.from(db.keys()).filter(i=>i.startsWith(k+'/')).map(i=>({...snap(i),id:i.split('/').pop()}))}),
 runTransaction:async(_,fn)=>{
  const changes=new Map();
  const r=await fn({get:k=>{assert(!changes.size,'read after write');return snap(k)},delete:k=>changes.set(k,null),
   update:(k,d)=>{assert(db.has(k));changes.set(k,{...db.get(k),...d})},set:(k,d)=>changes.set(k,d)});
  for(const [k,d] of changes)if(d)db.set(k,structuredClone(d));else db.delete(k);
  return r;
 }};
const o={uid,plate,sdk,auth,db,modelId:'01',engine:'stock'};
const pr='profiles/'+uid,w='vehicleWear/'+plate,ep='engineProjects/'+uid,ss='scrapStock/'+uid+'/items/';
const init={id:'01',transmission:'automatic',rep:2,cash:40000};
db.set(pr,init);
const base={plate,parts:[],installed:'stock',claimed:true,search:''};
const stock=()=>inventory(o,{project:db.get(ep)??base},[]);
assert.equal((await stock()).minimum,1);
await setMinimum(o,45);assert.equal((await stock()).minimum,45);
for(const bad of [0,1.1,100,NaN])await assert.rejects(setMinimum(o,bad));
assert.equal((await stock()).minimum,45);
for(let i=0;i<10;i++)db.set(ss+'scrap-item-000000'+i,{grams:1000+i,plate});
db.set('scrapStock/other/items/prior',{grams:1200});
const rows=(await stock()).scrap;assert.equal(rows.length,10);
await assert.rejects(sellScrap(o,[rows[0],rows[0]]));
await assert.rejects(sellScrap(o,[{...rows[0],grams:11}]));
assert.equal((await sellScrap(o,rows)).cash,40050);
assert.equal((await stock()).scrap.length,0);assert(db.has('scrapStock/other/items/prior'));
await assert.rejects(sellScrap(o,rows));assert.equal(db.get(pr).cash,40050);
const make=(name,health)=>({key:name,billet:'',health});
db.set(w,{health:{},epoch:1,removed:{a:make('intake',1e8),b:make('diff',0),c:make('exhaust',99e6),d:make('tyres',55e6),e:make('front-brake',1),f:make('rear-brake',99.1e6)}});
const grades={'ls/block':{1:55,2:75,3:45,4:88}};
db.set(ep,{...base,parts:['ls/block'],spares:{'ls/block':4},spareRevision:1,spareGrades:grades});
const worn=()=>wornInventory([...takeoffs(db.get(w)),...toteSpares(db.get(ep)),
 {source:'upgradeStock',id:'fitted',quantity:1,condition:3,fittedPlate:plate}],db.get(ep));
assert.equal(worn().length,8);
assert.equal(worn().filter(r=>r.wear>=1).length,7);
const sell=worn().filter(r=>r.wear>=45);assert.equal(sell.length,4);
await assert.rejects(sellWorn(o,worn(),45));
await assert.rejects(sellWorn(o,[sell[0],sell[0]],45));
assert.equal((await sellWorn(o,sell,45)).cash,40090);
assert.deepEqual(worn().filter(r=>r.index).map(r=>r.wear),[25,12]);
assert.deepEqual(Object.keys(db.get(w).removed),['a','b','c','f']);
await assert.rejects(sellWorn(o,sell,45));assert.equal(db.get(pr).cash,40090);
assert.deepEqual(CUTS,{});
for(const model of ['01','02','03'])assert.deepEqual(cutOptions(model,base),[]);
assert.deepEqual((await stock()).cuts,[]);
await assert.rejects(importCut({...o,modelId:'03'},'ls'));
await assert.rejects(importCut(o,'unknown'));
const loose={source:'upgradeStock',name:'Loose pads',quantity:1,condition:77,id:'loose-upgrade-123',catalogId:'pads',fittedPlate:'',fittedSlot:''};
db.set('upgradeStock/test/items/'+loose.id,loose);
const mixed=wornInventory([loose,...takeoffs(db.get(w))],db.get(ep)).filter(r=>r.wear>=1);
assert.equal(mixed.length,2);assert.equal(mixed[0].item.source,'upgradeStock');
assert.equal((await sellWorn(o,mixed,1)).cash,40110);assert(!db.has('upgradeStock/test/items/'+loose.id));
const oldCash=db.get(pr).cash;
const oldProject=structuredClone(db.get(ep));
for(const id of ['ls','barra','k24','coyote'])await assert.rejects(importCut(o,id));
assert.deepEqual(db.get(ep),oldProject);assert.equal(db.get(pr).cash,oldCash);
// Previously acquired motors remain available on the stand.
db.set(ep,{...oldProject,parts:[...SETS.ls]});
const engine=createEngineStore(o),project=await engine(uid,plate,'fit','ls','stock');
for(const k of SETS.ls)assert(currentParts({health:{},epoch:1},project,[]).conditions[k.split('/')[1]]<1);
assert.deepEqual(shopCatalog('01','town',project).map(p=>[p.group,p.layout]),[['Service consumables','v6'],['Service consumables','v8']]);
db.delete(ep);db.set(pr,{...init,cash:1});
await assert.rejects(importCut(o,'k24'));assert(!db.has(ep));
db.set(pr,init);await assert.rejects(importCut(o,'k24'));assert(!db.has(ep));
auth.currentUser.uid='other';
for(const task of [stock(),setMinimum(o,12),sellScrap(o,rows),importCut(o,'ls')])await assert.rejects(task);
console.log('PASS: minimum, owner, 10-piece scrap payout, replay, threshold boundary, stack identities, empty import catalogue, used swaps and Ripco unlocks.');
