import assert from 'node:assert/strict';
import {rpmToOmega,omegaToRpm,torqueToKW,torqueAtPower,brakeMeanEffectivePressurePa,validateTorqueCurve,interpolateTorque,inertialLoadRatio,createEngineConfig,initialEngine,stepEngine,componentStress,DAMAGE_PARTS} from './engine.mjs';
import {STARTER_SPECS,getStarterSpec,factoryAnchorsComplete} from './starter-specs.mjs';
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
approx(omegaToRpm(rpmToOmega(5000)),5000);
approx(torqueToKW(torqueAtPower(152,5200),5200),152);
approx(torqueToKW(torqueAtPower(74,6000),6000),74);
approx(brakeMeanEffectivePressurePa(200,0.002),400000*Math.PI);
assert.equal(inertialLoadRatio(8000,4000),4);
assert.throws(()=>validateTorqueCurve([[0,0],[1000,50],[1000,1],[2000,0]]));
const curve=validateTorqueCurve([[0,0],[800,70],[3000,150],[5000,130],[7000,0]]);
assert.equal(interpolateTorque(curve,4000),140);
assert.equal(interpolateTorque(curve,10000),0);
// Synthetic test calibration, NOT a starter car's measured parameters.
const weights={
 valvetrain:{speed:1,lack:.35,hotOil:.15},
 rods:{speed:1,loadExcess:.45,knock:.6},
 bearings:{speed:.45,load:.7,lack:1.2,lubricationLoad:1,hotOil:.3},
 pistons:{load:.55,speed:.2,lack:.7,hotCoolant:.7,hotOil:.5,knock:1.25},
 headGasket:{load:.55,hotCoolant:.85,knock:1.2}
};
const config=createEngineConfig({displacementM3:.002,inertiaKgM2:.25,idleRpm:800,stallRpm:350,dragNmAtIdle:15,dragNmAtReference:35,dragReferenceRpm:5500,designRpm:6000,designBmepPa:1000000,idleGovernorGain:0.001,idleMaxThrottle:.4,
 limiter:{cutRpm:5800,resumeRpm:5500},torqueCurve:curve,normalCoolantC:95,hotCoolantC:125,normalOilC:100,hotOilC:150,
 damage:Object.fromEntries(DAMAGE_PARTS.map(part=>[part,{limit:1,fatiguePerCycle:.01,exponent:2,ultimate:4,weights:weights[part],combine:part==='bearings'?'maxBase':'sum'}]))});
const healthy={throttle:1,shaftLoadNm:0,oilFilm:1,coolantC:95,oilC:100,knock:0};
const s=initialEngine(config);
const a=stepEngine(config,s,healthy,.1);
assert.ok(a.omega>s.omega);
assert.ok(a.netTorqueNm>0);
assert.equal(s.elapsedSeconds,0);
assert.deepEqual(s.damage,initialEngine(config).damage);
// Net wide-open torque is not penalized by subtracting map friction twice.
const one=stepEngine(config,initialEngine(config,{rpm:3000}),healthy,1/240);
approx(one.netTorqueNm,150);
const noSpark=stepEngine(config,initialEngine(config,{rpm:3000}),{...healthy,ignitionAvailable:false},1/240);
assert.ok(noSpark.netTorqueNm<0);
const restricted=stepEngine(config,initialEngine(config,{rpm:3000}),{...healthy,airChargeFactor:.7},1/240);
assert.ok(restricted.netTorqueNm<one.netTorqueNm);
const shut=stepEngine(config,initialEngine(config,{rpm:3000}),{...healthy,throttle:0},.01);
assert.ok(shut.netTorqueNm<0);
const limited=stepEngine(config,initialEngine(config,{rpm:5900}),healthy,1/240);
assert.equal(limited.limiterActive,true);assert.ok(limited.netTorqueNm<0);
const forced=stepEngine(config,initialEngine(config,{rpm:5900}),{...healthy,shaftLoadNm:-1000},1/240);
assert.equal(forced.limiterActive,true);assert.ok(forced.omega>rpmToOmega(5900));
const mechanical=stepEngine(config,initialEngine(config,{rpm:7600}),{...healthy,throttle:0,shaftLoadNm:-50},0.2);
assert.ok(mechanical.damage.rods>0&&mechanical.damage.valvetrain>0);
const severe=stepEngine(config,initialEngine(config,{rpm:12500}),{...healthy,throttle:0},1/240);
assert.ok(severe.failedParts.includes('rods'));assert.equal(severe.running,false);
const nodamage=stepEngine(config,initialEngine(config,{rpm:12500,damage:{bearings:.2}}),{...healthy,damageEnabled:false},1/240);
assert.equal(nodamage.damage.bearings,.2);assert.ok(nodamage.failedParts.length===0);
const dry=stepEngine(config,initialEngine(config,{rpm:3000}),{...healthy,oilFilm:0},.15);
assert.ok(dry.damage.bearings>0);assert.equal(dry.damage.valvetrain,0);
const cool=componentStress(config,{rpm:3000,bmepPa:600000,oilFilm:1,coolantC:95,oilC:100,knock:0});
const hot=componentStress(config,{rpm:3000,bmepPa:600000,oilFilm:1,coolantC:145,oilC:130,knock:0});
assert.ok(hot.headGasket>cool.headGasket&&hot.pistons>cool.pistons);
const knock=componentStress(config,{rpm:3000,bmepPa:600000,oilFilm:1,coolantC:95,oilC:100,knock:1});
assert.ok(knock.pistons>cool.pistons&&knock.headGasket>cool.headGasket);
const ungoverned=createEngineConfig({...config,limiter:null});
assert.equal(stepEngine(ungoverned,initialEngine(ungoverned,{rpm:5900}),healthy,1/240).limiterActive,false);
// Substeps produce the same result in the common equivalent render grouping.
let b=initialEngine(config);
for(let i=0;i<12;i++)b=stepEngine(config,b,healthy,1/120);
const c=stepEngine(config,initialEngine(config),healthy,.1);
approx(b.omega,c.omega,1e-7);
assert.equal(STARTER_SPECS['03'].engine.code,'G4FK DOHC');
assert.equal(getStarterSpec('03','manual').transmission.finalDrive,3.842);
assert.equal(getStarterSpec('03','automatic').transmission.ratios.length,4);
assert.equal(getStarterSpec('01','manual').transmission.ratios[0],3.829);
assert.equal(getStarterSpec('01','automatic').transmission.ratios[0],3.059);
assert.equal(getStarterSpec('02','automatic').transmission.ratios,null);
for(const id of Object.keys(STARTER_SPECS))for(const kind of ['manual','automatic'])assert.equal(factoryAnchorsComplete(id,kind),false);
console.log('Engine foundation: SI torque/power/MEP, inertial stress, curve interpolation, fuel cut and mechanical backdrive, part-specific fatigue and catastrophic failure, oil/heat/knock, guest damage bypass, timestep and drivetrain data tests passed.');
