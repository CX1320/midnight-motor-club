import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build.mjs';
import {createOfflineRace,normalizeLocalControls,neutral,progressiveLocalBrake} from './offline-race.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation.mjs';

assert.equal(normalizeLocalControls({selectNeutral:true}).selectNeutral,true);
assert.equal(normalizeLocalControls({footBrake:1}).digitalBrake,true);
assert.equal(normalizeLocalControls({footBrake:1,digitalBrake:false}).digitalBrake,false);
const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test Driver'};
for(const modelId of ['01','02','03']){
 const race=createOfflineRace({player:{...player,modelId},mode:'guest'});
 const lane=()=>race.view().lanes[0];
 const drive=(input,seconds)=>{for(let n=0;n<Math.round(seconds/.05);n++)race.advance({...neutral(),...input},.05);return lane();};
 assert.equal(lane().gear,1);
 assert.equal(drive({selectReverse:true,footBrake:0},.05).gear,1,'Reverse requires a brake');
 assert.equal(drive({selectNeutral:true},.6).gear,0);
 const n=lane().distanceM;
 assert.equal(drive({footBrake:1,throttle:.25},.5).gear,0,'Neutral may not select first automatically');
 assert.ok(Math.abs(lane().distanceM-n)<.03,'Neutral does not drive the wheels');
 assert.equal(drive({selectReverse:true},.8).gear,-1);
 const start=lane().distanceM;
 assert.ok(drive({footBrake:0,throttle:.2},.6).distanceM<start,'Reverse moves backward');
 assert.equal(drive({selectForward:true,footBrake:0},.05).gear,-1,'Cannot select forward while moving backwards');
 assert.equal(drive({selectNeutral:true},.7).gear,0);
 assert.equal(drive({},.6).gear,0);
 assert.equal(drive({selectForward:true},.8).gear,1);
 const forward=lane().distanceM;
 assert.ok(drive({footBrake:0,throttle:.2},.7).distanceM>forward,'Drive moves forward again');
 console.log(modelId+' automatic D → N → R → N → D; neutral hold, directions, interlock passed');
}
// Real brake/wheel/chassis integration: the same 20 m/s starting state
// with digital braking versus deliberate full analog pedal pressure.
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const {spec,initial}=buildOfflineStarter({...player,modelId,transmission,laneId:'left',mode:'guest'});
 const make=()=>initialRaceSimulation(spec,{...initial,gear:0,pose:{distanceM:120,forwardSpeedMps:20,
  wheelOmega:Object.fromEntries(Object.entries(spec.tyreDefinitions).map(([k,v])=>[k,20/(v.referenceUnloadedRadiusM*.97)]))}});
 let car=make(),pressure=0;
 let last=Object.fromEntries(Object.entries(car.launch.wheel).map(([k,w])=>[k,w.rimRotationRad]));
 for(let i=0;i<30;i++){
  const {controls,pressure:applied}=progressiveLocalBrake({car,spec},normalizeLocalControls({footBrake:1,digitalBrake:true,clutchPedal:1}),pressure,.05);
  pressure=applied;
  if(i===0)assert.ok(pressure<.2,'Pressure does not jump to 100%');
  car=advanceRaceSimulation(spec,car,controls,.05);const v=car.launch.planar.forwardSpeedMps;
  assert.ok(v>0&&v<20,'Brakes physically reduce road speed');
  for(const [k,w] of Object.entries(car.launch.wheel)){
   assert.ok(w.rimRotationRad>last[k],'Wheel rotation continues while moving');
   assert.ok(w.rimOmega*spec.tyreDefinitions[k].referenceUnloadedRadiusM*.97>v*.60,'Wheel remains rolling under normal braking');
   last[k]=w.rimRotationRad;
  }
 }
 assert.ok(car.launch.planar.forwardSpeedMps<15,'Normal rolling braking has meaningful deceleration');
 const analog=progressiveLocalBrake({car,spec},normalizeLocalControls({footBrake:1,digitalBrake:false}),0,.05);
 assert.equal(analog.controls.footBrake,1,'A real full analog pedal can still request full braking');
 console.log(modelId+' '+transmission+' progressive four-wheel braking passed');
}
// Manual neutral, first and reverse continue to use existing clutch and
// manual shift actions, independent of automatic range buttons.
const manual=createOfflineRace({player:{...player,transmission:'manual'},mode:'guest'});
function mstep(input,seconds){for(let n=0;n<Math.round(seconds/.05);n++)manual.advance({...neutral(),...input},.05);return manual.view().lanes[0].gear;}
assert.equal(mstep({selectNeutral:true},.3),0);
assert.equal(mstep({upshift:true},.8),1);
assert.equal(mstep({},.1),1);
assert.equal(mstep({downshift:true},.6),0);
assert.equal(mstep({selectReverse:true},.8),-1);
console.log('Manual gear selection unchanged');
