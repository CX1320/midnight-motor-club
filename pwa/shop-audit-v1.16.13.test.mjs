import assert from 'node:assert/strict';
import {buyAndInstall} from './shop-install-v1.16.13.mjs';
import {createPerformanceStore} from './performance-store-v1.16.11.mjs';
import {createRaceworks} from './raceworks-store-v1.16.11.mjs';
import {range,fits,SHOPS} from '../graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs';
import {createShopStore,shopCatalog,plugOffer} from './ripco-v1.16.12.mjs';
import {offers} from './engine-store-v1.16.12.mjs';
import {factoryMotors} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
const plate='ZER-485',uid='u',cash=447950,auth={currentUser:{uid}},wallet='profiles/u';
const db=new Map();
const snap=k=>({id:k.split('/').pop(),exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const sdk={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),serverTimestamp:()=>5,getDocFromServer:snap,
 getDocsFromServer:k=>({docs:[...db.keys()].filter(i=>i.startsWith(k+'/')).map(snap)}),
 runTransaction:async(_,fn)=>{
 const old=structuredClone(db);
 try{return await fn({get:snap,set:(k,v)=>db.set(k,v),delete:k=>db.delete(k),update:(k,v)=>{assert(db.has(k));db.set(k,{...db.get(k),...v})}})}
 catch(e){db.clear();for(const [k,v] of old)db.set(k,v);throw e}
 }};
function fresh(id='01',transmission='automatic',work={}){
 db.clear();db.set(wallet,{id,transmission,cash,rep:57});db.set('starterVehicles/u',{plate,modelId:id});
 db.set('raceworks/'+plate,{work});db.set('engineProjects/u',{plate,parts:[],installed:'stock'});
 return {uid,auth,plate,modelId:id,sdk,db};
}
let count=0,failures=[],jobs=0;
const combos=['01','02','03'].flatMap(id=>['automatic','manual'].map(box=>[id,box]));
for(const item of range.filter(x=>!x.adderKind)){
 try{
  const [id,box]=combos.find(([i,t])=>fits(item,i,t));
  const ctx=fresh(id,box,{tubs:1});
  const store=createPerformanceStore(ctx);
  const buy=async p=>{const receipt=crypto.randomUUID();await store.purchase(uid,{shop:p.shopId,id:p.id,expectedPrice:p.price,instanceId:receipt});return receipt};
  if(item.requiredMotor&&!item.blockMotor){
   const block=range.find(p=>p.blockMotor===item.requiredMotor);
   if(block)await store.fit(uid,plate,await buy(block));
   else {
    assert.equal(item.requiredMotor,'ls');
    const instanceId='legacy-ls-receipt-001';
    db.set('upgradeStock/u/items/'+instanceId,{catalogId:'mm12_raceworks_ls_block',condition:100,fittedSlot:'block',fittedPlate:plate});
    db.set('vehicleBuilds/'+plate+'/slots/block',{instanceId});
    db.set('engineProjects/u',{plate,parts:[],installed:'ls',swapBlock:{motor:'ls',instanceId,previous:'stock'}});
   }
  }
  const price=db.get(wallet).cash;
  const result=await buyAndInstall(ctx,item,item.shopId);
  assert.equal(result.cash,price-item.price-Math.ceil(item.price/10));
  assert((await store.load(uid,plate)).fitted.some(p=>p.catalogId===item.id));count++;
 }catch(e){failures.push([item.id,e.message])}
}
for(const [id,box] of combos){
 const ctx=fresh(id,box),works=createRaceworks(ctx),vehicle={plate,modelId:id};
 for(const row of (await works.order(uid,vehicle)).items.filter(p=>!p.installed)){
  fresh(id,box);
  try{
   const ratios=({stall:[3100],delay:[120],diff:[377],2:[185,100],3:[247,146,100],5:[345,219,145,100,80]})[row.editor];
   const result=await works.order(uid,vehicle,{...row,plate,ratios});
   assert.equal(result.profile.cash,cash-row.price);assert.notEqual((await works.read(uid,plate))[row.slot],undefined);jobs++;
  }catch(e){failures.push([id,box,row.id,e.message])}
 }
}
for(const id of ['01','02','03']){
 const ctx=fresh(id),project=db.get('engineProjects/u');
 for(const item of [...shopCatalog(id,'town',project),...offers(project,id),...Object.keys(SHOPS).filter(s=>s!=='ripco').map(s=>plugOffer(id,project,s))]){
  fresh(id);
  try{
   if(item.contents){const result=await createShopStore(ctx).purchase(uid,id,item.id,'town',item.price);assert.equal(result.stock.length,5)}
   else{
    const snapshot={engine:'stock',epoch:0,bindings:{[item.componentType??'headGasket']:true}};
    const result=await buyAndInstall(ctx,item,item.shopId??'ripco',snapshot);
    assert.equal(result.cash,cash-item.price-Math.ceil(item.price/10));
   }
   count++;
  }catch(e){failures.push([id,item.id,e.message])}
 }
}
for(const [crate,m] of Object.entries(factoryMotors)){
 const ctx=fresh();
 try{await buyAndInstall(ctx,{crate,price:m.price,id:'crate-'+crate},'raceworks');assert.equal(db.get('engineProjects/u').installed,crate);count++}
 catch(e){failures.push([crate,e.message])}
}
console.log({count,jobs,failed:failures.length},failures.slice(0,14));assert.equal(failures.length,0);
let kits=0,pieces=0;
for(const item of range.filter(x=>x.adderKind)){
 const [id,box]=combos.find(([i,t])=>fits(item,i,t));
 const ctx=fresh(id,box),store=createPerformanceStore(ctx);
 if(item.requiredMotor)db.get('engineProjects/u').swapBlock={motor:item.requiredMotor};
 const args=[uid,plate,item.shopId,item.id],quote=await store.kit(...args);
 let cost=0;
 for(const piece of quote.parts){
  await store.buyPiece(...args,piece.key);cost+=piece.price;pieces++;
 }
 const result=await store.installKit(...args);
 assert.equal(result.profile.cash,cash-cost);assert(result.installed);kits++;
}
console.log({kits,pieces});
const ctx=fresh();
const wide=range.find(p=>p.requiresTubs&&fits(p,'01','automatic'));
await assert.rejects(buyAndInstall(ctx,wide,wide.shopId),/tubs/);
assert.equal(db.get(wallet).cash,cash);
assert(![...db.keys()].some(k=>k.startsWith('upgradeStock/')));
db.get(wallet).cash=wide.price;
await assert.rejects(buyAndInstall(ctx,wide,wide.shopId),/cash/);
assert.equal(db.get(wallet).cash,wide.price);
console.log('Incompatible fit and insufficient funds rollback passed');
