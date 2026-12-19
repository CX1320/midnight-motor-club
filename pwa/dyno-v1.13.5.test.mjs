import assert from 'node:assert/strict';
import {hubPull,peak,wheelHP} from '../graphics-overhaul/physics/dyno-v1.13.3.mjs';
import {wheelTorqueNm} from './dyno-ui-v1.13.5.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.13.1.mjs';
import {initialEngineEnvironment,engineEnvironmentInputs} from '../graphics-overhaul/physics/engine-environment.mjs';
import {initialPowertrain,beginPowertrainStep} from '../graphics-overhaul/physics/powertrain-v1.13.0.mjs';
import {rpmToOmega} from '../graphics-overhaul/physics/engine.mjs';
import {converterFluidTorques} from '../graphics-overhaul/physics/drivetrain.mjs';

const plate='TST-001',base={modelId:'01',engineId:'stock',transmission:'automatic',plate,service:{plate}};
const close=(x,y,tol=1e-6)=>assert(Math.abs(x-y)<tol,x+' differs from '+y);
const example={...base,service:{plate,filter:{installed:false,condition:1}}};
const sheet=hubPull(example);
const old=peak(sheet.points,p=>p.nm),corrected=peak(sheet.points,wheelTorqueNm);
assert.equal(old.nm.toFixed(1),'1513.9');
assert.equal(old.rpm,2450);
assert.equal(wheelHP(peak(sheet.points,wheelHP)).toFixed(1),'182.4');
assert.equal(wheelTorqueNm(corrected).toFixed(1),'251.7');
assert.equal(corrected.rpm,4650);
assert.equal(wheelTorqueNm(sheet.points.at(-1)).toFixed(1),'109.2');
const stock=hubPull(base);
assert.equal(wheelTorqueNm(peak(stock.points,wheelTorqueNm)).toFixed(1),'246.6');
assert.equal(wheelHP(peak(stock.points,wheelHP)).toFixed(1),'178.5');

// Verify power at the driven axle across the entire curve. A ratio change
// affects hub speed and raw torque but should leave the corrected trace alone.
let count=0;
for(const modelId of ['01','02','03'])for(const transmission of ['manual','automatic']){
 for(const engineId of modelId==='03'?['stock','k24']:['stock','k24','barra','ls','coyote']){
  const car={...base,modelId,transmission,engineId};
  const a=hubPull(car),b=hubPull({...car,work:{diffRatio:[411]}});
  assert.equal(a.points.length,b.points.length);
  for(const [i,p] of a.points.entries()){
   const saved=Object.freeze(structuredClone(p));
   const tq=wheelTorqueNm(saved);
   close(tq*rpmToOmega(p.rpm),wheelHP(p)*745.69987158227);
   close(tq,wheelTorqueNm(b.points[i]));
   close(wheelHP(p),wheelHP(b.points[i]));
   if(transmission==='manual')close(tq,p.nm/(a.ratio*a.finalDrive));
   else assert(tq<p.nm/(a.ratio*a.finalDrive));
   assert.deepEqual(saved,p);
   count++;
  }
 }
}

// Use the racing powertrain at steady full load. Verify
// that conversion to axle torque occurs once and that losses remain.
const {spec,initial}=buildOfflineStarter({...base,laneId:'left',mode:'driver'});
const pt=spec.powertrain,t=pt.transmission;
const environment=initialEngineEnvironment({vehicleId:plate,service:initial.service,...initial.temperature});
for(const rpm of [2400,3600,4600,5200]){
 const p=stock.points.find(x=>x.rpm===rpm);
 // The auto kicks down below 2496 turbine rpm. Use first gear for
 // these samples and compare at the same converter speed ratio.
 const gear=rpm<=3600?1:stock.gear,scale=t.ratios[gear-1]/stock.ratio;
 const inputOmega=rpmToOmega(p.hub)*stock.ratio*stock.finalDrive;
 const carrier=rpmToOmega(p.hub)/scale;
 const prev=initialPowertrain(pt,{engineRpm:rpm,gear,inputOmega,couplerCondition:1,gearboxCondition:1,couplerTemperatureC:20,gearboxTemperatureC:20});
 const fluid=converterFluidTorques({...t.converter,pumpOmega:rpmToOmega(rpm),turbineOmega:inputOmega});
 prev.pathTwistRad=fluid.turbineTorqueNm/t.pathStiffnessNmPerRad;
 const launch={wheel:{rearLeft:{outputOmega:carrier},rearRight:{outputOmega:carrier}}};
 const env=engineEnvironmentInputs(spec.environment,environment,{rpm,ambientC:spec.weather.temperatureC,damageEnabled:false});
 const step=beginPowertrainStep(pt,prev,launch,{throttle:1,footBrake:0,handbrake:0,clutchPedal:0},env,spec.h);
 assert(!step.shifting);
 close(step.driveCarrierTorqueNm,p.nm*scale);
 close(step.driveCarrierTorqueNm*carrier,wheelHP(p)*745.69987158227);
 close(step.state.engine.netTorqueNm,fluid.engineLoadNm,.001);
 assert(wheelTorqueNm(p)<step.state.engine.netTorqueNm);
 if(rpm===3600)close(step.state.engine.netTorqueNm,305);
 if(rpm===5200)close(step.state.engine.netTorqueNm*rpmToOmega(rpm),152000,.01);
}
console.log('Corrected torque passed for',count,'samples, original sheet, both transmissions, engine swaps, diff changes and VX race powertrain.');
