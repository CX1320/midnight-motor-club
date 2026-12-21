import assert from 'node:assert/strict';
import {create,step} from '../pwa/events-v1.18.0.mjs';
import {allCars} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
for(const {id} of allCars){
 for(const t of ['Touge','Circuit','Roll race','Burnout']){
  const s=create(t,id);
  for(let i=0;i<12000&&!s.done;i++)
   step(s,1/60,+(s.heat<.85&&(!['Touge','Circuit'].includes(t)||s.v<35)),0,Math.max(-1,Math.min(1,-s.x*6)));
  assert(s.done&&Number.isFinite(s.d),id+t);
  if(t!=='Roll race')assert(s.won,id+t);
 }
}
const s=create('Burnout','01');
while(!s.done)step(s,1/60,1,0,0);
assert(!s.won);
console.log('68 events and burnout overheat passed');
