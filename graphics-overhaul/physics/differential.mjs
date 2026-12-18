// Generic two-output differential. Side A/B may be left/right wheels or
// front/rear driveline branches. SI units; fitted calibration, no tyre grip
// modifiers. Free output torques include actual road/brake/shaft loads.
// The separate solver must eventually iterate contacts and these couplings.
import {frictionTorqueCapacity,coupleFreeInertias} from './drivetrain.mjs';
const finite=(x,label,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);return x;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const DIFFERENTIAL_TYPES=Object.freeze(['open','clutch-lsd','helical-lsd','viscous-lsd','spool','selectable-locker']);
// Final-drive conversion is separate from the differential. Back-drive
// loss acts in the proper direction; no double application of ratio.
export function finalDriveOutput({pinionTorqueNm,pinionOmega,ratio,efficiency}){
 finite(pinionTorqueNm,'pinion torque');finite(pinionOmega,'pinion speed');
 finite(ratio,'final drive ratio',.001);finite(efficiency,'final drive efficiency',.001,1);
 const inputPowerW=pinionTorqueNm*pinionOmega,backdrive=inputPowerW<0;
 const carrierOmega=pinionOmega/ratio,carrierTorqueNm=pinionTorqueNm*ratio*(backdrive?1/efficiency:efficiency);
 const outputPowerW=carrierTorqueNm*carrierOmega;
 return {carrierOmega,carrierTorqueNm,heatW:Math.max(0,inputPowerW-outputPowerW),backdrive};
}
function weights(spec){
 const a=finite(spec.nominalShareA,'nominal differential share A',.0001,.9999);
 return [a,1-a];
}
export function carrierSpeed(spec,speedA,speedB){
 const [a,b]=weights(spec);
 return a*finite(speedA,'output A speed')+b*finite(speedB,'output B speed');
}
// Helical torque sensing: limit the additional transfer by both input
// torque and the available reaction on the losing side, relative to the
// unit's nominal mechanical split. A fully unloaded output does not
// grant a magic bias; only actual reaction or calibrated preload can help.
export function helicalTransferLimit(spec,{carrierTorqueNm,reactionCapacityA,reactionCapacityB,requiredImpulseSign,powerFlow}){
 const [a,b]=weights(spec);
 finite(carrierTorqueNm,'carrier torque');finite(reactionCapacityA,'shaft A reaction capacity',0);
 finite(reactionCapacityB,'shaft B reaction capacity',0);
 const direction=Math.sign(requiredImpulseSign)*Math.sign(carrierTorqueNm);
 const shareHigh=direction>=0?b:a,shareLow=1-shareHigh;
 const lowReaction=direction>=0?reactionCapacityA:reactionCapacityB;
 const nominalRatio=shareHigh/shareLow;
 const bias=finite(powerFlow==='drive'?spec.driveBiasRatio:spec.coastBiasRatio,'torque bias ratio',1);
 const maxRatio=nominalRatio*bias;
 const fromInput=Math.abs(carrierTorqueNm)*(maxRatio*shareLow-shareHigh)/(1+maxRatio);
 const fromReaction=(maxRatio-nominalRatio)*lowReaction/(1+nominalRatio);
 return Math.max(0,Math.min(fromInput,fromReaction))+finite(spec.preloadTransferNm,'helical preload',0);
}
function capacity(spec,state,input,relative,required){
 const flow=input.powerFlow;
 if(!['drive','coast'].includes(flow))throw new RangeError('Power flow must be supplied by coupled driveline');
 if(spec.type==='open')return {dynamic:0,static:0,mechanicallyLocked:false};
 if(spec.type==='spool')return {dynamic:Infinity,static:Infinity,mechanicallyLocked:true};
 if(spec.type==='selectable-locker'){
  const requested=input.lockRequest===true;
  const engageLimit=finite(spec.maxEngageDifferenceRadS,'locker engagement speed',0);
  // Already engaged stays engaged while requested. Engagement at unsafe
  // differential speed is denied; actual model-specific actuator later.
  const locked=requested&&(state.mechanicallyLocked===true||Math.abs(input.omegaA-input.omegaB)<=engageLimit);
  return {dynamic:locked?Infinity:0,static:locked?Infinity:0,mechanicallyLocked:locked,engagementDenied:requested&&!locked};
 }
 if(spec.type==='clutch-lsd'){
  const gain=finite(flow==='drive'?spec.driveClampNPerNm:spec.coastClampNPerNm,'clutch ramp clamp gain',0);
  const force=finite(spec.preloadClampN,'clutch spring preload',0)+gain*Math.abs(input.carrierTorqueNm);
  const friction=finite(state.frictionMultiplier,'condition/temperature friction multiplier',0,1);
  const mu=finite(spec.mu,'dynamic friction coefficient',0),staticMu=finite(spec.staticMu,'static friction coefficient',mu);
  // Equivalent output-to-output clutch capacity, not two packs added
  // arbitrarily. Drive/coast gain and plate count must match hardware.
  return {dynamic:frictionTorqueCapacity({...spec,clampForceN:force,mu:mu*friction}),
   static:frictionTorqueCapacity({...spec,clampForceN:force,mu:staticMu*friction}),mechanicallyLocked:false};
 }
 if(spec.type==='helical-lsd'){
  const limit=helicalTransferLimit(spec,{...input,requiredImpulseSign:Math.sign(required)});
  return {dynamic:limit,static:limit,mechanicallyLocked:false};
 }
 if(spec.type==='viscous-lsd'){
  const limit=Math.min(finite(spec.maxCouplingNm,'viscous coupling capacity',0),finite(spec.viscousNmPerRadS,'viscous coefficient',0)*Math.abs(relative));
  // A basic speed-sensitive viscous coupling has no static locking preload.
  return {dynamic:limit,static:0,mechanicallyLocked:false};
 }
 throw new RangeError('Unsupported differential type');
}
// Inertia matrix derives from carrier = a*omegaA+b*omegaB. Includes the
// reflected carrier/pinion inertia exactly once. This also supports an
// asymmetric centre differential's planetary nominal torque split.
export function stepDifferential(spec,state,input,dt){
 if(!DIFFERENTIAL_TYPES.includes(spec.type))throw new RangeError('Unknown differential');
 finite(dt,'diff timestep',1e-8,.05);
 const [a,b]=weights(spec);
 const IA=finite(input.inertiaA,'shaft A inertia',1e-8),IB=finite(input.inertiaB,'shaft B inertia',1e-8);
 const IC=finite(spec.carrierInertiaKgM2,'reflected carrier inertia',0);
 const mAA=IA+IC*a*a,mBB=IB+IC*b*b,mAB=IC*a*b,det=mAA*mBB-mAB*mAB;
 const aa=mBB/det,bb=mAA/det,ab=-mAB/det;
 const torque=finite(input.carrierTorqueNm,'carrier torque');
 const qA=a*torque+finite(input.externalTorqueA,'shaft A external torque');
 const qB=b*torque+finite(input.externalTorqueB,'shaft B external torque');
 const freeA=finite(input.omegaA,'shaft A speed')+(aa*qA+ab*qB)*dt;
 const freeB=finite(input.omegaB,'shaft B speed')+(ab*qA+bb*qB)*dt;
 const rel=freeA-freeB,inv=aa+bb-2*ab,required=rel/inv;
 const cap=capacity(spec,state,input,rel,required);
 const hold=(state.stuck===true?cap.static:cap.dynamic)*dt;
 let impulse=Math.abs(required)<=hold?required:Math.sign(required)*Math.min(Math.abs(required),cap.dynamic*dt);
 if(spec.type==='viscous-lsd'){
  // Exact decay for the speed-sensitive coupling after the free step,
  // including a torque cap. Unlike a spool it never imposes static lock.
  const c=spec.viscousNmPerRadS,limit=spec.maxCouplingNm;
  if(c===0||limit===0)impulse=0;
  else{
   const slip=Math.abs(rel),threshold=limit/c,saturatedS=Math.min(dt,Math.max(0,(slip-threshold)/(inv*limit)));
   const afterCap=Math.max(0,slip-inv*limit*saturatedS);
   const after=afterCap*Math.exp(-inv*c*(dt-saturatedS));
   impulse=Math.sign(rel)*(slip-after)/inv;
  }
 }
 const omegaA=freeA-(aa-ab)*impulse,omegaB=freeB+(bb-ab)*impulse;
 const diff=omegaA-omegaB;
 const projectionEnergyJ=Math.max(0,impulse*rel-.5*impulse*impulse*inv);
 // A rigid lock is a kinematic constraint, not a constantly slipping
 // clutch. Free-step projection loss is numerical, not plate wear.
 const slipEnergyJ=cap.mechanicallyLocked?0:projectionEnergyJ;
 const transferNm=impulse/dt;
 const omegaCarrier=carrierSpeed(spec,omegaA,omegaB);
 const carrierAcceleration=(omegaCarrier-carrierSpeed(spec,input.omegaA,input.omegaB))/dt;
 const carrierDeliveredNm=torque-IC*carrierAcceleration;
 const torqueA=a*carrierDeliveredNm-transferNm,torqueB=b*carrierDeliveredNm+transferNm;
 const overstressed=Math.abs(transferNm)>finite(spec.designTransferNm,'diff transfer design torque',0)||
  Math.max(Math.abs(torqueA),Math.abs(torqueB))>finite(spec.designOutputNm,'diff output design torque',0);
 return {omegaA,omegaB,carrierOmega:omegaCarrier,carrierDeliveredNm,torqueA,torqueB,transferNm,slipEnergyJ,constraintProjectionLossJ:cap.mechanicallyLocked?projectionEnergyJ:0,
  speedDifferenceRadS:diff,overstressed,engagementDenied:cap.engagementDenied===true,
  state:{...state,mechanicallyLocked:cap.mechanicallyLocked,stuck:spec.type!=='viscous-lsd'&&cap.dynamic>0&&Math.abs(diff)<1e-8}};
}
// Optional calibrated differential fluid/plate thermal and wear model.
// The caller accounts for gear mesh heat only once. Overload flags are
// not a universal breakage threshold; detailed strength data required.
export function differentialThermalStep(spec,state,{slipEnergyJ,gearHeatJ,ambientC,damageEnabled=true},dt){
 finite(dt,'diff thermal step',0,.25);finite(slipEnergyJ,'diff slip energy',0);finite(gearHeatJ,'gear friction energy',0);
 finite(ambientC,'ambient',-100,100);
 const cap=finite(spec.thermalCapacityJPerC,'diff heat capacity',1),cooling=finite(spec.coolingWPerC,'diff cooling',0);
 const temperatureC=ambientC+(finite(state.temperatureC,'diff temperature',-100,1500)-ambientC)*Math.exp(-cooling*dt/cap)+(slipEnergyJ+gearHeatJ)/cap;
 const initialWear=finite(state.wear,'diff wear',0,1);
 const wear=damageEnabled===false?initialWear:clamp(initialWear+slipEnergyJ*finite(spec.wearPerSlipJ,'plate wear calibration',0)+gearHeatJ*finite(spec.wearPerGearJ,'gear wear calibration',0),0,1);
 return {...state,temperatureC,wear};
}

