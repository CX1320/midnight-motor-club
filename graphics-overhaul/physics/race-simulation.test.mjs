import assert from 'node:assert/strict';
import {assembleRaceBuild,resolveRaceRecipe} from './race-build.mjs';
import {defineRaceSimulation,initialRaceSimulation,advanceRaceSimulation,raceSimulationReport} from './race-simulation.mjs';
import {defineDragTiming} from './drag-timing.mjs';
import {initialDragMeeting,advanceDragMeeting,meetingLaneView,disconnectDragDriver,dragMeetingResult} from './drag-meeting.mjs';
import {initialRaceQueue,joinRaceQueue,callNextRace,chooseQueuedLane,resolveQueuedLanes,beginQueuedRace,raceQueueView} from './race-queue.mjs';
import {spectatorFrame} from './race-spectator.mjs';
import {defineTrack} from './vehicle-config.mjs';
import {defineShutdownCourse} from './shutdown.mjs';
import {defineRaceBoundaries} from './race-boundaries.mjs';
import {WHEELS} from './tyre.mjs';
import {DAMAGE_PARTS,rpmToOmega} from './engine.mjs';
// Entirely synthetic engineering fixtures: no claim of real starter vehicle
// or tyre calibration. Actual parts and revisions resolve through build.
const per=f=>Object.fromEntries(WHEELS.map(k=>[k,f(k)]));
const geom=per(k=>({xM:k.startsWith('front')?1.2:-1.2,yM:k.endsWith('Left')?-.7:.7}));
const same=[[0,1],[1e6,1]],profile={rollingRadiusM:.3,rollingResistanceCoefficient:.01,driveMu:[[0,0],[.13,1],[.25,.85],[1,.55],[10,.50]],
 brakeMu:[[0,0],[.13,1],[1,.55],[10,.5]],loadFactor:same,pressureFactor:same,temperatureFactor:same,conditionFactor:[[0,1],[1,1]],
 lateralMu:[[0,0],[.12,1],[1.57,.6]],lateralRetentionByAbsLongitudinalSlip:[[0,1],[1,.3],[10,.2]],longitudinalRetentionByAbsSlipAngle:[[0,1],[1.57,.3]]};
const vprofile={referenceVerticalRateNPerM:180000,verticalDampingNsPerM:120,unloadedRadiusM:.3,
 stiffnessPressureFactor:[[100000,.65],[200000,1]],stiffnessLoadFactor:same,stiffnessTemperatureFactor:same,
 contactStressByPressure:[[100000,130000],[200000,220000]],contactStressLoadFactor:same,patchWidthByPressure:[[100000,.19],[200000,.17]],patchWidthLoadFactor:same};
const torsion={stiffnessPressureFactor:[[100000,.6],[200000,1]],stiffnessLoadFactor:same,stiffnessTemperatureFactor:same,dampingPressureFactor:same,dampingLoadFactor:same,dampingTemperatureFactor:same};
const tyreSpec={torsionalProfiles:{intact:torsion,exposed:torsion,failed:torsion},reinforcement:'steel',minimumReferenceSpeedMps:.2,surfaces:{dry:{intact:profile,exposed:profile,failed:profile},sand:{intact:profile,exposed:profile,failed:profile}},
 verticalProfiles:{intact:vprofile,exposed:vprofile,failed:{...vprofile,unloadedRadiusM:.24}}};
Object.assign(tyreSpec,{treadHeatCapacityJPerC:500,carcassHeatCapacityJPerC:2000,frictionHeatIntoTyre:.6,internalHeatTransferWPerC:20,treadCoolingWPerC:10,carcassCoolingWPerC:5,
 wearTemperatureFactor:same,wearPressureFactor:same,wearLoadFactor:same,wearPerFrictionJ:3e-6,wearPerMetre:1e-6});
const weights={bearings:{lack:3,load:.5,speed:.1},valvetrain:{speed:1},rods:{speed:1,load:.1},pistons:{load:.4,knock:1},headGasket:{hotCoolant:1,knock:1}};
const engine={displacementM3:.002,inertiaKgM2:.25,idleRpm:800,stallRpm:350,dragNmAtIdle:15,dragNmAtReference:35,dragReferenceRpm:5500,designRpm:6000,designBmepPa:1000000,idleGovernorGain:.001,idleMaxThrottle:.4,
 limiter:{cutRpm:5800,resumeRpm:5500},torqueCurve:[[0,0],[800,70],[3000,150],[5000,130],[7000,0]],normalCoolantC:95,hotCoolantC:125,normalOilC:100,hotOilC:150,
 damage:Object.fromEntries(DAMAGE_PARTS.map(k=>[k,{weights:weights[k],limit:1,fatiguePerCycle:.002,exponent:2,ultimate:4}]))};
