// Offline check of the production shop handlers. Each column has a simulated
// content height, allowing paging and resizing without a browser or an account.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shopCatalog,createShopStore} from './ripco-v1.13.2.mjs';
import {createServiceStore} from './service-v1.13.1.mjs';
import * as catalog from './engine-store-v1.13.1.mjs';
import {ALL} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {CATALOG,SHOPS,fits} from '../graphics-overhaul/physics/performance-catalog.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const game=read('../graphics-overhaul/game-v1.13.2.js'),html=read('../index.html');
const section=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
const code=section('function partRow(','function renderPartDetails(')+section('let shopItems=','function recordedVehicleFaults(');
class Node {
 get ownerDocument(){return document}
 addEventListener(event,fn){this["on"+event]=fn}
 children=[];attributes={};clientHeight=240;
 style={setProperty:(k,v)=>this.pitch=parseInt(v)};
 classList={add(){},toggle(){}};
 nav={children:[{},{},{}]};
 parentElement={querySelector:()=>this.nav};
 setAttribute(k,v){this.attributes[k]=v}
 getAttribute(k){return this.attributes[k]}
 replaceChildren(){this.children=[]}
 append(n){this.children.push(n)}
 querySelector(){return this.children.find(n=>n.getAttribute('aria-pressed')==='true')}
 focus(){assert(!this.hidden)}
 click(){assert(!this.disabled);this.onclick()}
}
const nodes=Object.fromEntries(Array.from(html.matchAll(/id="((?:shop|parts?)(?:-[\w-]+)?)"/g),m=>[m[1],new Node()]));
const document={getElementById:id=>nodes[id],createElement:()=>new Node()};
const groups=nodes['shop-groups'],types=nodes['shop-types'],items=nodes['shop-items'],buy=nodes['shop-buy'];
const lists=[groups,types,items],labels=list=>list.children.map(n=>n.children[0]?.textContent);
function check(){
 for(const list of lists){
  assert(list.children.filter(n=>!n.hidden).length*list.pitch<=list.clientHeight||!list.children.length);
  if(list.querySelector())assert.equal(list.querySelector().hidden,false);
 }
}
function tap(list,name){
 const row=list.children[labels(list).indexOf(name)];
 assert(row&&!row.hidden,'Missing visible row '+name);
 row.click();check();
}
const profile={id:'03',transmission:'manual',cash:500};
let project={parts:[]},failed=[],sales=[];
const account={
 loadPerformanceShop:async id=>({profile,items:id==='pits'?failed:CATALOG.filter(p=>p.shopId===id&&fits(p,profile.id,profile.transmission))}),
 loadShop:async()=>({profile,project,items:shopCatalog(profile.id,'town',project)}),
 engineProject:async(method,id,rev)=>{
  if(method==='buy')sales.push([method,id,rev]);
  return project;
 },
 purchasePerformanceItem:async(p,id)=>{sales.push([id,p.id]);return {profile}},
 purchaseShopItem:async(id,venue)=>{sales.push([venue,id]);return {profile}}
};
const shop=new Function('document','window','engineCatalog','profile',`
 const $=id=>document.getElementById(id),scene='shop',selected={id:profile.id,name:'Hyundai Excel X3'};
 let state=profile,busy=false;
 const ownedSpareParts=()=>[],validSave=()=>true,write=()=>{},hud=()=>{},refreshAfterTrade=()=>{},drawFrontPreview=()=>{};
 ${code}
 return {open(id){shopOrigin=id==='pits'?'service':'map';performanceShop=id==='pits'?'':id;return loadShop()},
  buy:buyShopItem,resize:layoutShopColumn};
`)(document,{MMCAccount:account},catalog,profile);
await shop.open('');
assert.deepEqual(labels(groups),['Service consumables','4 cylinder parts']);
assert(!labels(types).includes('Service packs'));tap(groups,'Service consumables');tap(types,'Service packs');assert.equal(buy.textContent,'Buy $120');
assert.deepEqual(sales,[]);await shop.buy();assert.deepEqual(sales.pop(),['town','shop-pack-i4']);
project={parts:['ls/block','coyote/block','barra/pistons'],spareRevision:7};
await shop.open('');
tap(groups,'V8 parts');assert.deepEqual(labels(types),['Short block']);
assert.deepEqual(labels(items),['V8 · Engine block']);
tap(groups,'Straight six parts');assert.deepEqual(labels(items),['Straight six · Piston set']);
assert(!labels(groups).includes('V6 parts'));
tap(groups,'V8 parts');await shop.buy();assert.deepEqual(sales.pop(),['buy','v8/block',7]);
project={parts:[...ALL],spareRevision:7};
for(const transmission of ['automatic','manual'])for(const venue of Object.keys(SHOPS)){
 profile.transmission=transmission;
 await shop.open(venue);
 const stock=(await account.loadPerformanceShop(venue)).items;
 const visited=[];
 for(const group of labels(groups)){
  tap(groups,group);
  for(const type of labels(types)){
   tap(types,type);visited.push(...labels(items));
  }
 }
 assert.deepEqual(visited.sort(),[...stock].map(p=>p.name).sort());
 tap(groups,'Drivetrain');
 assert(labels(types).includes(transmission==='automatic'?'Torque converters':'Clutches'));
 tap(groups,'Intake & exhaust');tap(types,'Headers');
 const header=stock.filter(p=>p.family==='exhaust')[1];
 tap(items,header.name);assert.equal(buy.textContent,'Buy $'+header.price);
 assert.deepEqual(sales,[]);await shop.buy();assert.deepEqual(sales.pop(),[venue,header.id]);
}
await shop.open('');
tap(groups,'V8 parts');tap(types,'Short block');
assert.equal(types.children[0].children.length,1);
assert.equal(items.children[0].children[1].textContent,'$120');
for(const h of [65,123,158,198,210,310,550]){
 for(const list of lists){list.clientHeight=h;shop.resize(list)}
 check();
 for(const list of [items,types,groups]){
  if(list.nav.hidden)continue;
  const [prev,,next]=list.nav.children;
  if(next.disabled)prev.onclick();
  const before=list.querySelector();
  next.onclick();check();assert(!prev.disabled);assert.notEqual(list.querySelector(),before);
  prev.onclick();check();
 }
}
assert.deepEqual(sales,[]);
profile.cash=1;await shop.open('');assert(buy.disabled);await shop.buy();assert.deepEqual(sales,[]);
profile.cash=500;failed=[{id:'failed-header',name:'Exhaust header',price:11}];
await shop.open('pits');assert.deepEqual(labels(groups),['Replacements']);assert.equal(buy.textContent,'Replace $11');
await shop.buy();assert.deepEqual(sales,[['pits','failed-header']]);assert(buy.disabled);assert.equal(groups.children.length,0);
console.log('PASS: four shops, both transmissions, discovery, full stock coverage, paging, prices, purchase routing, low cash and pits.');

