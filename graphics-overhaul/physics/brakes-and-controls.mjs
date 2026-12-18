// Vehicle brake/control foundation. These functions describe local wheel
// restraints; the coupled wheel/tyre/chassis solver is still to be built.
// Calibrations are per axle/per wheel and use SI units, never a launch bonus.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
function finite(x,label,min=-Infinity,max=Infinity){
 if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);
 return x;
}
export const DEFAULT_RACE_PEDAL_BUTTONS=Object.freeze({throttle:7,clutchOrAutoFootBrake:6,manualFootBrake:0,handbrake:4});
// A is a distinct race-context binding, not whichever key accepts menus.
// The next versioned input integration must expose a remappable
// manualFootBrake action and use the existing contextual LT and LB actions.
export function resolveRacePedals({transmission,active,race}){
 if(!['automatic','manual'].includes(transmission))throw new TypeError('Invalid transmission');
 const neutral={throttle:0,clutchPedal:transmission==='manual'?0:null,footBrake:0,handbrake:0};
 if(!active)return neutral;
 const trigger=finite(race.clutch,'LT',0,1);
 return {throttle:finite(race.throttle,'RT',0,1),
  clutchPedal:transmission==='manual'?trigger:null,
  footBrake:transmission==='manual'?finite(race.manualFootBrake,'manual foot brake',0,1):trigger,
  handbrake:finite(race.handbrake,'handbrake',0,1)};
}
// The service pedal acts on all four wheels; the parking brake mechanism
// on these starters is rear-only. The handbrake never locks the front
// axle, optionally independent rear brake hardware can be calibrated.
export function brakeCapacities(spec,controls){
 const foot=finite(controls.footBrake,'foot brake',0,1),hand=finite(controls.handbrake,'handbrake',0,1);
 const f=finite(spec.frontServiceNmPerWheel,'front service capacity',0)*foot;
 const r=finite(spec.rearServiceNmPerWheel,'rear service capacity',0)*foot;
 const h=finite(spec.rearParkingNmPerWheel,'rear parking capacity',0)*hand;
 // For a common friction assembly, do not sum two actuators and invent
 // extra capacity. A genuinely separate mechanism can be specified.
 const rear=spec.independentParkingHardware?r+h:Math.max(r,h);
 return {frontLeft:f,frontRight:f,rearLeft:rear,rearRight:rear};
}
// Apply brake reaction after free wheel integration, limiting the impulse to
// stop the wheel without reversing it. Road friction / wheel lock lives in
// the tyre/chassis solver, not a fake zero-vehicle-speed clamp here.
export function brakeWheel({freeOmega,inertiaKgM2,capacityNm,dt}){
 finite(freeOmega,'wheel angular speed');finite(inertiaKgM2,'wheel inertia',1e-8);
 finite(capacityNm,'wheel brake torque',0);finite(dt,'physics step',1e-8,.25);
 const wanted=inertiaKgM2*freeOmega;
 const impulse=clamp(wanted,-capacityNm*dt,capacityNm*dt);
 const omega=freeOmega-impulse/inertiaKgM2;
 return {omega,brakeTorqueNm:-impulse/dt,heatJ:Math.max(0,.5*inertiaKgM2*(freeOmega**2-omega**2)),
  held:capacityNm>0&&Math.abs(omega)<1e-9};
}
export function brakeThermalStep(spec,previous,{heatJ,ambientC,damageEnabled=true},dt){
 finite(dt,'brake thermal step',0,.25);finite(heatJ,'brake heat',0);
 const cap=finite(spec.thermalCapacityJPerC,'brake heat capacity',1);
 const cooling=finite(spec.coolingWPerC,'brake cooling',0);
 const temperatureC=finite(ambientC,'ambient',-100,100)+(finite(previous.temperatureC,'brake temperature',-100,1500)-ambientC)*Math.exp(-cooling*dt/cap)+heatJ/cap;
 const fadeStart=finite(spec.fadeStartC,'fade start',-100,1500),fadeEnd=finite(spec.fadeEndC,'fade end',fadeStart,1500);
 if(fadeEnd===fadeStart)throw new RangeError('Invalid brake fade calibration');
 const fade=clamp((temperatureC-fadeStart)/(fadeEnd-fadeStart),0,1);
 const frictionMultiplier=1-fade*(1-finite(spec.minimumFadeFactor,'minimum friction factor',0,1));
 const priorWear=finite(previous.wear,'brake wear',0,1);
 const wear=damageEnabled===false?priorWear:clamp(priorWear+heatJ*finite(spec.wearPerJ,'brake wear calibration',0)*(1+fade),0,1);
 return {temperatureC,frictionMultiplier,wear};
}