const clutch={surfaces:2,mu:.35,staticMu:.4,clampForceN:5000,innerM:.07,outerM:.12,biteStart:.2,biteEnd:.8,fadeStartC:250,fadeEndC:400,minFade:.2,thermalCapacityJPerC:2000,coolingWPerC:30,wearPerJ:1e-7};
const factoryAuto={...clutch,driveMap:[{speedRatio:0,torqueRatio:1.9,kMetric:130},{speedRatio:.5,torqueRatio:1.4,kMetric:150},{speedRatio:1,torqueRatio:1,kMetric:null}],coastMap:[{speedRatio:0,torqueRatio:1,kMetric:200},{speedRatio:1,torqueRatio:1,kMetric:null}],thermalCapacityJPerC:2000,coolingWPerC:20,normalHotC:100,hotWearPerC2Second:1e-6};
const gearbox={type:'manual',ratios:[3,2,1.2],reverseRatio:3.2,finalDrive:3.5,gearboxEfficiency:.96,finalDriveEfficiency:.96,inputInertiaKgM2:.18,pathStiffnessNmPerRad:1200,pathDampingNmPerRadS:1,shiftTimeS:.09,gearboxThermal:{thermalCapacityJPerC:2500,coolingWPerC:20,normalHotC:140,hotWearPerC2Second:1e-7,wearPerLossJ:1e-7,designInputNm:350,ultimateInputNm:1500,overloadWearPerS:.001}};
const env={calibrationSource:'synthetic fixture',oilLevelFilm:[[0,0],[1,1]],oilQualityFilm:[[0,.45],[1,1]],oilTemperatureFilm:[[-20,.5],[95,1],[350,.1]],oilRpmFilm:[[0,0],[700,1],[12000,1]],
 filterAirFactor:[[0,.45],[1,1]],unfilteredAirFactor:1.02,plugConditionEfficiency:[[0,0],[1,1]],plugGapEfficiency:[[.4,.9],[1,1],[1.5,.6]],plugHeatRangeEfficiency:[[1,.85],[5,1],[9,.85]],
 plugAppearanceEfficiency:{normal:1,'carbon-fouled':.6,'oil-fouled':.5,overheated:.8,worn:.8,'ash-fouled':.7},timingEfficiency:[[-20,.6],[0,1],[20,.7]],timingKnock:[[-20,0],[0,0],[20,.5]],temperatureKnock:[[0,0],[95,0],[150,.5]],
 coolantLevelCooling:[[0,0],[1,1]],coolingBySpeed:[[0,.3],[50,1]],coolantCapacityJPerC:15000,oilCapacityJPerC:10000,coolantCoolingWPerC:100,oilCoolingWPerC:20,exchangeWPerC:20,coolantHeatPerNetW:.3,oilHeatPerNetW:.1,coolantHeatPerDragW:.1,oilHeatPerDragW:.6};