const offer=CATALOG.find(p=>fits(p,profile.id,profile.transmission)&&p.family==='tyres');
assert(!read('account-v1.13.2.js').includes('budgetOffers')&&!game.includes('budgetUpgrade'));
// Totes start inside the chosen category. Exercise an inventory larger than
// the old fixed 35-row page, changes of screen size, trades and the last fit.
const inventory=[],fitted=[],sold=[];
const toteAccount={getOwnedSpareParts:()=>inventory,fitPerformanceItem:async id=>{
 fitted.push(id);inventory.splice(inventory.findIndex(p=>p.id===id),1);
}};
const toteCode=section('const PART_TYPES=',"// Shops use the selected vehicle")+section('function layoutShopColumn(','const shopListIds=')+section('function focusList(','async function loadShop(');
const tote=new Function('document','window','engineCatalog','sold',`
 const $=id=>document.getElementById(id),selected={name:'Excel'},write=()=>{},hud=()=>{},engineUI={sellSpare:p=>sold.push(p.id)};
 let busy=false,state={id:'03',cash:500,transmission:'manual'},scene='parts';
 function show(name){scene=name;}
 ${toteCode}
 return {open(category){scene='parts';requestedPartCategory=category;openParts()},scene:()=>scene,fit:fitFromTote,refresh:refreshAfterTrade,resize:layoutShopColumn};
`)(document,{MMCAccount:toteAccount},catalog,sold);
const left=nodes['part-types'],right=nodes['part-items'];
inventory.push(...catalog.toteSpares({spares:Object.fromEntries(ALL.map(id=>[id,3]))}).map(p=>({...p,quantity:3})));
left.clientHeight=90;right.clientHeight=65;
tote.open('Engine');
assert.equal(nodes['parts-total'].textContent,ALL.length*3+' stored');
assert.equal(left.children[0].children[1].textContent,'12');
assert.equal(right.children[0].children[1].textContent,'3');
assert(!left.nav.hidden&&!right.nav.hidden);
left.nav.children[2].onclick();right.nav.children[2].onclick();
const current=right.querySelector().children[0].textContent;
assert.equal(right.querySelector().children[0].textContent,current);assert.equal(right.querySelector().children.length,2);
right.querySelector().click();assert(right.querySelector().children[2].textContent.length>15);
right.querySelector().click();assert.equal(right.querySelector().children.length,2);
for(const list of [left,right]){
 list.clientHeight=400;tote.resize(list);
 assert(list.nav.hidden);assert.equal(list.querySelector().hidden,false);
}
assert.equal(right.querySelector().children[0].textContent,current);
nodes['part-sell'].click();assert.equal(sold.length,1);
inventory.find(p=>p.id===sold[0]).quantity--;tote.refresh();
assert.equal(nodes['parts-total'].textContent,ALL.length*3-1+' stored');
inventory.push({id:'oil',name:'Budget oil',type:'Fluid',category:'Consumables',quantity:5,volumeLitres:5});
tote.open('Consumables');assert.equal(nodes['parts-total'].textContent,'6 stored');
assert.equal(right.children[0].children[1].textContent,'5 L × 5');
for(let i=0;i<47;i++)inventory.push({id:'tyre'+i,category:'Wheels & tyres',type:'Drag tyres',name:'Drag '+String(i).padStart(2,'0'),condition:100,source:'upgradeStock',quantity:1});
right.clientHeight=115;tote.open('Wheels & tyres');
const visible=new Set();
for(;;){
 const shown=right.children.filter(n=>!n.hidden);
 assert(shown.length*right.pitch<=right.clientHeight);
 for(const row of shown)visible.add(row.children[0].textContent);
 if(right.nav.children[2].disabled)break;
 right.nav.children[2].onclick();
}
assert.equal(visible.size,47);
right.children.at(-1).click();assert.deepEqual(fitted,[]);
await tote.fit();assert.deepEqual(fitted,['tyre46']);
assert.equal(nodes['parts-total'].textContent,'46 stored');
inventory.splice(0,inventory.length,inventory.at(-1));tote.refresh();await tote.fit();
assert.equal(tote.scene(),'garage');
assert(!html.includes('data-parts-scroll')&&!html.includes('Discount Auto Parts'));
console.log('PASS: Ownership-gated Ripco parts, supplier purchase routing, shop counts hidden, tote counts, 47 items, resize, selling and fitting.');

