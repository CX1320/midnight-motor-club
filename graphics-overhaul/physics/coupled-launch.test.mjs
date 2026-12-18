import assert from 'node:assert/strict';
import {WHEELS,tyreTorsionalFactors} from './tyre.mjs';
import {GRAVITY_MPS2 as g,defineTrack} from './vehicle-config.mjs';
import {definePlanarChassis} from './chassis-planar.mjs';
import {defineSuspension} from './suspension.mjs';
import {defineAeroPackage} from './aerodynamics.mjs';
import {defineParachuteSystem} from './parachute.mjs';
import {defineBrakeSystem} from './brakes-and-controls.mjs';
import {defineShutdownCourse} from './shutdown.mjs';
import {defineCoupledLaunch,initialCoupledLaunch,stepCoupledLaunch} from './coupled-launch.mjs';
// Synthetic calibration used only to verify the solver contract; no
// production tyre or car claims. Driver torque is introduced at the diff.
const per=(f)=>Object.fromEntries(WHEELS.map(k=>[k,f(k)]));
const geom=per(k=>({xM:k.startsWith('front')?1.2:-1.2,yM:k.endsWith('Left')?-.7:.7}));
const chassis=definePlanarChassis({massKg:1140,yawInertiaKgM2:1200,widthM:1.7,lengthM:4,bodyCenterXFromCgM:0,bodyCenterYFromCgM:0,
 corners:per(k=>({...geom[k],wheelInertiaKgM2:1.4,tyreHalfWidthM:.1}))});
const vertical={unsprungMassKg:35,staticNormalN:285*g,springRateNPerM:30000,springMotionRatio:1,
 compressionDamperNsPerM:900,reboundDamperNsPerM:1100,damperMotionRatio:1,bumpTravelM:.12,droopTravelM:.12,bumpStopRateNPerM:150000,droopStopRateNPerM:150000,
 verticalTyreRateNPerM:180000,verticalTyreDampingNsPerM:120};
const diff={type:'open',nominalShareA:.5,carrierInertiaKgM2:.25,designTransferNm:1e4,designOutputNm:1e4};
const config=(drive='rear',rigid=true,slope=.25,stiff=5000,damping=5,maxStepS=.0005,aero=null,extras={})=>{
 const axle=a=>({layout:rigid&&a==='rear'?(a===drive?'live-axle':'rigid-undriven'):'independent',driven:a===drive,...(rigid&&a==='rear'?{axleRollInertiaKgM2:20}:{})});
 const suspension=defineSuspension({sprungMassKg:1000,pitchInertiaKgM2:1400,rollInertiaKgM2:600,antiRollFrontNPerM:8000,antiRollRearNPerM:6000,
 corners:per(k=>({...vertical,...geom[k]})),axleLayouts:{front:axle('front'),rear:axle('rear')}});
 return defineCoupledLaunch({chassis,suspension,cgHeightM:.5,maxStepS,aero,...extras,wheels:per(k=>({rimInertiaKgM2:.9,beltInertiaKgM2:.5,carcassStiffnessNmPerRad:stiff,carcassDampingNmPerRadS:damping,
 hubPathSlope:k.startsWith(drive)?slope:0,shaft:{stiffnessNmPerRad:5000,dampingNmPerRadS:4,lashRad:0,designTorqueNm:1e4},outputInertiaKgM2:.4})),axles:{[drive]:{differential:diff}}});
};
const same=[[0,1],[1e6,1]],profile={rollingRadiusM:.3,rollingResistanceCoefficient:.01,driveMu:[[0,0],[.13,1],[.25,.85],[1,.55],[10,.50]],
 brakeMu:[[0,0],[.13,1],[1,.55],[10,.5]],loadFactor:same,pressureFactor:same,temperatureFactor:same,conditionFactor:[[0,1],[1,1]],
 lateralMu:[[0,0],[.12,1],[1.57,.6]],lateralRetentionByAbsLongitudinalSlip:[[0,1],[1,.3],[10,.2]],longitudinalRetentionByAbsSlipAngle:[[0,1],[1.57,.3]]};
const vprofile={referenceVerticalRateNPerM:180000,verticalDampingNsPerM:120,unloadedRadiusM:.3,
 stiffnessPressureFactor:[[100000,.65],[200000,1]],stiffnessLoadFactor:same,stiffnessTemperatureFactor:same,
 contactStressByPressure:[[100000,130000],[200000,220000]],contactStressLoadFactor:same,patchWidthByPressure:[[100000,.19],[200000,.17]],patchWidthLoadFactor:same};