const corner={unsprungMassKg:35,unsprungCenterZM:.3,unsprungInertiaKgM2:{pitch:2,roll:2,yaw:2},springRateNPerM:30000,springMotionRatio:1,compressionDamperNsPerM:900,reboundDamperNsPerM:1100,damperMotionRatio:1,bumpTravelM:.12,droopTravelM:.12,bumpStopRateNPerM:150000,droopStopRateNPerM:150000,verticalTyreRateNPerM:180000,verticalTyreDampingNsPerM:120};
const wheel={rimInertiaKgM2:.9,beltInertiaKgM2:.5,tyreHalfWidthM:.1,carcassStiffnessNmPerRad:5000,carcassDampingNmPerRadS:5,hubPathSlope:0,shaft:{stiffnessNmPerRad:5000,dampingNmPerRadS:4,lashRad:0,designTorqueNm:1e4},outputInertiaKgM2:.4};
const differential={type:'open',nominalShareA:.5,carrierInertiaKgM2:.25,designTransferNm:1e4,designOutputNm:1e4};
const diffThermal={thermalCapacityJPerC:2000,coolingWPerC:20,wearPerGearJ:1e-7,wearPerSlipJ:1e-7};
const brakeDefinition={thermalCapacityJPerC:1000,coolingWPerC:15,fadeStartC:200,fadeEndC:400,minimumFadeFactor:.3,wearPerJ:1e-7,wearEndCapacityFactor:0};
const chute={id:'main',mountM:{xM:-1.5,yM:0,zM:.5},dragAreaM2:2.5,releaseDelayS:.02,lineStretchDistanceM:1,inflationDistanceM:1,inflationForceByProgress:[[0,0],[1,1]],strengthByCondition:[[0,0],[1,1]],minimumInflationAirSpeedMps:5,minimumSustainAirSpeedMps:2,tetherElevationRad:0,canopyUltimateLoadN:50000,mountUltimateLoadN:50000,calibrationSource:'synthetic'};
const part=(slot,type,physics,massKg=2)=>({id:slot+'-r1',revision:'r1',name:slot,category:slot,componentType:type,price:300,available:true,fitments:[{platformId:'fixture',slot}],massAtMounts:[{massKg,inertiaKgM2:{roll:0,pitch:0,yaw:0}}],physics,service:{replaceable:true,replacementFamily:slot,laborHours:1,serviceMinimumCondition:.1}});
const mk=(auto=false,drive='rear',gearboxOverride={})=>{
 const t=auto?{...gearbox,type:'automatic',shiftSchedule:gearbox.ratios.map(()=>({up:[[0,2000],[1,4500]],down:[[0,1000],[1,2500]]})),...gearboxOverride}:{...gearbox,...gearboxOverride};
 const list=[part('engine','complete-engine',{engine,env},90),part('gearbox','gearbox',{transmission:t},35),part('coupler',auto?'torque-converter':'clutch',{[auto?'converter':'clutch']:auto?factoryAuto:clutch}),part('tyres','tyres',{definition:{tyreSpec,coldGaugePa:200000,coldTempC:20,referenceUnloadedRadiusM:.3,headingOffsetRad:0}}),
 part('front-brake','front-brakes',{brakeDefinition}),part('rear-brake','rear-brakes',{brakeDefinition}),part('diff','differential',{differential,thermal:diffThermal,finalDrive:3.5}),part('chute','parachutes',{parachuteInstallation:[chute],impactDamage:{energyShareByZone:{rear:.2,'rear-left':.2,'rear-right':.2},onsetJ:5,failureJ:500,calibrationSource:'synthetic'}})];
 const parts=Object.fromEntries(list.map(p=>[p.id,p]));
 const vehicle={id:'fixture-'+drive+(auto?'-auto':'-manual'),platformId:'fixture',variantId:auto?'auto':'manual',revision:'r1',chassis:{aeroSlots:[]},
  baseMassComponents:[{massKg:750,position:{xM:0,yM:0,zM:.55},inertiaKgM2:{pitch:850,roll:350,yaw:900}},...WHEELS.map(k=>({massKg:35,position:{...geom[k],zM:.3},inertiaKgM2:{pitch:2,roll:2,yaw:2}}))],
  slots:Object.fromEntries(list.map(p=>[p.category,{category:p.category,factoryPartId:p.id,mounts:[{xM:0,yM:0,zM:.55}]}]))};
 const ref=(slot,...path)=>({$slot:slot,path});
 const recipe={geometry:{widthM:1.7,lengthM:4,bodyCenterM:{xM:0,yM:0},corners:geom},
  suspension:{antiRollFrontNPerM:8000,antiRollRearNPerM:6000,corners:per(()=>corner),axleLayouts:{front:{layout:'independent',driven:drive==='front'},rear:{layout:'independent',driven:drive==='rear'}}},
  wheels:per(()=>wheel),axles:{[drive]:{differential:ref('diff','differential')}},
  engine:ref('engine','engine'),engineEnvironment:ref('engine','env'),
  transmission:{$merge:[ref('gearbox','transmission'),{finalDrive:ref('diff','finalDrive'),[auto?'converter':'clutch']:ref('coupler',auto?'converter':'clutch')}]},
  tyreDefinitions:per(()=>ref('tyres','definition')),brakes:{hardware:{frontServiceNmPerWheel:2000,rearServiceNmPerWheel:2000,rearParkingNmPerWheel:500},wheels:per(k=>ref(k.startsWith('front')?'front-brake':'rear-brake','brakeDefinition'))},
  damageBindings:{engine:Object.fromEntries(DAMAGE_PARTS.map(k=>[k,'engine'])),coupler:'coupler',gearbox:'gearbox',tyres:per(()=> 'tyres'),brakes:per(k=>k.startsWith('front')?'front-brake':'rear-brake'),diff:{[drive]:'diff'},chutes:{'chute:main':'chute'}},differentialThermal:{[drive]:ref('diff','thermal')}};
 const aeroPackages=[{vehicleId:vehicle.id,variantId:vehicle.variantId,vehicleRevision:vehicle.revision,partRevisions:{},settings:{},id:'fixture-aero',frontReferenceRideHeightM:.1,rearReferenceRideHeightM:.1,
  elements:[{id:'body',originM:{xM:0,yM:0,zM:.5},referenceAreaM2:2,referenceLengthM:2.4,axes:{yawRad:[-Math.PI,Math.PI],frontRideHeightM:[0,.3],rearRideHeightM:[0,.3]},coefficients:Array.from({length:8},()=>({cd:.4,cy:0,cl:0,cp:0,cr:0,cn:0})),calibrationSource:'synthetic fixture'}]}];
 return {vehicle,parts,recipe,aeroPackages};
};
const track=defineTrack({id:'fixture-quarter',revision:'r1',timedLengthM:402.336,shutdownLengthM:200,endM:652.336,lanes:[{id:'left',leftM:-4,rightM:0},{id:'right',leftM:0,rightM:4}],
 segments:[{fromM:0,toM:402.336,zone:'race',surfaceId:'dry',gradeRad:0},{fromM:402.336,toM:602.336,zone:'shutdown',surfaceId:'dry',gradeRad:0},{fromM:602.336,toM:652.336,zone:'trap',surfaceId:'sand',gradeRad:0}]});
const shutdownCourse=defineShutdownCourse({track,finishSensorXFromCgM:1.2,sandBeds:{sand:{depthM:1,bulkDensityKgM3:1600,quasiStaticResistanceCoefficient:.25,inertialDragCoefficient:.5,sinkageByContactStressPa:[[0,0],[250000,.1]],calibrationSource:'synthetic fixture'}},stopSpeedMps:.15,stopYawRateRadS:.15,stopDwellS:.05});
const boundaries=defineRaceBoundaries({left:{kind:'wall',lateralM:-4},right:{kind:'wall',lateralM:4},centerlineM:0,assignedSide:'left',endArrestorM:track.endM});
const material={restitution:.1,friction:.3,vehicleEnergyFraction:.9};
const raceConfig={boundaries,laneId:'left',weather:{temperatureC:20,stationPressurePa:101325,relativeHumidity:0,windDowntrackMps:0,windLateralMps:0},
 impactSurfaces:{left:material,right:material,end:material},qteWarning:{warningSeconds:.7,urgentSeconds:.2},qteTiming:{minTravelS:.15,maxTravelS:.5,targetLeadS:.1,hitWindowS:.1,perfectWindowS:.02},nextCueDelayS:.1,seed:1};
