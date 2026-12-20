import assert from 'node:assert/strict';
import {buildOfflineStarter,OFFLINE_TRACK,MACCAS_TRACK} from './offline-starter-build-v1.16.20.mjs';
import {initialRaceSimulation,advanceRaceSimulationStep} from './race-simulation-v1.16.20.mjs';
import {scrambleSpec} from './race-button-v1.16.10.mjs';
import {initialAdders,powerAdderStep} from './power-adder-model-v1.16.16.mjs';
import {initialEngine,stepEngine,omegaToRpm} from './engine-v1.16.20.mjs';
import {initialEngineEnvironment,engineEnvironmentInputs} from './engine-environment.mjs';
import {secondaryCharge} from './secondaries-v1.16.6.mjs';
import {allKits} from './kit-pieces-v1.16.20.mjs';
import {fits,range} from './workshop-catalog-v1.16.20.mjs';
import {jets,sprayRequest} from './cs-hardware-v1.16.3.mjs';
const kits=allKits.filter(p=>!p.id.startsWith('step17_')&&!p.id.startsWith('pro16_')&&p.requiredMotor==='hemi'&&p.slot==='induction'&&fits(p,'01','automatic'));
const hp=(rpm,nm)=>rpm*nm*Math.PI/30/745.69987158227;
const fullJet=Math.max(...jets);
function car(tyre,kit,track=OFFLINE_TRACK,fuel='Carby',mode='driver',jet=fullJet,controllers={}){
 const parts=range.filter(p=>!p.house&&!p.id.startsWith('step17_')&&!p.id.startsWith('pro16_')&&p.requiredMotor==='hemi'&&fits(p,'01','automatic')).map(p=>p.id);
 parts.push(kit.id,'cs16-bottle-20','cs161-01-'+tyre,'mm10_vanta_01_auto','mm10_vanta_01_converter','mm10_rookline_01_bravex-diff');
 const upgrades=parts.map(catalogId=>({catalogId,condition:100,bottleRemaining:1}));
 const work={frame:4,bars:1,chutes:2,autoRatios:[180,100],customBox:1,diffRatio:[315],stallRpm:[3200],jet,nozzle:'Direct port',solenoid:'Wet',wot:1,'fuel-hemi':fuel};
 const service={carbyByEngine:{hemi:{mixture:1,mainJet:2,secondaryJet:2}}};
 const {spec,initial}=buildOfflineStarter({controllers,modelId:'01',engineId:'hemi',transmission:'automatic',plate:'TST-001',laneId:'left',work,upgrades,track,service,mode});
 return {spec:scrambleSpec(spec,10),initial,work};
}
// Warm crank output at sustained full throttle and full boost. This is
// separate from a race transient and from the no-spray in-game hub dyno.
function sweep(kit,fuel){
 const {spec,initial}=car('hoo-320-140-15',kit,OFFLINE_TRACK,fuel);
 const e=spec.engine;
 const warm=initialEngineEnvironment({vehicleId:spec.plate,service:initial.service,...initial.temperature});
 let power=0,torque=0,hpRpm,tqRpm,psi=0;
 for(let rpm=1200;rpm<e.limiter.cutRpm;rpm++){
  const env=engineEnvironmentInputs(spec.environment,warm,{rpm,ambientC:spec.weather.temperatureC,damageEnabled:false});
  const a=powerAdderStep(e,initialAdders(e),{rpm,throttle:1,loaded:true,fire:true,env},spec.h,true);
  const airChargeFactor=a.airChargeFactor*(fuel==='Carby'?secondaryCharge(e,1,rpm):1);
  const {netTorqueNm:nm}=stepEngine(e,initialEngine(e,{rpm}),{...env,airChargeFactor,knock:a.knock,throttle:1,shaftLoadNm:0},spec.h);
  if(nm>torque){torque=nm;tqRpm=rpm}
  if(hp(rpm,nm)>power){power=hp(rpm,nm);hpRpm=rpm}
  psi=Math.max(psi,a.state.boostPsi);
 }
 return {kit:kit.id,fuel,psi,hp:Math.round(power),hpRpm,nm:Math.round(torque),tqRpm};
}
const tests=kits.flatMap(k=>['EFI','Carby'].map(f=>sweep(k,f)));
console.table(tests);
const best=tests.sort((a,b)=>b.hp-a.hp)[0];
assert.equal(best.nm,Math.max(...tests.map(t=>t.nm)));
const turbo=kits.find(p=>p.id===best.kit);
function launch(tyre,track,controllers={},preload=0){
 const mode=preload?'guest':'driver',jet=fullJet;
 const pass=controllers.boostRamp&&(track===OFFLINE_TRACK||tyre.startsWith("mt"));
 const {spec,initial,work}=car(tyre,turbo,track,best.fuel,mode,jet,controllers);
 let s=initialRaceSimulation(spec,{...initial,gear:1,...(preload?{engineRpm:preload}:{}),pose:{distanceM:0,forwardSpeedMps:preload?1:0}});
 // Separate rolling load fixture for the absolute peaks. Neither normal
 // staging nor the regular standing start receives artificial boost.
 if(preload){
  assert.equal(mode,'guest');
  s.powertrain={...s.powertrain,turboPsi:best.psi,boostPsi:best.psi};
 }
 let peak3=0,spin3=0,stress=0,spin=0,power=0,torque=0,psi=0,time=0,slip=0,spray=0;
 while(!s.finish&&time<(pass?13:3)&&s.phase==='running'&&s.powertrain.engine.running){
  const rpm=omegaToRpm(s.powertrain.engine.omega);
  const controls={throttle:1,footBrake:0,clutchPedal:0,handbrake:0,heldDirections:{}};
  controls.nitrous=sprayRequest(work,controls,time);
  s=advanceRaceSimulationStep(spec,s,controls);time+=spec.h;
  const t=s.lastTelemetry;
  const speed=Math.max(0,...['rearLeft','rearRight'].map(k=>t.tyres[k].wheelspin?t.tyres[k].slipSpeedMps:0));
  if(speed>.35){spin+=spec.h;if(time<=3){spin3+=spec.h;peak3=Math.max(peak3,speed)}}
  stress=Math.max(stress,...Object.values(s.powertrain.engine.partStress));
  slip=Math.max(slip,speed);
  if(t.nitrousActive)spray+=spec.h;
  psi=Math.max(psi,t.boostPsi);power=Math.max(power,hp(rpm,t.engineTorqueNm));torque=Math.max(torque,t.engineTorqueNm);
 }
 const fmt=n=>+n.toFixed(2);
 console.log(tyre,track.id,mode,jet,preload,JSON.stringify({controllers,spin3:fmt(spin3),stress:fmt(stress),hp:Math.round(power),nm:Math.round(torque),psi:fmt(psi),spray:fmt(spray),spin:fmt(spin),peakSlip:fmt(slip),metres:fmt(s.launch.planar.distanceM),time:fmt(time),failed:s.powertrain.engine.failedParts,phase:s.phase}));
 assert(power>0);
 if(mode==='guest')assert(time>=3&&s.powertrain.engine.running);
 if(preload===best.hpRpm)assert(Math.round(power)>=best.hp-1);
 if(preload===best.tqRpm)assert(Math.round(torque)>=best.nm-1);
 assert.deepEqual(s.powertrain.engine.failedParts,[]);
 if(pass){assert(s.finish&&spray>0&&spin3<.9&&stress<1);assert(power>3800)}
 return {spin3,peak3,power,psi};
}
for(const tyre of ['mt-300-135-15','hoo-320-140-15']){
 const settings={boostRamp:tyre.startsWith('mt')?80:55,nitrousRamp:66};
 const timed=launch(tyre,OFFLINE_TRACK,settings);
 const raw=launch(tyre,OFFLINE_TRACK);
 const street=launch(tyre,MACCAS_TRACK,settings);
 assert(timed.peak3<raw.peak3,'Ramp must reduce peak launch slip speed');
 if(tyre.startsWith("hoo"))assert(timed.spin3<street.spin3);
 else assert(street.spin3<timed.spin3);
 for(const rpm of [best.hpRpm,best.tqRpm])launch(tyre,OFFLINE_TRACK,{},rpm);
}
