import assert from 'node:assert/strict';
import {range,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.23.mjs';
import {supplier} from './progression-v1.16.20.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {MOTORS} from './engine-projects-v1.16.3.mjs';
import {visibleBuild} from './visible-build-v1.16.23.mjs';
import {partKg} from './part-mass-v1.16.7.mjs';
import {systems} from './exhaust-systems-v1.16.23.mjs';
import {turbineState} from './exhaust-art-v1.16.25.mjs';
import {Exhaust} from './exhaust-v1.16.23.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.23.mjs';
const sales=range.filter(p=>p.slot==='exhaust');
assert.equal(sales.length,39);
const shops={standard:'ripco',hood:'overpass',bumper:'overpass',front:'vanta',horns:'raceworks',zoomies:'rookline'};
const all=[...CATALOG_BY_ID.values()];
for(const p of all.filter(p=>p.slot==='exhaust'))assert(Number.isFinite(p.massDelta));
let checked=0;
for(const modelId of modelIds)for(const transmission of ['automatic','manual']){
 const list=sales.filter(p=>fits(p,modelId,transmission));
 const base={modelId,transmission,plate:'TST-123',laneId:'left',mode:'guest'};
 const orig=buildOfflineStarter(base),curves=new Set();
 assert.deepEqual(new Set(list.map(p=>p.exit)),new Set(Object.keys(shops)));
 for(const p of list){
  assert.equal(supplier(p),shops[p.exit]);
  for(const engine of Object.keys(MOTORS))assert(partKg(p,{modelId,engine,transmission})>0,p.name);
  const upgrades=[{catalogId:p.id,condition:100}];
  const b=buildOfflineStarter({...base,upgrades});
  assert.equal(b.spec.exhaustExit,p.exit);
  assert.equal(visibleBuild(modelId,{fitted:upgrades}).exit,p.exit);
  assert(Math.abs(b.weights.kg-orig.weights.kg-p.massDelta)<.011,p.name);
  const curve=b.spec.engine.torqueCurve;
  assert(curve.every(([rpm,nm])=>Number.isFinite(nm)));
  if(p.factory)assert.deepEqual(curve,orig.spec.engine.torqueCurve);
  else assert.notDeepEqual(curve,orig.spec.engine.torqueCurve);
  curves.add(JSON.stringify(curve));checked++;
 }
 assert(curves.size>=6);
}
const exits=Object.keys(systems);
assert.equal(new Set(exits.map(e=>new Exhaust(48000,'v8',5,false,53,e).line.length)).size,6);
const kits=all.filter(p=>p.adderKind==='turbo');
assert(kits.length&&kits.some(p=>/twin/i.test(p.name)));
for(const [engineId,m] of Object.entries(MOTORS)){
 const base=visibleBuild('11',{engineId});
 assert.equal(base.banks,['jz','rb','rew'].includes(engineId)||['V6','V8'].includes(m.layout)?2:1);
 for(const kit of kits){
  const look=visibleBuild('11',{engineId,upgrades:[{catalogId:kit.id}]});
  assert.equal(look.banks,/twin/i.test(kit.name)?2:1,kit.name);
  for(const exit of exits){
   const appearance={...look,exit},open=exit==='hood';
   assert.equal(turbineState({appearance}),open?'open':'guarded');
   if(look.turbos===2)assert.equal(turbineState({appearance,stressFailure:'fault_shaft'},1),open?'open':'guarded');
   for(const stressFailure of ['fault_shaft','fault_overspeed'])assert.equal(turbineState({appearance,stressFailure}),open?'ejected':'caught');
  }
 }
}
assert.equal(turbineState({appearance:visibleBuild('11',{engineId:'sbf'})}),'none');
console.log({checked,turboKits:kits.length,engines:Object.keys(MOTORS).length});
