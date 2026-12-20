// Development integration: a shared tree/clock drives one or two independent
// physical cars. All staging position changes are actual driver inputs.
import {tyreVerticalProperties,warmGaugePressurePa,WHEELS} from './tyre.mjs';
import {initialRaceSimulation,advanceRaceSimulationStep,raceSimulationReport} from './race-simulation-v1.16.20.mjs';
import {initialDragTiming,advanceDragTiming,dragTreeView,timingSlip,disconnectDragTimingLane} from './drag-timing.mjs';
import {recordStreetCredEvent} from './street-cred.mjs';
import {inspectTrackVehicle,inspectTrackVehicleAutomatic,evaluateTrackRun,cleanTrackSafety} from '../../pwa/scrutineering-v1.3.29.mjs';
const EPS=1e-9;
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
export function assignDragLanes(track,{driverA,driverB=null,choiceA,choiceB=null,coinBit}){
 const choices=['left','right','coin'];
 if(!driverA||driverA===driverB||!choices.includes(choiceA)||driverB!==null&&!choices.includes(choiceB))throw new RangeError('Invalid lane choices');
 const lanes=[...track.lanes].sort((a,b)=>a.centerM-b.centerM);
 if(lanes.length!==2)throw new RangeError('Lane choice requires a two-lane track');
 const toss=choiceA==='coin'||driverB!==null&&(choiceB==='coin'||choiceA===choiceB);
 if(toss&&coinBit!==0&&coinBit!==1)throw new RangeError('A single trusted coin toss required');
 const left=toss?coinBit===0:choiceA==='left';
 return Object.freeze({assignments:Object.freeze({[driverA]:lanes[left?0:1].id,...(driverB===null?{}:{[driverB]:lanes[left?1:0].id})}),coinUsed:toss});
}
export function sampleDragPhysics(spec,simulation,timing){
 const p=simulation.launch.planar,vertical=simulation.launch.vertical,cos=Math.cos(p.yawRad),sin=Math.sin(p.yawRad);
 const front={},wheelGeometry={};
 for(const k of ['frontLeft','frontRight']){
  const def=spec.tyreDefinitions[k],w=spec.launch.chassis.corners[k],sus=spec.launch.suspension.corners[k],state=simulation.tyreStates[k];
  const pressure=state.condition===0?0:warmGaugePressurePa({coldGaugePa:def.coldGaugePa,coldTempC:def.coldTempC,carcassTempC:state.carcassTempC,ambientPressurePa:spec.weather.stationPressurePa});
  const tyre=tyreVerticalProperties(def.tyreSpec,state,{gaugePressurePa:pressure,normalLoadN:simulation.launch.loadN[k]});
  const hubHeightM=def.referenceUnloadedRadiusM-sus.staticNormalN/sus.verticalTyreRateNPerM+vertical.wheels[k].hubM;
  const centerM=p.distanceM+w.xM*cos-w.yM*sin,side=p.lateralM+w.xM*sin+w.yM*cos,angle=p.yawRad+def.headingOffsetRad+(simulation.coastSteerRad??0);
  const radiusM=tyre.unloadedRadiusM,dz=timing.stageBeamHeightM-hubHeightM;
  // Reduced circular carcass intersection with a horizontal beam at its
  // measured height. Unlike a constant rollout distance, tyre radius,
  // static compression, actual lift and alignment affect the shadow.
  const chord=Math.sqrt(Math.max(0,radiusM*radiusM-dz*dz));
  const halfChordM=chord*Math.abs(Math.cos(angle))+w.tyreHalfWidthM*Math.abs(Math.sin(angle));
  const sideExtent=chord*Math.abs(Math.sin(angle))+w.tyreHalfWidthM*Math.abs(Math.cos(angle));
  const inLane=side+sideExtent>spec.lane.leftM&&side-sideExtent<spec.lane.rightM;
  front[k]=chord>0&&halfChordM>0&&inLane?{leadingM:centerM+halfChordM,trailingM:centerM-halfChordM}:null;
  // Render the actual ground footprint and the precise optical beam shadow
  // independently. The beam is above the road; its chord is not the
  // ground contact length. The HUD must never infer one from the other.
  wheelGeometry[k]={centerM,hubHeightM,radiusM,halfChordM,headingRad:angle,
   footprint:tyre.footprint,beamShadow:front[k],treadPattern:def.tyreSpec.treadPattern??'street'};
 }
 return {front,wheelGeometry,frontCenterM:(wheelGeometry.frontLeft.centerM+wheelGeometry.frontRight.centerM)/2,
  noseM:p.distanceM+spec.launch.shutdownCourse.finishSensorXFromCgM*cos,forwardSpeedMps:p.forwardSpeedMps,observedAtS:simulation.clockS};
}
function verifyAdmission(spec,initial,admission){
 // This is the same check-in policy, not server authority. The future race
 // session must authorize current ownership, inscription, fitment and
 // one-track-visit validity independently of this pure simulation.
 if(!admission||admission.mode!==initial.mode||admission.safety?.plate!==spec.plate)throw new RangeError('Check-in required for this car and mode');
 const safety=cleanTrackSafety(spec.plate,admission.safety);
 if(initial.mode==='driver'&&safety.parachutes!==(spec.launch.parachutes?.chutes.length??0))throw new RangeError('Fitted parachute count changed; recheck');
 const wear=Math.floor(Math.min(...WHEELS.map(k=>finite(initial.componentConditions[spec.damageBindings.tyres[k]],'saved tyre condition',0,1)))*100+1e-10);
 if(wear!==safety.tyreCondition)throw new RangeError('Actual tyre condition does not match fitted car');
 // A previously passed visit may retain that pass after pit changes.
 // The coordinator must supply the verified inspection snapshot separately
 // from the CURRENT fitted equipment and must reject revoked visit IDs.
 // Do not silently reuse a snapshot if a new measured DQ flag exists.
 if(spec.launch.shutdownCourse.track.requiresScrutineering===false){
  if(initial.mode==='driver'&&(typeof admission.driverName!=='string'||!admission.driverName.trim()))throw new RangeError('Signed driver profile required');
  return safety;
 }
 const inspected=admission.inspectedSafety?cleanTrackSafety(spec.plate,admission.inspectedSafety):safety;
 if(admission.inspectedSafety?.plate!==undefined&&admission.inspectedSafety.plate!==spec.plate)throw new RangeError('Inspection belongs to different car');
 if(JSON.stringify(inspected.flag)!==JSON.stringify(safety.flag))throw new RangeError('Safety restriction changed; recheck required');
 const inspection=admission.inspection==='automatic'?inspectTrackVehicleAutomatic(initial.mode,inspected):inspectTrackVehicle(initial.mode,inspected,admission.declared);
 if(Object.values(inspection).some(v=>!v.pass))throw new RangeError('Scrutineering not passed');
 // Race-time safety uses actual fitment, not the old inspected snapshot.
 // A worn tyre is physically simulated at its current condition. The 50%
 // limit is checked at tech, not a magic new failure every time wear changes.
 if(initial.mode==='driver'&&(typeof admission.driverName!=='string'||!admission.driverName.trim()))throw new RangeError('Signed driver profile required');
 return safety;
}
export function initialDragMeeting(timing,{mode,laneMode='heads-up',participants}){
 if(!Array.isArray(participants)||participants.length<1||participants.length>2||mode==='guest'&&participants.length!==1)throw new RangeError('Invalid race participants');
 const h=Math.min(...participants.map(p=>p.spec.h)),lanes={},timingParticipants=[],plates=new Set();
 for(const p of participants){
  const {spec:own,initial,admission}=p,id=own.laneId;
  if(Object.hasOwn(lanes,id)||initial.mode!==mode||own.launch.shutdownCourse.track.id!==timing.trackId||own.launch.shutdownCourse.track.revision!==timing.trackRevision||Math.abs(own.launch.shutdownCourse.track.timedLengthM-timing.finishM)>EPS)throw new RangeError('Inconsistent race lane/course');
  if(plates.has(own.plate))throw new RangeError('Duplicate car in race');plates.add(own.plate);
  const safety=verifyAdmission(own,initial,admission);
  const spec=Object.freeze({...own,h,qteEvery:Math.max(1,Math.round(1/(h*120)))});
  // Spawn before both beams, not in stage. The player must drive this
  // remaining distance. Nothing in the tree code moves the car again.
  const options={...initial,pose:{distanceM:0,lateralM:spec.lane.centerM},gear:initial.gear??1,inputOmega:0};
  const probe=initialRaceSimulation(spec,options),sample=sampleDragPhysics(spec,probe,timing);
  const leading=Math.max(...Object.values(sample.front).map(x=>x?.leadingM??-Infinity));
  if(!Number.isFinite(leading))throw new RangeError('Uncalibrated front tyre beam geometry');
  const startM=timing.preStageM-timing.approachGapM-leading;
  const car=initialRaceSimulation(spec,{...options,pose:{...options.pose,distanceM:startM}});
  lanes[id]={spec,car,shutdownHold:false,rival:p.rival,safety,safetyOutcome:null,stationaryS:0};
  timingParticipants.push({laneId:id,plate:spec.plate,driverName:admission.driverName??'Guest',dialInS:p.dialInS,sample:sampleDragPhysics(spec,car,timing)});
 }
 return {timingSpec:timing,timing:initialDragTiming(timing,{mode,laneMode,participants:timingParticipants}),lanes,h,clockS:0,tick:0,remainderS:0};
}
function recordSafety(s,id,timeS){
 const l=s.lanes[id],tl=s.timing.lanes[id];
 if(l.safetyOutcome||!tl.finish)return false;
 if(!Number.isFinite(tl.finish.trapMph)||tl.finish.trapMph<=0){
  l.safetyOutcome={dq:true,kickOut:false,rewards:false,damage:s.timing.mode==='driver',flag:l.safety.flag,reason:'incomplete-trap-timing'};return true;
 }
 // Truncate hundredths at the threshold (9.999 still under 10.00). Use
 // unrounded trap MPH for exact cage/chute eligibility cutoffs.
 l.safetyOutcome=l.spec.launch.shutdownCourse.track.requiresScrutineering===false
  ?{dq:false,kickOut:false,rewards:s.timing.mode==='driver',damage:s.timing.mode==='driver',flag:l.safety.flag}
  :evaluateTrackRun(s.timing.mode,l.safety,{etHundredths:Math.max(1,Math.floor(tl.finish.etS*100+EPS)),trapMph:tl.finish.trapMph});
 return l.safetyOutcome.dq;
}
// Called only for a confirmed authoritative disconnect during a started
// meeting. DQ is immediate, but do not teleport or stop its moving car:
// brake through the same physical simulation until stationary.
export function disconnectDragDriver(previous,laneId){
 if(previous.timing.mode!=='driver'||!Object.hasOwn(previous.lanes,laneId))throw new RangeError('Invalid official disconnected driver');
 if(dragMeetingResult(previous).finalSlipReady||previous.lanes[laneId].disconnected)return previous;
 const lane=previous.lanes[laneId],car=lane.car;
 const timing=disconnectDragTimingLane(previous.timingSpec,previous.timing,laneId);
 const nextCar={...car,stability:{...car.stability,streetCredEvents:recordStreetCredEvent(car.stability.streetCredEvents,{mode:'driver',kind:'dq',reason:'disconnect'})}};
 return {...previous,timing,lanes:{...previous.lanes,[laneId]:{...lane,car:nextCar,disconnected:true}}};
}
// Feather only the manual clutch on the fixed physics tick. This catches a
// quick pedal release even when a single display frame spans a whole stall.
// The driver's deeper pedal input always wins. No throttle, gear or RPM edits.
function stagingClutch(spec,car,timing,input){
 const t=spec.powertrain.transmission;
 if(t.type!=='manual'||timing.departedAtS!==null||timing.fouls.length||
    timing.stagingInactive||!car.powertrain.engine.running)return input.clutchPedal;
 const {idleRpm,stallRpm}=spec.engine;
 if(input.creep&&!timing.staged){
  const v=Math.abs(car.launch.planar.forwardSpeedMps),target=.38+1.1*input.throttle;
  const {biteStart,biteEnd}=t.clutch;
  const error=Math.min(1,Math.max(0,(target-v)/target));
  const reserve=Math.min(1,Math.max(0,(car.powertrain.engine.omega*30/Math.PI-stallRpm)/(idleRpm-stallRpm)));
  return Math.max(input.clutchPedal,1-biteStart-(biteEnd-biteStart)*error*reserve*(.18+.42*input.throttle));
 }
 const rpm=car.powertrain.engine.omega*30/Math.PI;
 const reserve=(idleRpm-stallRpm)*.5;
 const release=Math.min(1,Math.max(0,(rpm-idleRpm+reserve)/(2*reserve)));
 const {biteStart,biteEnd}=t.clutch;
 if(release===1)return input.clutchPedal;
 if(input.throttle===0&&(timing.staged||input.footBrake>0||input.handbrake>0))return 1;
 return Math.max(input.clutchPedal,1-biteStart-release*(biteEnd-biteStart));
}
// Staging assist uses the ordinary service brakes as well as the rear lever.
// Only at walking speed before departure. Never clamp position, rpm, timing
// or wheel speed. Release returns the driver's pedals on the very next tick.
function stagingPedals(spec,car,timing,input){
 const canHold=timing.staged&&timing.departedAtS===null&&!timing.fouls.length&&!timing.stagingInactive&&
  Math.abs(car.launch.planar.forwardSpeedMps)<=1.5&&car.powertrain.gear===1&&car.powertrain.targetGear==null;
 if(input.transbrake&&canHold&&spec.powertrain.transmission.transbrakeFitted)
  return {...input,stageAssist:true,footBrake:1};
 if(input.transbrake)input={...input,transbrake:false};
 if(!(input.handbrake>=.5)||timing.departedAtS!==null||timing.fouls.length||timing.stagingInactive||
    Math.abs(car.launch.planar.forwardSpeedMps)>1.5)
  return {...input,stageAssist:false,clutchPedal:stagingClutch(spec,car,timing,input)};
 const {transmission:t,axle}=spec.powertrain;
 if(t.type==='manual')return {...input,stageAssist:true,footBrake:1,clutchPedal:1};
 // A stalled converter multiplies torque at zero road speed. Allow the
 // driver to load it, tapering throttle before the weaker driven brake slips.
 const held={...input,stageAssist:true,footBrake:1};
 const gear=car.powertrain.targetGear??car.powertrain.gear;

 if(!gear||!input.throttle)return held;
 const brake=spec.launch.brakeSystem;
 const capacity=side=>{
  const wheel=axle+side,b=car.launch.brakes[wheel];
  return brake.hardware[axle+'ServiceNmPerWheel']*b.frictionMultiplier*
    (1-b.wear*(1-brake.wheels[wheel].wearEndCapacityFactor));
 };
 const available=2*Math.min(capacity('Left'),capacity('Right'));
 const stall=t.converter.driveMap[0],ratio=(gear<0?t.reverseRatio:t.ratios[gear-1])*t.finalDrive;
 const rpm=car.powertrain.engine.omega*30/Math.PI;
 const torque=rpm*rpm*stall.capacity*stall.tr*ratio;
 // Leave headroom for the compliant shaft and transient engine load.
 held.throttle=Math.min(input.throttle,Math.max(0,(.85-torque/Math.max(1,available))/.22));
 return held;
}
// Under a hard stop the locked rims can leave the compliant tyres bouncing
// through the beam. Dampen the low-speed mode while the brakes settle.
// The existing solver substeps the damper and accounts for dissipated heat.
const settlingSpecs=new WeakMap();
function brakeSettlingSpec(spec,car,assist){
 if(!assist||Math.abs(car.launch.planar.forwardSpeedMps)<.002&&
    Math.abs(WHEELS.reduce((sum,k)=>sum+car.launch.wheel[k].carcassTwistRad,0))<.002)return spec;
 if(!settlingSpecs.has(spec)){
  const wheels={};
  for(const k of WHEELS){
   const w=spec.launch.wheels[k],r=spec.tyreDefinitions[k].referenceUnloadedRadiusM;
   const inertia=spec.launch.chassis.massKg*r*r/4;
   const damping=1.15*Math.sqrt(inertia*w.carcassStiffnessNmPerRad);
   wheels[k]={...w,carcassDampingNmPerRadS:Math.max(w.carcassDampingNmPerRadS,damping)};
  }
  settlingSpecs.set(spec,{...spec,launch:{...spec.launch,wheels}});
 }
 return settlingSpecs.get(spec);
}
// Static contact after the first zero-speed crossing. The brakes prevent
// the tyre carcasses from driving the car backwards during the stop dwell.
// Leave suspension, service wear, elapsed time and finish telemetry intact.
function holdAtRest(old,car){
 const launch=car.launch,p=launch.planar,prior=old.launch.planar;
 if(car.phase==='impact'||launch.shutdown.stationaryS<=0)return car;
 if(car.phase!=='stopped'&&Math.abs(p.forwardSpeedMps)>.005&&prior.forwardSpeedMps*p.forwardSpeedMps>0)return car;
 const wheel={},wheelOmega={};
 for(const k of WHEELS){
  wheelOmega[k]=0;
  wheel[k]={...launch.wheel[k],rimOmega:0,carcassTwistRad:0};
 }
 const planar={...p,forwardSpeedMps:0,lateralVelocityMps:0,yawRateRadS:0,wheelOmega};
 if(prior.forwardSpeedMps===0&&old.launch.shutdown.stationaryS>0){
  planar.distanceM=prior.distanceM;planar.lateralM=prior.lateralM;planar.yawRad=prior.yawRad;
 }
 return {...car,launch:{...launch,planar,wheel},lastTelemetry:{...car.lastTelemetry,speedMps:0}};
}
import {scrambleSpec} from './race-button-v1.16.10.mjs';
import {coastSteering} from './coast-recovery.mjs';
// An inexperienced rival can misjudge the centre stripe. Use the same
// rate-limited steering as lift-off recovery, with a temporary aim point.
// Only a measured boundary event can generate a centre-line foul.
function rivalSteering(l,lamp,dt){
 if(l.rival?.incident!=='centerline'||lamp.departedAtS===null||lamp.finish||lamp.retired)return 0;
 const pose=l.car.launch.planar,road=l.spec.lane;
 if(pose.distanceM<45)return 0;
 const drift=pose.distanceM<130&&!lamp.fouls.length;
 const target=drift?{...road,centerM:0}:road;
 return coastSteering(pose,target,{},l.steerRad,dt).steerRad;
}
function withSteering(spec,steer){
 if(!steer)return spec;
 const defs={...spec.tyreDefinitions};
 for(const key of ['frontLeft','frontRight']){
  defs[key]={...defs[key],headingOffsetRad:defs[key].headingOffsetRad+steer};
 }
 return {...spec,tyreDefinitions:defs};
}
function oneMeetingStep(previous,controls){
 const tick=previous.tick+1,clockS=tick*previous.h,lanes={},samples={},retired=[],violations=[];
 for(const [id,l] of Object.entries(previous.lanes)){
  const {spec}=l;let car=l.car,steerRad=0;
  if(car.phase==='running'){
   const broken=previous.timing.lanes[id].retired&&previous.timing.lanes[id].fouls.some(f=>f.reason==='breakage');
   const input=broken||l.disconnected||previous.timing.lanes[id].stagingInactive?{throttle:0,clutchPedal:1,footBrake:1,handbrake:0}:controls[id];
   if(!input)throw new RangeError('Missing actual driver controls for '+id);
   // Force reverse is manual-only, and only before the tree starts.
   const stageOpen=previous.timing.armedAtS===null&&previous.timing.lanes[id].departedAtS===null&&!previous.timing.lanes[id].fouls.length;
   const lamp=previous.timing.lanes[id];
   const jump=l.rival?.incident==='red-light'&&lamp.staged&&((lamp.greenAtS!==null&&previous.clockS>=lamp.greenAtS-1.1)||(previous.timing.armAtS!=null&&previous.clockS>=previous.timing.armAtS-.5));
   // Take over only after the finish sensor and the course's rest test
   // (body speed, yaw and every rim). Keep the latch through the dwell
   // even if a wound-up tyre springs back or an automatic tries to creep.
   const pedals=l.shutdownHold
    ? {...input,throttle:0,handbrake:1,footBrake:1,clutchPedal:1,upshift:false,downshift:false,transbrake:false,bump:false}
    : stagingPedals(spec,car,lamp,jump?{...input,throttle:1,footBrake:0,handbrake:0,clutchPedal:0}:input);
   const settling=(broken||car.launch.shutdown.finished)&&Math.abs(car.launch.planar.forwardSpeedMps)<1.5&&
    (pedals.footBrake>0||pedals.handbrake>0);
   // Let a manual slip out of engagement before the crank is dragged
   // below idle. Leave the driver's clutch alone at normal launch RPM.
   const engine=car.powertrain.engine,limit=spec.engine.stallRpm;
   const healthy=engine.running&&!engine.failedParts.length;
   if(healthy&&spec.powertrain.transmission.type==='manual'){
    const reserve=(engine.omega*30/Math.PI-limit)/(spec.engine.idleRpm-limit);
    if(reserve<.32)pedals.clutchPedal=Math.max(pedals.clutchPedal,Math.min(1,1-reserve/.32));
   }
   steerRad=rivalSteering(l,lamp,previous.h);
   car=advanceRaceSimulationStep(withSteering(brakeSettlingSpec(lamp.finish||lamp.departedAtS===null?spec:scrambleSpec(spec,pedals.scramblePsi),car,pedals.stageAssist||settling),steerRad),car,{...pedals,atStage:lamp.staged&&lamp.departedAtS===null&&!lamp.fouls.length&&!lamp.stagingInactive,beforeGreen:lamp.greenAtS==null||previous.clockS<lamp.greenAtS,starter:false,starterTorqueNm:0,stagingNeutral:lamp.departedAtS===null&&!lamp.fouls.length&&!lamp.stagingInactive&&car.powertrain.gear<=1,stagingManualReverse:stageOpen&&spec.powertrain.transmission.type==='manual',selectReverse:stageOpen&&input.selectReverse===true});
   // Catch a sub-step undershoot without a starter impulse or a change
   // to wheel speed. Mechanical failures remain terminal.
   const after=car.powertrain.engine;
   if(healthy&&!after.running&&!after.failedParts.length&&after.omega*30/Math.PI<=limit){
    car={...car,powertrain:{...car.powertrain,engine:{...after,running:true,omega:(limit+1)*Math.PI/30}}};
   }
   if(broken||l.shutdownHold||car.launch.shutdown.stationaryS>0)car=holdAtRest(l.car,car);
   if(!lamp.retired&&!lamp.finish&&(lamp.departedAtS!==null||car.stressState?.failed||car.mode==='driver'&&after.failedParts.length)&&
     (car.stressState?.failed||car.powertrain.gearbox.wear>=1||car.powertrain.coupler.wear>=1||!car.powertrain.engine.running||Object.values(car.powertrain.engine.damage).some(v=>v>=1)))
    retired.push({laneId:id,reason:'breakage',timeS:clockS});
   for(const e of car.events.slice(l.car.events.length)){
    if(e.kind==='centerline')violations.push({laneId:id,reason:'centerline',timeS:previous.clockS+previous.h*e.fraction});
   }
   if(car.phase==='impact')retired.push({laneId:id,reason:'crash',timeS:car.clockS});
  }
  const shutdownHold=l.shutdownHold||(car.phase!=='impact'&&car.launch.shutdown.finished&&car.launch.shutdown.stationaryS>0);
  lanes[id]={...l,car,steerRad,shutdownHold,stationaryS:0};
  const speed=Math.hypot(car.launch.planar.forwardSpeedMps,car.launch.planar.lateralVelocityMps),course=spec.launch.shutdownCourse;
  if(speed<=course.stopSpeedMps&&Math.abs(car.launch.planar.yawRateRadS)<=course.stopYawRateRadS&&WHEELS.every(k=>Math.abs(car.launch.wheel[k].rimOmega*spec.tyreDefinitions[k].referenceUnloadedRadiusM)<=course.stopSpeedMps))
   lanes[id].stationaryS=l.stationaryS+previous.h;
  // A stopped car remains an observation at the common clock; an impact
  // stops only its own development integration at the collision instant.
  const sample=sampleDragPhysics(spec,car,previous.timingSpec);
  samples[id]={...sample,observedAtS:Math.max(previous.clockS,Math.min(clockS,sample.observedAtS))};
 }
 let timing=advanceDragTiming(previous.timingSpec,previous.timing,{timeS:clockS,samples,retired,violations});
 const next={...previous,tick,clockS,lanes,timing};
 // Evaluate every measured pass even if the driver red-lighted. The actual
 // ET/MPH determines future safety restriction; a lie cannot clear it.
 for(const id of Object.keys(lanes)){
  if(recordSafety(next,id,clockS)){
   const l=timing.lanes[id],reason=lanes[id].safetyOutcome.reason??'scrutineering';
   timing={...timing,events:[...timing.events,{kind:'foul',laneId:id,reason,timeS:l.finish.clockS}],
    lanes:{...timing.lanes,[id]:{...l,fouls:[...l.fouls,{reason,timeS:l.finish.clockS}]}}};
   next.timing=timing;
  }
  if(timing.lanes[id].fouls.some(f=>f.reason!=='crash')){
   const car=lanes[id].car,reason=timing.lanes[id].fouls.find(f=>f.reason!=='crash').reason;
   lanes[id].car={...car,stability:{...car.stability,streetCredEvents:recordStreetCredEvent(car.stability.streetCredEvents,{mode:car.mode,kind:'dq',reason})}};
  }
 }
 return next;
}
// Local paired races may finish at the second measured crossing. Keep
// authoritative stop-based settlement and solo shutdown as the default.
export function pairedTimedPassComplete(meeting){
 const ids=Object.keys(meeting.timing.lanes);
 return ids.length===2&&ids.every(id=>{
  const t=meeting.timing.lanes[id],lane=meeting.lanes[id];
  // Either lane may break. A surviving driver must still cross the beam.
  const broken=t.retired&&t.fouls.some(f=>f.reason==='breakage');
  return (t.finish!=null||broken)&&lane.car.phase!=='impact';
 });
}
export function advanceDragMeeting(previous,controls,elapsedS,{pairedFinish=false}={}){
 finite(elapsedS,'race frame elapsed',0,.25);
 if(dragMeetingResult(previous,{pairedFinish}).finalSlipReady)return previous;
 let s=previous;
 const elapsed=previous.remainderS+elapsedS,count=Math.floor((elapsed+1e-12)/previous.h);
 for(let i=0;i<count;i++){
  s=oneMeetingStep(s,controls);
  // The second measured finish is terminal for an opted-in paired race.
  // Do not integrate a further physics tick or wait for the shutdown.
  if(pairedFinish&&pairedTimedPassComplete(s))return {...s,remainderS:0};
  // Otherwise exit at the completed physical stop.
  if(i===count-1||s.tick%Math.max(1,Math.round(1/(previous.h*20)))===0){
   if(dragMeetingResult(s,{pairedFinish}).finalSlipReady)return {...s,remainderS:0};
  }
 }
 return {...s,remainderS:Math.max(0,elapsed-count*previous.h)};
}
// Pure adjudication. Default final slips wait for physically stopped cars;
// optionally close paired local results on both timed crossings.
export function dragMeetingResult(meeting,{pairedFinish=false}={}){
 const timing=meeting.timing,ids=Object.keys(timing.lanes);
 const slips=ids.map(id=>{
  const l=timing.lanes[id],car=meeting.lanes[id];
  const foul=l.fouls.length>0;
  const breakout=timing.laneMode==='bracket'&&l.finish!==null&&l.finish.etS<l.dialInS-EPS;
  return {...timingSlip(timing,id),dq:foul,breakout,breakoutByS:breakout?l.dialInS-l.finish.etS:0,
   kickOut:car.safetyOutcome?.kickOut===true,safetyFlag:car.safetyOutcome?.flag??car.safety.flag,crashed:car.car.phase==='impact'};
 });
 const cancelled=timing.stagingCancelledAtS!=null;
 const decided=cancelled||slips.every(l=>l.finished||l.dq||timing.lanes[l.laneId].retired);
 let winner=null;
 if(decided&&!cancelled&&ids.length===2){
  const valid=slips.filter(l=>l.finished&&!l.dq&&Number.isFinite(l.trapMph));
  const legal=valid.filter(l=>!l.breakout);
  if(legal.length===1)winner=legal[0].laneId;
  else if(legal.length===2){
   const [a,b]=legal,delta=timing.lanes[a.laneId].finish.clockS-timing.lanes[b.laneId].finish.clockS;
   if(Math.abs(delta)>EPS)winner=delta<0?a.laneId:b.laneId;
  }else if(valid.length===1&&slips.some(l=>l.laneId!==valid[0].laneId&&l.dq))winner=valid[0].laneId;
  else if(valid.length===2){
   // Provisional MMC double-breakout rule: closest dial-in wins.
   const [a,b]=valid,d=a.breakoutByS-b.breakoutByS;
   if(Math.abs(d)>EPS)winner=d<0?a.laneId:b.laneId;
  }
 }
 // First DQ is worse when both lanes foul: the later DQ takes the
 // agreed cash wager only. A simultaneous or unverified timestamp is a
 // wager tie. Neither receives official win rewards or a timing record.
 let wagerWinner=winner;
 if(decided&&!cancelled&&ids.length===2&&slips.every(l=>l.dq)){
  const times=ids.map(id=>Math.min(...timing.lanes[id].fouls.map(f=>Number.isFinite(f.timeS)?f.timeS:NaN)));
  if(times.every(Number.isFinite)&&Math.abs(times[0]-times[1])>EPS)wagerWinner=times[0]>times[1]?ids[0]:ids[1];
 }
 const finalSlipReady=decided&&((pairedFinish&&pairedTimedPassComplete(meeting))||ids.every(id=>{
  const lane=meeting.lanes[id],t=timing.lanes[id];
  if(lane.car.phase==='impact')return false;
  return lane.car.phase==='stopped'||(t.stagingInactive||t.fouls.length>0&&(t.departedAtS===null||t.retired||lane.disconnected))&&lane.stationaryS>=lane.spec.launch.shutdownCourse.stopDwellS;
 }));
 // Official loss and recheck disposition are explicit on the final slip.
 // A safety DQ counts as a loss even when BOTH lanes are disqualified.
 const driverOutcomes=Object.fromEntries(slips.map(l=>[l.laneId,finalSlipReady&&!cancelled&&timing.mode==='driver'&&ids.length===2?
  {outcome:l.dq?'loss':winner===l.laneId?'win':winner!==null?'loss':'tie',requiresRecheck:l.kickOut===true,revokeMultiplayer:l.kickOut===true,
   rewardsCandidate:winner===l.laneId&&!l.dq}:null]));
 return {decided,cancelled,cancellationReason:cancelled?'both-inactive':null,missedStagingLaneIds:cancelled?ids.filter(id=>timing.lanes[id].stagingInactive):[],winnerLaneId:decided?winner:null,wagerWinnerLaneId:decided?wagerWinner:null,slips,finalSlipReady,driverOutcomes,
  // Never grant money or EXP on this untrusted simulator. A validated
  // paired official win is merely eligible for the future backend.
  rewardCandidate:!cancelled&&finalSlipReady&&timing.mode==='driver'&&winner!==null,
  rewardsAllowed:false};
}
export function meetingLaneView(meeting,id){
 const l=meeting.timing.lanes[id],tree=dragTreeView(meeting.timingSpec,meeting.timing,id),result=dragMeetingResult(meeting);
 return {tree,stagingPopup:l.departedAtS===null&&!l.retired&&!l.fouls.length,geometry:l.sample.wheelGeometry,preStageM:meeting.timingSpec.preStageM,
  stageM:meeting.timingSpec.stageM,beamHeightM:meeting.timingSpec.stageBeamHeightM,finishOverlay:l.finish!==null,slip:timingSlip(meeting.timing,id),
  winLight:result.decided&&result.winnerLaneId===id};
}
export function finalMeetingSlip(meeting,quoteInputsByLane={}){
 const result=dragMeetingResult(meeting);
 if(!result.finalSlipReady)return null;
 return {...result,vehicleReports:Object.fromEntries(Object.entries(meeting.lanes).map(([id,l])=>[id,({...raceSimulationReport(l.spec,l.car,quoteInputsByLane[id]),disqualified:result.slips.find(s=>s.laneId===id).dq})]))};
}