const assemble=(m,opts={})=>defineRaceSimulation(assembleRaceBuild({...m,plate:'TST-001',shutdownCourse,...opts}),raceConfig);
const source=mk(),spec=assemble(source);
const service={plate:'TST-001',oilLevel:1,oilQuality:1,coolantLevel:1,filter:{installed:true,condition:1},sparkPlug:{installed:true,condition:1,appearance:'normal',gapMm:1,heatRange:5},ignitionTimingOffsetDegrees:0};
const temp={coolantC:95,oilC:95,tyresC:per(()=>20),brakesC:per(()=>20),couplerC:20,gearboxC:20,diffC:{rear:20,front:20}};
const initial=(sp,extra={})=>initialRaceSimulation(sp,{mode:'driver',componentConditions:Object.fromEntries(Object.keys(sp.damageManifest.eligible).map(k=>[k,1])),service,temperature:temp,engineRpm:3000,...extra});
const ctrl={throttle:1,clutchPedal:0,footBrake:0,handbrake:0};
const run=(sp,s,seconds,c=ctrl,frame=.05)=>{
 for(let t=0;t<seconds-1e-9&&s.phase==='running';){const h=Math.min(frame,seconds-t);s=advanceRaceSimulation(sp,s,c,h);t+=h;}
 return s;
};

const full=run(spec,initial(spec),.48);
assert.ok(full.launch.planar.forwardSpeedMps>.15,'car should move through actual gearbox and clutch: '+full.launch.planar.forwardSpeedMps);
assert.ok(full.powertrain.engine.omega<rpmToOmega(6000));
assert.ok(full.powertrain.coupler.slipEnergyJ>0);
assert.ok(full.lastTelemetry.carrierTorqueNm!==0);
assert.equal(full.stability.cue,null);
assert.ok(full.tyreStates.rearLeft.condition<1);
assert.ok(full.launch.diff.rear.wear>0);assert.ok(full.powertrain.gearbox.wear>0);
assert.ok(raceSimulationReport(spec,full).diagnosis.some(p=>p.partId==='tyres-r1'));
const differentFrame=run(spec,initial(spec),.48,ctrl,.024);
assert.equal(full.tick,differentFrame.tick);assert.equal(full.launch.planar.forwardSpeedMps,differentFrame.launch.planar.forwardSpeedMps);
const clutchIn=run(spec,initial(spec),.48,{...ctrl,clutchPedal:1});
assert.ok(Math.abs(clutchIn.launch.planar.forwardSpeedMps)<1e-7);
assert.ok(clutchIn.powertrain.engine.omega>full.powertrain.engine.omega);
const sparkless=run(spec,initial(spec,{service:{...service,sparkPlug:{...service.sparkPlug,installed:false,appearance:'',condition:0}},engineRpm:0,engineRunning:false}),.15);
assert.ok(Math.abs(sparkless.launch.planar.forwardSpeedMps)<1e-7);
const oily=run(spec,initial(spec,{service:{...service,oilLevel:0}}),.25);
assert.ok(oily.powertrain.engine.damage.bearings>0);
assert.ok(raceSimulationReport(spec,oily).diagnosis.some(p=>p.partId==='engine-r1'));
const guest=run(spec,initial(spec,{mode:'guest',service:{...service,oilLevel:0}}),.25);
assert.equal(raceSimulationReport(spec,guest).diagnosis.length,0);
assert.equal(guest.tyreStates.rearLeft.condition,1);
assert.equal(guest.powertrain.engine.damage.bearings,0);
assert.equal(guest.launch.diff.rear.wear,0);assert.equal(guest.powertrain.gearbox.wear,0);
const fwd=assemble(mk(false,'front')),front=run(fwd,initial(fwd),.3);
assert.ok(front.launch.planar.forwardSpeedMps>.05);
assert.equal(front.launch.wheel.rearLeft.outputOmega,null);
const shifted=run(spec,full,.14,{...ctrl,clutchPedal:1,upshift:true});
assert.equal(shifted.powertrain.gear,2);assert.equal(shifted.powertrain.shiftCount,1);
const auto=assemble(mk(true)),stalled=run(auto,initial(auto,{engineRpm:1800}),.3,{...ctrl,footBrake:1});
assert.ok(Math.abs(stalled.launch.planar.forwardSpeedMps)<.2,'foot brake launch preload: '+stalled.launch.planar.forwardSpeedMps);
assert.ok(stalled.powertrain.engine.omega>0);
const released=run(auto,stalled,.4,{...ctrl,footBrake:0,upshift:true});
assert.ok(released.launch.planar.forwardSpeedMps>stalled.launch.planar.forwardSpeedMps+.1);
assert.equal(released.powertrain.shiftCount,0,'factory auto ignores manual up request');
const speedingAuto=run(auto,initial(auto,{pose:{forwardSpeedMps:20,wheelOmega:per(()=>20/.3)},engineRpm:3000}),.12);
assert.ok(speedingAuto.powertrain.shiftCount>=1,'factory auto shifts from turbine/carrier speed');
const aftermarket=assemble(mk(true,'rear',{aftermarket:true,transbrakeFitted:true,transbrakeCarrierCapacityNm:12000,bumpBoxFitted:true,bumpReleaseS:.06}));
const held=run(aftermarket,initial(aftermarket,{engineRpm:1800}),.25,{...ctrl,transbrake:true});
const bumped=run(aftermarket,held,.08,{...ctrl,transbrake:true,bump:true});
assert.ok(bumped.launch.planar.distanceM>held.launch.planar.distanceM+.0001);
assert.ok(held.powertrain.shiftCount===0);
const guestAuto=run(auto,initial(auto,{mode:'guest'}),.2,{...ctrl,footBrake:1});
assert.equal(guestAuto.powertrain.coupler.wear,0);
const newDiff={...source.parts['diff-r1'],id:'diff-r2',revision:'r2',physics:{...source.parts['diff-r1'].physics,finalDrive:4.1}};
const shorter=assemble({...source,parts:{...source.parts,[newDiff.id]:newDiff}},{installed:{diff:newDiff.id}});
assert.equal(shorter.powertrain.transmission.finalDrive,4.1);
assert.notEqual(run(shorter,initial(shorter),.2).launch.planar.forwardSpeedMps,run(spec,initial(spec),.2).launch.planar.forwardSpeedMps);
const newEngine={...source.parts['engine-r1'],id:'engine-r2',revision:'r2',name:'fixture upgrade',massAtMounts:[{massKg:100,inertiaKgM2:{pitch:0,roll:0,yaw:0}}],
 physics:{...source.parts['engine-r1'].physics,engine:{...engine,torqueCurve:[[0,0],[800,90],[3000,200],[5000,170],[7000,0]]}}};
