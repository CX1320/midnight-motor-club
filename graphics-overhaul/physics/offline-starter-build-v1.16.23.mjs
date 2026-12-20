import {equipment} from './systems-v1.16.23.mjs';
import {deficit,supportSlots} from './support-systems-v1.16.20.mjs';
import {secondarySettings} from './secondaries-v1.16.6.mjs';
import {wheelSet,runnerWidthM} from './wheel-set-v1.16.3.mjs';
import {drivetrain,fuelSystem,spraySpec,chuteKg} from './cs-hardware-v1.16.3.mjs';
import {byId,selectData} from './showroom-v1.16.3.mjs';
import {validateLongBlock} from './swap-fitment-v1.16.16.mjs';
import {vehicleMass} from './part-mass-v1.16.16.mjs';
import {rampSpeeds,tuneOptions} from './controllers-v1.16.20.mjs';
import {applyBillet,checkedBuild,chassisTune,tuneMotor,chuteHardware,fittedSafety,hasWheelTubs} from './raceworks-v1.16.7.mjs';
import {MOTORS} from './engine-projects-v1.16.3.mjs';
import {resolveFitted} from './workshop-catalog-v1.16.23.mjs';
// Offline-only starter calibration. Published dimensions/power/ratios are
// retained from source-backed anchors. Unknown detailed curves, masses,
// gearing and mechanical parameters are explicit engineering estimates,
// NOT factory-measured data. Never use this build to validate public times.
import {suspensionSetup} from './suspension-shop-v1.14.1.mjs';
import {assembleRaceBuild} from './race-build-v1.16.20.mjs';
import {defineRaceSimulation} from './race-simulation-v1.16.23.mjs';
import {MMC_REACTION_WARNING,MMC_REACTION_TIMING,MMC_REACTION_DELAY_S} from './lane-qte.mjs';
import {defineDragTiming} from './drag-timing.mjs';
import {defineTrack} from './vehicle-config.mjs';
import {defineRaceBoundaries} from './race-boundaries.mjs';
import {defineShutdownCourse} from './shutdown.mjs';
import {MIN_STAGE_HOLD_S,defineFirstTrackTiming,FIRST_TRACK_TIMED_M,FIRST_TRACK_SHUTDOWN_M} from './track-race-policy-v1.10.2.mjs';
import {STARTER_SPECS} from './starter-specs-v1.16.3.mjs';
import {STARTER_CHASSIS_ANCHORS} from './starter-chassis-anchors-v1.16.3.mjs';
import {STARTER_AERO_ANCHORS} from './starter-aero-anchors.mjs';
import {STARTER_AXLE_ANCHORS} from './starter-axle-anchors.mjs';
import {WHEELS} from './tyre.mjs';
import {DAMAGE_PARTS} from './engine.mjs';
const per=f=>Object.fromEntries(WHEELS.map(k=>[k,f(k)]));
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
 wearTemperatureFactor:same,wearPressureFactor:same,wearLoadFactor:same,wearPerFrictionJ:1e-8,wearPerMetre:2e-7});
const weights={bearings:{lack:3,load:.5,speed:.1},valvetrain:{speed:1},rods:{speed:1,load:.1},pistons:{load:.4,knock:1},headGasket:{hotCoolant:1,knock:1}};
const engineBase={displacementM3:.002,inertiaKgM2:.25,idleRpm:800,stallRpm:350,dragNmAtIdle:15,dragNmAtReference:35,dragReferenceRpm:5500,designRpm:6000,designBmepPa:1000000,idleGovernorGain:.001,idleMaxThrottle:.4,
 limiter:{cutRpm:5800,resumeRpm:5500},torqueCurve:[[0,0],[800,70],[3000,150],[5000,130],[7000,0]],normalCoolantC:95,hotCoolantC:125,normalOilC:100,hotOilC:150,
 damage:Object.fromEntries(DAMAGE_PARTS.map(k=>[k,{weights:weights[k],limit:1,fatiguePerCycle:1e-5,exponent:2,ultimate:4}]))};
const clutch={surfaces:2,mu:.35,staticMu:.4,clampForceN:5000,innerM:.07,outerM:.12,biteStart:.2,biteEnd:.8,fadeStartC:250,fadeEndC:400,minFade:.2,thermalCapacityJPerC:2000,coolingWPerC:30,wearPerJ:1e-9};
const factoryAuto={...clutch,driveMap:[{speedRatio:0,torqueRatio:1.9,kMetric:130},{speedRatio:.5,torqueRatio:1.4,kMetric:150},{speedRatio:1,torqueRatio:1,kMetric:null}],coastMap:[{speedRatio:0,torqueRatio:1,kMetric:200},{speedRatio:1,torqueRatio:1,kMetric:null}],thermalCapacityJPerC:2000,coolingWPerC:20,normalHotC:100,hotWearPerC2Second:1e-6};
const gearbox={type:'manual',ratios:[3,2,1.2],reverseRatio:3.2,finalDrive:3.5,gearboxEfficiency:.96,finalDriveEfficiency:.96,inputInertiaKgM2:.18,pathStiffnessNmPerRad:1200,pathDampingNmPerRadS:1,shiftTimeS:.09,gearboxThermal:{thermalCapacityJPerC:2500,coolingWPerC:20,normalHotC:140,hotWearPerC2Second:1e-7,wearPerLossJ:1e-9,designInputNm:350,ultimateInputNm:1500,overloadWearPerS:.001}};
const env={calibrationSource:'MMC estimated offline simulation calibration, not factory measured',oilLevelFilm:[[0,0],[1,1]],oilQualityFilm:[[0,.45],[1,1]],oilTemperatureFilm:[[-20,.5],[95,1],[350,.1]],oilRpmFilm:[[0,0],[700,1],[12000,1]],
 filterAirFactor:[[0,.45],[1,1]],unfilteredAirFactor:1.02,plugConditionEfficiency:[[0,0],[1,1]],plugGapEfficiency:[[.4,.9],[1,1],[1.5,.6]],plugHeatRangeEfficiency:[[1,.85],[5,1],[9,.85]],
 plugAppearanceEfficiency:{normal:1,'carbon-fouled':.6,'oil-fouled':.5,overheated:.8,worn:.8,'ash-fouled':.7},timingEfficiency:[[-40,.24],[-20,.6],[0,1],[20,.7],[40,.3]],timingKnock:[[-40,0],[0,0],[20,.5],[40,1]],temperatureKnock:[[0,0],[95,0],[150,.5]],
 coolantLevelCooling:[[0,0],[1,1]],coolingBySpeed:[[0,.3],[50,1]],coolantCapacityJPerC:15000,oilCapacityJPerC:10000,coolantCoolingWPerC:100,oilCoolingWPerC:20,exchangeWPerC:20,coolantHeatPerNetW:.3,oilHeatPerNetW:.1,coolantHeatPerDragW:.1,oilHeatPerDragW:.6};
