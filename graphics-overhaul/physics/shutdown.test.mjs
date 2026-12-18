import assert from 'node:assert/strict';
import {defineParachuteSystem,resolveVehicleParachutes,initialParachutes,stepParachutes} from './parachute.mjs';
import {chuteLeverView} from './chute-lever.mjs';
import {defineBrakeSystem,initialBrakeSystem,brakeSystemCommands,advanceBrakeSystem} from './brakes-and-controls.mjs';
import {defineTrack} from './vehicle-config.mjs';
import {defineSandBed,sandBedResistance,defineShutdownCourse,shutdownWheelSurface,finishSensorCrossed,initialShutdown,advanceShutdown} from './shutdown.mjs';
import {defineRaceBoundaries,initialBoundaryOutcome,evaluateRaceBoundaries} from './race-boundaries.mjs';
import {initialRaceStability,advanceRaceStability} from './race-stability.mjs';
const cg={xM:1.2,yM:0,zM:.5};
// Synthetic test coefficients, NOT setup or road-safety recommendations.
const chute={id:'one',mountM:{xM:-.4,yM:0,zM:.5},dragAreaM2:2.5,releaseDelayS:.05,lineStretchDistanceM:4,inflationDistanceM:12,
 inflationForceByProgress:[[0,0],[.5,.6],[.9,1.2],[1,1]],strengthByCondition:[[0,0],[1,1]],minimumInflationAirSpeedMps:6,minimumSustainAirSpeedMps:3,
 tetherElevationRad:.05,canopyUltimateLoadN:50000,mountUltimateLoadN:50000,calibrationSource:'synthetic'};
