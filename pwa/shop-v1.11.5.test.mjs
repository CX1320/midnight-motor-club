// Offline check of the production shop handlers. Each column has a simulated
// content height, allowing paging and resizing without a browser or an account.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as catalog from './engine-store-v1.11.3.mjs';
import {ALL} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {CATALOG,SHOPS,fits} from '../graphics-overhaul/physics/performance-catalog.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const game=read('../graphics-overhaul/game-v1.11.5.js'),html=read('../index.html');
const section=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)));
const code=section('function partRow(','function renderPartDetails(')+section('let shopItems=','function recordedVehicleFaults(');
class Node {
 children=[];attributes={};clientHeight=240;
 style={setProperty:(k,v)=>this.pitch=parseInt(v)};
 classList={add(){}};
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
const nodes=Object.fromEntries(Array.from(html.matchAll(/id="(shop(?:-[\w-]+)?)"/g),m=>[m[1],new Node()]));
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
 loadShop:async()=>({profile,items:[{id:'shop-pack',name:'Consumables Pack',price:120,type:'Service packs',contents:[]}]}),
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
for(const venue of ['',...Object.keys(SHOPS)]){
 await shop.open(venue);
 tap(groups,'Engine');const engine=labels(types);
 tap(types,'Engine block');assert(buy.disabled);assert.equal(items.children[0].textContent,'No compatible stock available.');
 tap(groups,'Cooling');
 assert.deepEqual([...engine,...labels(types)],catalog.tabs);
 assert(!labels(groups).includes('Other'));
}
await shop.open('');tap(groups,'Service');assert.equal(buy.textContent,'Buy $120');
assert.deepEqual(sales,[]);await shop.buy();assert.deepEqual(sales.pop(),['town','shop-pack']);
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
 assert.deepEqual(visited.sort(),[...stock,...catalog.offers(project)].map(p=>p.name).sort());
 tap(groups,'Drivetrain');
 assert(labels(types).includes(transmission==='automatic'?'Torque converters':'Clutches'));
 tap(groups,'Intake & exhaust');tap(types,'Headers');
 const header=stock.filter(p=>p.family==='exhaust')[1];
 tap(items,header.name);assert.equal(buy.textContent,'Buy $'+header.price);
 assert.deepEqual(sales,[]);await shop.buy();assert.deepEqual(sales.pop(),[venue,header.id]);
}
tap(groups,'Engine');tap(types,'Engine block');
const first=catalog.offers(project)[0];
tap(items,first.name);await shop.buy();assert.deepEqual(sales.pop(),['buy',first.part,7]);
for(const h of [65,123,158,198,210,310,550]){
 for(const list of lists){list.clientHeight=h;shop.resize(list)}
 check();
 for(const list of [items,types,groups]){
  if(list.nav.hidden)continue;
  const [prev,,next]=list.nav.children;
  const before=list.querySelector();
  next.onclick();check();assert(!prev.disabled);assert.notEqual(list.querySelector(),before);
  prev.onclick();check();
 }
}
assert.deepEqual(sales,[]);
profile.cash=1;await shop.open('');assert(buy.disabled);await shop.buy();assert.deepEqual(sales,[]);
profile.cash=500;failed=[{id:'factory-filter',name:'Stock air filter',price:11}];
await shop.open('pits');assert.deepEqual(labels(groups),['Replacements']);assert.equal(buy.textContent,'Replace $11');
await shop.buy();assert.deepEqual(sales,[['pits','factory-filter']]);assert(buy.disabled);assert.equal(groups.children.length,0);
console.log('PASS: four shops, both transmissions, discovery, full stock coverage, paging, prices, purchase routing, low cash and pits.');
