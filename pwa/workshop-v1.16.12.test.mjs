import assert from 'node:assert/strict';
import {newPart,replacementPlan} from './replacements-v1.16.12.mjs';
import {currentParts,factorySpares} from './wear-v1.16.11.mjs';
import {toteSpares,offers} from './engine-store-v1.16.11.mjs';
import {createServiceStore} from './service-v1.16.11.mjs';
import {createPerformanceStore} from './performance-store-v1.16.11.mjs';
import {CATALOG} from '../graphics-overhaul/physics/performance-catalog.mjs';
import {partKg} from '../graphics-overhaul/physics/part-mass-v1.16.7.mjs';
import {artKey,drawing} from './part-art-v1.16.0.mjs';
import {partNote} from './part-guide-v1.16.2.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.16.7.mjs';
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

import {range,fits,SHOPS} from '../graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs';
import {classifyInventoryPart} from '../graphics-overhaul/physics/part-catalog.mjs';
import {shopCatalog,createShopStore,plugOffer} from './ripco-v1.16.11.mjs';
import {installedParts} from './clipboard-v1.16.11.mjs';
import {createRaceworks} from './raceworks-store-v1.16.11.mjs';
import {createWearStore,installEnginePart} from './wear-v1.16.11.mjs';
import {createEngineStore} from './engine-store-v1.16.11.mjs';