const upgraded=assemble({...source,parts:{...source.parts,[newEngine.id]:newEngine}},{installed:{engine:newEngine.id}});
assert.equal(upgraded.build.mass.massKg,spec.build.mass.massKg+10);
assert.equal(upgraded.launch.chassis.massKg,upgraded.build.mass.massKg);
assert.equal(upgraded.engine.torqueCurve[2][1],200);
assert.throws(()=>resolveRaceRecipe({$variants:[],slots:['engine']},upgraded.build),/No unique/);
const quicker=run(upgraded,initial(upgraded),.48);
assert.ok(quicker.powertrain.engine.netTorqueNm>full.powertrain.engine.netTorqueNm);assert.notEqual(quicker.launch.planar.forwardSpeedMps,full.launch.planar.forwardSpeedMps);
const vulnerable=assemble(mk(false,'rear',{gearboxThermal:{...gearbox.gearboxThermal,designInputNm:10,ultimateInputNm:15}}));
const broken=run(vulnerable,initial(vulnerable),.3);
assert.equal(broken.powertrain.gearbox.wear,1);
assert.ok(raceSimulationReport(vulnerable,broken).diagnosis.some(row=>row.slot==='gearbox'&&row.replacementRequired));
const rolling=per(()=>20/.3);
const coastStart=initial(spec,{pose:{distanceM:400.5,forwardSpeedMps:20,wheelOmega:rolling},gear:0,engineRpm:900});
const coast=run(spec,coastStart,.28,{...ctrl,throttle:0,clutchPedal:1,manualDeploy:true});
assert.ok(coast.finish&&coast.finish.mph>0);
assert.equal(coast.launch.shutdown.finished,true);
assert.ok(coast.launch.planar.distanceM>402.336);
assert.equal(coast.launch.parachutes.leverPulled,true);
assert.equal(raceSimulationReport(spec,coast).rewardsAllowed,false);
const stop=run(spec,initial(spec,{pose:{distanceM:410,forwardSpeedMps:0},gear:0,engineRpm:850}),.1,{...ctrl,throttle:0,clutchPedal:1,footBrake:1});
assert.equal(stop.phase,'stopped');
const crash=run(spec,initial(spec,{pose:{distanceM:649.9,forwardSpeedMps:20,wheelOmega:rolling},gear:0,engineRpm:900}),.1,{...ctrl,throttle:0,clutchPedal:1});
assert.equal(crash.phase,'impact');assert.equal(crash.stability.boundary.crashed,true);
assert.ok(crash.impact.dissipatedEnergyJ>0);
assert.ok(crash.launch.planar.forwardSpeedMps<0);
assert.ok(raceSimulationReport(spec,crash).streetCredEvents.some(e=>e.kind==='crash'));
assert.equal(advanceRaceSimulation(spec,crash,ctrl,.1),crash);
console.log('Unified race: deterministic clock, manual/auto, RWD/FWD, real fitted data, service feedback, wheel wear, guest, finish/shutdown/chute and first crash verified.');
// Longer integration check: deliberately opt in because thousands of
// stiffness-limited physics steps/sec make this slower than unit tests.
if(process.argv.includes('--full-pass')){
 let s=initial(auto,{engineRpm:1800}),wallStart=performance.now();
 for(let i=0;i<45*20&&s.phase==='running';i++){
  const shutdown=s.finish!=null;
  s=advanceRaceSimulation(auto,s,{...ctrl,throttle:shutdown?0:1,footBrake:shutdown?1:0,manualDeploy:shutdown,clutchPedal:1},.05);
  if(i%100===99)console.log('synthetic run',s.clockS.toFixed(2),'s',s.launch.planar.distanceM.toFixed(1),'m',s.lastTelemetry?.speedMps.toFixed(1),'m/s',s.powertrain.gear);
 }
 assert.ok(s.finish,'actual acceleration from standstill must reach the quarter');
 assert.equal(s.phase,'stopped','shutdown must come to actual stationary dwell');
 assert.equal(s.stability.boundary.crashed,false);
 assert.ok(s.launch.planar.distanceM>402.336&&s.launch.planar.distanceM<track.endM);
 assert.equal(s.stability.streetCredEvents.length,0);
 console.log('Synthetic full-distance regression passed:',{finish:s.finish,stopS:s.clockS,stopM:s.launch.planar.distanceM,wallSeconds:(performance.now()-wallStart)/1000});
}