const corner={unsprungMassKg:35,unsprungCenterZM:.3,unsprungInertiaKgM2:{pitch:2,roll:2,yaw:2},springRateNPerM:30000,springMotionRatio:1,compressionDamperNsPerM:900,reboundDamperNsPerM:1100,damperMotionRatio:1,bumpTravelM:.12,droopTravelM:.12,bumpStopRateNPerM:150000,droopStopRateNPerM:150000,verticalTyreRateNPerM:180000,verticalTyreDampingNsPerM:120};
const wheel={rimInertiaKgM2:.9,beltInertiaKgM2:.5,tyreHalfWidthM:.1,carcassStiffnessNmPerRad:5000,carcassDampingNmPerRadS:5,hubPathSlope:0,shaft:{stiffnessNmPerRad:5000,dampingNmPerRadS:4,lashRad:0,designTorqueNm:1e4},outputInertiaKgM2:.4};
const differential={type:'open',nominalShareA:.5,carrierInertiaKgM2:.25,designTransferNm:1e4,designOutputNm:1e4};
const diffThermal={thermalCapacityJPerC:2000,coolingWPerC:20,wearPerGearJ:1e-9,wearPerSlipJ:1e-9};
const brakeDefinition={thermalCapacityJPerC:1000,coolingWPerC:15,fadeStartC:200,fadeEndC:400,minimumFadeFactor:.3,wearPerJ:1e-9,wearEndCapacityFactor:0};
const estimate=Object.freeze({
 ...selectData('estimate'),
 '01':{kerbManual:1491,frontShare:.55,cgHeight:.56,frontAreaFactor:.81,tyreWidth:.205,aspect:.65,rimIn:15,cut:5900,idle:700,engineMass:175,unsprung:43,shift:5200},
 '02':{frontShare:.53,cgHeight:.52,frontAreaFactor:.82,tyreWidth:.155,aspect:.80,rimIn:13,cut:null,idle:850,engineMass:95,unsprung:32,shift:5500,trackWidth:1.33,torque:95,torqueRpm:3600,finalDrive:4.10,automaticRatios:[2.45,1.45,1],automaticReverse:2.22},
 '03':{frontShare:.62,cgHeight:.53,frontAreaFactor:.82,tyreWidth:.175,aspect:.70,rimIn:13,cut:6500,idle:800,engineMass:110,unsprung:31,shift:6000,automaticFinalDrive:3.656}
});
export function raceShiftLimit(modelId,engineId){
 const base=estimate[modelId];
 return ((engineId==='stock'?base:{...base,...MOTORS[engineId]}).cut??6500)-300;
}
export const OFFLINE_CALIBRATION_NOTICE='Offline test calibration: published stock anchors, estimated missing mechanical data. Not verified factory performance or public records.';
export const OFFLINE_TRACK=defineTrack({id:'mmc-quarter',revision:'offline-r1',requiresScrutineering:true,timedLengthM:FIRST_TRACK_TIMED_M,shutdownLengthM:FIRST_TRACK_SHUTDOWN_M,endM:FIRST_TRACK_TIMED_M+FIRST_TRACK_SHUTDOWN_M+55,lanes:[{id:'left',leftM:-4,rightM:0},{id:'right',leftM:0,rightM:4}],
 segments:[{fromM:0,toM:FIRST_TRACK_TIMED_M,zone:'race',surfaceId:'prepped',gradeRad:0},{fromM:FIRST_TRACK_TIMED_M,toM:FIRST_TRACK_TIMED_M+FIRST_TRACK_SHUTDOWN_M,zone:'shutdown',surfaceId:'dry',gradeRad:0},{fromM:FIRST_TRACK_TIMED_M+FIRST_TRACK_SHUTDOWN_M,toM:FIRST_TRACK_TIMED_M+FIRST_TRACK_SHUTDOWN_M+55,zone:'trap',surfaceId:'sand',gradeRad:0}]});