const torsion={stiffnessPressureFactor:[[100000,.6],[200000,1]],stiffnessLoadFactor:same,stiffnessTemperatureFactor:same,dampingPressureFactor:same,dampingLoadFactor:same,dampingTemperatureFactor:same};
const tyreSpec={torsionalProfiles:{intact:torsion,exposed:torsion,failed:torsion},reinforcement:'steel',minimumReferenceSpeedMps:.2,surfaces:{dry:{intact:profile,exposed:profile,failed:profile},sand:{intact:profile,exposed:profile,failed:profile}},
 verticalProfiles:{intact:vprofile,exposed:vprofile,failed:{...vprofile,unloadedRadiusM:.24}}};
const input=(drive='rear',torque=0,pressure=200000)=>({externalForceXN:0,externalForceYN:0,externalYawMomentNm:0,verticalForceN:0,pitchMomentNm:0,rollMomentNm:0,
 road:per(()=>({heightM:0,velocityMps:0})),brakeCapacityNm:per(()=>0),
 contacts:per(()=>({tyreSpec,tyreState:{condition:1,treadTempC:30,carcassTempC:30},gaugePressurePa:pressure,referenceUnloadedRadiusM:.3,surfaceId:'dry',headingOffsetRad:0})),
 axles:{[drive]:{carrierTorqueNm:torque,powerFlow:'drive'}}});
