// Reduced fixed-substep launch/chassis solver after the gearbox/final drive.
// Drive torque is supplied at each axle carrier, not assigned ETs. The
// driveline-side output, rim and tyre belt have independent angular inertia;
// elastic shaft and sidewall transmit equal/opposite internal torques.
// Wheel normal load is computed from actual suspension motion. Tractive
// force feeds back into that motion through weight transfer and measured
// linkage geometry. This captures a subset of power-hop/tyre oscillations,
// not a validated nonlinear slick folding/buckling model.
import {WHEELS,tyreVerticalProperties,tyreRoadForce,tyreTorsionalFactors} from './tyre.mjs';
import {definePlanarChassis,initialPlanarChassis,stepPlanarChassis} from './chassis-planar.mjs';
import {initialSuspension,suspensionForces,stepSuspension,raceVehiclePose} from './suspension.mjs';
import {axleShaftForces} from './axle-compliance.mjs';
import {stepDifferential} from './differential.mjs';
import {brakeWheel} from './brakes-and-controls.mjs';
import {aerodynamicLoads,aeroPoseFromChassis} from './aerodynamics.mjs';
const finite=(v,name,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+name);return v;};
const axleOf=k=>k.startsWith('front')?'front':'rear';
const both=a=>[a+'Left',a+'Right'];
const sum=(items)=>items.reduce((a,b)=>a+b,0);
export function defineCoupledLaunch({chassis,suspension,cgHeightM,wheels,axles,aero=null,maxStepS=.0005}){
 finite(cgHeightM,'total vehicle CG height',.001);
 const totalMass=suspension.sprungMassKg+sum(WHEELS.map(k=>suspension.corners[k].unsprungMassKg));
 if(Math.abs(totalMass-chassis.massKg)>totalMass*.001)throw new RangeError('Chassis mass must include the same sprung and unsprung masses');
 let substep= Math.min(finite(maxStepS,'launch substep',1e-7,.002),suspension.maxStepS);
 const defs={},beltCorners={};
 for(const k of WHEELS){
  const x=wheels?.[k];if(!x)throw new RangeError('Missing '+k+' launch calibration');
  const rim=finite(x.rimInertiaKgM2,'rim inertia',1e-8),belt=finite(x.beltInertiaKgM2,'belt inertia',1e-8);
  if(Math.abs(rim+belt-chassis.corners[k].wheelInertiaKgM2)>1e-8)throw new RangeError('Rim + belt must equal original wheel inertia');
  const stiffness=finite(x.carcassStiffnessNmPerRad,'sidewall torsional stiffness',1e-8),damping=finite(x.carcassDampingNmPerRadS,'sidewall torsional damping',0);
  const inv=1/rim+1/belt;
  substep=Math.min(substep,.08/Math.sqrt(stiffness*inv),damping>0?.08/(damping*inv):Infinity);
  // Signed derivative of hub fore-aft position w.r.t. suspension jounce.
  // Geometry at a local ride height; measured gradients required.
  const hubPathSlope=finite(x.hubPathSlope,'hub path longitudinal/jounce derivative',-5,5);
  const driven=suspension.axleLayouts[axleOf(k)].driven;
  let shaft=null,outputInertiaKgM2=null;
  if(driven){
   shaft={...x.shaft};axleShaftForces(shaft,{relativeAngleRad:0,relativeOmegaRadS:0});
   outputInertiaKgM2=finite(x.outputInertiaKgM2,'inboard shaft inertia',1e-8);
   const inverse=1/rim+1/outputInertiaKgM2;
   substep=Math.min(substep,shaft.stiffnessNmPerRad>0?.08/Math.sqrt(shaft.stiffnessNmPerRad*inverse):Infinity,shaft.dampingNmPerRadS>0?.08/(shaft.dampingNmPerRadS*inverse):Infinity);
  }
  defs[k]=Object.freeze({rimInertiaKgM2:rim,beltInertiaKgM2:belt,carcassStiffnessNmPerRad:stiffness,carcassDampingNmPerRadS:damping,
   hubPathSlope,shaft:shaft&&Object.freeze(shaft),outputInertiaKgM2,driven});
  beltCorners[k]={...chassis.corners[k],wheelInertiaKgM2:belt};
 }
 const diff={};
 for(const a of ['front','rear']){
  if(suspension.axleLayouts[a].driven){
   if(!axles?.[a]?.differential)throw new RangeError('Missing driven axle differential');
   diff[a]=Object.freeze({...axles[a].differential});
  }else if(axles?.[a])throw new RangeError('Differential on undriven axle');
 }
 return Object.freeze({chassis:definePlanarChassis({...chassis,corners:beltCorners}),suspension,cgHeightM,aero,wheels:Object.freeze(defs),axles:Object.freeze(diff),maxStepS:substep});
}
export function initialCoupledLaunch(spec,options={}){
 const planar=initialPlanarChassis(spec.chassis,options),vertical=initialSuspension();
 return {planar,vertical,loadN:Object.fromEntries(WHEELS.map(k=>[k,spec.suspension.corners[k].staticNormalN])),
  wheel:Object.fromEntries(WHEELS.map(k=>[k,{rimOmega:planar.wheelOmega[k],rimRotationRad:0,carcassTwistRad:0,shaftTwistRad:0,outputOmega:spec.wheels[k].driven?planar.wheelOmega[k]:null}])),
  diff:Object.fromEntries(Object.keys(spec.axles).map(a=>[a,{}]))};
}
function tyreForTick(spec,input,s,k){
 const x=input.contacts?.[k];if(!x)throw new RangeError('Missing '+k+' tyre input');
 const vertical=tyreVerticalProperties(x.tyreSpec,x.tyreState,{gaugePressurePa:x.gaugePressurePa,normalLoadN:s.loadN[k]});
 return {...vertical,torsional:tyreTorsionalFactors(x.tyreSpec,x.tyreState,{gaugePressurePa:x.gaugePressurePa,normalLoadN:s.loadN[k]}),unloadedRadiusDeltaM:vertical.unloadedRadiusM-finite(x.referenceUnloadedRadiusM,'reference tyre radius',.001)};
}
// One explicit, small time step. Spring torque is evaluated from the
// current relative angular positions/speeds, and contact impulses update
// the belt separately. Relative twist is then integrated from actual
// post-contact speeds. No synthetic random shaking or grip penalties.
function substep(spec,s,input,dt,t){
 const road=Object.fromEntries(WHEELS.map(k=>{const r=input.road?.[k];if(!r)throw new RangeError('Missing road sample');return [k,{heightM:r.heightM+r.velocityMps*t,velocityMps:r.velocityMps}];}));
 const tyreVertical=Object.fromEntries(WHEELS.map(k=>[k,tyreForTick(spec,input,s,k)]));
 // Optional only for old development fixtures. Production race builds
 // must resolve an installed aero package, rather than ignore drag.
 const aero=spec.aero?aerodynamicLoads(spec.aero,aeroPoseFromChassis(spec.aero,spec.suspension,s.planar,s.vertical,road),input.weather):null;
 const vertInput={road,tyreVertical,verticalForceN:input.verticalForceN+(aero?.verticalForceN??0),
  pitchMomentNm:input.pitchMomentNm+(aero?.pitchMomentNm??0),rollMomentNm:input.rollMomentNm+(aero?.rollMomentNm??0)};
 const vert=suspensionForces(spec.suspension,s.vertical,vertInput);
 const wheel={},shaftTorque={},carcassTorque={},carcassDampingPowerW={},diff={},driveResult={},brake={},contacts={};
 for(const k of WHEELS){
  const def=spec.wheels[k],w=s.wheel[k];
  const twistRate=w.rimOmega-s.planar.wheelOmega[k];
  const torsion=tyreVertical[k].torsional;
  const c=def.carcassDampingNmPerRadS*torsion.dampingFactor;
  carcassTorque[k]=def.carcassStiffnessNmPerRad*torsion.stiffnessFactor*w.carcassTwistRad+c*twistRate;
  carcassDampingPowerW[k]=c*twistRate**2;
  shaftTorque[k]=def.driven?axleShaftForces(def.shaft,{relativeAngleRad:w.shaftTwistRad,relativeOmegaRadS:w.outputOmega-w.rimOmega}):null;
 }
 for(const a of Object.keys(spec.axles)){
  const [l,r]=both(a),drive=input.axles?.[a];if(!drive)throw new RangeError('Missing axle carrier input');
  const left=spec.wheels[l],right=spec.wheels[r];
  const reactionCapacity=k=>{
   const c=input.contacts[k],road=tyreRoadForce(c.tyreSpec,c.tyreState,{surfaceId:c.surfaceId,gaugePressurePa:c.gaugePressurePa,normalLoadN:vert.normalLoadsN[k],
    vehicleSpeedMps:s.planar.forwardSpeedMps,wheelOmega:s.planar.wheelOmega[k]});
   return road.peakForceN*road.rollingRadiusM+finite(input.brakeCapacityNm?.[k],'wheel brake capacity',0);
  };
  const d=stepDifferential(spec.axles[a],s.diff[a],{...drive,omegaA:s.wheel[l].outputOmega,omegaB:s.wheel[r].outputOmega,
   inertiaA:left.outputInertiaKgM2,inertiaB:right.outputInertiaKgM2,externalTorqueA:-shaftTorque[l].torqueNm,externalTorqueB:-shaftTorque[r].torqueNm,
   reactionCapacityA:reactionCapacity(l),reactionCapacityB:reactionCapacity(r)},dt);
  diff[a]=d.state;driveResult[a]=d;wheel[l]={outputOmega:d.omegaA};wheel[r]={outputOmega:d.omegaB};
 }
 for(const k of WHEELS){
  const def=spec.wheels[k],w=s.wheel[k],x=input.contacts[k];
  const drive=shaftTorque[k]?.torqueNm??0;
  const freeRim=w.rimOmega+(drive-carcassTorque[k])*dt/def.rimInertiaKgM2;
  brake[k]=brakeWheel({freeOmega:freeRim,inertiaKgM2:def.rimInertiaKgM2,capacityNm:finite(input.brakeCapacityNm?.[k],'wheel brake capacity',0),dt});
  wheel[k]={...wheel[k],rimOmega:brake[k].omega,outputOmega:wheel[k]?.outputOmega??null};
  contacts[k]={...x,normalLoadN:vert.normalLoadsN[k],
   freeWheelOmega:s.planar.wheelOmega[k]+carcassTorque[k]*dt/def.beltInertiaKgM2,
   longitudinalVelocityOffsetMps:def.hubPathSlope*vert.corners[k].jounceVelocityMps};
 }
 const planar=stepPlanarChassis(spec.chassis,s.planar,{contacts,externalForceXN:input.externalForceXN+(aero?.forceXN??0),externalForceYN:input.externalForceYN+(aero?.forceYN??0),externalYawMomentNm:input.externalYawMomentNm+(aero?.yawMomentNm??0)},dt);
 const linkForcesN={};let longitudinalForceN=0,lateralForceN=0;
 for(const k of WHEELS){
  const w=s.wheel[k],n=wheel[k],def=spec.wheels[k],contact=planar.contacts[k];
  const fx=contact.impulseX/dt,fy=contact.impulseY/dt;
  longitudinalForceN+=fx*Math.cos(s.planar.yawRad)+fy*Math.sin(s.planar.yawRad);
  lateralForceN+=-fx*Math.sin(s.planar.yawRad)+fy*Math.cos(s.planar.yawRad);
  // Virtual work: Fx * (dx_hub/djounce) is conjugate jounce force.
  linkForcesN[k]=contact.longitudinalImpulseNs/dt*def.hubPathSlope;
  n.carcassTwistRad=w.carcassTwistRad+(n.rimOmega-planar.state.wheelOmega[k])*dt;
  n.shaftTwistRad=def.driven?w.shaftTwistRad+(n.outputOmega-n.rimOmega)*dt:0;
  n.rimRotationRad=w.rimRotationRad+n.rimOmega*dt;
 }
 const vertical=stepSuspension(spec.suspension,s.vertical,{...vertInput,linkForcesN,
  pitchMomentNm:vertInput.pitchMomentNm+longitudinalForceN*spec.cgHeightM,
  rollMomentNm:vertInput.rollMomentNm+lateralForceN*spec.cgHeightM},dt);
 return {state:{planar:planar.state,vertical:vertical.state,loadN:vertical.normalLoadsN,wheel,diff},vertical,planar,driveResult,shaftTorque,carcassTorque,carcassDampingPowerW,brake,linkForcesN,aero,dt};
}
export function stepCoupledLaunch(spec,previous,input,dt){
 finite(dt,'launch tick',1e-8,.05);
 // Coefficients may be changed by the fitted tyre pressure/condition. The
 // vertical solver independently substeps on these updated coefficients.
 let hMax=spec.maxStepS;
 for(const k of WHEELS){
  const x=input.contacts?.[k];if(!x)throw new RangeError('Missing '+k+' tyre contact');
  const d=spec.wheels[k],t=tyreTorsionalFactors(x.tyreSpec,x.tyreState,{gaugePressurePa:x.gaugePressurePa,normalLoadN:previous.loadN[k]});
  const inv=1/d.rimInertiaKgM2+1/d.beltInertiaKgM2;
  const stiffness=d.carcassStiffnessNmPerRad*t.maxStiffnessFactor,damping=d.carcassDampingNmPerRadS*t.maxDampingFactor;
  hMax=Math.min(hMax,.08/Math.sqrt(stiffness*inv),damping>0?.08/(damping*inv):Infinity);
 }
 const count=Math.max(1,Math.ceil(dt/hMax));
 if(count>10000)throw new RangeError('Launch calibration too stiff');
 let s=previous,result,aeroCalibrationClamped=false,aeroDragWorkJ=0;
 const totals=Object.fromEntries(WHEELS.map(k=>[k,{frictionEnergyJ:0,rollingLossJ:0,brakeHeatJ:0,carcassDampingEnergyJ:0,shaftDampingEnergyJ:0}]));
 for(let i=0;i<count;i++){
  const h=dt/count;
  result=substep(spec,s,input,h,i*h);
  aeroCalibrationClamped ||= result.aero?.calibrationClamped===true;
  aeroDragWorkJ+=(result.aero?.dragPowerW??0)*h;
  for(const k of WHEELS){
   const z=totals[k],c=result.planar.contacts[k];
   z.frictionEnergyJ+=c.frictionEnergyJ;z.rollingLossJ+=c.rollingLossJ;z.brakeHeatJ+=result.brake[k].heatJ;
   z.carcassDampingEnergyJ+=result.carcassDampingPowerW[k]*h;
   z.shaftDampingEnergyJ+=(result.shaftTorque[k]?.dissipatedPowerW??0)*h;
  }
  s=result.state;
 }
 const animation=raceVehiclePose(result.vertical,{...s.planar,wheelRotationRad:Object.fromEntries(WHEELS.map(k=>[k,s.wheel[k].rimRotationRad]))});
 return {...result,totals,animation,aeroCalibrationClamped,aeroDragWorkJ};
}
