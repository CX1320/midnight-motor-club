import assert from 'node:assert/strict';
// Vary one catalogue coefficient in this isolated process at a time. This
// checks propagation to the assembled spec, not physical performance.
import {range,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.20.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.20.mjs';
import {swapSlots} from './swap-fitment-v1.16.16.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {isDeepStrictEqual} from 'node:util';
const skipped={},missed={},errors={},seen=new Set();let count=0;
for(const p of range){
 if(p.factory||seen.has(p.id))continue;
 const transmission=modelIds.some(id=>fits(p,id,'automatic'))?'automatic':'manual';
 const modelId=modelIds.find(id=>fits(p,id,transmission));
 const engineId=p.requiredMotor||'stock';
 const assembly=engineId==='stock'?[]:['block',...swapSlots].filter(k=>k!==p.slot).map(slot=>[...CATALOG_BY_ID.values()].find(i=>i.requiredMotor===engineId&&i.slot===slot&&fits(i,modelId,transmission)));
 const work=p.modular?{jet:100,nozzle:'Plate',solenoid:'Wet',button:1}:p.requiresTubs||p.csSize?{frame:4,tubs:1}:{};
 function sample(){
 // Casing compliance affects the contact correction only with tuned suspension.
 const extra=p.physics.compliance?['front-springs','rear-springs'].map(slot=>range.find(i=>i.slot===slot&&!i.factory&&fits(i,modelId,transmission)&&i.physics.rate!==1)):[];
 const upgrades=[...extra,...assembly,p].map(i=>({catalogId:i.id,condition:100}));
 return buildOfflineStarter({plate:'TST-100',laneId:'left',modelId,transmission,engineId,work,upgrades}).spec;
 }
 const orig=CATALOG_BY_ID.get(p.id);
 try{
 const base=sample();seen.add(p.id);
 for(const [k,v] of Object.entries(p.physics)){
 if(typeof v!=='number'){skipped[k]=(skipped[k]||0)+1;continue}
 const key=p.slot+'/'+k;
 CATALOG_BY_ID.set(p.id,{...p,physics:{...p.physics,[k]:v+(Number.isInteger(v)&&v>10?1:.0001)}});
 try{const altered=sample();count++;if(isDeepStrictEqual(base,altered))(missed[key]??=[]).push(p.id)}catch(e){(errors[e.message]??=[]).push(p.id+' '+k)}
 }
 }catch(e){(errors[e.message]??=[]).push(p.id)}
 finally{CATALOG_BY_ID.set(p.id,orig)}
}
console.log('Parts',seen.size,'properties',count,skipped);
for(const [name,set] of Object.entries({missed,errors}))for(const [k,ids] of Object.entries(set))console.log(name,k,ids.length,ids[0]);

assert.deepEqual(errors,{});
assert.deepEqual(missed,{});
assert(seen.size>=1619);