const torsionState={condition:1,carcassTempC:30};
assert.equal(tyreTorsionalFactors(tyreSpec,torsionState,{gaugePressurePa:100000,normalLoadN:2800}).stiffnessFactor,.6);
assert.equal(tyreTorsionalFactors(tyreSpec,torsionState,{gaugePressurePa:200000,normalLoadN:2800}).stiffnessFactor,1);
assert.throws(()=>tyreTorsionalFactors({...tyreSpec,torsionalProfiles:{}},torsionState,{gaugePressurePa:200000,normalLoadN:2800}),/Uncalibrated/);
const spec=config();
const stationary=stepCoupledLaunch(spec,initialCoupledLaunch(spec),input(),.02);
assert.ok(Math.abs(stationary.state.planar.forwardSpeedMps)<1e-9);
assert.ok(Math.abs(stationary.state.vertical.pitchRad)<1e-9);
assert.ok(Object.values(stationary.carcassTorque).every(v=>Math.abs(v)<1e-9));
assert.ok(Object.values(stationary.state.loadN).every(x=>Math.abs(x-285*g)<1e-8));
function run(spec,inp,seconds=.6,initial={}){
 let s=initialCoupledLaunch(spec,initial),r,maxLoad=0,minLoad=Infinity,maxTwist=0,maxHop=0,energy=0;
 for(let i=0;i<Math.round(seconds/.01);i++){
  r=stepCoupledLaunch(spec,s,inp,.01);s=r.state;
  const k=Object.keys(spec.axles)[0]+'Left';
  const load=s.loadN[k];
  maxLoad=Math.max(maxLoad,load);minLoad=Math.min(minLoad,load);maxTwist=Math.max(maxTwist,Math.abs(s.wheel[k].carcassTwistRad));maxHop=Math.max(maxHop,Math.abs(s.vertical.wheels[k].hubVelocityMps));
  energy+=r.totals[k].frictionEnergyJ;
 }
 return {r,s,maxLoad,minLoad,maxTwist,maxHop,energy};
}
const mild=run(spec,input('rear',100));
assert.ok(mild.s.planar.forwardSpeedMps>0&&mild.maxTwist>0&&mild.energy>0);
assert.ok(mild.minLoad>0&&mild.s.vertical.pitchRad>0);
assert.ok(mild.s.wheel.frontLeft.outputOmega===null);
assert.ok(mild.r.animation.wheels.rearLeft.rotationRad===mild.s.wheel.rearLeft.rimRotationRad);
const hard=run(spec,input('rear',2400));
assert.ok(hard.maxTwist>mild.maxTwist&&hard.energy>mild.energy);
assert.ok(hard.maxLoad-hard.minLoad>mild.maxLoad-mild.minLoad);
assert.ok(hard.maxHop>mild.maxHop);
const stiff=run(config('rear',true,.25,14000,20),input('rear',2400));
assert.ok(stiff.maxTwist<hard.maxTwist);
const fwd=run(config('front',false),input('front',500));
assert.ok(fwd.s.planar.forwardSpeedMps>0&&fwd.s.wheel.rearLeft.outputOmega===null);
const press=run(spec,input('rear',100,100000));
assert.ok(Math.abs(press.s.vertical.heaveM-mild.s.vertical.heaveM)>.00001);
const off=initialCoupledLaunch(spec,{forwardSpeedMps:1,wheelOmega:per(()=>10)});
off.vertical.wheels.rearLeft.hubM=.15;
const jump=stepCoupledLaunch(spec,off,input('rear',50),.0001);
assert.equal(jump.planar.contacts.rearLeft.longitudinalImpulseNs,0);
assert.equal(jump.state.loadN.rearLeft,0);
assert.ok(hard.r.totals.rearLeft.shaftDampingEnergyJ>=0);
assert.ok(hard.r.totals.rearLeft.carcassDampingEnergyJ>=0);
const finer=run(config('rear',true,.25,5000,5,.00025),input('rear',2400));
assert.ok(Math.abs(finer.s.planar.forwardSpeedMps-hard.s.planar.forwardSpeedMps)<.12);
assert.ok(Math.abs(finer.s.planar.distanceM-hard.s.planar.distanceM)<.04);
const coast=run(spec,input('rear',0),.6,{forwardSpeedMps:12,wheelOmega:per(()=>40)});
assert.ok(coast.s.planar.forwardSpeedMps<12&&coast.s.planar.forwardSpeedMps>11);
assert.ok(coast.maxTwist<.005);
const bump=input('rear',0);bump.road.rearLeft={heightM:.025,velocityMps:0};
const live=stepCoupledLaunch(spec,initialCoupledLaunch(spec),bump,.01);
const irsSpec=config('rear',false);
const irs=stepCoupledLaunch(irsSpec,initialCoupledLaunch(irsSpec),bump,.01);
assert.ok(Math.abs(live.state.vertical.wheels.rearRight.hubVelocityMps-irs.state.vertical.wheels.rearRight.hubVelocityMps)>1e-4);
// Actual aerodynamic loads feed the same chassis and vertical solver.
const aero=defineAeroPackage({id:'fixture-aero',frontReferenceRideHeightM:.1,rearReferenceRideHeightM:.1,elements:[{
 id:'installed-body-wing',referenceAreaM2:2,referenceLengthM:2.4,originM:{xM:-1,yM:0,zM:.7},
 axes:{yawRad:[-Math.PI,Math.PI],frontRideHeightM:[0,.3],rearRideHeightM:[0,.3]},
 coefficients:Array.from({length:8},()=>({cd:.4,cy:0,cl:-.2,cp:0,cr:0,cn:0})),calibrationSource:'synthetic test only'
}]},{xM:0,yM:0,zM:.5});
const aeroSpec=config('rear',true,.25,5000,5,.0005,aero);
const weather={temperatureC:15,stationPressurePa:101325,relativeHumidity:0,windDowntrackMps:0,windLateralMps:0};
const highSpeed={forwardSpeedMps:60,wheelOmega:per(()=>200)};
const noAero=run(spec,input('rear',0),.5,highSpeed);
const withAero=run(aeroSpec,{...input('rear',0),weather},.5,highSpeed);
assert.ok(withAero.s.planar.forwardSpeedMps<noAero.s.planar.forwardSpeedMps);
assert.ok(withAero.s.loadN.rearLeft>noAero.s.loadN.rearLeft);
assert.ok(withAero.r.aeroDragWorkJ>0&&withAero.r.aero.verticalForceN<0);
assert.equal(withAero.r.aeroCalibrationClamped,false);
const windy=run(aeroSpec,{...input('rear',0),weather:{...weather,windLateralMps:15}},.5,highSpeed);
// A force behind the CG can steer the nose away as the tyres respond.
// Do not force the final lateral velocity to match wind direction.
const initialWind=stepCoupledLaunch(aeroSpec,initialCoupledLaunch(aeroSpec,highSpeed),{...input('rear',0),weather:{...weather,windLateralMps:15}},.001);
assert.ok(initialWind.aero.forceYN>0&&initialWind.state.planar.lateralVelocityMps>0);
assert.ok(initialWind.aero.yawMomentNm<0);
assert.ok(Math.abs(windy.s.planar.lateralVelocityMps-withAero.s.planar.lateralVelocityMps)>.01);
assert.ok(Math.abs(windy.s.planar.yawRad)>Math.abs(withAero.s.planar.yawRad));
// Complete reduced post-finish coast with fitted chute, brake controller
// and terminal sand segment. The simulation retains the actual speed.
const chutePart={id:'fixture',mountM:{xM:-1.5,yM:0,zM:.5},dragAreaM2:2.5,releaseDelayS:.02,lineStretchDistanceM:3,inflationDistanceM:8,
 inflationForceByProgress:[[0,0],[1,1]],strengthByCondition:[[0,0],[1,1]],minimumInflationAirSpeedMps:5,minimumSustainAirSpeedMps:2,
 tetherElevationRad:0,canopyUltimateLoadN:50000,mountUltimateLoadN:50000,calibrationSource:'synthetic fixture'};