const wallet='profiles/'+uid,w='vehicleWear/'+plate,project='engineProjects/'+uid;
const perPlug={rookline:18,vanta:22,overpass:26};
const publishedBrands=new Set(CATALOG.map(p=>p.brand));
const suspension=['front-springs','rear-springs','front-shocks','rear-shocks'];
const keys='block crankshaft pistons rods bearings cylinder-head cam valve-springs valvetrain radiator engine-cooling headGasket gearbox coupler diff intake exhaust tyres front-brake rear-brake plug'.split(' ').sort();
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual'])for(const shop of Object.keys(SHOPS)){
 const factory=shop==='ripco',o={uid,plate,sdk,auth,db,modelId,engine:'stock'};
 db.clear();db.set(wallet,{id:modelId,transmission,cash:1e6,rep:0});
 db.set(w,{epoch:0,health:{tyres:86e6},removed:{}});
 db.set(project,{installed:'stock',plate,parts:[],spareRevision:0,spares:{}});
 const store=o.performanceStore=createPerformanceStore(o),service=o.componentStore=createServiceStore(o);
 const ripco=createShopStore(o),stock=createEngineStore(o),works=createRaceworks(o);
 const {offers:allOffers}=await store.load(uid,plate,{includeCatalog:true,supplier:shop});
 // Keep the original one-of-each build fixture. Speciality kits are
 // alternatives in shared slots, covered separately in the power adder tests.
 const swapStock=allOffers.filter(p=>p.revision==='mm12');
 assert.equal(swapStock.length,shop==='raceworks'?(modelId==='03'?10:79):0);
 const shelf=allOffers.filter(p=>!['mm11','mm12','cs16','cs161'].includes(p.revision)||p.dragUse==='Track'&&p.size==='32 × 14-15');
 assert.equal(allOffers.length-shelf.length-swapStock.length,({rookline:4,vanta:6,overpass:5,raceworks:40,ripco:0})[shop]);
 const offersForShop=shelf.filter(p=>!publishedBrands.has(p.brand));
 const suspensionSlots=Object.hasOwn(perPlug,shop)?suspension:[];
 const originals=factory?offers(db.get(project),modelId):[];
 const goods=factory?shopCatalog(modelId,'town',db.get(project)).filter(p=>p.kind):[plugOffer(modelId,db.get(project),shop)];
 if(Object.hasOwn(perPlug,shop)){
  const prefix='mm10_'+shop+'_'+modelId+'_';
  assert(shelf.every(p=>p.id.startsWith(prefix)&&Number.isSafeInteger(p.price)&&p.price>0));
  const expected=CATALOG.filter(p=>p.shopId===shop&&fits(p,modelId,transmission));
  const branded=shelf.filter(p=>publishedBrands.has(p.brand));
  const variant=p=>p.brand+'-'+p.family;
  assert.equal(branded.length,14);
  assert.deepEqual(branded.map(variant).sort(),expected.map(variant).sort());
  assert(branded.every(p=>p.id===prefix+variant(p).toLowerCase()&&!!p.requiresTubs===(p.slot==='tyres')));
  assert(!offersForShop.find(p=>p.slot==='tyres').requiresTubs);
  assert.equal(goods[0].price,perPlug[shop]*(modelId==='01'?6:4));
 }
 assert.deepEqual([...offersForShop.map(p=>p.slot),...originals.map(p=>p.componentType==='cams'?'cam':p.componentType),
  ...goods.map(p=>p.kind==='headgasket'?'headGasket':p.kind)].sort(),shop==='raceworks'?['block',...keys.filter(k=>!['gearbox','diff'].includes(k))].sort():[...keys.filter(k=>k!=='block'),...suspensionSlots].sort());
 assert.deepEqual(offersForShop.filter(p=>p.slot==='block').map(p=>p.price),shop==='raceworks'?[1200,6000]:[]);
 if(factory)await assert.rejects(stock(uid,plate,'buy',modelId==='01'?'v6/block':'i4/block',0));
 else if(shop!=='raceworks')await assert.rejects(store.purchase(uid,{shop,id:'mm7_'+shop+'_'+modelId+'_block',expectedPrice:1200}));
 assert(offersForShop.every(p=>p.factory===factory));
 assert(offersForShop.some(p=>p.type===(transmission==='automatic'?'Torque converters':'Clutches')));
 assert(!offersForShop.some(p=>p.type!==(transmission==='automatic'?'Torque converters':'Clutches')&&p.slot==='coupler'));
 const quote=p=>({id:p.id,expectedPrice:p.price,shop});
 const first=offersForShop[0];
 await assert.rejects(store.purchase(uid,{...quote(first),shop:factory?'rookline':'ripco'}));
 await assert.rejects(store.purchase(uid,{...quote(first),expectedPrice:1}));
 assert.equal(db.get(wallet).cash,1e6);
 const inspect=async()=>{
  const {fitted}=await store.load(uid,plate),work=await works.read(uid,plate);
  return {...currentParts(db.get(w),db.get(project),fitted,work,transmission),modelId,plate,transmission,engine:'stock',fitted,work};
 };
 let total=0;
 for(const part of originals){
  const d=await stock(uid,plate,'buy',part.part,db.get(project).spareRevision);
  const item=toteSpares(d).find(p=>p.part===part.part);
  await installEnginePart({...o,item,snapshot:await inspect()});total+=part.price;
 }
 for(const part of goods){
  const venue=factory?'town':shop;
  const r=await ripco.purchase(uid,modelId,part.id,venue,part.price);total+=part.price;
  assert.equal(r.stock.length,1);const item=r.stock[0];
  assert(classifyInventoryPart(item));assert.equal(item.condition,100);
  if(part.kind==='plug')await service.operate(uid,plate,modelId,'plug','fit',item.stockId);
  else await installEnginePart({...o,item,snapshot:await inspect()});
 }
 for(const part of offersForShop){
  assert.equal(part.price,range.find(p=>p.id===part.id).price);
  assert(partNote(part),part.name);assert(drawing(artKey({...part,componentType:undefined})),part.name);
  assert(partKg(part,{modelId,transmission})>0,part.name);
  const instanceId=crypto.randomUUID();
  await store.purchase(uid,{...quote(part),instanceId});total+=part.price;
  await store.purchase(uid,{...quote(part),instanceId});
  const inventory=(await store.load(uid,plate)).inventory;
  const found=inventory.find(x=>x.id===instanceId);assert(classifyInventoryPart(found),found.name);
  if(part.requiresTubs){
   await assert.rejects(store.fit(uid,plate,instanceId),/wheel tubs/);
   const car={plate,modelId},tubs=(await works.order(uid,car)).items.find(p=>p.slot==='tubs');
   assert.equal(tubs.price,2950);
   await works.order(uid,car,{...tubs,plate});total+=tubs.price;
   await assert.rejects(works.order(uid,car,{...tubs,plate}));
  }
  await store.fit(uid,plate,instanceId);
 }
 assert.equal(db.get(wallet).cash,1e6-total);
 const ctx=await inspect(),check=(await service.load(uid,plate,modelId)).inspection;
 assert.equal(!!check.sparkPlug.iridium,!factory);
 const installed=installedParts(ctx,{sparkPlug:check.sparkPlug});
 assert.equal(installed.length,shop==='raceworks'?22:21+suspensionSlots.length);
 for(const slot of suspension){
  const matching=installed.filter(p=>p.slot===slot);
  assert.equal(matching.length,suspensionSlots.includes(slot)?1:0);
  if(matching.length)assert.equal(ctx.bindings[slot].id,matching[0].id);
  else assert(!Object.hasOwn(ctx.bindings,slot));
 }
 assert.equal(ctx.fitted.length,new Set(offersForShop.map(p=>p.slot)).size);
 assert.equal(factorySpares(db.get(w),ctx.fitted,'stock').length,ctx.fitted.length-suspensionSlots.length);
 assert.equal(ctx.conditions.tyres,1);
 const params={modelId,transmission,plate,laneId:'left'};
 const base=buildOfflineStarter(params),built=buildOfflineStarter({...params,work:ctx.work,upgrades:ctx.fitted,conditions:ctx.conditions});
 if(factory){
  assert.equal(base.weights.kg,built.weights.kg);
  assert.deepEqual(base.spec.engine.torqueCurve,built.spec.engine.torqueCurve);
 }else{
  // The automatic VX's Rookline gains and reductions cancel exactly.
  const expected=ctx.fitted.reduce((sum,item)=>sum+item.massDelta,base.weights.kg);
  assert.equal(built.weights.kg,Number(expected.toFixed(3)));
  assert.equal(built.spec.engine.designBmepPa,base.spec.engine.designBmepPa*(shop==='raceworks'?1.32:1));
  assert(built.spec.engine.damage.pistons.limit>base.spec.engine.damage.pistons.limit);
  if(shop==='raceworks')assert.equal(built.spec.powertrain.transmission.shiftTimeS,base.spec.powertrain.transmission.shiftTimeS);else assert(built.spec.powertrain.transmission.shiftTimeS<base.spec.powertrain.transmission.shiftTimeS);
 }
 const wear=createWearStore({...o,storage:null});
 await wear.save(ctx,{'rear-brake':.6,gearbox:.5,bearings:.4,headGasket:.75});
 const damaged=await inspect();
 assert.equal(damaged.conditions['front-brake'],1);assert.equal(damaged.conditions['rear-brake'],.6);
 const rows=replacementPlan(damaged,[],check,true);
 const bill=rows.find(p=>p.slot==='rear-brake');
 assert.equal(bill.base,Math.ceil(bill.retail*.4));
 assert.equal(bill.total,bill.base+Math.ceil(bill.base*.2));
 const balanceBefore=db.get(wallet).cash;
 await assert.rejects(newPart(o,{...bill,total:bill.total-1}));
 assert.equal(db.get(wallet).cash,balanceBefore);
 await newPart(o,bill);
 assert.equal(db.get(wallet).cash,balanceBefore-bill.total);
 assert.equal((await inspect()).conditions['rear-brake'],1);
 const matched=replacementPlan(await inspect(),[],check,'garage').find(r=>r.slot==='bearings');
 assert(matched.garage&&matched.total===matched.base);
 const before=db.get(wallet).cash;
 await newPart(o,matched);
 const fresh=await inspect();
 assert.equal(fresh.conditions.bearings,1);
 assert.equal(db.get(wallet).cash,before-matched.base);
 assert.equal(fresh.fitted.find(p=>p.fittedSlot==='bearings')?.catalogId??'',matched.catalogId);
 await assert.rejects(newPart(o,matched));
 const plugKey='vehicleService/'+plate+'/items/plug',previous=db.get(plugKey);
 if(previous?.installed){
  db.set(plugKey,{...previous,condition:45});
  const info=(await service.load(uid,plate,modelId)).inspection;
  const plugs=replacementPlan(fresh,[],info,'garage').find(r=>r.slot==='plug');
  await newPart(o,plugs);
  assert.equal(db.get(plugKey).condition,100);
  if(plugs.plugId)assert.equal(db.get(plugKey).stockId,plugs.plugId);
 }
 const car={plate,modelId},jobs=await works.order(uid,car);
 const swap=jobs.items.find(p=>p.slot==='swap');
 const converted=await works.order(uid,car,{...swap,plate});
 assert.equal(converted.returnedIds.length,shop==='raceworks'?1:2);
 const after=await store.load(uid,plate);
 assert(!after.fitted.some(p=>['gearbox','coupler'].includes(p.slot)));
 if(shop!=='raceworks')assert(after.inventory.some(p=>!p.fittedPlate&&p.slot==='gearbox'&&p.condition===50));
}
console.log('C&S exclusive blocks, every store, 3 cars and both boxes passed. Checked pricing, purchase replay, fitment, saved wear, upgrades, axle isolation, repairs and conversions.');
// The old pad kit has one inventory ID shared by two axles.
db.clear();db.set(wallet,{id:'01',transmission:'automatic',cash:5000,rep:0});
const oldKit=CATALOG.find(p=>p.slot==='brake-pads'&&fits(p,'01','automatic'));
db.set('partsCatalog/'+oldKit.id,oldKit);
const store=createPerformanceStore({sdk,auth,db});
async function buyAndFit(p){
 const instanceId=crypto.randomUUID();
 await store.purchase(uid,{id:p.id,expectedPrice:p.price,shop:p.shopId,instanceId});
 await store.fit(uid,plate,instanceId);return instanceId;
}
await assert.rejects(store.purchase(uid,{id:oldKit.id,expectedPrice:oldKit.price,shop:oldKit.shopId}),/range has changed/);
const kit=crypto.randomUUID();
db.set('upgradeStock/'+uid+'/items/'+kit,{catalogId:oldKit.id,condition:100,paidPrice:oldKit.price,purchasedAt:1,fittedPlate:'',fittedSlot:''});
await store.fit(uid,plate,kit);
for(const slot of ['front-brake','rear-brake'])await buyAndFit(range.find(p=>p.slot===slot&&p.factory&&fits(p,'01','automatic')));
const axles=await store.load(uid,plate);
assert.equal(axles.fitted.length,2);
assert.equal(axles.inventory.find(p=>p.id===kit).fittedPlate,'');
const restored=await store.fit(uid,plate,kit);
assert.equal(restored.fitted.length,1);assert.equal(restored.fitted[0].id,kit);
assert.equal(restored.inventory.filter(p=>p.fittedPlate==='').length,2);
// Existing saves may have sold both factory brakes as one set.
db.set(w,{epoch:1,health:{'front-brake':0,'rear-brake':0},removed:{
 'vacant-front-brake':{sold:true},'vacant-rear-brake':{sold:true}}});
