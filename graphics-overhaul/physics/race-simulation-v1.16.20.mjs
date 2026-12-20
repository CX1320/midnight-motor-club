import {initialiseSystems,advanceSystems,roadTyre} from './systems-v1.16.20.mjs';
import {supply} from './support-systems-v1.16.20.mjs';
// Development-only unified race tick. One immutable fitted build and one
// shared clock for powertrain, chassis, tyre/thermal, brakes, chute, QTE and
// component-condition ledger. No rendering, cash, EXP or account writes.
import {WHEELS,warmGaugePressurePa,stepTyreCondition,safetyConditionPercent} from './tyre.mjs';
import {engineDragNm,omegaToRpm,DAMAGE_PARTS} from './engine-v1.16.20.mjs';
import {initialEngineEnvironment,engineEnvironmentInputs,advanceEngineEnvironment} from './engine-environment.mjs';
import {selectedRatio} from './drivetrain.mjs';
import {initialPowertrain,beginPowertrainStep,finishPowertrainStep,measuredCarrier} from './powertrain-v1.16.20.mjs';
import {wheelieBarContact} from './suspension.mjs';
import {initialCoupledLaunch,stepCoupledLaunch} from './coupled-launch.mjs';
import {differentialThermalStep} from './differential.mjs';
import {raceVehiclePose} from './suspension.mjs';
import {initialRaceStability,advanceRaceStability} from './race-stability-v1.16.7.mjs';
import {applyComponentCondition,applyImpactDamage,serviceDamageDiagnosis,rebuildQuote} from './component-damage.mjs';
import {trackAt,GRAVITY_MPS2 as g} from './vehicle-config.mjs';
import {wheelContactKinematics} from './chassis-planar.mjs';
import {warningLane} from './race-boundaries.mjs';
import {coastSteering} from './coast-recovery.mjs';
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const per=f=>Object.fromEntries(WHEELS.map(k=>[k,f(k)]));
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function curve(points,x,name){
 if(!Array.isArray(points)||points.length<2)throw new RangeError('Missing '+name+' calibration');
 for(let i=0;i<points.length;i++){finite(points[i][0],name+' axis');finite(points[i][1],name+' factor',0,1);if(i&&points[i][0]<=points[i-1][0])throw new RangeError('Invalid '+name+' calibration');}
 if(x<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++)if(x<=points[i][0]){const [a,b]=points[i-1],[c,d]=points[i];return b+(d-b)*(x-a)/(c-a);}
 return points.at(-1)[1];
}
function diffFriction(raw,state,type){
 return type==='clutch-lsd'?curve(raw.frictionByCondition,1-state.wear,'diff condition')*curve(raw.frictionByTemperature,state.temperatureC,'diff temperature'):1;
}
function boundPart(manifest,slot,families){
 const p=manifest.eligible[slot];
 if(!p||!families.includes(p.componentType))throw new RangeError('Missing replaceable fitted '+families.join('/')+' slot: '+slot);
 return p;
}
export function defineRaceSimulation(assembled,{boundaries,laneId,weather,impactSurfaces,qteWarning,qteTiming,nextCueDelayS,seed}){
 const {build,launch,powertrain,damageManifest:manifest,damageBindings:b,tyreDefinitions,differentialThermal}=assembled;
 if(!launch.shutdownCourse||!launch.brakeSystem||!launch.aero)throw new RangeError('Missing fitted race or course calibration');
 const lane=launch.shutdownCourse.track.lanes.find(l=>l.id===laneId);
 if(!lane||!boundaries)throw new RangeError('Missing race lane / boundaries');
 const warning=warningLane(boundaries);
 if(Math.abs(warning.leftM-lane.leftM)>1e-6||Math.abs(warning.rightM-lane.rightM)>1e-6)throw new RangeError('Lane boundary mismatch');
 if(boundaries.endArrestorM===null||Math.abs(boundaries.endArrestorM-launch.shutdownCourse.track.endM)>1e-6)throw new RangeError('Missing/mismatched terminal arrestor');
 for(const side of ['left','right','end'])if(side==='end'||boundaries[side].kind==='wall'){
  const material=impactSurfaces?.[side];
  finite(material?.restitution,'impact restitution',0,1);finite(material?.friction,'impact friction',0);finite(material?.vehicleEnergyFraction,'vehicle collision energy',0,1);
 }
 finite(weather?.temperatureC,'air temperature',-20,50);finite(weather?.stationPressurePa,'station pressure',1);
 finite(seed,'cue seed',0,4294967295);if(!Number.isInteger(seed))throw new RangeError('Invalid seed');
 finite(nextCueDelayS,'cue interval',0);
 const engineFamilies={bearings:['bearings'],valvetrain:['valvetrain','valve-springs','cams'],rods:['rods'],pistons:['pistons'],headGasket:['head-gasket']};
 for(const p of DAMAGE_PARTS)boundPart(manifest,b.engine[p],[...engineFamilies[p],'complete-engine']);
 boundPart(manifest,b.coupler,powertrain.transmission.type==='manual'?['clutch']:['torque-converter']);
 boundPart(manifest,b.gearbox,['gearbox']);
 for(const k of WHEELS){
  boundPart(manifest,b.tyres[k],['tyres']);boundPart(manifest,b.brakes[k],k.startsWith('front')?['front-brakes','brake-assembly']:['rear-brakes','brake-assembly']);
  const def=tyreDefinitions[k];if(!def?.tyreSpec)throw new RangeError('Missing fitted tyre data '+k);
  finite(def.coldGaugePa,'cold tyre pressure',0);finite(def.coldTempC,'cold tyre temperature',-100,100);
  finite(def.referenceUnloadedRadiusM,'tyre reference radius',.001);finite(def.headingOffsetRad,'wheel alignment');
  // Require an explicit tyre/track pairing for every segment, including trap.
  for(const seg of launch.shutdownCourse.track.segments)if(!def.tyreSpec.surfaces?.[seg.surfaceId])throw new RangeError('Missing fitted tyre surface '+seg.surfaceId);
 }
 for(const a of Object.keys(launch.axles)){
  boundPart(manifest,b.diff[a],['differential']);
  const d=differentialThermal?.[a];
  differentialThermalStep(d??{},{temperatureC:20,wear:0},{slipEnergyJ:0,gearHeatJ:0,ambientC:20},0);
  diffFriction(d,{temperatureC:20,wear:0},launch.axles[a].type);
 }
 for(const c of launch.parachutes?.chutes??[])boundPart(manifest,b.chutes[c.id],['parachutes']);
 // Fixed integration clock independent of rendering. Gear and suspension
 // stiffness determine rate; bound impractical calibration explicitly.
 const ticksPerSecond=Math.ceil(1/powertrain.maxStepS);
 if(ticksPerSecond>50000)throw new RangeError('Powertrain calibration requires >50000 steps/s');
 const h=1/ticksPerSecond;
 return Object.freeze({...assembled,boundaries,laneId,lane,weather,impactSurfaces,qteWarning,qteTiming,nextCueDelayS,seed,h,qteEvery:Math.max(1,Math.round(ticksPerSecond/120))});
}
export function initialRaceSimulation(spec,{mode,componentConditions,engineConditions,service,temperature,pose={},engineRpm,engineRunning=true,gear=1,inputOmega}){
 if(!['guest','driver'].includes(mode))throw new RangeError('Invalid pass mode');
 const b=spec.damageBindings,conditions=componentConditions;
 const condition=slot=>finite(conditions?.[slot],'saved part '+slot,0,1);
 const environment=initialEngineEnvironment({service,vehicleId:spec.plate,coolantC:temperature.coolantC,oilC:temperature.oilC});
 const tyreStates=per(k=>({condition:condition(b.tyres[k]),treadTempC:finite(temperature.tyresC?.[k],'tread temperature',-100,400),carcassTempC:temperature.tyresC[k]}));
 const brakeStates=per(k=>({temperatureC:finite(temperature.brakesC?.[k],'brake temperature',-100,1000),wear:1-condition(b.brakes[k])}));
 const launch=initialCoupledLaunch(spec.launch,{...pose,lateralM:pose.lateralM??spec.lane.centerM,brakeStates,chuteConditions:Object.fromEntries((spec.launch.parachutes?.chutes??[]).map(c=>[c.id,condition(b.chutes[c.id])]))});
 for(const a of Object.keys(spec.launch.axles)){
  const d={temperatureC:finite(temperature.diffC?.[a],'diff temperature',-100,300),wear:1-condition(b.diff[a])};
  launch.diff[a]={...d,frictionMultiplier:diffFriction(spec.differentialThermal[a],d,spec.launch.axles[a].type)};
 }
 const powertrain=initialPowertrain(spec.powertrain,{engineRpm,engineRunning,engineDamage:Object.fromEntries(DAMAGE_PARTS.map(k=>[k,1-(engineConditions?.[k]??condition(b.engine[k]))])),
  gear,inputOmega:inputOmega??(gear===0?0:measuredCarrier(spec.powertrain,launch)*selectedRatio(spec.powertrain.transmission,gear)*spec.powertrain.transmission.finalDrive),
  couplerCondition:condition(b.coupler),couplerTemperatureC:temperature.couplerC,gearboxCondition:condition(b.gearbox),gearboxTemperatureC:temperature.gearboxC});
 const systems=initialiseSystems(service.systems,spec.hardware,service.systems?.now);
 if(systems){
  environment.coolantC=systems.water;environment.oilC=systems.oil;
  powertrain.coupler.temperatureC=systems.trans;
 }
 return {mode,systems,engineConditions,cycles:0,pressureCycles:0,heatSeconds:0,clockS:0,tick:0,remainderS:0,phase:'running',launch,powertrain,environment,tyreStates,finish:null,coastSteerRad:0,
  stability:initialRaceStability({damageManifest:spec.damageManifest,componentConditions:conditions}),events:[],lastTelemetry:null};
}
function measuredConditions(spec,s){
 const result={},b=spec.damageBindings;
 const add=(cause,slot,condition)=>{const row=result[cause]??(result[cause]={});row[slot]=Math.min(row[slot]??1,clamp(condition,0,1));};
 for(const p of DAMAGE_PARTS)add('engine-stress',b.engine[p],1-s.powertrain.engine.damage[p]);
 add('clutch-or-converter-wear',b.coupler,1-s.powertrain.coupler.wear);
 add('gearbox-wear',b.gearbox,1-s.powertrain.gearbox.wear);
 for(const k of WHEELS){add('tyre-wear',b.tyres[k],s.tyreStates[k].condition);add('brake-wear',b.brakes[k],1-s.launch.brakes[k].wear);}
 for(const a of Object.keys(spec.launch.axles))add('differential-wear',b.diff[a],1-s.launch.diff[a].wear);
 for(const [id,c] of Object.entries(s.launch.parachutes?.canopies??{}))add('parachute-failure',b.chutes[id],c.condition);
 return result;
}
function measuredLedger(spec,s){
 let damage=s.stability.componentDamage;
 for(const [cause,conditions] of Object.entries(measuredConditions(spec,s))){
  damage=applyComponentCondition(spec.damageManifest,damage,{id:'race:'+cause,conditions,cause,mode:s.mode});
 }
 return damage;
}
function sensorPosition(spec,pose){
 return pose.distanceM+spec.launch.shutdownCourse.finishSensorXFromCgM*Math.cos(pose.yawRad);
}
// Finite longitudinal grip on intact driven tyres. Manual clutch take-up
// progressively loads the drag compound to avoid bogging on release.
const launchProfiles=new WeakMap();
const raceProfiles=new WeakMap();
export function launchGrip(tyre,speed,racing=false,manual=false){
 const slick=tyre.treadPattern==='slick',drag=slick||tyre.treadPattern==='drag-radial';
 const strip=racing&&drag;
 const loading=strip&&manual?Math.round(16*Math.max(0,Math.min(1,(speed-7)/6))):16;
 const bite=loading/16;
 const fade=strip?134:drag?44:20;
 if(speed<0||speed>=fade)return tyre;
 // Soft slicks take up sidewall deflection before reaching full bite.
 const blend=Math.min(1,(fade-speed)/(strip?46:drag?26:12),slick ? .45+speed/14 : 1);
 const index=Math.round(48*blend*blend*(3-2*blend));
 if(!index)return tyre;
 const profiles=strip?raceProfiles:launchProfiles;
 let cache=profiles.get(tyre);
 if(!cache)profiles.set(tyre,cache=[]);
 const key=index+49*loading;
 if(cache[key])return cache[key];
 // Size and construction set a finite traction envelope independent of power.
 const width=tyre.verticalProfiles.intact.patchWidthByPressure.at(-1)[1]/.85;
 const size=Math.min(1,Math.max(0,(width-.20)/.156));
 const surfaces={...tyre.surfaces};
 for(const id of ['prepped','dry']){
  const surface=surfaces[id];
  if(!surface)continue;
  const intact=surface.intact,prep=id==='prepped';
  const driveMu=intact.driveMu.map(([slip,mu])=>{
   const recovery=Math.max(0,Math.min(1,(slip-.13)/.87));
   let gain=.12+(prep ? .16 : .48)*recovery;
   if(drag)gain+=prep ? (slick ? .09+.125*size : .14+.295*size)+.12*recovery : .09+.18*size+.13*recovery;
   if(strip&&prep)gain+=bite*size*(slick ? .76 : .40);
   return [slip,mu*(1+gain*index/48)];
  });
  surfaces[id]={...surface,intact:{...intact,driveMu}};
 }
 if(strip&&!slick){
  const dry=surfaces.dry;
  const driveMu=surfaces.prepped.intact.driveMu.map(([slip,mu])=>{
   const points=dry.intact.driveMu,j=points.findIndex(([x])=>x>=slip);
   const [x,y]=points[j>0?j-1:0],[end,value]=points.at(j);
   const base=j<=0?value:y+(value-y)*(slip-x)/(end-x);
   return [slip,base+(mu*(1+.13*bite)-base)*index/48];
  });
  surfaces.dry={...dry,intact:{...dry.intact,driveMu}};
 }
 return cache[key]={...tyre,surfaces};
}
import {updateStress} from './component-stress-v1.16.20.mjs';
function oneStep(spec,s,control){
 const dt=spec.h,old=s.launch.planar,ambientC=spec.weather.temperatureC,damageEnabled=s.mode==='driver';
 const fx=s.systems?.effects?.air!=null?s.systems.effects:null;
 const env=engineEnvironmentInputs(spec.environment,s.environment,{rpm:omegaToRpm(s.powertrain.engine.omega),ambientC,damageEnabled});
 const course=spec.launch.shutdownCourse,section=trackAt(course.track,Math.max(0,Math.min(course.track.endM,old.distanceM)),spec.laneId);
 // Street radials favour dry racing asphalt. Keep shutdown, sand and
 // the initial manual clutch take-up on their normal contact curves.
 const raceSurface=section.zone==='race';
 const {boostRamp,nitrousRamp,pro={}}=spec.engine;
 const elapsed=s.launchElapsed??0,shotTime=s.shotTime??0;
 const staged=control.transbrake&&spec.powertrain.transmission.transbrakeFitted;
 const manualStage=control.twoStep&&control.atStage&&spec.powertrain.transmission.type==='manual'&&s.powertrain.gear===1&&control.clutchPedal>=.8;
 const launchPsi=spec.engine.adders?.turbo?pro.launchBoost||0:0;
 let delivery=control;
 if(boostRamp||nitrousRamp||launchPsi&&(staged||manualStage)){
  const speed=control.beforeGreen?0:Math.max(0,old.forwardSpeedMps);
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  const base=Math.min(1,launchPsi/(spec.engine.adders?.turbo?.psi||1));
  const rate=pro.boostMode===2?smooth(elapsed/2):pro.boostMode===3?(s.powertrain.gear===1?.6:1):smooth(speed/boostRamp);
  const floor=launchPsi?base:.04,start=(pro.nitrousStart||0)/100;
  const spray=pro.nitrousTime?smooth((shotTime+dt)/pro.nitrousTime):smooth((speed/nitrousRamp-.28)/.72);
  delivery={...control,boostFraction:launchPsi&&(staged||manualStage)?base:boostRamp?floor+(1-floor)*rate:1,
   nitrousFraction:nitrousRamp?start+(1-start)*spray:1};
 }
 supply(env,s.engineConditions,control.throttle??0);
 env.oilDeficit=1-s.environment.service.oilLevel*s.environment.service.oilQuality;
 env.ringWear=1-(s.engineConditions?.rings??1);
 env.valveWear=1-(s.engineConditions?.valves??1);
 if(fx){
  env.shiftDelay=fx.shiftDelay;
  env.airChargeFactor*=fx.air;
  env.oilFilm=Math.min(env.oilFilm,fx.oil);
  env.combustionEfficiency*=fx.combustion;
  env.knock=Math.max(env.knock,fx.knock);
  delivery={...delivery,throttle:fx.limp?Math.min(.32,control.throttle):control.throttle,
   boostFraction:(delivery.boostFraction??1)*fx.boost,nitrousFraction:(delivery.nitrousFraction??1)*fx.nitrous,
   transbrake:!!delivery.transbrake&&!fx.transbrake};
 }
 const p=beginPowertrainStep(spec.powertrain,s.powertrain,s.launch,delivery,env,dt);
 if(fx){
  p.carrierTorqueNm*=fx.drive;
  p.driveCarrierTorqueNm*=fx.drive;
 }
 const coast=coastSteering(old,spec.lane,control,s.coastSteerRad??0,dt);
 const contacts=per(k=>{
  const def=spec.tyreDefinitions[k],tyreState=s.tyreStates[k];
  const tyreSpec=spec.launch.wheels[k].driven&&!control.beforeGreen&&control.throttle>.30&&!control.footBrake&&!control.handbrake?
   launchGrip(def.tyreSpec,old.forwardSpeedMps,raceSurface&&(section.surfaceId==='prepped'||def.tyreSpec.treadPattern==='drag-radial'),spec.powertrain.transmission.type==='manual'):def.tyreSpec;
  return {tyreSpec:fx?roadTyre(tyreSpec,fx.grip):tyreSpec,tyreState,gaugePressurePa:tyreState.condition===0?0:warmGaugePressurePa({coldGaugePa:1000*(s.systems?.settings?.[k.startsWith('front')?'front':'rear']??def.coldGaugePa/1000),coldTempC:def.coldTempC,carcassTempC:tyreState.carcassTempC,ambientPressurePa:spec.weather.stationPressurePa}),
   referenceUnloadedRadiusM:def.referenceUnloadedRadiusM,headingOffsetRad:def.headingOffsetRad+(k.startsWith('front')?coast.steerRad:0)};
 });
 // Local road tangent frame: sample grade from current course segment.
 // Transitions/bumps require an actual height field and are not fabricated.
 const grade=section.gradeRad,mass=spec.launch.chassis.massKg;
 const v=s.launch.vertical;
 const bar=spec.bar&&!(fx?.bar>.8)&&wheelieBarContact(spec.bar,{cgHeightM:spec.launch.cgHeightM+v.heaveM,
  pitchRad:v.pitchRad,cgVerticalVelocityMps:v.heaveVelocityMps,pitchRateRadS:v.pitchRateRadS,roadHeightM:0,roadVelocityMps:0});
 const ground=stepCoupledLaunch(spec.launch,s.launch,{mode:s.mode,weather:spec.weather,ambientC,laneId:spec.laneId,
  externalForceXN:-mass*g*Math.sin(grade)-(fx?old.forwardSpeedMps*(fx.wind*.85+Math.abs(old.forwardSpeedMps)*fx.aero):0),
  externalForceYN:fx?fx.cross*Math.abs(old.forwardSpeedMps)*.22:0,
  externalYawMomentNm:fx?fx.yaw*old.forwardSpeedMps*Math.sin(s.clockS*15)*3:0,verticalForceN:mass*g*(1-Math.cos(grade))+(bar?.normalLoadN??0),pitchMomentNm:bar?.pitchMomentNm??0,rollMomentNm:0,
  road:per(()=>({heightM:0,velocityMps:0})),contacts,axles:carrierInputs(spec.powertrain,p,control),
  brakeControls:{footBrake:fx?Math.min(1,p.commands.footBrake*fx.brake+.22*fx.drag):p.commands.footBrake,handbrake:finite(control.handbrake*(fx?.hand??1),'handbrake',0,1)},chuteControls:{active:!fx||fx.chute<.82,manualDeploy:control.manualDeploy===true,autoArmed:control.autoArmed===true}},dt);
 const launch=ground.state,powertrain=finishPowertrainStep(spec.powertrain,p,launch,dt),tyreStates=per(k=>{
  const def=spec.tyreDefinitions[k],r=ground.totals[k];
  const kin=wheelContactKinematics(spec.launch.chassis,launch.planar,k,contacts[k].headingOffsetRad);
  return stepTyreCondition(def.tyreSpec,s.tyreStates[k],{ambientC,frictionEnergyJ:r.frictionEnergyJ,rollingLossJ:r.rollingLossJ+r.carcassDampingEnergyJ,
   distanceM:Math.abs(kin.vehicleSpeedMps)*dt,gaugePressurePa:contacts[k].gaugePressurePa,normalLoadN:launch.loadN[k],damageEnabled},dt);
 });
 // Use the driven contact patches, not free-rolling wheels or a HUD
 // warning. Re-evaluate kickdown as soon as the tyres regain grip.
 if(spec.powertrain.transmission.type==='automatic'){
  powertrain.driveSpin=WHEELS.some(k=>spec.launch.wheels[k].driven&&ground.planar.contacts[k].wheelspin&&ground.planar.contacts[k].slipSpeedMps>.35);
 }
 for(const a of Object.keys(spec.launch.axles)){
  const d=spec.differentialThermal[a],updated=differentialThermalStep(d,launch.diff[a],{slipEnergyJ:ground.diffSlipEnergyJ[a],gearHeatJ:(powertrain.finalDriveLossJ-s.powertrain.finalDriveLossJ)*(spec.powertrain.centreShare==null?1:a==='front'?spec.powertrain.centreShare:1-spec.powertrain.centreShare),ambientC,damageEnabled},dt);
  launch.diff[a]={...updated,frictionMultiplier:diffFriction(d,updated,spec.launch.axles[a].type)};
 }
 const rpm=omegaToRpm(powertrain.engine.omega);
 const environment=advanceEngineEnvironment(spec.environment,s.environment,{ambientC,groundSpeedMps:launch.planar.forwardSpeedMps,
  netPowerW:powertrain.engine.netTorqueNm*powertrain.engine.omega,dragPowerW:engineDragNm(spec.engine,rpm)*powertrain.engine.omega+p.compressorHeatW},dt);
 if(fx){
  environment.coolantC+=dt*fx.heat;environment.oilC+=dt*fx.oilHeat;
  powertrain.gearbox.temperatureC+=dt*fx.transmissionHeat;
  powertrain.coupler.temperatureC+=dt*fx.transmissionHeat;
 }
 const tick=s.tick+1,nowS=tick*dt;
 const stability=advanceRaceStability(spec.boundaries,spec.launch.chassis,old,launch.planar,s.stability,{mode:s.mode,active:true,nowS,nextCueDelayS:spec.nextCueDelayS,
  heldDirections:control.heldDirections??{},coastRecovering:coast.active,qteTiming:spec.qteTiming,qteWarning:spec.qteWarning,seed:spec.seed,impactSurfaces:spec.impactSurfaces,evaluateCue:(tick%spec.qteEvery===0)},dt);
 launch.planar=stability.vehicle;
 const next={...s,bar,tick,clockS:nowS,launch,powertrain,environment,tyreStates,coastSteerRad:coast.steerRad,stability:stability.state};
 updateStress(spec,next,s,p,dt);
 if(s.systems){
  next.systems=advanceSystems(s.systems,spec,next,control,p);
  if(next.systems.failure&&!next.stressState?.failed)next.stressState={...next.stressState,failed:'fault_'+next.systems.failure};
 }
 if(damageEnabled&&s.engineConditions){
  const revolutions=rpm*dt/60,load=powertrain.engine.bmepPa/spec.engine.designBmepPa;
  next.cycles+=revolutions;
  next.pressureCycles+=revolutions*Math.max(0,load)**3;
  next.heatSeconds+=Math.max(0,(environment.coolantC-90)/30)*dt;
 }
 const noteworthy=[...stability.events,...ground.chuteEvents,...WHEELS.filter(k=>tyreStates[k].newlyFailed).map(k=>({kind:'tyre-failed',wheel:k}))];
 const crash=stability.events.find(e=>e.kind!=='centerline');
 // No unphysical teleport to a standstill. At first impact return the
 // swept contact state and impulse. Residual / subsequent impact and
 // off-track terrain integration are deliberately a separate milestone.
 if(crash){
  next.phase='impact';next.clockS=s.clockS+crash.fraction*dt;next.impact=stability.impact;
  let ledger=measuredLedger(spec,next);
  if(stability.impact&&!stability.impact.needsOffTrackSurfaceResponse)ledger=applyImpactDamage(spec.damageManifest,ledger,{id:'crash:first',zone:stability.impact.region,
   absorbedEnergyJ:stability.impact.vehicleAbsorbedEnergyJ,mode:s.mode,cause:crash.kind});
  next.stability={...next.stability,componentDamage:ledger};
 }
 if(noteworthy.length)next.events=[...s.events,...noteworthy.map(e=>({...e,clockS:next.clockS}))];
 const a=sensorPosition(spec,old),b=sensorPosition(spec,launch.planar),line=course.track.timedLengthM;
 if(!s.finish&&a<line&&b>=line){
  const f=clamp((line-a)/(b-a),0,1),speed=old.forwardSpeedMps+(launch.planar.forwardSpeedMps-old.forwardSpeedMps)*f;
  // Telemetry clock from simulation start, not an official staging/ET result.
  next.finish={simulationTimeS:s.clockS+(next.clockS-s.clockS)*f,forwardSpeedMps:speed,mph:speed*2.2369362920544};
 }
 if(next.phase!=='impact'&&launch.shutdown.stopped){next.phase='stopped';next.stability={...next.stability,componentDamage:measuredLedger(spec,next)};}
 const animation=raceVehiclePose(ground.vertical,{...launch.planar,wheelRotationRad:Object.fromEntries(WHEELS.map(k=>[k,launch.wheel[k].rimRotationRad]))});
 next.lastTelemetry={rpm,gear:powertrain.gear,speedMps:Math.hypot(launch.planar.forwardSpeedMps,launch.planar.lateralVelocityMps),animation,
  boostPsi:powertrain.boostPsi,nitrousRemaining:powertrain.nitrousRemaining,nitrousActive:powertrain.nitrousActive,sprayedLb:powertrain.sprayedLb,
  wheelspin:ground.planar.wheelspin,tyres:per(k=>({condition:tyreStates[k].condition,failed:tyreStates[k].failed,exposed:tyreStates[k].exposed,pressurePa:contacts[k].gaugePressurePa,loadN:launch.loadN[k],slipRatio:ground.planar.contacts[k].slipRatio,slipSpeedMps:ground.planar.contacts[k].slipSpeedMps,pastPeak:ground.planar.contacts[k].pastPeak,wheelspin:ground.planar.contacts[k].wheelspin})),
  tyreConditionPercent:safetyConditionPercent(tyreStates),carrierTorqueNm:p.driveCarrierTorqueNm,engineTorqueNm:powertrain.engine.netTorqueNm,
  qte:next.stability.cue,limiterActive:powertrain.engine.limiterActive,chute:launch.parachutes,finish:next.finish,phase:next.phase};
 next.launchElapsed=control.beforeGreen||staged?0:elapsed+dt;
 next.shotTime=powertrain.nitrousActive&&!control.beforeGreen?shotTime+dt:0;
 return next;
}
// Meeting scheduler uses an equal fixed step for both cars. It may choose
// a smaller spec.h before initialization to meet the stiffest fitted build.
export function advanceRaceSimulationStep(spec,previous,controls){
 if(previous.phase!=='running')return previous;
 if(previous.remainderS!==0)throw new RangeError('Fixed meeting step requires an unbuffered race state');
 return oneStep(spec,previous,controls);
}
// Preserve fractional elapsed time across render frames. No catch-up
// dropped silently, never accept a huge background-tab time jump.
export function advanceRaceSimulation(spec,previous,controls,elapsedS){
 finite(elapsedS,'race frame time',0,.25);
 if(previous.phase!=='running')return previous;
 let s=previous;
 const remaining=previous.remainderS+elapsedS,count=Math.floor((remaining+1e-12)/spec.h);
 for(let i=0;i<count&&s.phase==='running';i++)s=oneStep(spec,s,controls);
 return {...s,remainderS:s.phase==='running'?Math.max(0,remaining-count*spec.h):0};
}
// Pure report, not a trusted result or authorized inventory/cash mutation.
export function raceSimulationReport(spec,state,quoteInputs){
 const damage=measuredLedger(spec,state);
 return {vehicleId:spec.plate,modelId:spec.build.vehicleId,mode:state.mode,phase:state.phase,finish:state.finish,impact:state.impact??null,
  rewardsAllowed:false, // official staging, timing and eligibility are not yet connected
  disqualified:state.stability.boundary.disqualified,crashed:state.stability.boundary.crashed,
  streetCredEvents:state.stability.streetCredEvents,tyreConditionPercent:safetyConditionPercent(state.tyreStates),damage,
  diagnosis:serviceDamageDiagnosis(spec.damageManifest,damage),rebuild:quoteInputs?rebuildQuote(spec.damageManifest,damage,quoteInputs):null};
}

export function carrierInputs({axle,centreShare},p,control){
 const output=share=>({carrierTorqueNm:p.carrierTorqueNm*share,powerFlow:p.powerFlow,lockRequest:control.diffLock===true});
 return centreShare==null?{[axle]:output(1)}:{front:output(centreShare),rear:output(1-centreShare)};
}
