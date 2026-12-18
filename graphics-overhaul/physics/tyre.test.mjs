import assert from 'node:assert/strict';
import {metricTyreGeometry,contactPatch,warmGaugePressurePa,longitudinalSlip,tyreRoadForce,solveWheelContact,stepTyreCondition,tyreConditionState,initialTyreConditions,safetyConditionPercent,loadTyreConditions} from './tyre.mjs';
const approx=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,`${x} != ${y}`);
const geo=metricTyreGeometry('205/65 R15');approx(geo.nominalRadiusM,.32375);approx(geo.widthM,.205);
assert.throws(()=>metricTyreGeometry('unknown'));
approx(contactPatch({normalLoadN:4000,meanContactStressPa:200000,effectiveWidthM:.18}).areaM2,.02);
assert.equal(contactPatch({normalLoadN:0,meanContactStressPa:200000,effectiveWidthM:.18}).areaM2,0);
approx(warmGaugePressurePa({coldGaugePa:200000,coldTempC:20,carcassTempC:20,ambientPressurePa:101325}),200000);
assert.ok(warmGaugePressurePa({coldGaugePa:200000,coldTempC:20,carcassTempC:60,ambientPressurePa:101325})>200000);
const slip=longitudinalSlip({vehicleSpeedMps:10,wheelOmega:40,rollingRadiusM:.3,minimumReferenceSpeedMps:.2});
approx(slip.slipRatio,.2);
assert.equal(longitudinalSlip({vehicleSpeedMps:10,wheelOmega:0,rollingRadiusM:.3,minimumReferenceSpeedMps:.2}).slipRatio,-1);
assert.equal(longitudinalSlip({vehicleSpeedMps:0,wheelOmega:0,rollingRadiusM:.3,minimumReferenceSpeedMps:.2}).slipRatio,0);
// Explicit synthetic fixture. NOT measured stock, street or drag tyre data.
const constant=[[0,1],[1000000,1]];
const intact={rollingRadiusM:.3,rollingResistanceCoefficient:.012,driveMu:[[0,0],[.1,1.05],[1,.7],[10,.65]],brakeMu:[[0,0],[.1,1],[1,.65],[10,.6]],
 loadFactor:[[0,1.15],[4000,1],[8000,.85]],pressureFactor:[[100000,.6],[200000,1],[350000,.75]],
 temperatureFactor:[[0,.7],[60,1],[120,.7]],conditionFactor:[[0,.6],[.5,.8],[1,1]]};
const exposed={...intact,driveMu:[[0,0],[.1,.4],[10,.25]],brakeMu:[[0,0],[.1,.4],[10,.25]]};
const failed={...exposed,rollingRadiusM:.24,rollingResistanceCoefficient:.2,pressureFactor:constant,driveMu:[[0,0],[.1,.2],[10,.1]],brakeMu:[[0,0],[.1,.2],[10,.1]]};
const wet={...intact,driveMu:[[0,0],[.1,.6],[1,.35],[10,.3]],brakeMu:[[0,0],[.1,.6],[1,.35],[10,.3]]};
const spec={reinforcement:'steel',minimumReferenceSpeedMps:.2,surfaces:{prepared:{intact,exposed,failed},wet:{intact:wet,exposed,failed}},
 treadHeatCapacityJPerC:1000,carcassHeatCapacityJPerC:3000,frictionHeatIntoTyre:.8,
 internalHeatTransferWPerC:30,treadCoolingWPerC:10,carcassCoolingWPerC:5,
 wearTemperatureFactor:constant,wearPressureFactor:constant,wearLoadFactor:constant,wearPerFrictionJ:.000001,wearPerMetre:.0000001};