// Some AWD architectures have a primary driven axle and a controllable
// multi-plate transfer coupling, rather than a centre differential. The
// controller must provide the actual fitted coupling capacity; never
// default every AWD car to 50/50. Front/rear inertias and speeds are in a
// common transfer-case coordinate (actual axle ratios reflected once).
export function stepOnDemandAWD(spec,state,input,dt){
 if(!['front','rear'].includes(spec.primary))throw new RangeError('Unverified primary AWD axle');
 finite(dt,'AWD coupling step',1e-8,.05);
 const torque=finite(input.inputTorqueNm,'transfer case input torque'),frontI=finite(input.frontInertia,'front reflected inertia',1e-8),rearI=finite(input.rearInertia,'rear reflected inertia',1e-8);
 const frontFree=finite(input.frontOmega,'front speed')+(finite(input.externalFrontNm,'front applied load')+(spec.primary==='front'?torque:0))*dt/frontI;
 const rearFree=finite(input.rearOmega,'rear speed')+(finite(input.externalRearNm,'rear applied load')+(spec.primary==='rear'?torque:0))*dt/rearI;
 const requested=finite(input.commandedCapacityNm,'commanded AWD coupling capacity',0);
 const max=finite(spec.maxCapacityNm,'fitted AWD coupling capacity',0);
 const capacityNm=Math.min(requested,max);
 const c=coupleFreeInertias({engineOmega:frontFree,drivenOmega:rearFree,engineInertia:frontI,drivenInertia:rearI,capacityNm,
  staticCapacityNm:capacityNm,wasLocked:state.stuck===true,dt});
 return {frontOmega:c.engineOmega,rearOmega:c.drivenOmega,frontTorqueNm:(spec.primary==='front'?torque:0)-c.torqueNm,
  rearTorqueNm:(spec.primary==='rear'?torque:0)+c.torqueNm,slipEnergyJ:c.slipEnergyJ,state:{...state,stuck:c.locked}};
}
// Driveline topology comes from the fitted build. A non-driven axle has
// no differential. AWD must explicitly supply its centre device.
export function validateDriveTopology(raw){
 if(!['FWD','RWD','AWD'].includes(raw.drive))throw new RangeError('Unsupported drive topology');
 for(const [key,driven] of [['front',raw.drive!=='RWD'],['rear',raw.drive!=='FWD']]){
  const axle=raw[key];if(!axle||axle.driven!==driven)throw new RangeError('Drive/axle layout mismatch');
  if(driven){if(!DIFFERENTIAL_TYPES.includes(axle.differential?.type))throw new RangeError('Missing fitted axle differential');finite(axle.finalDriveRatio,'axle final drive',.001);}
  else if(axle.differential!=null)throw new RangeError('Non-driven axle has a differential');
 }
 if(raw.drive==='AWD'){
  if(!raw.center||!['differential','on-demand-coupling'].includes(raw.center.kind))throw new RangeError('Missing AWD centre device');
  if(raw.center.kind==='differential'){if(!DIFFERENTIAL_TYPES.includes(raw.center.differential?.type))throw new RangeError('Missing centre differential');weights(raw.center.differential);}
  else if(!['front','rear'].includes(raw.center.primary))throw new RangeError('Missing AWD primary axle');
 }else if(raw.center!=null)throw new RangeError('Centre coupling fitted to non-AWD vehicle');
 return true;
}
