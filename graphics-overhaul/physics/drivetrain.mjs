// Clutch / converter / gearbox physics, independent of the display and
// input device. Angular speed rad/s, torque N m, energy J, temperature C.
const TAU=2*Math.PI;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function finite(v,label,lo=-Infinity,hi=Infinity){
 if(!Number.isFinite(v)||v<lo||v>hi)throw new RangeError('Invalid '+label);
 return v;
}
const kinetic=(inertia,omega)=>0.5*inertia*omega**2;
const omegaToRpm=omega=>omega*60/TAU;
export function effectiveFrictionRadius(innerM,outerM){
 finite(innerM,'inner friction radius',0);
 finite(outerM,'outer friction radius',innerM);
 if(outerM<=innerM)throw new RangeError('Friction ring must have positive width');
 // Uniform-pressure annular friction interface.
 return 2/3*(outerM**3-innerM**3)/(outerM**2-innerM**2);
}
export function frictionTorqueCapacity({surfaces,mu,clampForceN,innerM,outerM}){
 if(!Number.isInteger(surfaces)||surfaces<1)throw new RangeError('Invalid friction surface count');
 return surfaces*finite(mu,'friction coefficient',0)*finite(clampForceN,'clamp force',0)*effectiveFrictionRadius(innerM,outerM);
}
export function clutchEngagement(pedal,biteStart,biteEnd){
 const release=1-finite(pedal,'clutch pedal',0,1);
 finite(biteStart,'bite start',0,1);finite(biteEnd,'bite end',biteStart,1);
 if(biteEnd===biteStart)throw new RangeError('Clutch bite range cannot be zero');
 return clamp((release-biteStart)/(biteEnd-biteStart),0,1);
}
// Call after applying external torques to the two free inertias. The impulse
// removes relative motion up to friction capacity * dt. Equal and opposite
// impulses conserve angular momentum and cannot overshoot into reverse slip.
// At stick, required torque can be below capacity. At slip, energy becomes heat.
export function coupleFreeInertias({engineOmega,drivenOmega,engineInertia,drivenInertia,capacityNm,staticCapacityNm=capacityNm,wasLocked=false,dt}){
 finite(engineOmega,'engine angular speed');finite(drivenOmega,'driven angular speed');
 finite(engineInertia,'engine inertia',1e-8);finite(drivenInertia,'driven inertia',1e-8);
 finite(capacityNm,'dynamic clutch capacity',0);finite(staticCapacityNm,'static clutch capacity',capacityNm);
 finite(dt,'coupling timestep',1e-8,.25);
 const relative=engineOmega-drivenOmega;
 const inverse=1/engineInertia+1/drivenInertia;
 const required=relative/inverse;
 const holdLimit=(wasLocked?staticCapacityNm:capacityNm)*dt;
 const slidingLimit=capacityNm*dt;
 const impulse=Math.abs(required)<=holdLimit?required:Math.sign(required)*slidingLimit;
 const engineAfter=engineOmega-impulse/engineInertia;
 const drivenAfter=drivenOmega+impulse/drivenInertia;
 // Relative kinetic energy is the dissipated energy; equivalent to
 // total pre/post kinetic energy difference but stable at high RPM.
 const afterRelative=engineAfter-drivenAfter;
 const dissipated=Math.max(0,(relative**2-afterRelative**2)/(2*inverse));
 return {engineOmega:engineAfter,drivenOmega:drivenAfter,impulseNms:impulse,torqueNm:impulse/dt,
  slipRadPerSecond:afterRelative,slipEnergyJ:dissipated,
  locked:staticCapacityNm>0&&Math.abs(afterRelative)<1e-8};
}
export function initialClutch({temperatureC,wear=0}){
 return {temperatureC:finite(temperatureC,'clutch temperature',-100,1500),wear:finite(wear,'clutch wear',0,1),slipEnergyJ:0,locked:false};
}
function fadeFactor(temperature,fadeStartC,fadeEndC,minFade){
 finite(fadeStartC,'fade start',-100,1500);finite(fadeEndC,'fade end',fadeStartC,1500);
 if(fadeEndC===fadeStartC)throw new RangeError('Invalid clutch fade range');
 return 1-clamp((temperature-fadeStartC)/(fadeEndC-fadeStartC),0,1)*(1-finite(minFade,'minimum friction factor',0,1));
}
export function stepDryClutch(spec,state,input,dt){
 const engagement=clutchEngagement(input.pedal,spec.biteStart,spec.biteEnd);
 const fade=fadeFactor(state.temperatureC,spec.fadeStartC,spec.fadeEndC,spec.minFade);
 // Friction loss with wear/heat is a calibrated game approximation. Do not
 // prescribe universal fade/failure values across different clutch materials.
 const clampN=finite(spec.clampForceN,'clamp force',0)*engagement*(1-state.wear)*fade;
 const dynamic=frictionTorqueCapacity({...spec,clampForceN:clampN});
 const staticT=frictionTorqueCapacity({...spec,mu:finite(spec.staticMu,'static friction',spec.mu),clampForceN:clampN});
 const coupling=coupleFreeInertias({...input,capacityNm:dynamic,staticCapacityNm:staticT,wasLocked:state.locked,dt});
 const ambient=finite(input.ambientC,'ambient temperature',-100,100);
 const heatCapacity=finite(spec.thermalCapacityJPerC,'clutch thermal capacity',1);
 const cooling=finite(spec.coolingWPerC,'clutch cooling',0);
 // Exponential cooling cannot numerically overshoot to below ambient.
 const afterCooling=ambient+(state.temperatureC-ambient)*Math.exp(-cooling*dt/heatCapacity);
 const temperatureC=afterCooling+coupling.slipEnergyJ/heatCapacity;
 const hotWear=1+Math.max(0,(temperatureC-spec.fadeStartC)/(spec.fadeEndC-spec.fadeStartC));
 const wear=input.damageEnabled===false?state.wear:clamp(state.wear+
  coupling.slipEnergyJ*finite(spec.wearPerJ,'clutch wear calibration',0)*hotWear,0,1);
 return {...coupling,engagement,capacityNm:dynamic,state:{temperatureC,wear,
  slipEnergyJ:state.slipEnergyJ+coupling.slipEnergyJ,locked:coupling.locked}};
}
// SAE-style converter map: each point specifies turbine/impeller speed
// ratio, output/input torque ratio, and K in rpm / sqrt(N m). Exactly at
// 1.0 the fluid path has zero differential capacity (lockup is separate).
// K=null is the zero-capacity endpoint. It is not a guessed factory datum.
export function validateConverterMap(points){
 if(!Array.isArray(points)||points.length<2)throw new TypeError('Converter map requires at least two points');
 let last=-1;
 const map=points.map((p,i)=>{
  const sr=finite(p.speedRatio,'speed ratio',0,1),tr=finite(p.torqueRatio,'torque ratio',0);
  if(sr<=last||sr*tr>1+1e-9)throw new RangeError('Invalid converter map, cannot generate energy');
  let capacity;
  if(sr===1){
   if(p.kMetric!==null||tr!==1)throw new RangeError('Converter full speed endpoint must be unit ratio, zero slip capacity');
   capacity=0;
  }else{
   capacity=1/finite(p.kMetric,'metric converter K-factor',1e-6)**2;
  }
  last=sr;return Object.freeze({sr,tr,capacity});
 });
 if(map[0].sr!==0||map.at(-1).sr!==1)throw new RangeError('Map requires stall and coupling endpoints');
 return Object.freeze(map);
}
export function metricKFromUs(kUS){
 // K_US = rpm/sqrt(lb-ft), K_SI = rpm/sqrt(N m).
 return finite(kUS,'US converter K',0)/Math.sqrt(1.3558179483314004);
}
function convertAt(map,sr){
 for(let i=1;i<map.length;i++){
  if(sr<=map[i].sr){
   const a=map[i-1],b=map[i],t=(sr-a.sr)/(b.sr-a.sr);
   const capacity=a.capacity+(b.capacity-a.capacity)*t;
   const rawTR=a.tr+(b.tr-a.tr)*t;
   // Interpolating two passive knots can slightly exceed unit efficiency.
   // Limit at the conservation boundary, not to an arbitrary torque gain.
   const tr=sr>0?Math.min(rawTR,1/sr):rawTR;
   return {capacity,tr};
  }
 }
 throw Error('Converter speed ratio out of range');
}
export function converterFluidTorques({pumpOmega,turbineOmega,driveMap,coastMap}){
 finite(pumpOmega,'pump speed',0);finite(turbineOmega,'turbine speed',0);
 if(pumpOmega===turbineOmega)return {engineLoadNm:0,turbineTorqueNm:0,speedRatio:1,torqueRatio:1,heatW:0,backdrive:false};
 const backwards=turbineOmega>pumpOmega;
 const high=backwards?turbineOmega:pumpOmega,low=backwards?pumpOmega:turbineOmega;
 if(backwards&&!coastMap)throw Error('Verified/calibrated converter overrun map required');
 const sr=low/high;
 const {capacity,tr:mapTR}=convertAt(backwards?coastMap:driveMap,sr);
 const tr=backwards?Math.min(1,mapTR):mapTR;
 const inputNm=omegaToRpm(high)**2*capacity,outputNm=inputNm*tr;
 // Input shaft's absorbed power minus output shaft's delivered power.
 const heatW=Math.max(0,inputNm*high-outputNm*low);
 return {engineLoadNm:backwards?-outputNm:inputNm,turbineTorqueNm:backwards?-inputNm:outputNm,
  speedRatio:sr,torqueRatio:tr,heatW,backdrive:backwards};
}
// For a stationary turbine, solve net crank torque against pump load.
// Returns the first stable equilibrium reached from idle; changing engine
// torque or converter capacity changes the actual stall, rather than
// snapping all cars to a fixed stall-speed label.
export function converterStallRpm({netEngineTorqueAtRpm,driveMap,idleRpm,maxRpm,scanStepRpm=25}){
 finite(idleRpm,'idle rpm',1);finite(maxRpm,'maximum search rpm',idleRpm);finite(scanStepRpm,'scan step rpm',1,500);
 if(typeof netEngineTorqueAtRpm!=='function')throw new TypeError('Engine brake torque map required');
 const capacity=convertAt(driveMap,0).capacity;
 const balance=rpm=>finite(netEngineTorqueAtRpm(rpm),'engine brake torque')-rpm**2*capacity;
 if(balance(idleRpm)<=0)return {rpm:idleRpm,reachable:false,reason:'insufficient torque at idle'};
 let lower=idleRpm;
 for(let upper=Math.min(maxRpm,idleRpm+scanStepRpm);upper>lower;upper=Math.min(maxRpm,upper+scanStepRpm)){
   if(balance(upper)<=0){
    for(let j=0;j<35;j++){const mid=(lower+upper)/2;if(balance(mid)>0)lower=mid;else upper=mid;}
    return {rpm:(lower+upper)/2,reachable:true};
   }
   lower=upper;
 }
 return {rpm:null,reachable:false,reason:'no equilibrium below maximum search speed'};
}
export function initialConverter({temperatureC,wear=0}){
 return {temperatureC:finite(temperatureC,'transmission temperature',-100,1500),wear:finite(wear,'transmission wear',0,1)};
}
export function stepConverterThermal(spec,state,{heatW,ambientC,damageEnabled=true},dt){
 finite(dt,'converter timestep',0,.25);finite(heatW,'converter heat',0);
 finite(ambientC,'ambient',-100,100);
 const cap=finite(spec.thermalCapacityJPerC,'ATF/assembly thermal capacity',1);
 const cooling=finite(spec.coolingWPerC,'transmission cooling',0);
 // Constant loss over this step: exact solution of lumped energy balance.
 const temperatureC=cooling>0?ambientC+(state.temperatureC-ambientC)*Math.exp(-cooling*dt/cap)+heatW/cooling*(-Math.expm1(-cooling*dt/cap)):
  state.temperatureC+heatW*dt/cap;
 const limit=finite(spec.normalHotC,'normal hot threshold',-100,1500);
 const wear=damageEnabled===false?state.wear:clamp(state.wear+
  Math.max(0,temperatureC-limit)**2*finite(spec.hotWearPerC2Second,'heat wear coefficient',0)*dt,0,1);
 return {temperatureC,wear};
}
export function selectedRatio(transmission,gear){
 if(!Number.isInteger(gear)||gear< -1)throw new RangeError('Invalid gear');
 if(gear===0)return 0;
 if(gear===-1)return -finite(transmission.reverseRatio,'reverse ratio',1e-6);
 if(!Array.isArray(transmission.ratios)||gear>transmission.ratios.length)throw new RangeError('Gear not fitted');
 return finite(transmission.ratios[gear-1],'gear ratio',1e-6);
}
export function overallRatio(transmission,gear){
 if(gear===0)return 0;
 return selectedRatio(transmission,gear)*finite(transmission.finalDrive,'final drive',1e-6);
}
export function lockedWheelTorque(inputNm,ratio,efficiency){
 finite(inputNm,'input torque');finite(ratio,'overall ratio');
 finite(efficiency,'mechanical efficiency',1e-8,1);
 return inputNm*ratio*efficiency;
}
export function reflectedResistance(wheelNm,ratio,efficiency){
 finite(wheelNm,'wheel resistance');finite(ratio,'overall ratio');finite(efficiency,'mechanical efficiency',1e-8,1);
 return ratio===0?0:wheelNm/(ratio*efficiency);
}
// Shift policy comes from the actual factory schedule; this isn't a fixed
// universal RPM. Up/downshift lines must be calibrated per gear and throttle.
// Shifting/transbrake torque interruption belongs to the next state-machine step.
export function factoryShiftRequest({gear,gearCount,rpm,throttle,upshiftRpm,downshiftRpm,shifting=false}){
 if(!Number.isInteger(gear)||gear<1||gear>gearCount||!Number.isInteger(gearCount)||gearCount<1)throw new RangeError('Invalid current gear');
 finite(rpm,'rpm',0);finite(throttle,'throttle',0,1);
 if(shifting)return gear;
 if(gear<gearCount&&rpm>=finite(upshiftRpm,'calibrated upshift rpm',0))return gear+1;
 if(gear>1&&rpm<=finite(downshiftRpm,'calibrated downshift rpm',0))return gear-1;
 return gear;
}
export function resolveTransmissionCommands(spec,controls){
 if(!['manual','automatic'].includes(spec.type))throw new TypeError('Invalid transmission type');
 const automatic=spec.type==='automatic';
 const driverShift=!automatic||!!spec.aftermarket;
 // Transbrake is a fitted component, not a default automatic capability.
 const transbrake=automatic&&!!spec.aftermarket&&!!spec.transbrakeFitted&&!!controls.transbrake;
 return {footBrake:finite(controls.footBrake,'foot brake',0,1),clutchPedal:automatic?null:finite(controls.clutchPedal,'clutch pedal',0,1),
  automaticShift:automatic&&!spec.aftermarket,upshift:driverShift&&!!controls.upshift,downshift:driverShift&&!!controls.downshift,
  transbrake,bump:transbrake&&!!spec.bumpBoxFitted&&!!controls.bump};
}
