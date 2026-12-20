import assert from 'node:assert/strict';
import {voice,contactSound} from '../../pwa/drive-sound-v1.16.8.mjs';
import {Exhaust} from './exhaust-v1.16.8.mjs';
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

const contact=(speedMps,wheel={})=>contactSound({speedMps,wheelContacts:{rearRight:{loadN:3800,staticN:3800,...wheel}}});
const roll=contact(30),spin=contact(0,{slipping:true,slipSpeedMps:20}),
 lock=contact(25,{slipping:true,slipSpeedMps:-20}),corner=contact(24,{slipAngleRad:.2});
assert(roll.roll>0&&roll.skid===0&&contact(0).roll===0);
assert(spin.skid>0&&spin.roll===0&&lock.pitch>spin.pitch&&corner.skid>0);
assert(contact(30,{treadPattern:'slick'}).roll<roll.roll);
assert.equal(contact(20,{liftM:.1,slipAngleRad:.2}).skid,0);
assert.equal(contact(20,{loadN:0,slipping:true,slipSpeedMps:20}).roll,0);
for(const rate of [44100,48000]){
 const motor=new Exhaust(rate);
 const power=road=>{
  motor.set({road,volume:.5,rpm:0});
  let sum=0;
  for(let i=0;i<rate;i++){
   const x=motor.next();assert(Number.isFinite(x)&&Math.abs(x)<1);
   if(i>rate*.5)sum+=x*x;
  }
  return Math.sqrt(sum*2/rate);
 };
 assert.equal(power(contact(0)),0);
 const steady=power(roll);
 assert(steady>.001&&power(spin)>steady&&power(lock)>steady&&power(corner)>steady);
 assert.equal(power(undefined),0);
}
console.log('Rolling, stationary wheelspin, tyre scrub, lockup, contact loss and mute passed at both sample rates.');

for(const rate of [44100,48000]){
 const noise=new Exhaust(rate,'v8',5.8),plain=new Exhaust(rate,'v8',5.8);
 for(const [throttle,open] of [[.4,false],[.9,true],[.2,false]]){
  const input={...car,fuel:'Carby',secondaryOpen:50,throttle,modelId:'10'};
  const signal=voice(input);
  assert.equal(signal.secondary>0,open);
  assert.equal(voice({...input,fuel:'EFI'}).secondary,0);
  noise.set(signal);plain.set({...signal,secondary:0});
  let delta=0;
  for(let i=0;i<rate/2;i++){
   const a=noise.next(),b=plain.next();assert(Number.isFinite(a));
   if(i>rate*.35)delta+=(a-b)**2;
  }
  assert(open?delta>.1:delta<.00001,'Intake response '+delta);
 }
}
console.log('Secondary induction at opening, lift and EFI isolation passed.');
for(const rate of [44100,48000]){
 const base=voice({...car,modelId:'10'});
 const blower=voice({...car,supercharger:true,boostPsi:11});
 assert(blower.blower&&!blower.turbo);
 const spray=voice({...car,modelId:'10',nitrousActive:true});
 assert(spray.spraying&&!base.spraying);
 for(const v of [blower,spray,{...reference,boostPsi:14}]){
  const a=new Exhaust(rate,'v8',5.8,v.turbo),b=new Exhaust(rate,'v8',5.8);
  a.set(v);b.set(base);
  let diff=0,vent=0;
  for(let i=0;i<rate;i++){
   if(i===rate*.6){a.set({...v,throttle:0,boostPsi:0,spraying:false});b.set({...base,throttle:0});}
   const x=a.next(),d=x-b.next();
   assert(Number.isFinite(x)&&Math.abs(x)<1);
   if(i<rate*.6)diff+=d*d;else vent+=d*d;
  }
  assert(diff/rate>.00003);
  if(v.turbo)assert(vent/rate>.00003);
  if(v.spraying)assert(a.spray<.0001);
 }
}
console.log('Blower, spool, vent, nitrous onset and shutoff passed.');
