import assert from 'node:assert/strict';
import {range,resolveFitted,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.3.mjs';
import {classifyInventoryPart} from './part-catalog.mjs';
import {partKg} from './part-mass-v1.16.7.mjs';
import {buildOfflineStarter,MACCAS_TRACK,CASH_DAYS_TRACK,OFFLINE_TRACK} from './offline-starter-build-v1.16.7.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.7.mjs';
import {neutral} from './offline-race-v1.16.7.mjs';
import {passCondition} from './pass-condition-v1.16.0.mjs';
import {artKey,drawing} from '../../pwa/part-art-v1.16.0.mjs';
import {partNote} from '../../pwa/part-guide-v1.16.2.mjs';
import {plugOffer} from '../../pwa/ripco-v1.16.11.mjs';
import {currentParts} from '../../pwa/wear-v1.16.11.mjs';
import {suspensionSetup} from './suspension-shop-v1.14.1.mjs';
import {replacementPlan} from '../../pwa/replacements-v1.16.3.mjs';
import {loadRaceServiceSnapshot} from '../../pwa/race-service-v1.16.7.mjs';

const suppliers=['rookline','vanta','overpass'],plate='TST-118';
const entries=range.filter(p=>p.revision==='mm10'&&suppliers.includes(p.shopId));
const byId=id=>CATALOG_BY_ID.get(id);
const part=(catalogId,condition=100)=>({id:'instance-'+catalogId,catalogId,condition,fittedSlot:byId(catalogId).slot});
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
assert.equal(entries.length,369);
assert.equal(new Set(entries.map(p=>p.id)).size,entries.length);
for(const p of entries){
 assert.equal(p.revision,'mm10');
 assert.equal(p,byId(p.id));
 assert.equal(p.factory,false);
 assert(!['block','ecu'].includes(p.slot));
 assert(p.line&&p.name.startsWith(p.brand+' '+p.line+' · '),p.name);
 assert.doesNotMatch(p.name+' '+partNote(p),/\b(best|ideal|recommended|suggested|prepped|street|top pick|track|strip|tier|grade)\b/i);
 assert.equal(partNote(p),p.description);
 assert(drawing(artKey({...p,componentType:undefined})),p.id);
 assert(classifyInventoryPart(p),p.id);
 assert(Object.values(p.physics).length&&Object.values(p.physics).every(Number.isFinite),p.id);
}
const slots=['front-springs','rear-springs','front-shocks','rear-shocks'];
const mu=(spec,surface)=>Math.max(...spec.tyreDefinitions[spec.powertrain.axle+'Left'].tyreSpec.surfaces[surface].intact.driveMu.map(x=>x[1]));
let n=0,crosses=0;
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const opts={modelId,transmission,plate,laneId:'left'},front=modelId==='03';
 const items=entries.filter(p=>fits(p,modelId,transmission)),base=buildOfflineStarter(opts).spec;
 const id=(shop,key)=>'mm10_'+shop+'_'+modelId+'_'+key;
 assert.equal(new Set(items.map(p=>p.line)).size,items.length);
 for(const shop of suppliers)assert.equal(items.filter(p=>p.shopId===shop).length,37);
 const groups=new Map();
 for(const p of items){
  const variants=groups.get(p.slot)??new Set(),key=JSON.stringify(p.physics);
  assert(!variants.has(key),p.id+' duplicates another tuning');variants.add(key);groups.set(p.slot,variants);
  assert(partKg(p,opts)>0,p.id);
  const upgrades=[part(p.id)];
  if(p.requiresTubs)assert.throws(()=>buildOfflineStarter({...opts,upgrades}),/wheel tubs/);
  const {spec}=buildOfflineStarter({...opts,upgrades,work:p.requiresTubs?{tubs:1}:{}});
  if(p.slot==='tyres'){
   const passive=(front?'rear':'front')+'Left';
   assert.equal(spec.tyreDefinitions[passive].tyreSpec.treadPattern,'runner');
   close(spec.launch.chassis.corners[passive].tyreHalfWidthM,.115/2);
   assert.deepEqual(base.tyreDefinitions[passive].tyreSpec.surfaces,spec.tyreDefinitions[passive].tyreSpec.surfaces);
   close(spec.launch.chassis.corners[p.axle+'Left'].tyreHalfWidthM,p.widthMm/2000);
   close(mu(spec,'dry'),.95*p.physics.grip);
   close(mu(spec,'prepped'),1.32*p.physics.grip*p.physics.prep);
  }
  if(p.slot==='diff'){
   const worn=buildOfflineStarter({...opts,upgrades:[part(p.id,25)]}).spec.powertrain.transmission;
   close(worn.finalDrive,p.physics.finalDrive);
   assert(worn.finalDriveEfficiency<spec.powertrain.transmission.finalDriveEfficiency);
   close(buildOfflineStarter({...opts,upgrades,work:{diffRatio:[411]}}).spec.powertrain.transmission.finalDrive,4.11);
  }
  n++;
 }
 assert.equal(groups.get('tyres').size,9);
 const tyreParts=items.filter(p=>p.slot==='tyres');
 const pair=(a,b)=>Math.sign(a.physics.grip-b.physics.grip)!==Math.sign(a.physics.grip*a.physics.prep-b.physics.grip*b.physics.prep);
 assert(tyreParts.some(a=>tyreParts.some(b=>pair(a,b))));
 const tyre=part(id('overpass','tyres'));
 const sets=suppliers.map(shop=>slots.map(k=>part(id(shop,k))));
 const mixed=slots.map((slot,i)=>part(id(suppliers[i%3],slot)));
 const builds=[...sets,mixed].map(parts=>buildOfflineStarter({...opts,upgrades:[tyre,...parts]}).spec);
 const change=builds.some(a=>builds.some(b=>(mu(a,'dry')-mu(b,'dry'))*(mu(a,'prepped')-mu(b,'prepped'))<0));
 assert(change,'No change in suspension ordering between surfaces');crosses++;
 const check=builds.at(-1).launch.suspension.corners,stock=base.launch.suspension.corners;
 const wt=builds.at(-1).launch.chassis.massKg/base.launch.chassis.massKg;
 for(const k of Object.keys(check)){
  const i=k.startsWith('front')?0:1;
  close(check[k].springRateNPerM,stock[k].springRateNPerM*wt*byId(mixed[i].catalogId).physics.rate);
  close(check[k].reboundDamperNsPerM,stock[k].reboundDamperNsPerM*wt*byId(mixed[i+2].catalogId).physics.rebound);
 }
 const fitted=mixed.map(p=>({...byId(p.catalogId),...p,health:100e6,fittedPlate:plate}));
 const state=currentParts({health:{},removed:{},epoch:0},{installed:'stock',parts:[]},fitted,{},transmission);
 const setup=resolveFitted(mixed,modelId,transmission);
 assert.notEqual(suspensionSetup(setup,{'front-shocks':.5},front?'front':'rear').front.rebound,
  suspensionSetup(setup,null,front?'front':'rear').front.rebound);
 const retired=part('mm7_vanta_'+modelId+'_rods',53);
 assert.equal(resolveFitted([retired],modelId,transmission).rods.condition,53);
 const {spec,initial}=buildOfflineStarter({...opts,conditions:state.conditions,upgrades:[...mixed,tyre]});
 const car=initialRaceSimulation(spec,initial);
 car.launch.planar.distanceM=400;
 const report=passCondition({spec,car});
 assert.deepEqual(report,passCondition({spec,car}));
 for(const slot of slots)assert(report[slot]>0&&report[slot]<1);
 const damaged=fitted.map(p=>({...p,condition:52,health:52e6}));
 const snap=currentParts({health:{},removed:{},epoch:0},{installed:'stock',parts:[]},damaged,{},transmission);
 const paid=replacementPlan({...opts,...snap,fitted:damaged,work:{}},[],{},true);
 assert.equal(paid.length,4);
 for(const row of paid)assert.equal(row.total,row.base+Math.ceil(.2*row.base));
}
assert.equal(n,666);
for(const shop of suppliers){
 for(const [engine,count] of [['stock',6],['ls',8],['k24',4],['barra',6]]){
  const offer=plugOffer('01',{installed:engine},shop);
  assert.equal(offer.price,count*({rookline:18,vanta:22,overpass:26})[shop]);
  assert(offer.name.includes(offer.line)&&offer.name.includes('mm iridium'));
  assert(Number.isFinite(partKg(offer)));
 }
}
const plug=async(id,condition)=>{
 const data={installed:true,action:'fit',condition,appearance:'normal',stockId:id};
 const account={ensureStarterVehicle:()=>({plate,modelId:'01'}),loadOilService(){},loadServiceComponents(){},
  loadPlugSettings:()=>({gap:100,heatRange:5}),loadTiming:()=>0,getVehicleInspection:()=>({
   oilPercent:100,oilCondition:100,coolantPercent:100,filter:{installed:true,condition:100},sparkPlug:data})};
 const sdk={doc(){},getDocFromServer:()=>({exists:()=>true,data:()=>data})};
 return (await loadRaceServiceSnapshot({account,auth:{currentUser:{uid:'fixture'}},sdk,db:{}})).sparkPlug.condition;
};
const condition=[];
for(const shop of suppliers){
 const sku='shop-'+shop+'-v6',result=await plug(sku,60);
 condition.push(result);close(await plug('returned-'+plate+'-iridium-'+shop+'-token',60),result);
 close(await plug(sku,0),0);close(await plug(sku,100),1);
}
assert.equal(new Set(condition).size,3);
// Validate a surface-dependent result with identical launch inputs and tyres.
const distances=[];
for(const track of [MACCAS_TRACK,CASH_DAYS_TRACK,OFFLINE_TRACK]){
 const runs=[];
 for(const shop of suppliers){
  const upgrades=[...slots.map(s=>part('mm10_'+shop+'_01_'+s)),part('mm10_overpass_01_tyres')];
  const {spec,initial}=buildOfflineStarter({plate,track,modelId:'01',transmission:'automatic',laneId:'left',upgrades,mode:'guest'});
  let car=initialRaceSimulation(spec,initial);
  for(let i=0;i<70;i++)car=advanceRaceSimulation(spec,car,{...neutral(),throttle:1,footBrake:i<10?1:0},.05);
  assert(car.powertrain.engine.running&&car.phase==='running'&&car.launch.planar.distanceM>0);
  runs.push(car.launch.planar.distanceM);
 }
 distances.push(runs);
}
assert.deepEqual(distances[0],distances[1]);
assert(distances[0].some((x,i)=>distances[0].some((y,j)=>(x-y)*(distances[2][i]-distances[2][j])<0)));
console.log(entries.length+' SKUs, '+n+' individual builds, '+crosses+' suspension crossovers, wear, plugs and controlled launch comparisons passed.');