// Exercise the real supplier transaction and the resulting owned tyre fit
// with a local Firestore substitute. No player account or network access.
const {createPerformanceStore}=await import('./performance-store-v1.13.1.mjs');
const uid='test',plate='TST-123',playerKey='profiles/'+uid;
const db=new Map([[playerKey,{...profile,cash:500,rep:0}],...CATALOG.map(p=>['partsCatalog/'+p.id,p])]);
const snap=k=>({id:k.split('/').at(-1),exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const path=(_, ...p)=>p.join('/');
const sdk={
 doc:path,collection:path,getDocFromServer:snap,serverTimestamp:()=>1,
 getDocsFromServer:k=>({docs:[...db.keys()].filter(x=>x.startsWith(k+'/')).map(snap)}),
 runTransaction:(_,fn)=>fn({get:snap,set:(k,v)=>db.set(k,v),update:(k,v)=>db.set(k,{...db.get(k),...v})})
};
const store=createPerformanceStore({sdk,db,auth:{currentUser:{uid}}});
const before=await store.load(uid,plate,{includeCatalog:true});
assert(before.offers.some(p=>p.id===offer.id));
const order={id:offer.id,expectedPrice:offer.price,shop:offer.shopId,instanceId:'supplier_order_001'};
await assert.rejects(store.purchase(uid,{...order,expectedPrice:1}),/Offer changed/);
await store.purchase(uid,order);await store.purchase(uid,order);
const after=await store.load(uid,plate);
assert.equal(after.profile.cash,500-offer.price);
assert.equal(after.inventory.length,1);
assert.equal(after.inventory[0].catalogId,offer.id);
assert.equal(after.inventory[0].fittedPlate,'');
const fittedTyres=await store.fit(uid,plate,order.instanceId);
assert.equal(fittedTyres.fitted[0].catalogId,offer.id);
assert.equal((await store.fit(uid,plate,order.instanceId,true)).fitted.length,0);
console.log('PASS: supplier purchase, price verification, retry, inventory, fit and remove with simulated persistence.');

const auth={currentUser:{uid}},engine=catalog.createEngineStore({sdk,db,auth,modelId:profile.id,random:()=>0});
const ripco=createShopStore({sdk,db,auth}),service=createServiceStore({sdk,db,auth});
db.get(playerKey).cash=5000;
const act=(...args)=>engine(uid,plate,...args);
for(const model of ['01','02','03']){
 const fresh={parts:[]};
 const type=model==='01'?'v6':'i4';
 assert.equal(catalog.offers(fresh,model).length,11);
 assert(catalog.offers(fresh,model).every(p=>p.part.startsWith(type+'/')));
 assert.deepEqual(shopCatalog(model).map(p=>p.layout),[type]);
}
await assert.rejects(act('buy','v8/block',0));
await assert.rejects(ripco.purchase(uid,profile.id,'shop-pack-v8'));
assert.equal(db.get(playerKey).cash,5000);
const first=await act('buy','i4/pistons',0);
assert.deepEqual(first.parts,[]);assert.equal(first.cash,4940);
await assert.rejects(act('buy','i4/pistons',0));
await act('begin','a');const found=await act('claim','a');
assert.deepEqual(found.parts,['ls/block']);
assert.equal(catalog.offers(found,profile.id).length,12);
await assert.rejects(act('buy','v8/cams',1));
await assert.rejects(ripco.purchase(uid,profile.id,'shop-pack-v8'));
await act('buy','v8/block',1);await act('sell','v8/block',2);
const restored=await act();
assert(catalog.offers(restored,profile.id).some(p=>p.part==='v8/block'));
assert.deepEqual(restored.parts,['ls/block']);
assert.equal(restored.spares['v8/block'],0);
const history=db.get('engineProjects/'+uid);
history.parts=[...ALL];history.spares['ls/block']=1;
const full=await act();assert.equal(catalog.offers(full,'01').length,44);
assert.equal(catalog.offers(full,'03').length,33);
assert.equal(catalog.toteSpares(full).find(p=>p.part==='ls/block').quantity,1);
await act('sell','ls/block',3);
await assert.rejects(act('buy','ls/block',4));
await ripco.purchase(uid,profile.id,'shop-pack-v8');
await assert.rejects(service.operate(uid,plate,profile.id,'plug','fit','shop-plug-v8'),/Different engine/);
await ripco.purchase(uid,profile.id,'shop-pack-i4');
await service.operate(uid,plate,profile.id,'plug','fit','shop-plug-i4');
assert.equal(db.get('serviceStock/'+uid+'/items/shop-plug-v8').quantity,1);
assert.equal(db.get('serviceStock/'+uid+'/items/shop-plug-i4').quantity,0);
await service.operate(uid,plate,profile.id,'filter','fit','shop-filter-i4');
const removed=await service.operate(uid,plate,profile.id,'filter','remove');
assert.equal(removed.returned.layout,'i4');
assert.equal(db.get('oilStock/'+uid+'/items/shop-oil').quantity,2);
assert.equal(db.get('serviceStock/'+uid+'/items/shop-coolant').quantity,2);
assert.equal((await store.load(uid,plate,{pits:true})).replacements.length,0);
assert.equal(store.replace,undefined,'no same-instance repairs');
assert.throws(()=>shopCatalog(profile.id,'pits'));
const second='swap',swapPlate='CAR-111';
db.set('profiles/'+second,{...profile,id:'01',cash:1000});
db.set('engineProjects/'+second,{plate:swapPlate,installed:'stock',parts:ALL.filter(k=>k.startsWith('ls/'))});
const swapAuth={currentUser:{uid:second}},swapStore=catalog.createEngineStore({sdk,db,auth:swapAuth,modelId:'01'});
await swapStore(second,swapPlate,'fit','ls','stock');
const saved=await swapStore(second,swapPlate,'fit','stock','ls');
assert.deepEqual(shopCatalog('01','town',saved).map(p=>p.layout),['v6','v8']);
assert.equal(catalog.offers(saved,'01').length,22);
console.log('PASS: starter and discovery unlocks, sale persistence, legacy spares, stock fitment and pit restrictions.');
const mapButton=html.match(/<button id="budget-shop-map"[^>]*>([\s\S]*?)<\/button>/)[1];
assert.match(mapButton,/^<span class="map-shop-bubble"[^>]*><img src="pwa\/ripco-v1\.11\.6\.webp"[^>]*><\/span>$/);
assert.match(html,/id="budget-shop-map"[^>]*aria-label="Ripco — Torino"/);
assert.match(read('shop-v1.13.1.css'),/#budget-shop-map \.map-shop-bubble\{[^}]*overflow:hidden/);
assert.match(game,/\$\('budget-shop-map'\)\.addEventListener\('click'.*show\('shop'\)/);
console.log('PASS: Ripco logo sits inside the town-map ring, with keyboard and controller focus.');