const manual=defineParachuteSystem({chutes:[chute]},cg),automatic=defineParachuteSystem({chutes:[chute],autoRelease:{partId:'test-upgrade',delayAfterFinishS:.02,minimumGroundSpeedMps:5}},cg);
const fitted={mass:{center:cg},fitted:{safety:{id:'chute-kit',physics:{parachuteInstallation:[chute]}}}};
assert.equal(resolveVehicleParachutes(fitted).autoRelease,null);
assert.equal(resolveVehicleParachutes(fitted).chutes[0].id,'safety:one');
const equipped=resolveVehicleParachutes({...fitted,fitted:{...fitted.fitted,release:{id:'fitted-controller',physics:{automaticChuteRelease:{delayAfterFinishS:.02,minimumGroundSpeedMps:5}}}}});
assert.equal(equipped.autoRelease.partId,'fitted-controller');
const initial=spec=>initialParachutes(spec,Object.fromEntries(spec.chutes.map(c=>[c.id,1])));
const weather={temperatureC:15,stationPressurePa:101325,relativeHumidity:0,windDowntrackMps:0,windLateralMps:0};
const pose={forwardSpeedMps:85,lateralVelocityMps:0,yawRad:0};
const cmd={active:true,manualDeploy:false,autoArmed:false,finishCrossed:false,pose,weather};
const run=(spec,s,ctrl,time)=>{
 let r;
 for(let i=0;i<Math.round(time/.01);i++){r=stepParachutes(spec,s,ctrl,.01);s=r.state;}
 return r;
};
let r=run(manual,initial(manual),{...cmd,autoArmed:true,finishCrossed:true},.5);
assert.equal(r.state.leverPulled,false);assert.equal(r.forceXN,0);
r=run(automatic,initial(automatic),{...cmd,autoArmed:true},.5);
assert.equal(r.state.leverPulled,false);
r=run(automatic,initial(automatic),{...cmd,finishCrossed:true},.5);
assert.equal(r.state.leverPulled,false);
r=run(manual,initial(manual),{...cmd,manualDeploy:true},.02);
assert.equal(r.state.leverPulled,true);assert.equal(r.forceXN,0);assert.equal(r.state.releaseSource,'manual');
r=run(manual,r.state,cmd,.5);
assert.equal(r.state.canopies.one.phase,'open');assert.ok(r.forceXN<0&&r.verticalForceN>0);
const openForce=r.forceXN;
const slower=stepParachutes(manual,r.state,{...cmd,pose:{...pose,forwardSpeedMps:42.5}},.01);
assert.ok(Math.abs(slower.forceXN/openForce-.25)<1e-9);
const tail=stepParachutes(manual,r.state,{...cmd,weather:{...weather,windDowntrackMps:10}},.01);
assert.ok(Math.abs(tail.forceXN)<Math.abs(openForce));
const collapsed=stepParachutes(manual,r.state,{...cmd,pose:{...pose,forwardSpeedMps:1}},.01);
assert.equal(collapsed.state.canopies.one.phase,'collapsed');assert.equal(collapsed.forceXN,0);
r=run(automatic,initial(automatic),{...cmd,finishCrossed:true,autoArmed:true},.5);
assert.equal(r.state.releaseSource,'automatic');assert.equal(r.state.canopies.one.phase,'open');
assert.equal(chuteLeverView({active:true,system:automatic,state:r.state}).automatic,true);
assert.equal(chuteLeverView({active:true,system:automatic,state:r.state}).enabled,false);
assert.equal(chuteLeverView({active:true,system:manual,state:initial(manual)}).enabled,true);
assert.equal(chuteLeverView({active:true,system:{chutes:[]},state:null}).visible,false);
const dual=defineParachuteSystem({chutes:[{...chute,mountM:{...chute.mountM,yM:-.4}},{...chute,id:'two',mountM:{...chute.mountM,yM:.4},releaseDelayS:.3}]},cg);
const stagger=run(dual,initial(dual),{...cmd,manualDeploy:true},.15);
assert.ok(stagger.canopyLoads.one.appliedHorizontalN>0&&stagger.canopyLoads.two.appliedHorizontalN===0&&Math.abs(stagger.yawMomentNm)>0);
const allOpen=run(dual,stagger.state,cmd,.6);
assert.ok(Math.abs(allOpen.forceXN/openForce-2)<1e-9&&Math.abs(allOpen.yawMomentNm)<1e-9);
const weak=defineParachuteSystem({chutes:[{...chute,canopyUltimateLoadN:2000}]},cg);
const failed=run(weak,initial(weak),{...cmd,manualDeploy:true},.5);
assert.equal(failed.state.canopies.one.phase,'failed');assert.equal(failed.forceXN,0);
assert.equal(run(weak,failed.state,{...cmd,manualDeploy:true},.5).forceXN,0);
// Optional ABS and physical temperature fade.
const wheelIds=['frontLeft','frontRight','rearLeft','rearRight'], per=v=>Object.fromEntries(wheelIds.map(k=>[k,{...v}]));
const thermal={thermalCapacityJPerC:500,coolingWPerC:10,fadeStartC:200,fadeEndC:400,minimumFadeFactor:.4,wearPerJ:1e-6,wearEndCapacityFactor:.2};
const brakeSpec=defineBrakeSystem({hardware:{frontServiceNmPerWheel:1000,rearServiceNmPerWheel:600,rearParkingNmPerWheel:400},wheels:per(thermal),
 abs:{releaseSlip:.22,restoreSlip:.1,releaseRatePerS:10,restoreRatePerS:5,minimumSpeedMps:2}});
const cold=initialBrakeSystem(brakeSpec,per({temperatureC:20,wear:0})),locked=per({vehicleSpeedMps:25,slipRatio:-.7});
const commands=brakeSystemCommands(brakeSpec,cold,{footBrake:1,handbrake:0},locked,.05);
assert.ok(commands.capacities.frontLeft<1000&&commands.pressures.frontLeft<1);
const hb=brakeSystemCommands(brakeSpec,cold,{footBrake:0,handbrake:1},locked,.05);
assert.equal(hb.capacities.rearLeft,400);assert.equal(hb.capacities.frontLeft,0);
const heat=Object.fromEntries(wheelIds.map(k=>[k,160000]));
const heated=advanceBrakeSystem(brakeSpec,cold,{heatJ:heat,pressures:commands.pressures,ambientC:20,damageEnabled:true},.05);
assert.ok(heated.frontLeft.frictionMultiplier<1&&heated.frontLeft.wear>0);
const guest=advanceBrakeSystem(brakeSpec,cold,{heatJ:heat,pressures:commands.pressures,ambientC:20,damageEnabled:false},.05);
assert.equal(guest.frontLeft.wear,0);assert.ok(guest.frontLeft.temperatureC>20);
const sand={depthM:1,bulkDensityKgM3:1600,quasiStaticResistanceCoefficient:.25,inertialDragCoefficient:1,sinkageByContactStressPa:[[0,0],[250000,.1]],calibrationSource:'synthetic'};
const bed=defineSandBed(sand);
const resist=(speed,load=3000)=>sandBedResistance(bed,{normalLoadN:load,contactAreaM2:.012,patchWidthM:.2,speedMps:speed});
assert.ok(resist(60).forceN>resist(30).forceN&&resist(30).forceN>0);assert.equal(resist(30,0).forceN,0);
assert.equal(resist(0).forceN,0);
const track=defineTrack({id:'test-track',revision:'test',timedLengthM:402.336,shutdownLengthM:402.336,endM:864.672,
 lanes:[{id:'left',leftM:-4,rightM:0}],segments:[{fromM:0,toM:402.336,zone:'race',surfaceId:'dry',gradeRad:0},{fromM:402.336,toM:804.672,zone:'shutdown',surfaceId:'dry',gradeRad:0},{fromM:804.672,toM:864.672,zone:'trap',surfaceId:'sand',gradeRad:0}]});