const parachutes=defineParachuteSystem({chutes:[chutePart],autoRelease:{partId:'test-auto',minimumGroundSpeedMps:10,delayAfterFinishS:0}},{xM:0,yM:0,zM:.5});
const brakeSystem=defineBrakeSystem({hardware:{frontServiceNmPerWheel:1000,rearServiceNmPerWheel:800,rearParkingNmPerWheel:500},
 wheels:per(()=>({thermalCapacityJPerC:1000,coolingWPerC:15,fadeStartC:200,fadeEndC:400,minimumFadeFactor:.3,wearPerJ:1e-7,wearEndCapacityFactor:0}))});
const track=defineTrack({id:'tiny-fixture',revision:'v1',timedLengthM:402.336,shutdownLengthM:402.336,endM:864.672,
 lanes:[{id:'left',leftM:-4,rightM:0}],segments:[{fromM:0,toM:402.336,zone:'race',surfaceId:'dry',gradeRad:0},{fromM:402.336,toM:804.672,zone:'shutdown',surfaceId:'dry',gradeRad:0},
 {fromM:804.672,toM:864.672,zone:'trap',surfaceId:'sand',gradeRad:0}]});
const shutdownCourse=defineShutdownCourse({track,finishSensorXFromCgM:1.2,sandBeds:{sand:{depthM:1,bulkDensityKgM3:1600,quasiStaticResistanceCoefficient:.25,inertialDragCoefficient:.5,
 sinkageByContactStressPa:[[0,0],[250000,.1]],calibrationSource:'synthetic fixture'}},stopSpeedMps:.15,stopYawRateRadS:.1,stopDwellS:.15});
const shutSpec=config('rear',true,.25,5000,5,.0005,aero,{parachutes,brakeSystem,shutdownCourse});
const init={...highSpeed,distanceM:402.336,lateralM:-2,chuteConditions:{fixture:1},brakeStates:per(()=>({temperatureC:20,wear:0}))};
const post={...input('rear',0),weather,laneId:'left',mode:'driver',chuteControls:{active:true,autoArmed:true},brakeControls:{footBrake:1,handbrake:0}};
const after=run(shutSpec,post,.6,init);
assert.equal(after.s.parachutes.releaseSource,'automatic');
assert.equal(after.s.parachutes.canopies.fixture.phase,'open');
assert.ok(after.s.planar.forwardSpeedMps<60&&after.s.brakes.frontLeft.temperatureC>20&&after.s.brakes.frontLeft.wear>0);
assert.equal(after.s.shutdown.finished,true);assert.equal(after.s.shutdown.stopped,false);
const guestStop=run(shutSpec,{...post,mode:'guest'},.3,init);
assert.equal(guestStop.s.brakes.frontLeft.wear,0);assert.ok(guestStop.s.brakes.frontLeft.temperatureC>20);
const sandStart={...init,distanceM:803.9};
const throughSand=run(shutSpec,{...post,chuteControls:{active:true,autoArmed:false},brakeControls:{footBrake:0,handbrake:0}},.2,sandStart);
assert.equal(throughSand.s.shutdown.trapEntered,true);
assert.ok(throughSand.s.shutdown.trapWorkJ>0&&throughSand.s.planar.forwardSpeedMps<60);
assert.ok(throughSand.s.shutdown.peakTrapForceN>0);
assert.equal(throughSand.s.shutdown.stopped,false);
console.log('Coupled launch: equilibrium, real shaft & carcass twist, load feedback, pressure, airborne traction loss, RWD/FWD layouts, animated physical wheel rotation.');
