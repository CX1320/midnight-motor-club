import assert from 'node:assert/strict';
import {serviceMenu,snapshot,parkedDamage,saveSystems} from './systems-store-v1.16.23.mjs';
import {devices,installedGuards} from '../graphics-overhaul/physics/containment-v1.16.23.mjs';
import {equipment,initialiseSystems,applyConsequences} from '../graphics-overhaul/physics/systems-v1.16.23.mjs';
import {exhaustPulse} from '../graphics-overhaul/physics/exhaust-art-v1.16.23.mjs';
import {faults} from '../graphics-overhaul/physics/failure-art-v1.16.23.mjs';
const fit=equipment({modelId:'11',engineId:'sbf',auto:true,drive:'RWD',induction:'supercharger',chute:1});
const data={},motor='sbf';
for(const id of Object.keys(devices)){
 const action=serviceMenu(snapshot(data,motor),fit,'raceworks').find(a=>a.id==='guard-'+id);
 assert(action.price>0);action.apply(data);assert(installedGuards(data)[id]);
 assert(!serviceMenu(snapshot(data,motor),fit,'raceworks').some(a=>a.id===action.id));
}
assert(!serviceMenu(snapshot({},motor),{...fit,blower:false,shaft:false},'vanta').some(a=>['guard-loop','guard-straps'].includes(a.id)));
function run(id,gear){
 const systems=initialiseSystems(snapshot(gear,motor),fit);
 systems.time=3;systems.events=[id];systems.health[id]=0;systems.failure=id;
 const report={block:1};
 applyConsequences({systems,mode:'driver',stressState:{failed:'fault_'+id},tyreStates:{rearRight:{condition:.7}}},report);
 return report.systems;
}
for(const [id,part] of [['rodExit','pan'],['uni','floor'],['rotors','panel'],['balloon','floor'],['fireOil','duct']]){
 const guarded=run(id,data),bare=run(id,{});
 assert(guarded.health[part]>bare.health[part],id);
 assert.equal(guarded.health[id],0);
 const stored=saveSystems(data,{systems:guarded,engine:motor,service:{run:'fx-test'}});
 const current=()=>parkedDamage(stored,{},motor,[],'automatic');
 assert(current().events.includes(id));
 if(id==='fireOil'){
  assert(!current().guards.suppression);
  serviceMenu(snapshot(stored,motor),fit).find(a=>a.id==='fix-extinguisher').apply(stored);
  assert(current().guards.suppression);
 }
 serviceMenu(snapshot(stored,motor),fit).find(a=>a.id==='fix-'+id).apply(stored);
 assert(!current().events.includes(id));
}
const stored={health:{'sbf/rods':0,gearbox:0}};
assert(faults({damage:parkedDamage({},stored,'sbf',[])}).rod);
assert(!faults({damage:parkedDamage({},stored,'stock',[])}).rod);
assert(!faults({damage:parkedDamage({},stored,'sbf',[{fittedSlot:'rods',health:1}])}).rod);
for(const exit of ['hood','standard','bumper','zoomies','front','horns']){
 const pose={},car={plate:'TST-251',appearance:{exit},engineRunning:true,rpm:5000,throttle:1};
 const check=(t,p)=>exhaustPulse(pose,{...car,...p},t);
 assert(!check(0,{}));assert(check(.05,{throttle:0})>0);
 assert(!check(.3,{throttle:0}));assert(!check(.4,{throttle:0,rpm:900}));
 assert(!check(.5,{launchLimit:5500}));
 assert(check(.54,{launchLimit:5000})>0);
 assert(!check(.55,{engineRunning:false,launchLimit:5000}));
 assert(!check(.56,{throttle:0}));
}
console.log('Five devices, saved faults, repairs, six outlets, two-step and lift-off passed');
