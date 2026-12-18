import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PART_TOTES,groupToteInventory,toteForComponent} from '../graphics-overhaul/physics/part-catalog.mjs';
import {cleanUpgradeCatalog,createUpgradeCatalogStore} from './upgrade-catalog-dev.mjs';
assert.deepEqual(PART_TOTES.map(t=>t.slot),[1,2,3,4,5,6,7,8,9]);
const stock=[{id:'dad',type:'Fluid',fluidKind:'Engine oil'},{id:'f1',type:'Air filters',category:'Intake & boost'},
 {id:'g1',type:'Gearboxes',category:'Drivetrain'},{id:'d1',type:'Differentials',category:'Drivetrain'},
 {id:'b1',type:'Rotors',category:'Suspension & brakes'},{id:'r1',type:'Radiators',category:'Exhaust & cooling'}, {id:'unknown',type:'unknown-old-parts'}];
const grouping=groupToteInventory(stock);
assert.deepEqual(grouping.totes.map(t=>t.slot),[1,2,4,5,8]);
assert.equal(grouping.totes[0].items.length,2);
assert.equal(grouping.unclassified[0].id,'unknown');
assert.equal(toteForComponent('parachutes').slot,9);
const fixture={partId:'demo-clutch',revision:'r1',componentType:'clutch',toteId:'transmission',name:'Test clutch',price:100,enabled:true,
 initialCondition:100,minimumRep:0,fitmentModelIds:['01']};
assert.throws(()=>cleanUpgradeCatalog('x',{...fixture,toteId:'engine'}),/approved tote/);
const data=new Map([['profiles/u',{id:'01',cash:500,rep:0}],['partsCatalog/demo-clutch-r1',fixture]]);
let writes=0,serverTx=0;
const snap=(path)=>({id:path.split('/').at(-1),exists:()=>data.has(path),data:()=>data.get(path)});
const sdk={doc:(_db,...p)=>p.join('/'),collection:(_db,...p)=>p.join('/'),serverTimestamp:()=>Symbol('server timestamp'),
 getDocFromServer:async p=>snap(p),getDocsFromServer:async p=>({docs:[...data.keys()].filter(k=>k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/')).map(snap)}),
 async runTransaction(db,fn){
  serverTx++;const staged=[];let writing=false;
  const res=await fn({get:async p=>{assert.ok(!writing,'read before write');return snap(p);},
   update(p,d){writing=true;staged.push([p,{...data.get(p),...d}]);},set(p,d){writing=true;staged.push([p,d]);}});
  for(const [p,d] of staged){data.set(p,d);writes++;}
  return res;
 }};
const auth={currentUser:{uid:'u'}},store=createUpgradeCatalogStore({sdk,db:{},auth});
let loaded=await store.load('u');assert.equal(loaded.offers.length,1);
const request={catalogId:'demo-clutch-r1',expectedPrice:100,instanceId:'fixture-instance-0001'};
const bought=await store.purchase('u',request);assert.equal(bought.profile.cash,400);assert.equal(writes,2);
assert.equal(data.get('upgradeStock/u/items/fixture-instance-0001').condition,100);
const retry=await store.purchase('u',request);assert.equal(retry.alreadyPurchased,true);assert.equal(writes,2);
await assert.rejects(store.purchase('u',{...request,expectedPrice:1,instanceId:'fixture-instance-0002'}),/Price changed/);
data.set('partsCatalog/locked-r1',{...fixture,minimumRep:5});await assert.rejects(store.purchase('u',{...request,catalogId:'locked-r1',instanceId:'fixture-instance-0003'}),/unavailable/);
data.set('partsCatalog/incompatible-r1',{...fixture,fitmentModelIds:['02']});await assert.rejects(store.purchase('u',{...request,catalogId:'incompatible-r1',instanceId:'fixture-instance-0004'}),/unavailable/);
data.set('partsCatalog/disabled-r1',{...fixture,enabled:false});await assert.rejects(store.purchase('u',{...request,catalogId:'disabled-r1',instanceId:'fixture-instance-0005'}),/unavailable/);
data.set('partsCatalog/expensive-r1',{...fixture,price:600});await assert.rejects(store.purchase('u',{...request,catalogId:'expensive-r1',expectedPrice:600,instanceId:'fixture-instance-0006'}),/Not enough cash/);
assert.equal(writes,2);
data.set('partsCatalog/demo-clutch-r1',{...fixture,enabled:false});
loaded=await store.load('u');assert.equal(loaded.inventory.length,1);assert.equal(loaded.totes[0].slot,4);
assert.equal(loaded.offers.some(v=>v.catalogId==='demo-clutch-r1'),false);
// A brand new approved upgrade is a catalog document only; same code.
data.set('partsCatalog/demo-diff-r1',{...fixture,partId:'demo-diff',componentType:'differential',toteId:'driveline',price:90,name:'Test diff'});
await store.purchase('u',{catalogId:'demo-diff-r1',expectedPrice:90,instanceId:'fixture-instance-0007'});
assert.equal(data.get('profiles/u').cash,310);
assert.deepEqual((await store.load('u')).totes.map(t=>t.slot),[4,5]);
auth.currentUser={uid:'someoneelse'};await assert.rejects(store.load('u'),/account changed/);
// Static candidate checks, not a substitute for Firestore emulator tests.
const candidate=readFileSync(new URL('../development/firestore.upgrade-catalog.rules',import.meta.url),'utf8');
const live=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
assert.ok(candidate.includes("allow update: if isGoogleOwner() && validUpgradePurchase(uid);"));
assert.ok(candidate.includes('!exists(itemPath)')&&candidate.includes('after.cash == before.cash - c.price'));
assert.ok(candidate.includes('match /partsCatalog/{catalogId}')&&candidate.includes('allow create, update, delete: if false;'));
assert.ok(!live.includes('validUpgradePurchase'));
const fragment=readFileSync(new URL('../development/upgrade-catalog.rules.fragment',import.meta.url),'utf8');
// The production candidate now has a dedicated successor rule set. Keep
// checking the historical draft structure, but no longer require production
// to be byte-identical to the pre-shop rules.
assert.ok(candidate.includes(fragment));
assert.ok(live.includes('validPerformanceDebit(uid)')&&live.includes('validPitDebit(uid)'));
assert.ok(live.includes("sku == 'shop-pack' ? 120 : 0"));
console.log('Nine tote mappings, new catalog revisions, confirmed server price, fitment/REP, atomic idempotent stock purchase and legacy rule isolation checked. Emulator not run.');
