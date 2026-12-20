import {STARTER_SPECS} from './starter-specs-v1.16.3.mjs';
import {MOTORS} from './engine-projects-v1.16.3.mjs';
import {ratioDefaults} from './raceworks-v1.16.7.mjs';

// Use the entered build, not the donor car or the player's active transmission.
// Offer only these two public details. Keep ratios, tune and condition private.
export function opponentSetup({modelId,engineId='stock',transmission,work={}}){
 const factory=STARTER_SPECS[modelId],auto=transmission==='automatic';
 // Crate engines have a dedicated code. Front cuts put the donor first.
 const motor=MOTORS[engineId];
 const engine=engineId==='stock'?factory.engine.code.split(' · ')[0]:
  motor.code??motor.name.split(' · ').at(-1);
 const ratios=auto?work.autoRatios:work.manualRatios;
 let gearbox=factory[transmission].name;
 if(ratios){
  const n=ratios.length;
  const fixed=auto&&!work.customBox&&[2,3].includes(n)&&ratioDefaults[n].every((v,i)=>ratios[i]===v);
  const name=fixed?(n===2?'Powerglide':'T400'):'C&S custom';
  gearbox=name+' · '+n+'-speed';
 }
 if(!/\b(auto(matic)?|manual)\b/i.test(gearbox))gearbox+=auto?' auto':' manual';
 return {engine,gearbox};
}
