import assert from 'node:assert/strict';
import {create,step} from '../pwa/events-v1.18.0.mjs';
import {driver,drive} from '../pwa/cockpit-v1.18.0.mjs';
import {allCars} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
for(const {id} of allCars){
 for(const t of ['Touge','Circuit','Roll race','Burnout']){
  const s=create(t,id);
  for(let i=0;i<12000&&!s.done;i++){
   if(s.pad)drive(s,1/60,s.heat>.83?.26:1,.23,1);
   else step(s,1/60,+(t==='Roll race'||s.v<35),0,Math.max(-1,Math.min(1,-s.x*6)));
  }
  assert(s.done&&Number.isFinite(s.d),id+t);
  if(t!=='Roll race')assert(s.won,id+t+s.score);
 }
}
const s=driver('Burnout','01');
while(!s.done)drive(s,1/60,1,.5,1);
assert(!s.won);
const p=driver('Burnout','01');p.practice=true;
for(let i=0;i<3000;i++)drive(p,1/60,0,0,0);
assert(!p.done);drive(p,.01,0,0,0,0,1,-1);assert.equal(p.gear,0);
drive(p,.01,0,0,0,0,1,-1);assert.equal(p.gear,-1);
console.log('68 events, overheating, untimed practice and shifting passed');