// Exercise the real powertrain and front-wheel beam geometry, rather than
// synthetic position samples alone. Race hold is a driver brake/clutch input.
const dragSpec=defineDragTiming(track,{treeType:'pro',stageBeamHeightM:.05,stageHoldS:2,approachGapM:.10});
const startMeeting=(sp,admissionOverrides={})=>initialDragMeeting(dragSpec,{mode:'driver',participants:[{spec:sp,initial:{mode:'driver',componentConditions:Object.fromEntries(Object.keys(sp.damageManifest.eligible).map(k=>[k,1])),service,temperature:temp,engineRpm:3000},admission:{mode:'driver',driverName:'Fixture A',safety:{plate:'TST-001',cage:'none',parachutes:1,tyreCondition:100,flag:null},declared:null,inspection:'automatic',...admissionOverrides}}]});
const actualSafety={plate:'TST-001',cage:'none',parachutes:1,tyreCondition:100,flag:{etHundredths:999,trapMph:140}};
const inspectedSafety={...actualSafety,cage:'8.50'};
assert.throws(()=>startMeeting(spec,{safety:actualSafety}),/Scrutineering not passed/);
assert.equal(startMeeting(spec,{safety:actualSafety,inspectedSafety}).lanes.left.safety.cage,'none');
assert.throws(()=>startMeeting(spec,{safety:{...actualSafety,flag:{etHundredths:849,trapMph:140}},inspectedSafety}),/restriction changed/);
let meeting=startMeeting(spec);
assert.equal(meetingLaneView(meeting,'left').tree.preStage,false);
const initialDistance=meeting.lanes.left.car.launch.planar.distanceM;
meeting=advanceDragMeeting(meeting,{left:{...ctrl,clutchPedal:1,throttle:0}},.2);
assert.ok(Math.abs(meeting.lanes.left.car.launch.planar.distanceM-initialDistance)<1e-6);
for(let i=0;i<120&&meeting.timing.lanes.left.departedAtS===null;i++)meeting=advanceDragMeeting(meeting,{left:ctrl},.02);
assert.ok(meeting.timing.lanes.left.departedAtS!==null,'real clutch release must drive through beams');
assert.ok(meeting.timing.lanes.left.fouls.some(f=>f.reason==='red-light'),'no automatic hold before lights');
let autoMeeting=startMeeting(auto);
const hold={...ctrl,footBrake:1,throttle:0};
autoMeeting=advanceDragMeeting(autoMeeting,{left:hold},.2);
assert.equal(meetingLaneView(autoMeeting,'left').tree.preStage,false);
for(let i=0;i<180&&!meetingLaneView(autoMeeting,'left').tree.stage;i++)autoMeeting=advanceDragMeeting(autoMeeting,{left:{...ctrl,throttle:.2}},.01);
assert.equal(meetingLaneView(autoMeeting,'left').tree.stage,true,'automatic driver can creep into stage');
for(let i=0;i<240&&!meetingLaneView(autoMeeting,'left').tree.green;i++)autoMeeting=advanceDragMeeting(autoMeeting,{left:hold},.01);
assert.equal(meetingLaneView(autoMeeting,'left').tree.green,true,'physical foot brake holds car in beams until green');
assert.equal(autoMeeting.timing.lanes.left.departedAtS,null);
for(let i=0;i<200&&autoMeeting.timing.lanes.left.departedAtS===null;i++)autoMeeting=advanceDragMeeting(autoMeeting,{left:ctrl},.01);
assert.ok(autoMeeting.timing.lanes.left.rtS>=0,'valid actual rollout after green');
assert.equal(autoMeeting.timing.lanes.left.fouls.length,0);
// Queue spectator receives the same pose and official lights, not a private
// simulation or private build/tune snapshot. Called entrant cannot spectate.
let watchQueue=joinRaceQueue(initialRaceQueue(track),{accountId:'driverA',entryId:'A',driverName:'Fixture A',plate:'TST-001',mode:'driver',format:'solo'});
watchQueue=callNextRace(watchQueue);const match=watchQueue.active.matchId;
watchQueue=chooseQueuedLane(watchQueue,{matchId:match,accountId:'driverA',choice:'left'});
watchQueue=resolveQueuedLanes(watchQueue,{matchId:match});
watchQueue=beginQueuedRace(watchQueue,match,startMeeting(auto));
assert.equal(raceQueueView(watchQueue,'driverA').spectatingMatchId,null);
assert.equal(raceQueueView(watchQueue,'watcher').spectatingMatchId,match);
const frame=spectatorFrame(watchQueue,match,autoMeeting,'watcher');
assert.equal(frame.lanes[0].distanceM,autoMeeting.lanes.left.car.launch.planar.distanceM);
assert.equal(frame.lanes[0].tree.green,true);
assert.equal(frame.followLaneId,'left');
assert.equal(spectatorFrame(watchQueue,match,autoMeeting,'driverA'),null);
assert.equal(spectatorFrame(watchQueue,'wrong',autoMeeting,'watcher'),null);
assert.ok(!Object.hasOwn(frame.lanes[0],'dialInS'));
assert.ok(!JSON.stringify(frame).includes('driverA')&&!JSON.stringify(frame).includes('componentConditions'));
console.log('Actual physical manual red-light, automatic foot-brake staging and public spectator projection verified.');

// Explicit trusted disconnect, not a single missing input frame. A car
// already moving is still observed/braked; no stale throttle or new ET.
const movingBefore=autoMeeting.lanes.left.car.launch.planar.distanceM;
const clockBefore=autoMeeting.clockS;
let abandoned=disconnectDragDriver(autoMeeting,'left');
assert.equal(abandoned.timing.lanes.left.fouls.at(-1).reason,'disconnect');
assert.equal(abandoned.timing.lanes.left.fouls.at(-1).timeS,clockBefore);
assert.equal(abandoned.lanes.left.car.launch.planar.distanceM,movingBefore);
assert.equal(dragMeetingResult(abandoned).slips[0].dq,true);
assert.equal(disconnectDragDriver(abandoned,'left'),abandoned);
abandoned=advanceDragMeeting(abandoned,{},.05);
assert.ok(abandoned.clockS>=clockBefore);
assert.equal(abandoned.timing.lanes.left.retired,true);
assert.ok(abandoned.lanes.left.car.stability.streetCredEvents.some(e=>e.kind==='dq'));