// Optional fitted four-wheel brake system: temperature and wear from
// actual rotor energy; fitted ABS modulates SERVICE pressure independently
// of the handbrake. No universal ABS setting for stock and race cars.
const wheelIds=['frontLeft','frontRight','rearLeft','rearRight'];
export function defineBrakeSystem(raw){
 const hardware={...raw.hardware};
 brakeCapacities(hardware,{footBrake:1,handbrake:1});
 const wheels={};
 for(const k of wheelIds){
  const s={...raw.wheels?.[k]};
  brakeThermalStep(s,{temperatureC:20,wear:0},{heatJ:0,ambientC:20},0);
  if(!Number.isFinite(s.wearEndCapacityFactor)||s.wearEndCapacityFactor<0||s.wearEndCapacityFactor>1)throw new RangeError('Invalid worn brake capacity');
  wheels[k]=Object.freeze(s);
 }
 let abs=null;
 if(raw.abs){
  const a=raw.abs;
  abs=Object.freeze({releaseSlip:finite(a.releaseSlip,'ABS release slip',0,1),restoreSlip:finite(a.restoreSlip,'ABS restore slip',0,1),
   releaseRatePerS:finite(a.releaseRatePerS,'ABS release rate',.001),restoreRatePerS:finite(a.restoreRatePerS,'ABS restore rate',.001),
   minimumSpeedMps:finite(a.minimumSpeedMps,'ABS minimum speed',.001)});
  if(abs.restoreSlip>=abs.releaseSlip)throw new RangeError('ABS hysteresis invalid');
 }
 return Object.freeze({hardware:Object.freeze(hardware),wheels:Object.freeze(wheels),abs});
}
export function initialBrakeSystem(spec,states){
 return Object.fromEntries(wheelIds.map(k=>{
  const s=states?.[k],temperatureC=finite(s?.temperatureC,'initial brake temperature',-100,1500),wear=finite(s?.wear,'initial brake wear',0,1);
  const computed=brakeThermalStep(spec.wheels[k],{temperatureC,wear},{heatJ:0,ambientC:temperatureC},0);
  return [k,{...computed,servicePressure:1}];
 }));
}
export function brakeSystemCommands(spec,state,controls,contactInfo,dt){
 finite(dt,'brake controller step',1e-8,.05);
 const foot=finite(controls.footBrake,'foot brake',0,1),hand=finite(controls.handbrake,'handbrake',0,1);
 const service=brakeCapacities(spec.hardware,{footBrake:foot,handbrake:0}),parking=brakeCapacities(spec.hardware,{footBrake:0,handbrake:hand});
 const capacities={},pressures={};
 for(const k of wheelIds){
  const r=contactInfo[k],v=finite(r.vehicleSpeedMps,'local forward speed'),slip=finite(r.slipRatio,'tyre slip');
  const old=state[k],s=spec.wheels[k];
  let pressure=finite(old.servicePressure,'ABS pressure',0,1);
  if(spec.abs&&foot>0&&Math.abs(v)>=spec.abs.minimumSpeedMps){
   const lockingSlip=Math.max(0,-slip*Math.sign(v));
   if(lockingSlip>spec.abs.releaseSlip)pressure=Math.max(0,pressure-spec.abs.releaseRatePerS*dt);
   else if(lockingSlip<spec.abs.restoreSlip)pressure=Math.min(1,pressure+spec.abs.restoreRatePerS*dt);
  }else pressure=1;
  pressures[k]=pressure;
  const serviceNm=service[k]*pressure,parkingNm=parking[k];
  const force=spec.hardware.independentParkingHardware?serviceNm+parkingNm:Math.max(serviceNm,parkingNm);
  // Linear interpolation between calibrated new/end-of-wear capacities;
  // thermal fade affects the shared physical assembly. The independent
  // parking option presently shares its thermal-equivalent state.
  const wearFactor=1-(1-s.wearEndCapacityFactor)*old.wear;
  capacities[k]=force*wearFactor*old.frictionMultiplier;
 }
 return {capacities,pressures};
}
export function advanceBrakeSystem(spec,previous,{heatJ,pressures,ambientC,damageEnabled},dt){
 return Object.fromEntries(wheelIds.map(k=>[k,{
  ...brakeThermalStep(spec.wheels[k],previous[k],{heatJ:heatJ[k],ambientC,damageEnabled},dt),servicePressure:pressures[k]}]));
}