const course=defineShutdownCourse({track,finishSensorXFromCgM:1.2,sandBeds:{sand},stopSpeedMps:.2,stopYawRateRadS:.1,stopDwellS:.1});
assert.equal(finishSensorCrossed(course,{distanceM:401.2,yawRad:0}),true);
assert.equal(shutdownWheelSurface(course,{distanceM:804,yawRad:0},{xM:1.2,yM:-.7},'left').zone,'trap');
assert.equal(shutdownWheelSurface(course,{distanceM:804,yawRad:0},{xM:-1.2,yM:-.7},'left').zone,'shutdown');
let state=initialShutdown();
const update={pose:{...pose,distanceM:803,yawRateRadS:0},finishCrossed:true,inSand:true,trapWorkJ:100,peakTrapForceN:2000,wheelRimSpeedMps:85};
state=advanceShutdown(course,state,update,.05);
assert.equal(state.trapEntrySpeedMps,85);assert.equal(state.stopped,false);
state=advanceShutdown(course,state,{...update,pose:{...update.pose,forwardSpeedMps:.01},wheelRimSpeedMps:.01},.05);
assert.equal(state.stopped,false);
state=advanceShutdown(course,state,{...update,pose:{...update.pose,forwardSpeedMps:.01},wheelRimSpeedMps:.01},.05);
assert.equal(state.stopped,true);assert.equal(state.trapWorkJ,300);
// Terminal barrier collision is adjudicated before any QTE, just like
// an outer wall. Merely going into the sand does not teleport/stop a car.
const bounds=defineRaceBoundaries({left:{kind:'wall',lateralM:-4},right:{kind:'wall',lateralM:4},centerlineM:0,assignedSide:'left',endArrestorM:864.672});
const car={lengthM:4,widthM:1.6,bodyCenterXFromCgM:0,bodyCenterYFromCgM:0,corners:Object.fromEntries(wheelIds.map(k=>[k,{xM:k.startsWith('front')?1.2:-1.2,yM:k.endsWith('Left')?-.7:.7,tyreHalfWidthM:.1}]))};
const start={...pose,distanceM:862,lateralM:-2,yawRateRadS:0,lateralAccelerationMps2:0};
const end={...start,distanceM:865};
const hit=evaluateRaceBoundaries(bounds,car,start,end,initialBoundaryOutcome(),.05);
assert.equal(hit.state.crash.kind,'end-arrestor');assert.equal(hit.state.crash.normalImpactSpeedMps,85);
const outcome=advanceRaceStability(bounds,car,start,end,initialRaceStability(),{nowS:1,nextCueDelayS:.1,mode:'driver',active:true,heldDirections:{}},.05);
assert.equal(outcome.state.boundary.crashed,true);assert.deepEqual(outcome.state.streetCredEvents,[{id:'crash',kind:'crash',reason:'end-arrestor'}]);
console.log('Shutdown: manual/upgrade-gated auto, opening delay, dual asymmetry, dynamic drag, rupture, lever states, brake fade/ABS, sand resistance/entry and stopping, terminal crash/SC.');