// Trusted Node server uses actual current two-lane physics and locked setups.
// No live Firebase connection, production car calibration or client result.
const {createOfficialRaceServer}=await import('../../development/server/official-race-server.mjs');
const {createTimingModelCatalog}=await import('./timing-booth.mjs');
const {createLobbyDirectory}=await import('../../development/server/lobby-directory.mjs');
const officialTrack=defineTrack({id:'fixture-official',revision:'r1',timedLengthM:402.336,shutdownLengthM:400,endM:852.336,lanes:track.lanes,segments:[{fromM:0,toM:402.336,zone:'race',surfaceId:'dry',gradeRad:0},{fromM:402.336,toM:802.336,zone:'shutdown',surfaceId:'dry',gradeRad:0},{fromM:802.336,toM:852.336,zone:'trap',surfaceId:'sand',gradeRad:0}]});
const officialCourse=defineShutdownCourse({...shutdownCourse,track:officialTrack,sandBeds:{sand:{...shutdownCourse.beds.sand,sinkageByContactStressPa:shutdownCourse.beds.sand.sinkage}}});
const challenge={challengeId:'fixture-challenge',status:'accepted',format:'heads-up',stakeCash:25,drivers:[{accountId:'driverA',driverName:'Fixture A',plate:'TST-001',setupRevision:'build-a'},{accountId:'driverB',driverName:'Fixture B',plate:'TST-002',setupRevision:'build-b'}]};
const verified=challenge.drivers.map((d,i)=>{
 const laneId=i?'right':'left';
 const sp=defineRaceSimulation(assembleRaceBuild({...source,plate:d.plate,shutdownCourse:officialCourse}),{...raceConfig,laneId,boundaries:defineRaceBoundaries({left:{kind:'wall',lateralM:-4},right:{kind:'wall',lateralM:4},centerlineM:0,assignedSide:laneId,endArrestorM:officialTrack.endM})});
 return {accountId:d.accountId,visitValid:true,safetyLocked:false,spec:{...sp,setupRevision:d.setupRevision},initial:{mode:'driver',componentConditions:Object.fromEntries(Object.keys(sp.damageManifest.eligible).map(k=>[k,1])),service:{...service,plate:d.plate},temperature:temp,engineRpm:800},admission:{mode:'driver',driverName:d.driverName,safety:{plate:d.plate,cage:'none',parachutes:1,tyreCondition:100,flag:null},declared:null,inspection:'automatic'}};
});
let serverTime=0,lobby;
const allProfiles=[...challenge.drivers,{accountId:'spectator',driverName:'Watcher',plate:'TST-003'}].map(d=>({...d,visitValid:true,checkIn:{mode:'driver',signature:d.driverName,plate:d.plate,declared:null,inspection:'automatic',rulesVersion:'1'},verifiedRulesAcceptance:{version:'1',acceptedAt:1}}));
const server=createOfficialRaceServer({accounts:allProfiles.map(d=>({accountId:d.accountId,cash:500,rating:100})),now:()=>serverTime,wallNow:()=>100000+serverTime,loadLockedParticipant:({accountId})=>verified.find(d=>d.accountId===accountId),isRoomMember:(room,id)=>lobby.isRoomMember(room,id),modelCatalog:createTimingModelCatalog([{id:'fixture',name:'Fixture',variantIds:[source.vehicle.id]}])});
lobby=createLobbyDirectory({track:officialTrack,loadProfile:id=>allProfiles.find(p=>p.accountId===id),findDriverByName:name=>allProfiles.find(p=>p.driverName===name),loadOwnedCars:id=>challenge.drivers.filter(d=>d.accountId===id).map(d=>({...d,modelName:'Fixture',safetyLocked:false})),races:server,stageBeamHeightM:.05,approachGapM:.4,now:()=>serverTime});
const [ha,hb,hwatch]=allProfiles.map(p=>lobby.connectAuthenticated(p.accountId));
for(const h of [ha,hb,hwatch])lobby.join(h);
const cid=lobby.challenge(ha,{driverName:'Fixture B',ownPlate:'TST-001',opponentPlate:'TST-002',stakeCash:25});
lobby.answerChallenge(hb,cid,true);
lobby.tick();
const matchId=lobby.view(ha).lobby.matchId;
lobby.chooseLane(ha,matchId,'left');lobby.chooseLane(hb,matchId,'right');lobby.tick();
const raceId=lobby.view(ha).lobby.raceId;
assert.ok(raceId);assert.equal(lobby.view(hwatch).lobby.raceId,raceId);
const spectator=server.snapshot(raceId,'spectator');
assert.equal(spectator.own,undefined);assert.equal(spectator.frame.lanes.length,2);
assert.throws(()=>server.snapshot(raceId,'stranger'),/membership/);
assert.throws(()=>server.receiveInput(raceId,'spectator',{matchId:raceId,sequence:0,controls:ctrl}),/racer/);
assert.throws(()=>server.receiveInput(raceId,'driverA',{matchId:raceId,sequence:0,controls:{...ctrl,starterTorqueNm:1e6}}),/Unknown/);
const holdBoth={throttle:0,clutchPedal:1,footBrake:1,handbrake:0};
server.receiveInput(raceId,'driverA',{matchId:raceId,sequence:0,controls:holdBoth});
assert.throws(()=>server.receiveInput(raceId,'driverA',{matchId:raceId,sequence:0,controls:holdBoth}),/replayed/);
serverTime=100;server.tick(raceId);
const mine=server.snapshot(raceId,'driverA');
assert.equal(mine.own.laneId,'left');assert.equal(mine.own.lastAcceptedSequence,0);assert.ok(mine.frame.clockS>.09);
assert.ok(!JSON.stringify(mine).includes('setupRevision'));assert.equal(server.account('driverA').cash,475);
assert.equal(server.finalReport(raceId),null);
assert.throws(()=>server.cancelBeforeStart(cid),/cancellation/);
// Let real fixed-step physics run with safe braking and the normal ten-second
// movement deadline. No fabricated crossing/time slip is supplied.
for(serverTime=600;serverTime<=10600;serverTime+=500){if(server.tick(raceId).settled)break;}
assert.equal(server.snapshot(raceId,'driverA').settled,true);
assert.equal(server.snapshot(raceId,'driverA').personalSettlement.cancelled,true);
assert.equal(server.account('driverA').cash,500);assert.equal(server.account('driverB').cash,500);
assert.equal(server.account('driverA').rating,99);assert.equal(server.account('driverB').rating,99);
assert.deepEqual(server.timingJournal(),[]);
assert.equal(server.snapshot(raceId,'spectator').personalSettlement,undefined);
lobby.tick();assert.equal(lobby.view(ha).lobby.raceId,null);assert.equal(lobby.view(ha).notice,'both-inactive');assert.equal(lobby.view(hwatch).personalResult,null);lobby.assertSetupUnlocked('driverA');
server.tick(raceId);assert.equal(server.account('driverA').rating,99);
assert.throws(()=>server.receiveInput(raceId,'driverA',{matchId:raceId,sequence:1,controls:holdBoth}),/closed/);
console.log('Actual lobby-to-two-car authoritative physics session: checked-in direct challenge, lane call, authenticated input, private projection, 10-second cancellation, escrow refund, SC deduction and no leaderboard record verified.');

