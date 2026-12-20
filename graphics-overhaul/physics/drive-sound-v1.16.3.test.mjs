import assert from 'node:assert/strict';
import {voice} from '../../pwa/drive-sound-v1.16.3.mjs';
import {Exhaust} from './exhaust-v1.16.2.mjs';
import {finishes} from './factory-paint-v1.16.3.mjs';
import {allCars} from './showroom-v1.16.3.mjs';
for(const c of allCars){
 const range=finishes(c.id);assert(range.length>1&&new Set(range.map(x=>x.name)).size===range.length);
 assert(range.every(x=>/^#[0-9a-f]{6}$/.test(x.hex)));
}
assert(!finishes('17').some(x=>/red/i.test(x.name)));
const car={modelId:'17',rpm:4300,gear:2,engineRunning:true,throttle:.8,laneId:'left',distanceM:0};
const reference=voice(car);
assert.equal(reference.type,'boxer');assert(reference.turbo);
assert.equal(voice({...car,engineId:'oem05'}).type,'v8');
assert.equal(voice({...car,engineId:'rew'}).type,'rotary');
assert(voice(car,false,60).volume<voice(car,false,1).volume);
for(const rate of [44100,48000]){
 for(const id of ['01','03','04','05','13','17']){
  const v=voice({...car,modelId:id});
  const make=()=>new Exhaust(rate,v.type,v.litres,v.turbo);
  const a=make(),b=make();a.set(v);b.set(v);
  for(let i=0;i<rate;i++){const x=a.next();assert.equal(x,b.next());assert(Number.isFinite(x)&&Math.abs(x)<1)}
  a.set({...v,grindCount:1});
  let diff=0;
  for(let i=0;i<rate*.25;i++){if(i===1000)a.set({...v,grindCount:1});if(a.next()!==b.next())diff++}
  assert(diff>rate*.2&&diff<rate*.23);
  a.set({...v,grindCount:1});assert.equal(a.next(),b.next());
  a.set({});for(let i=0;i<rate*.4;i++)a.next();
  assert.equal(a.next(),0);
 }
}
console.log('Factory palettes and six engine types at 44.1/48 kHz, one-shot grind, swap identity, distance and mute passed.');