export const CASH_DAYS_TRACK=defineTrack({...OFFLINE_TRACK,id:'cash-days',requiresScrutineering:false,segments:OFFLINE_TRACK.segments.map(seg=>seg.zone==='race'?{...seg,surfaceId:'dry'}:seg)});
export const MACCAS_TRACK=defineTrack({...CASH_DAYS_TRACK,id:'maccas'});
export function offlineTiming(randomUnit,track=OFFLINE_TRACK){
 if(track.id==='cash-days'||track.id==='maccas')return defineDragTiming(track,{treeType:'pro',stageBeamHeightM:.05,approachGapM:.30,stageHoldS:MIN_STAGE_HOLD_S+randomUnit*2,allowPreTreeRestage:true,reactionOffsetS:0,initialMovementTimeoutS:10});
 return defineFirstTrackTiming(track,{stageBeamHeightM:.05,approachGapM:.30,randomUnit});
}
const material={restitution:.12,friction:.4,vehicleEnergyFraction:.8};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ref=(slot,...path)=>({$slot:slot,path});
const makeCurve=(s,e)=>{
 const peak=s.torqueNm??e.torque,peakRpm=s.torqueRpm??e.torqueRpm,powerTorque=s.powerKW*1000/(s.powerRpm*Math.PI/30),end=e.cut===null?7300:e.cut+500;
 return [[0,0],[e.idle,peak*.57],[Math.round(peakRpm*.55),peak*.88],[peakRpm,peak],[s.powerRpm,powerTorque],[end,0]];
};
export function buildOfflineStarter({controllers={},conditions:saved=null,engineId="stock",modelId,transmission,plate,laneId,tyreCondition=100,service=null,upgrades=[],seed=1,cage='none',parachutes=0,work={},mode='driver',integrationSafety=.24,track=OFFLINE_TRACK}){
 const source=STARTER_SPECS[modelId],a=STARTER_CHASSIS_ANCHORS[modelId],base=estimate[modelId];
 if(engineId!=='stock'&&!Object.hasOwn(MOTORS,engineId))throw new RangeError('Unknown engine');
 if(source?.drive==='FWD'&&!['stock','k24'].includes(engineId)&&MOTORS[engineId]?.drive!=='FWD')throw Error('Engine does not fit this drivetrain.');
 const swap=engineId==='stock'?null:MOTORS[engineId],preset=swap?{...base,...swap}:base;
 if(!source||!['manual','automatic'].includes(transmission)||!['left','right'].includes(laneId)||!/^([A-Z]{3})-\d{3}$/.test(plate)||!Number.isInteger(tyreCondition)||tyreCondition<0||tyreCondition>100)throw new RangeError('Invalid offline car');
 checkedBuild(work);
 ({cage,parachutes}=fittedSafety({cage,parachutes},work));
 if(!['none','8.50','6.00','unlimited'].includes(cage)||![0,1,2].includes(parachutes))throw Error('Invalid safety hardware');
 const auto=transmission==='automatic',s=swap??source.engine,t=source[transmission],d=a.dimensionsM,driveType=drivetrain(modelId,work),drive=driveType==='RWD'?'rear':'front';
 const awd=driveType==='AWD';
 const driven=make=>awd?{front:make(),rear:make()}:{[drive]:make()};
 const tune=chassisTune(work.frame??0,cage,drive);
 const pro=tuneOptions(controllers);
 const e={...preset,cgHeight:preset.cgHeight-tune.drop,frontShare:preset.frontShare+tune.frontBias};
 const fuel=fuelSystem(modelId,engineId,work);
 const fitted=resolveFitted(upgrades,modelId,transmission);
 // Use the installed instance for wear even when a standalone build
 // lacks an inspection. A stale receipt cannot restore a worn part.
 const health={...saved};
 for(const [slot,part] of Object.entries(fitted)){
  const key=slot==='cam'?'cams':slot;
  const value=Math.min(health[key]??1,part.condition/100);
  part.condition=value*100;health[key]=value;
 }
 if(saved||Object.values(health).some(n=>n<1))saved=health;
 validateLongBlock(engineId,fitted);
 if(fitted.block?.blockMotor){
  // A previously machined stand motor stays in storage with its own jobs.
  work={...work};
  for(const suffix of ['','-block','-head'])delete work[engineId+suffix];
 }
 const wide=fitted.tyres?.requiresTubs===true||!!fitted.tyres?.csSize;
 if(fitted.tyres?.requiresTubs&&!hasWheelTubs(work,modelId,fitted.tyres))throw Error('Fit '+(fitted.tyres.revision==='mm9'||fitted.tyres.clearance==='big'?'big-tyre ':'')+'wheel tubs at C&S before running wider tyres.');
 const drivenWidth=wide?fitted.tyres.widthMm/1000:e.tyreWidth;
 const set=wheelSet(fitted.tyres,driveType);
 e.cgHeight-=((fitted['front-springs']?.dropM??0)+(fitted['rear-springs']?.dropM??0))/2;
 const suspension=suspensionSetup(fitted,saved,drive);
 const drag=!!fitted.tyres?.dragUse;
 const runner=k=>set.paired&&k.startsWith(set.runner);
 const passiveWidth=set.paired?runnerWidthM:e.tyreWidth;
 const weights=vehicleMass({modelId,transmission,engine:engineId,work,fitted:Object.values(fitted),service:service??{},cage,parachutes});
 // Unsprung tyre and engine loads move with the selected build. The
 // individual mount masses are subtracted once from total vehicle mass.
 e.engineMass=weights.engineMass;e.unsprung+=weights.tyreDelta/4;
 e.frontShare+=(.91-e.frontShare)*weights.frontDelta/weights.kg;
 if(work.frame===4){
  e.frontShare=driveType==='RWD'?.46:e.frontShare;
  e.cgHeight=Math.min(.42,e.cgHeight);
 }
 const mass=weights.kg+78,rad=e.rimIn*.0254/2+e.tyreWidth*e.aspect;
 const geom=per(k=>({xM:k.startsWith('front')?d.wheelbase*(1-e.frontShare):-d.wheelbase*e.frontShare,yM:(k.endsWith('Left')?-1:1)*(k.startsWith('front')?(d.frontTrack??e.trackWidth):(d.rearTrack??e.trackWidth))/2}));
 const drivenRad=drag?fitted.tyres.diameterIn*.0127:rad;
 const passiveRad=drag?Math.min(rad,drivenRad*.94):rad;
 const wheelRad=k=>runner(k)?passiveRad:drivenRad;
 const baseSprung=mass-4*e.unsprung-e.engineMass-weights.gearbox-weights.coupler-weights.tyres-weights.diff-weights.pads-chuteKg*parachutes; // explicit component masses, no double counting
 const pEngine={...engineBase,displacementM3:s.displacementCc/1e6,inertiaKgM2:swap?.inertia??(byId[modelId]?Math.max(.14,s.displacementCc*.000068):modelId==='01'?.28:.16),idleRpm:e.idle,stallRpm:Math.round(e.idle*.5),dragNmAtIdle:(s.torqueNm??e.torque)*.07,dragNmAtReference:(s.torqueNm??e.torque)*.16,dragReferenceRpm:e.shift,designRpm:e.cut??6500,designBmepPa:(s.torqueNm??e.torque)*4*Math.PI/(s.displacementCc/1e6)*1.2,limiter:e.cut===null?null:{cutRpm:e.cut,resumeRpm:e.cut-250},torqueCurve:makeCurve(s,e)};
 pEngine.fuelSystem=fuel;
 pEngine.pro=pro;
 tuneMotor(work[engineId]??0,pEngine);
 applyBillet(work,engineId,pEngine);
 for(const slot of ['boostRamp','nitrousRamp']){
  if(rampSpeeds.includes(controllers[slot]))pEngine[slot]=controllers[slot];
 }
 if(work.swap&&work.swap!==transmission)throw Error('Transmission changed. Reopen the garage.');
 // Service condition follows the actual motor across swaps. A worn
 // rotating assembly has more friction. Restriction and cooling losses
 // use independent part conditions rather than a universal power debuff.
 const loss=key=>1-(saved?.[key]??1);
 pEngine.dragNmAtReference*=1+.15*loss('crankshaft')+.12*loss('bearings');
 pEngine.designBmepPa*=1-.28*loss('block');
 const headLoss=.24*loss('rings')+.2*loss('valves')+.13*loss('cylinder-head')+.075*loss('cams')+.08*loss('valve-springs')+.06*loss('intake')+.05*loss('exhaust');
 if(headLoss)pEngine.torqueCurve=pEngine.torqueCurve.map(([rpm,nm])=>[rpm,nm*(1-headLoss*Math.min(1,rpm/pEngine.designRpm))]);
 const cooling={...env,coolantCoolingWPerC:env.coolantCoolingWPerC*(1-.55*loss('radiator'))*(1-.45*loss('engine-cooling'))};
 // Scale the thermal mass with factory output, before any tuning or adders.
 // The original small-engine calibration overheated healthy V8s in one pass.
 const thermalScale=Math.max(1,s.powerKW/65);
 const level=service?.coolantLevel??1,quality=service?.coolantQuality??1;
 cooling.coolantCapacityJPerC*=thermalScale*(.3+.7*level)*(.78+.22*quality);
 cooling.coolantCoolingWPerC*=(.32+.68*quality)*(1-deficit(saved,'waterPump'))*(1-deficit(saved,'thermostat'));
 cooling.coolantCapacityJPerC*=1-.55*Math.max(deficit(saved,'waterPump'),deficit(saved,'thermostat'));
 cooling.oilCapacityJPerC*=thermalScale;
 const custom=work[auto?'autoRatios':'manualRatios'];
 const ratios=custom?.map(r=>r/100)??t.ratios??e.automaticRatios,finalDrive=t.finalDrive??(auto?e.automaticFinalDrive??e.finalDrive:e.finalDrive),reverseRatio=t.reverseRatio??e.automaticReverse;
 const pGear={...gearbox,...(awd?{centreShare:modelId==='17'?.41:.5}:{}),type:transmission,ratios,reverseRatio,finalDrive,gearboxThermal:{...gearbox.gearboxThermal,designInputNm:Math.max(350,(s.torqueNm??e.torque)*1.6),ultimateInputNm:Math.max(1500,(s.torqueNm??e.torque)*5)},synchronizerTorqueNm:Math.max(300,(s.torqueNm??e.torque)*1.35),shiftTimeS:auto?.22:.16,shiftSchedule:auto?ratios.map((ratio,i)=>{
  // Express each downshift in terms of the RPM it would land at in
  // the lower gear. Leave room below its upshift line at every pedal
  // position, including close or extra-wide custom gearsets.
  const spacing=i?ratio/ratios[i-1]:0;
  return {up:[[0,1800],[1,e.shift]],down:[[0,Math.min(1.5*e.idle,1620*spacing)],[1,e.shift*.91*spacing]]};
 }):undefined};
 if(auto)pGear.shiftRadiusM=drivenRad*.97;
 const torque=s.torqueNm??e.torque,clutchSpec={...clutch,clampForceN:Math.max(3000,torque*1.65/(2*.35*.096))};
 if(!auto&&work.stallRpm)throw Error('An adjustable converter requires an automatic.');
 // A stall rating uses a reference torque. Actual launch RPM is still
 // solved against the engine and turbine loads in the fluid coupling.
 const converterK=(work.stallRpm?.[0]??(modelId==='01'?2100:2400))/Math.sqrt(torque*.7);
 const converter={...factoryAuto,driveMap:[{speedRatio:0,torqueRatio:1.9,kMetric:converterK},{speedRatio:.5,torqueRatio:1.4,kMetric:converterK*1.2},{speedRatio:1,torqueRatio:1,kMetric:null}]};
 const roadProfile={...profile,rollingRadiusM:rad*.97,driveMu:[[0,0],[.13,.95],[.25,.82],[1,.54],[10,.50]],brakeMu:[[0,0],[.13,.95],[1,.55],[10,.5]],conditionFactor:[[0,.4],[.05,.60],[.5,.90],[1,1]]};
 // Rubbered-in, treated drag strip. Ordinary road and shutdown asphalt
 // retain the old dry calibration; a street event cannot inherit prep.
 // These are provisional game grip curves, not measured friction data.
 const prepProfile={...roadProfile,driveMu:[[0,0],[.08,1.05],[.13,1.32],[.25,1.18],[1,.96],[10,.86]],
  brakeMu:[[0,0],[.13,1.10],[1,.72],[10,.62]],lateralMu:[[0,0],[.12,1.12],[1.57,.70]]};
 const sandProfile={...roadProfile,driveMu:[[0,0],[.2,.35],[1,.23],[10,.23]],brakeMu:[[0,0],[.2,.35],[1,.23],[10,.23]],rollingResistanceCoefficient:.08};
 // Nominal diameter determines rollout. At equal load and
 // pressure the patch grows wider and shorter, without adding contact area.
 const tyreSet=(width,rad)=>{
  const surface=base=>({intact:base,exposed:{...base,conditionFactor:[[0,.3],[1,.7]]},failed:{...base,rollingRadiusM:rad*.75,conditionFactor:[[0,.2],[1,.2]]}});
  const profileAtRadius=p=>({...p,rollingRadiusM:rad*.97});
  const sand=profileAtRadius(sandProfile);
  const vertical={...vprofile,unloadedRadiusM:rad,patchWidthByPressure:[[100000,width*.93],[200000,width*.85]]};
  // Effective heated rubber mass scales with the tread band area. Allow
  // part of the slip work to leave with the road surface and shed rubber.
  const area=Math.max(.25,2*Math.PI*rad*width);
  return {...tyreSpec,treadHeatCapacityJPerC:10500*area,carcassHeatCapacityJPerC:16000*area,
   frictionHeatIntoTyre:.32,treadPattern:'street',surfaces:{dry:surface(profileAtRadius(roadProfile)),prepped:surface(profileAtRadius(prepProfile)),sand:{intact:sand,exposed:sand,failed:{...sand,rollingRadiusM:rad*.75}}},
   verticalProfiles:{intact:vertical,exposed:vertical,failed:{...vertical,unloadedRadiusM:rad*.75}}};
 };
 const tyres=tyreSet(drivenWidth,drivenRad);
 // Model unresolved road texture as contact retention for a given
 // suspension and sidewall. Keep the stock calibration and sand untouched.
 // Only multiply driven traction. There is no change to braking limits.
 if(suspension.modified)for(const surfaceId of ['dry','prepped']){
  const r=tyres.surfaces[surfaceId],factor=suspension.contact(surfaceId);
  r.intact={...r.intact,driveMu:r.intact.driveMu.map(([x,y])=>[x,y*factor])};
 }

 // Additional workshop hardware. Do not mutate the shared engine template.
 const effect=slot=>fitted[slot]&&!fitted[slot].factory?fitted[slot].condition/100:0;
 // Keep already purchased hardware on its original calibration. New
 // catalogue values are multipliers for a part in as-new condition.
 const calibrated=slot=>fitted[slot]?.revision==='cs161'||fitted[slot]?.revision==='mm12'||fitted[slot]?.revision==='mm11'||fitted[slot]?.revision==='mm10'||(fitted[slot]?.revision==='mm9'&&fitted[slot].shopId==='raceworks');
 const delta=(slot,key,legacy=0)=>effect(slot)*(calibrated(slot)?fitted[slot].physics[key]-1:legacy);
 pEngine.designBmepPa*=1+(fitted.block?.physics?.pressureMargin??.18)*effect('block');
 // Game calibration for billet crankcases. Keep individual piston, rod
 // and gasket limits active and scale the margin with actual block wear.
 const proLine=fitted.block?.blockMotor==='hemi';
 const billet=proLine?effect('block'):work[engineId+'-block']?1-loss('block'):0;
 if(billet>0){
  const ratedNm=pEngine.designBmepPa*pEngine.displacementM3/(4*Math.PI);
  pEngine.adderCapacityHp=115+.27*ratedNm+billet*(proLine?(fitted.block.id.startsWith("pro16_")?3950:3150):.65*ratedNm);
  pEngine.designBmepPa*=1+billet*(proLine?1.55:.35);
 }
 pEngine.inertiaKgM2*=1+delta('crankshaft','inertia',-.08);
 if(!calibrated('bearings'))pEngine.dragNmAtReference*=1-.08*effect('bearings');
 const originalDrag=pEngine.dragNmAtReference;
 if(fitted.radiator?.physics.drag!=null)pEngine.dragNmAtReference*=1+delta('radiator','drag');
 for(const slot of ['bearings','valve-springs','engine-cooling'])pEngine.dragNmAtReference*=1+delta(slot,'drag');
 pEngine.damage={...pEngine.damage};
 for(const key of DAMAGE_PARTS){
  const d=pEngine.damage[key];
  if(effect(key))pEngine.damage[key]={...d,limit:d.limit*(1+delta(key,'limit',.12)),ultimate:d.ultimate*(1+delta(key,'ultimate',.18)),
   fatiguePerCycle:d.fatiguePerCycle*(1+delta(key,'fatigue',-.22))};
 }
 // Compression changes the efficiency of a given trapped charge. Use
 // a partial Otto-cycle gain to account for pumping and heat losses.
 const piston=fitted.pistons?.physics;
 if(piston?.compression){
  const efficiency=ratio=>1-Math.pow(ratio,-.32);
  const gain=.68*(efficiency(piston.compression)/efficiency(piston.stockCompression)-1)*effect('pistons');
  pEngine.staticCompressionIncrease=(piston.compression-piston.stockCompression)*effect("pistons");
  pEngine.torqueCurve=pEngine.torqueCurve.map(([rpm,nm])=>[rpm,nm*(1+gain*clamp((rpm-e.idle)/900,0,1))]);
 }
 // Only the signed inventory instance supplies a bottle level. All other
 // coefficients come from the catalogue, independent of the checkout price.
 if(fitted.induction||fitted.nitrous){
  pEngine.adders={};
  for(const slot of ['induction','nitrous']){
   const part=fitted[slot];if(!part)continue;
   if(part.modular){
    const kit=spraySpec(work);
    if(kit&&!(kit.solenoid==='Dry'&&fuel==='Carby'))pEngine.adders.nitrous={...kit,...part.physics,modular:true,health:saved?.nitrous??effect(slot),remaining:part.bottleRemaining};
    continue;
   }
   const boostSeal=slot==='induction'?1-.92*deficit(saved,'boostHose'):1;
   const belt=part.adderKind==='supercharger'?1-.95*deficit(saved,'blowerBelt'):1;
   pEngine.adders[part.adderKind]={...part.physics,...(part.adderKind==='supercharger'?{psi:part.physics.psi*(service?.systems?.settings?.pulley??100)/100}:{}),health:(saved?.[slot]??effect(slot))*belt*boostSeal,
    ...(slot==='nitrous'?{remaining:part.bottleRemaining}:{})};
  }
 }
 // Spring control and cam lift interact near redline. Loss of control
 // reduces cylinder filling and increases valvetrain demand.
 const spring=effect('valve-springs'),camLift=Math.max(0,delta('cam','high'));
 pEngine.floatRpm=pEngine.designRpm*(1.02+.12*spring-.21*loss('valve-springs')-.45*camLift);
 const baselineCurve=pEngine.torqueCurve;
 const flow=(calibrated('cylinder-head')?0:.052*effect('cylinder-head'))+(calibrated('valve-springs')?0:.014*effect('valve-springs'));
 if(flow)pEngine.torqueCurve=pEngine.torqueCurve.map(([rpm,nm])=>[rpm,nm*(1+flow*clamp((rpm/(e.cut??6500)-.4)/.55,0,1))]);
 cooling.coolantCoolingWPerC*=1+delta('radiator','cooling',.2)+delta('engine-cooling','cooling',.09);
 pGear.gearboxThermal.designInputNm*=1+delta('gearbox','capacity',.28);
 pGear.gearboxThermal.ultimateInputNm*=1+delta('gearbox','ultimate',.25);
 pGear.shiftTimeS*=1+delta('gearbox','shift',-.16);
 const modifier=(part,key,def=1)=>part&&!part.factory ? (part.condition===0?def*.55:def+(part.physics[key]-def)*(.55+.45*part.condition/100)):def;
 for(const k of ['intake','exhaust','cam']){
  const p=fitted[k];if(!p||calibrated(k))continue;
  const maxRpm=e.cut??6500;
  pEngine.torqueCurve=pEngine.torqueCurve.map(([rpm,nm])=>{const x=clamp((rpm-maxRpm*.28)/(maxRpm*.46),0,1);return [rpm,nm*(modifier(p,'low')*(1-x)+modifier(p,'high')*x)];});
 }
 // Intake, exhaust and valve events share the same cylinder filling
 // constraint. Each gain consumes a fraction of the remaining flow
 // headroom. Low-speed port velocity and overlap losses still accumulate.
 const gasPath=['cylinder-head','valve-springs','intake','exhaust','cam'].filter(calibrated);
 if(gasPath.length||originalDrag!==pEngine.dragNmAtReference)pEngine.torqueCurve=pEngine.torqueCurve.map(([rpm,nm],i)=>{
  if(!nm)return [rpm,0];
  const baseNm=baselineCurve[i][1],speed=rpm/pEngine.designRpm;
  let gain=Math.max(0,nm/baseNm-1),retained=Math.min(1,nm/baseNm);
  for(const slot of gasPath){
   const x=slot==='valve-springs'?clamp((speed-.65)/.25,0,1):clamp((speed-.32)/.48,0,1);
   const change=delta(slot,'low')*(1-x)+delta(slot,'high')*x;
   if(change>0)gain+=change*Math.max(0,1-gain/.5);
   else retained*=1+change;
  }
  // Factory curves already include mechanical losses. Transfer the
  // change in friction to net torque once, retaining the idle anchor.
  const dragChange=(pEngine.dragNmAtReference-originalDrag)*Math.max(0,(rpm-e.idle)/(pEngine.dragReferenceRpm-e.idle));
  return [rpm,Math.max(0,baseNm*(1+gain)*retained-dragChange)];
 });
 if(fitted.coupler){const p=fitted.coupler;if(auto){
  converter.driveMap=converter.driveMap.map(row=>({...row,kMetric:row.kMetric===null?null:row.kMetric*(work.stallRpm?1:modifier(p,'stall')),torqueRatio:row.speedRatio===1?1:row.torqueRatio*modifier(p,'multiplication')}));
  // Match the purchased adjustable converter to the billet build at
  // high turbine speeds without changing the selected stall point.
  if(billet>0&&work.stallRpm){
   const [stall,mid,end]=converter.driveMap;
   converter.driveMap=[stall,{...mid,kMetric:stall.kMetric*1.18},{speedRatio:.82,kMetric:stall.kMetric*.61,torqueRatio:1.04},end];
  }
 }else{clutchSpec.clampForceN*=modifier(p,'clamp');clutchSpec.thermalCapacityJPerC*=modifier(p,'heat');}}
 if(fitted.diff){
  // Wear costs efficiency and capacity. It cannot change the tooth count.
  if(fitted.diff.revision==='mm10')pGear.finalDrive=fitted.diff.physics.finalDrive;
  else pGear.finalDrive*=calibrated('diff')?fitted.diff.physics.ratio:modifier(fitted.diff,'ratio');
  pGear.finalDriveEfficiency*=calibrated('diff')?fitted.diff.physics.efficiency*(1-.04*(1-effect('diff'))):modifier(fitted.diff,'efficiency');
 }
 if(auto){
  // Automatic fluid and case absorb slip heat alongside the rotating parts.
  // Separate effective masses for the converter circuit and the gear train.
  // These game calibrations retain the same heat input and hot wear law.
  const converterUpgrade=Math.max(effect('coupler'),work.stallRpm?.length ? .6 : 0);
  converter.thermalCapacityJPerC=10000+8000*converterUpgrade;
  converter.coolingWPerC=65+45*converterUpgrade;
  const boxUpgrade=Math.max(effect('gearbox'),custom ? 1 : 0);
  pGear.gearboxThermal.thermalCapacityJPerC=8000+6000*boxUpgrade;
  pGear.gearboxThermal.coolingWPerC=55+35*boxUpgrade;
  if(pro.transLaunch||pro.proShift!=null||work.autoRatios||fitted.gearbox&&!fitted.gearbox.factory)Object.assign(pGear,{aftermarket:true,transbrakeFitted:true,transbrakeCarrierCapacityNm:65000});
  if(pro.proShift){
   pGear.proShift=Math.min(pro.proShift,raceShiftLimit(modelId,engineId));
   pGear.shiftTimeS=.065;
   pGear.gearboxThermal={...pGear.gearboxThermal,designInputNm:6500,ultimateInputNm:18500,thermalCapacityJPerC:24000};
   pGear.synchronizerTorqueNm=5800;
   pGear.pathDampingNmPerRadS=12;
  }
  if(pro.coupling){
   const k=converter.driveMap[0].kMetric,scale=85/pro.coupling;
   converter.driveMap=[{speedRatio:0,kMetric:k,torqueRatio:1.65},{speedRatio:.5,kMetric:k*.90*scale,torqueRatio:1.32},
    {speedRatio:.85,kMetric:k*.71*scale,torqueRatio:1.1},{speedRatio:.96,kMetric:k*.69*scale,torqueRatio:1.02},{speedRatio:1,kMetric:null,torqueRatio:1}];
   converter.thermalCapacityJPerC=76000;
   pGear.lockMps=(pro.lockup||0)/3.6;
  }
  if(pro.transCooler){
   const fan=pro.transCooler===2;
   converter.thermalCapacityJPerC+=fan?6000:3000;
   pGear.gearboxThermal.thermalCapacityJPerC+=fan?3000:1500;
   converter.coolingWPerC+=fan?240:95;
   pGear.gearboxThermal.coolingWPerC+=fan?120:50;
  }
 }
 if(work.diffRatio)pGear.finalDrive=work.diffRatio[0]/100;
 if(fitted.tyres?.factory)tyreCondition=fitted.tyres.condition;
 if(fitted.tyres&&!fitted.tyres.factory){const p=fitted.tyres;
  // Existing Drag tyres catalogue has no individual tread subtype; use a generic drag-radial visual.
  tyres.treadPattern=p.treadPattern??'drag-radial';
  for(const surfaceId of ['dry','prepped']){
   const r=tyres.surfaces[surfaceId],grip=modifier(p,'grip');
   for(const key of ['intact','exposed','failed']){
    // Healthy drag compound receives a further launch benefit on prep.
    // Exposed/failed tyres do not get that additional compound bonus.
    const dragBonus=surfaceId==='prepped'&&key==='intact'?1+delta('tyres','prep',.17):1;
    r[key]={...r[key],driveMu:r[key].driveMu.map(([x,y])=>[x,y*grip*dragBonus]),brakeMu:r[key].brakeMu.map(([x,y])=>[x,y*grip]),lateralMu:r[key].lateralMu.map(([x,y])=>[x,y*grip])};
   }
  }
  tyres.wearPerFrictionJ*=modifier(p,'wear');tyreCondition=fitted.tyres.condition;
 }
 const fittedBrake=slot=>{
  const p=fitted['brake-pads']??fitted[slot];
  const offset=p?.physics.fade?p.physics.fade*p.condition/100:0;
  return {...brakeDefinition,fadeStartC:brakeDefinition.fadeStartC+offset,fadeEndC:brakeDefinition.fadeEndC+offset};
 };
 if(tyres.treadPattern==="slick"&&work.frame===4&&drivenWidth>.30){
  const contact=tyres.surfaces.prepped.intact;
  contact.driveMu=contact.driveMu.map(([x,y])=>[x,y*(1+.32*clamp((drivenWidth-.30)/.055,0,1))]);
 }
 const brakeFactor=modifier(fitted['brake-pads'],'braking');
 const platform='starter-'+modelId,revision=swap?'swap-'+engineId+'-r1':'offline-r1';
 const part=(slot,type,physics,massKg,position)=>({id:platform+'-'+transmission+'-'+slot,revision,name:slot,category:slot,componentType:type,price:0,available:true,fitments:[{platformId:platform,slot}],massAtMounts:[{massKg,inertiaKgM2:{roll:0,pitch:0,yaw:0}}],position,physics,service:{replaceable:true,replacementFamily:slot,laborHours:1,serviceMinimumCondition:.1}});
 const mount={xM:0,yM:0,zM:e.cgHeight};
 const tyreDefinition=tyreSpec=>({tyreSpec,coldGaugePa:200000,coldTempC:20,referenceUnloadedRadiusM:tyreSpec.verticalProfiles.intact.unloadedRadiusM,headingOffsetRad:0});
 const tyrePair={definition:tyreDefinition(tyres)};
 if(set.paired||(!set.upgraded&&suspension.modified&&!awd)){
  const passive=tyreSet(passiveWidth,passiveRad);
  if(set.paired)passive.treadPattern='runner';
  tyrePair.nonDriven=tyreDefinition(passive);
 }
 // Game trims are signed percentage points relative to the factory calibration.
 // Blend the progression circuit into the main circuit as engine speed rises.
 const jets=fuel==='Carby'&&service?.carbyByEngine?.[engineId];
 if(fuel==='Carby')Object.assign(pEngine,secondarySettings(jets));
 if(jets&&[jets.mixture,jets.mainJet].every(n=>Number.isInteger(n)&&Math.abs(n)<=10)&&(jets.mixture||jets.mainJet)){
  const gain=(trim,peak)=>.00085*(peak**2-(trim-peak)**2);
  pEngine.torqueCurve=pEngine.torqueCurve.map(([rpm,nm])=>{
   const x=clamp((rpm/pEngine.designRpm-.22)/.46,0,1),blend=x*x*(3-2*x);
   return [rpm,nm*(1+(1-blend)*gain(jets.mixture,1)+blend*gain(jets.mainJet,2))];
  });
 }
 const list=[part('engine','complete-engine',{engine:pEngine,env:cooling},e.engineMass,mount),part('gearbox','gearbox',{transmission:pGear},weights.gearbox,mount),part('coupler',auto?'torque-converter':'clutch',{[auto?'converter':'clutch']:auto?converter:clutchSpec},weights.coupler,mount),part('tyres','tyres',tyrePair,weights.tyres,mount),
 part('front-brake','front-brakes',{brakeDefinition:fittedBrake('front-brake')},weights.pads/2,mount),part('rear-brake','rear-brakes',{brakeDefinition:fittedBrake('rear-brake')},weights.pads/2,mount),part('diff','differential',{differential,thermal:fitted.diff?{...diffThermal,thermalCapacityJPerC:9500}:diffThermal,finalDrive:pGear.finalDrive},weights.diff,mount)];
 const chuteBindings={};
 if(parachutes){
  const hardware=chuteHardware(parachutes,d.length,e.cgHeight);
  for(const [i,pack] of hardware.parachuteInstallation.entries()){
   const slot='chute'+i;
   const fields={parachuteInstallation:[pack]};
   if(i===0)fields.automaticChuteRelease=hardware.automaticChuteRelease;
   list.push(part(slot,'parachutes',fields,chuteKg,pack.mountM));
   chuteBindings[slot+':'+pack.id]=slot;
  }
 }
 const parts=Object.fromEntries(list.map(p=>[p.id,p]));
 const vehicle={id:modelId,platformId:platform,variantId:transmission,revision,chassis:{aeroSlots:[]},
  baseMassComponents:[{massKg:baseSprung,position:mount,inertiaKgM2:{pitch:mass*(d.length**2+d.height**2)/16,roll:mass*(d.width**2+d.height**2)/14,yaw:mass*(d.length**2+d.width**2)/16}},...WHEELS.map(k=>({massKg:e.unsprung,position:{...geom[k],zM:wheelRad(k)},inertiaKgM2:{pitch:2,roll:2,yaw:2}}))],
  slots:Object.fromEntries(list.map(p=>[p.category,{category:p.category,factoryPartId:p.id,mounts:[p.position]}]))};
 const layout=byId[modelId]?.axles??STARTER_AXLE_ANCHORS[modelId];const axleLayout=k=>({layout:layout[k].layout,driven:awd||k===drive,...(layout[k].layout==='live-axle'?{axleRollInertiaKgM2:30}: {})});
 const pCorner={...corner,unsprungMassKg:e.unsprung,unsprungCenterZM:rad,springRateNPerM:mass*21,compressionDamperNsPerM:mass*1.1,reboundDamperNsPerM:mass*1.6};
 const pWheel={...wheel,tyreHalfWidthM:passiveWidth/2,rimInertiaKgM2:mass*.00085,beltInertiaKgM2:mass*.00045};
 const recipe={maxStepS:.0015,integrationSafety,geometry:{widthM:d.width,lengthM:d.length,bodyCenterM:{xM:0,yM:0},corners:geom},
  suspension:{antiRollFrontNPerM:mass*8*tune.roll,antiRollRearNPerM:mass*6*tune.roll,corners:per(k=>{
   const rear=k.startsWith('rear'),pair=rear?suspension.rear:suspension.front;
   return {...pCorner,unsprungCenterZM:wheelRad(k),springRateNPerM:pCorner.springRateNPerM*(rear?tune.rearRate*(pro.squat||100)/100:1)*pair.rate,
    compressionDamperNsPerM:pCorner.compressionDamperNsPerM*(rear?tune.compression*(pro.squat||100)/100:1)*pair.compression,
    reboundDamperNsPerM:pCorner.reboundDamperNsPerM*(rear?tune.rebound:1)*pair.rebound};
  }),axleLayouts:{front:axleLayout('front'),rear:axleLayout('rear')}},
  wheels:per(k=>runner(k)?pWheel:{...pWheel,tyreHalfWidthM:drivenWidth/2}),axles:driven(()=>({differential:ref('diff','differential')})),
  engine:ref('engine','engine'),engineEnvironment:ref('engine','env'),transmission:{$merge:[ref('gearbox','transmission'),{finalDrive:ref('diff','finalDrive'),[auto?'converter':'clutch']:ref('coupler',auto?'converter':'clutch')}]},
  tyreDefinitions:per(k=>ref('tyres',tyrePair.nonDriven&&!k.startsWith(drive)?'nonDriven':'definition')),brakes:{hardware:{frontServiceNmPerWheel:mass*rad*9.81*(.36+(service?.systems?.settings?.bias??0)*.0058)*brakeFactor*(1+delta('front-brake','braking',.16)),rearServiceNmPerWheel:mass*rad*9.81*(.22-(service?.systems?.settings?.bias??0)*.0058)*brakeFactor*(1+delta('rear-brake','braking',.13)),rearParkingNmPerWheel:mass*rad*9.81*.18},wheels:per(k=>ref(k.startsWith('front')?'front-brake':'rear-brake','brakeDefinition'))},
  damageBindings:{engine:Object.fromEntries(DAMAGE_PARTS.map(k=>[k,'engine'])),coupler:'coupler',gearbox:'gearbox',tyres:per(()=> 'tyres'),brakes:per(k=>k.startsWith('front')?'front-brake':'rear-brake'),diff:driven(()=>'diff'),chutes:chuteBindings},differentialThermal:driven(()=>ref('diff','thermal'))};
 const aeroPackages=[{vehicleId:modelId,variantId:transmission,vehicleRevision:revision,partRevisions:{},settings:{},id:'offline-estimate',frontReferenceRideHeightM:.13,rearReferenceRideHeightM:.13,
  elements:[{id:'body',originM:{xM:0,yM:0,zM:e.cgHeight},referenceAreaM2:d.width*d.height*e.frontAreaFactor,referenceLengthM:d.wheelbase,axes:{yawRad:[-Math.PI,Math.PI],frontRideHeightM:[0,.3],rearRideHeightM:[0,.3]},coefficients:Array.from({length:8},()=>({cd:pro.aero?[0,.22,.265,.32][pro.aero]:byId[modelId]?.cdHint??STARTER_AERO_ANCHORS[modelId].cdHint,cy:0,cl:pro.aero?-[0,.12,.42,.72][pro.aero]:0,cp:0,cr:0,cn:0})),calibrationSource:OFFLINE_CALIBRATION_NOTICE}]}];
 const shutdownCourse=defineShutdownCourse({track,finishSensorXFromCgM:d.length/2,sandBeds:{sand:{depthM:.55,bulkDensityKgM3:1550,quasiStaticResistanceCoefficient:.25,inertialDragCoefficient:.5,sinkageByContactStressPa:[[0,0],[250000,.1]],calibrationSource:OFFLINE_CALIBRATION_NOTICE}},stopSpeedMps:.2,stopYawRateRadS:.15,stopDwellS:.3});
 const boundaries=defineRaceBoundaries({left:{kind:track.requiresScrutineering?'wall':'grass',lateralM:-4},right:{kind:track.requiresScrutineering?'wall':'grass',lateralM:4},centerlineM:0,assignedSide:laneId,endArrestorM:track.endM});
 const assembled=assembleRaceBuild({vehicle,parts,recipe,aeroPackages,plate,shutdownCourse});
 const bar=work.bars?{wheelAxleXFromCgM:-d.length/2-.82,wheelAxleZFromCgM:.102-e.cgHeight,
  wheelRadiusM:.052,contactRateNPerM:92000,contactDampingNsPerM:1400}:null;
 const spec=defineRaceSimulation({...assembled,bar},{boundaries,laneId,weather:{temperatureC:20,stationPressurePa:101325,relativeHumidity:0,windDowntrackMps:0,windLateralMps:0},impactSurfaces:{left:material,right:material,end:material},qteWarning:MMC_REACTION_WARNING,qteTiming:MMC_REACTION_TIMING,nextCueDelayS:MMC_REACTION_DELAY_S,seed});
 const baseline={plate,oilLevel:1,oilQuality:1,coolantLevel:1,filter:{installed:true,condition:1},sparkPlug:{installed:true,condition:1,appearance:'normal',gapMm:1,heatRange:5},ignitionTimingOffsetDegrees:0};
 const conditions=Object.fromEntries(Object.keys(spec.damageManifest.eligible).map(k=>[k,1]));
 // Confirm the actual damage binding ID, not a position in the catalogue.
 conditions[spec.damageBindings.tyres.frontLeft]=tyreCondition/100;
 for(const [slot,binding] of [['coupler',spec.damageBindings.coupler],['diff',spec.damageBindings.diff[drive]]])if(fitted[slot])conditions[binding]=fitted[slot].condition/100;
 if(fitted['brake-pads'])for(const binding of Object.values(spec.damageBindings.brakes))conditions[binding]=fitted['brake-pads'].condition/100;
 for(const key of ['gearbox','front-brake','rear-brake'])if(fitted[key])conditions[key]=fitted[key].condition/100;
 if(saved){
  for(const key of Object.keys(conditions))if(key!=='engine'&&Object.hasOwn(saved,key))conditions[key]=saved[key];
  conditions.engine=Math.min(...DAMAGE_PARTS.map(k=>saved[k]??1));
  tyreCondition=Math.floor(conditions.tyres*100+1e-10);
 }
 const hardware=equipment({modelId,engineId,auto,drive:driveType,induction:fitted.induction?.adderKind,nitrous:!!fitted.nitrous,carb:fuel==='Carby',
  bars:work.bars,chute:parachutes,transbrake:pGear.transbrakeFitted,lsd:fitted.diff&&!/spool/i.test(fitted.diff.name),spool:/spool/i.test(fitted.diff?.name??'')});
 return {spec:{...spec,exhaustExit:fitted.exhaust?.exit??'standard',hardware,supportSlots:supportSlots(fitted.induction?.adderKind,driveType==='FWD'),frameLevel:work.frame??0},weights,initial:{mode,engineConditions:saved,gear:auto?1:0,componentConditions:conditions,service:service?{...baseline,...service,plate}:baseline,temperature:{coolantC:95,oilC:95,tyresC:per(()=>20),brakesC:per(()=>20),couplerC:20,gearboxC:20,diffC:{rear:20,front:20}},engineRpm:e.idle},admission:{mode,inspection:'automatic',safety:{plate,cage,parachutes,tyreCondition,flag:null}},shiftRpm:e.shift};
}