const state={condition:1,treadTempC:60,carcassTempC:35};
const inp={surfaceId:'prepared',normalLoadN:4000,gaugePressurePa:200000,vehicleSpeedMps:10,wheelOmega:11/.3,effectiveMassKg:350,wheelInertiaKgM2:1};
const atPeak=tyreRoadForce(spec,state,inp);approx(atPeak.forceN,4200);
assert.ok(tyreRoadForce(spec,state,{...inp,wheelOmega:25/.3}).forceN<atPeak.forceN);
assert.ok(tyreRoadForce(spec,state,{...inp,wheelOmega:25/.3}).wheelspin);
assert.ok(tyreRoadForce(spec,state,{...inp,normalLoadN:8000}).forceN<2*atPeak.forceN);
assert.equal(tyreRoadForce(spec,state,{...inp,normalLoadN:0}).forceN,0);
assert.ok(tyreRoadForce(spec,state,{...inp,gaugePressurePa:350000}).forceN<atPeak.forceN);
assert.ok(tyreRoadForce(spec,{...state,treadTempC:120},inp).forceN<atPeak.forceN);
assert.ok(tyreRoadForce(spec,{...state,condition:.5},inp).forceN<atPeak.forceN);
assert.ok(tyreRoadForce(spec,state,{...inp,surfaceId:'wet'}).forceN<atPeak.forceN);
assert.throws(()=>tyreRoadForce(spec,state,{...inp,surfaceId:'unknown'}),/Uncalibrated/);
assert.ok(tyreRoadForce(spec,state,{...inp,wheelOmega:0}).forceN<0);
assert.ok(tyreRoadForce(spec,state,{...inp,vehicleSpeedMps:-10,wheelOmega:-11/.3}).forceN<0);
assert.equal(tyreConditionState(.0500001,'steel').exposed,null);
assert.equal(tyreConditionState(.05,'steel').exposed,'wire');
assert.equal(tyreConditionState(.05,'textile').exposed,'cords');
assert.equal(tyreConditionState(0,'textile').failed,true);
assert.equal(tyreRoadForce(spec,{...state,condition:.05},inp).phase,'exposed');
const burst=tyreRoadForce(spec,{...state,condition:0},inp);
assert.equal(burst.phase,'failed');assert.equal(burst.gaugePressurePa,0);assert.ok(burst.rollingRadiusM<atPeak.rollingRadiusM);
assert.ok(burst.rollingResistanceN>atPeak.rollingResistanceN);
const energy=(v,o)=>.5*inp.effectiveMassKg*v*v+.5*inp.wheelInertiaKgM2*o*o;
for(const [v,o] of [[10,11/.3],[10,0],[-10,-11/.3],[0,10],[0,0]]){
 const result=solveWheelContact(spec,state,{...inp,vehicleSpeedMps:v,wheelOmega:o},.01);
 approx(energy(v,o)-energy(result.vehicleSpeedMps,result.wheelOmega),result.frictionEnergyJ,1e-7);
 assert.ok(result.frictionEnergyJ>=0);
 const oldSlip=o*.3-v,newSlip=result.wheelOmega*.3-result.vehicleSpeedMps;
 assert.ok(Math.abs(newSlip)<=Math.abs(oldSlip)+1e-8);
}
const heat={ambientC:20,frictionEnergyJ:20000,rollingLossJ:1000,distanceM:100,gaugePressurePa:200000,normalLoadN:4000};
const worn=stepTyreCondition(spec,state,heat,.1);assert.ok(worn.condition<1&&worn.treadTempC>60);
const cord=stepTyreCondition(spec,{...state,condition:.06},heat,.1);assert.equal(cord.exposed,'wire');
const fail=stepTyreCondition(spec,{...state,condition:.01},heat,.1);
assert.equal(fail.condition,0);assert.equal(fail.failed,true);assert.equal(fail.newlyFailed,true);
assert.equal(stepTyreCondition(spec,fail,heat,.1).newlyFailed,false);
const guest=stepTyreCondition(spec,{...state,condition:.01},{...heat,damageEnabled:false},.1);
assert.equal(guest.condition,.01);assert.equal(guest.newlyFailed,false);assert.ok(guest.treadTempC>60);
const set=initialTyreConditions(50);assert.equal(safetyConditionPercent(set),50);
assert.equal(safetyConditionPercent({...set,rearLeft:.499}),49);
assert.throws(()=>initialTyreConditions(50.5));
let vehicle={plate:'AAA-123',modelId:'01'},condition=74;
const account={ensureStarterVehicle:async()=>({...vehicle}),loadTrackInspection:async()=>({vehicle:{...vehicle},safety:{plate:vehicle.plate,tyreCondition:condition}})};
assert.equal((await loadTyreConditions(account)).conditions.frontLeft,.74);
condition=54;assert.equal((await loadTyreConditions(account)).conditions.rearLeft,.54);
account.loadTrackInspection=async()=>{throw Error('Offline');};await assert.rejects(loadTyreConditions(account),/Offline/);
account.loadTrackInspection=async()=>{vehicle={plate:'BBB-222',modelId:'02'};return{vehicle,safety:{plate:vehicle.plate,tyreCondition:100}};};
await assert.rejects(loadTyreConditions(account),/Vehicle changed/);
console.log('Tyres: geometry, pressure, footprint, calibrated drive/brake slip, loading, temperature, wear, surfaces, wire/cord threshold, failure, passive contact energy, guest bypass, loaded condition and 50% safety summary tested.');
