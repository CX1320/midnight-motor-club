import assert from 'node:assert/strict';
import {DEFAULT_RACE_PEDAL_BUTTONS,resolveRacePedals,brakeCapacities,brakeWheel,brakeThermalStep} from './brakes-and-controls.mjs';
import {axleShaftForces,stepAxleTwist} from './axle-compliance.mjs';
assert.equal(DEFAULT_RACE_PEDAL_BUTTONS.manualFootBrake,0); // A
assert.equal(DEFAULT_RACE_PEDAL_BUTTONS.clutchOrAutoFootBrake,6); // LT
assert.equal(DEFAULT_RACE_PEDAL_BUTTONS.throttle,7); // RT
assert.equal(DEFAULT_RACE_PEDAL_BUTTONS.handbrake,4); // LB
const race={throttle:.8,clutch:.4,manualFootBrake:1,handbrake:1};
assert.deepEqual(resolveRacePedals({transmission:'manual',active:true,race}),{throttle:.8,clutchPedal:.4,footBrake:1,handbrake:1});
assert.deepEqual(resolveRacePedals({transmission:'automatic',active:true,race}),{throttle:.8,clutchPedal:null,footBrake:.4,handbrake:1});
assert.deepEqual(resolveRacePedals({transmission:'manual',active:false,race}),{throttle:0,clutchPedal:0,footBrake:0,handbrake:0});
// Synthetic fixture; capacities will be calibrated per actual vehicle.
const spec={frontServiceNmPerWheel:1000,rearServiceNmPerWheel:600,rearParkingNmPerWheel:400};
assert.deepEqual(brakeCapacities(spec,{footBrake:0,handbrake:1}),{frontLeft:0,frontRight:0,rearLeft:400,rearRight:400});
assert.deepEqual(brakeCapacities(spec,{footBrake:.5,handbrake:0}),{frontLeft:500,frontRight:500,rearLeft:300,rearRight:300});
assert.equal(brakeCapacities(spec,{footBrake:1,handbrake:1}).rearLeft,600);
const restrained=brakeWheel({freeOmega:2,inertiaKgM2:1,capacityNm:500,dt:.01});
assert.equal(restrained.omega,0);assert.equal(restrained.held,true);assert.equal(restrained.heatJ,2);
const released=brakeWheel({freeOmega:2,inertiaKgM2:1,capacityNm:0,dt:.01});assert.equal(released.omega,2);
const spin=brakeWheel({freeOmega:10,inertiaKgM2:1,capacityNm:400,dt:.01});assert.equal(spin.omega,6);
const reverse=brakeWheel({freeOmega:-10,inertiaKgM2:1,capacityNm:400,dt:.01});assert.equal(reverse.omega,-6);assert.ok(reverse.brakeTorqueNm>0);
const specBrake={thermalCapacityJPerC:1000,coolingWPerC:20,fadeStartC:300,fadeEndC:500,minimumFadeFactor:.3,wearPerJ:.000001};
const hot=brakeThermalStep(specBrake,{temperatureC:400,wear:0},{heatJ:10000,ambientC:20},.1);
assert.ok(hot.wear>0&&hot.frictionMultiplier<1);
assert.equal(brakeThermalStep(specBrake,{temperatureC:400,wear:0},{heatJ:10000,ambientC:20,damageEnabled:false},.1).wear,0);
const axle={stiffnessNmPerRad:3000,dampingNmPerRadS:10,lashRad:.01,designTorqueNm:700};
const relaxed=axleShaftForces(axle,{relativeAngleRad:0,relativeOmegaRadS:0});assert.equal(relaxed.torqueNm,0);
const backlash=axleShaftForces(axle,{relativeAngleRad:.005,relativeOmegaRadS:1});assert.equal(backlash.torqueNm,0);
const takingUp=stepAxleTwist(axle,{relativeAngleRad:0},{inputOmega:6,outputOmega:0},.02);
assert.ok(takingUp.storedEnergyJ>0&&takingUp.torqueNm>0);
const holding=axleShaftForces(axle,{relativeAngleRad:takingUp.relativeAngleRad,relativeOmegaRadS:0});
assert.ok(holding.elasticNm>0&&holding.dissipatedPowerW===0);
const releasing=stepAxleTwist(axle,takingUp,{inputOmega:0,outputOmega:4},.02);
assert.ok(releasing.storedEnergyJ<takingUp.storedEnergyJ);
assert.ok(releasing.dissipatedPowerW>=0);
console.log('Brake and axle tests: approved contextual controller mapping, rear-only handbrake, all-wheel foot brake, wheel hold and heat, guest wear bypass, elastic preload, lash and spring unloading.')
