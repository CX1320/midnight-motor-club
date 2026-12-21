import assert from 'node:assert/strict';
import {allCars,stock} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.3.mjs';
import {factoryMotors} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {MACCAS_NPCS} from '../graphics-overhaul/physics/maccas-v1.16.25.mjs';
const labels=new Map(allCars.map(c=>[c.id,c.name]));
assert.equal(labels.size,17);
assert.equal(new Set(labels.values()).size,17);
for(const [id,name] of labels){
 assert.equal(typeof name,'string');
 assert.doesNotMatch(name,/Holden|Toyota|Hyundai|Ford|Datsun|Mazda|Honda|Suzuki|Subaru/i);
 assert.equal(STARTER_SPECS[id].model,name);
 const motor=factoryMotors['oem'+id];
 assert.equal(motor.make+' '+motor.source,name);
}
for(const c of stock)assert.equal(c.name.split(' ')[0],c.make);
for(const npc of MACCAS_NPCS)assert.equal(npc.model,labels.get(npc.modelId));
console.log('Checked 17 models, factory engines, dealer makes and '+MACCAS_NPCS.length+' car meet records');