// Actual signed power flow and direction-selection interlocks. No car
// repositioning to fake reverse staging.
for(const sp of [spec,auto]){
 const brake={...ctrl,throttle:0,footBrake:1,clutchPedal:1};
 const start=initial(sp);
 let r=run(sp,start,.14,{...brake,selectReverse:true});
 assert.equal(r.powertrain.gear,-1);
 r=run(sp,r,.5,{...ctrl,throttle:.35});
 assert.ok(r.launch.planar.forwardSpeedMps<-.05,'reverse must move backwards');
 assert.ok(r.launch.planar.distanceM<start.launch.planar.distanceM);
 const blocked=run(sp,r,.02,{...ctrl,selectForward:true});
 assert.equal(blocked.powertrain.gear,-1,'moving with throttle cannot select opposite gear');
 let stopped=run(sp,blocked,3,brake);
 assert.ok(Math.abs(stopped.launch.planar.forwardSpeedMps)<.15);
 stopped=run(sp,stopped,.14,{...brake,selectForward:true});
 assert.equal(stopped.powertrain.gear,1);
}
console.log('Signed reverse, manual/auto stop interlocks and return to first verified.');

// The guest coordinator uses genuine physics and a separate car-scoped
// persistence interface. No race damage/cash can enter the adapter.
const {createGuestPractice}=await import('./practice-session.mjs');
const writes=[];
const guestConfig={timing:dragSpec,plate:spec.plate,build:spec.build,tuneSchema:{ignition:{kind:'number',min:-5,max:5,step:1}},appliedTune:{ignition:0},
 makeParticipant(tune){return {spec,initial:{mode:'guest',componentConditions:Object.fromEntries(Object.keys(spec.damageManifest.eligible).map(k=>[k,1])),service:{...service,ignitionTimingOffsetDegrees:tune.ignition},temperature:temp,engineRpm:3000},admission:{mode:'guest',safety:{plate:spec.plate,cage:'none',parachutes:0,tyreCondition:100,flag:null},inspection:'automatic'}};},
 persist(entry){writes.push(entry);}};
const practice=createGuestPractice(guestConfig);
practice.edit({ignition:2});assert.equal(practice.view().dirty,true);
practice.saveSlot(1);assert.equal(writes.length,1);assert.equal(writes[0].appliedTune,null);
practice.edit({ignition:3});practice.loadSlot(1);assert.equal(practice.view().draft.ignition,2);
assert.throws(()=>practice.edit({ignition:50}),/range/);
practice.start();practice.pause(true);practice.advance(ctrl,.1);assert.equal(practice.view().clockS,0);
practice.pause(false);practice.advance(ctrl,.1);assert.ok(practice.view().clockS>.09);
assert.throws(()=>practice.apply(),/Cannot tune/);
assert.equal(practice.exit('garage').destination,'garage');assert.equal(practice.view().draft.ignition,0);
const reopened=createGuestPractice({...guestConfig,carData:writes[0].practice});
reopened.loadSlot(1);reopened.apply();assert.equal(writes.at(-1).appliedTune.ignition,2);
assert.deepEqual(Object.keys(writes.at(-1)).sort(),['appliedTune','fitment','plate','practice']);
const incompatible=createGuestPractice({...guestConfig,build:{...spec.build,revision:'r2'},carData:writes[0].practice});
assert.equal(incompatible.view().slots[0].compatible,false);assert.throws(()=>incompatible.loadSlot(1),/does not match/);
assert.throws(()=>reopened.saveSlot(4),/three tune slots/);
console.log('Guest practice actual physics clock, pause, temporary/applied tuning, three slots, fitment mismatch and garage exit verified.');