const at=slot=>restored.inventory.find(p=>p.slot===slot);
const front=at('front-brake'),rear=at('rear-brake');
const cash=db.get(wallet).cash;
const saved=id=>db.get('upgradeStock/'+uid+'/items/'+id);
Object.assign(saved(kit),{health:73333333,condition:74});
for(const [first,other] of [[front,rear],[rear,front]]){
 Object.assign(saved(other.id),{condition:0,health:0});
 await assert.rejects(store.fit(uid,plate,first.id),new RegExp('working '+other.slot.split('-')[0]+' brakes'));
 assert.equal(saved(kit).fittedPlate,plate);
 assert.equal(saved(first.id).fittedPlate,'');
 Object.assign(saved(other.id),{condition:95,health:94876543});
 const split=await store.fit(uid,plate,first.id);
 assert.equal(split.pairedBrake,other.name);
 assert.deepEqual(split.fitted.map(p=>p.id).sort(),[front.id,rear.id].sort());
 assert.equal(saved(kit).health,73333333);
 assert.equal(saved(kit).fittedPlate,'');
 assert.equal(saved(other.id).health,94876543);
 assert.equal(split.profile.cash,cash);
 assert.equal(factorySpares(db.get(w),split.fitted,'stock').length,0);
 await assert.rejects(store.fit(uid,plate,first.id,true),/Original part unavailable/);
 assert.equal((await store.fit(uid,plate,kit)).fitted.length,1);
}
console.log('One-step brake swaps from either axle, failed partner, wear, cash and old kit return passed.');
const shop=createShopStore({sdk,auth,db});
await assert.rejects(shop.purchase(uid,'01','shop-plug-v8'));
await assert.rejects(shop.purchase(uid,'01','shop-vanta-v6','town'));
await assert.rejects(shop.purchase(uid,'01','shop-plug-v6','raceworks'));
await assert.rejects(shop.purchase(uid,'01','shop-pack-v6','town',35));
const pack=await shop.purchase(uid,'01','shop-pack-v6');
assert.equal(pack.stock.length,5);
await assert.rejects(shop.purchase(uid,'01','shop-vanta-v6','vanta',85),/Offer changed/);
const plugs=await shop.purchase(uid,'01','shop-vanta-v6','vanta',132);
const service=createServiceStore({sdk,auth,db});
const fit=id=>service.operate(uid,plate,'01','plug','fit',id);
await fit(plugs.stock[0].stockId);
const swapped=await fit('shop-plug-v6');
assert.match(swapped.returned.name,/Vanta Arcflash I5.*0.5 mm iridium/);
assert.equal(swapped.returned.name,plugs.stock[0].name);
await fit(swapped.returned.stockId);
assert.equal((await service.load(uid,plate,'01')).inspection.sparkPlug.iridium,true);
console.log('Original pad kits, individual axles, service unlocks, wrong-shop rejections and iridium plug swaps passed.');
