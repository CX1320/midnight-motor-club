// Data-driven vertical dynamics. 7 DOF reduced full-car system: sprung
// heave, pitch (nose up), roll (right edge up), and 4 unsprung wheel motions.
// Road contact is unilateral; tyres can unload and leave the ground.
// The fixed-step horizontal/yaw/large-angle chassis coupling is pending.
import {GRAVITY_MPS2} from './vehicle-config.mjs';
import {WHEELS} from './tyre.mjs';
import {defineAxleLayout,axleVerticalAccelerations} from './axle-layout.mjs';
const finite=(n,label,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(n)||n<min||n>max)throw new RangeError('Invalid '+label);return n;};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const g=GRAVITY_MPS2;
// Flat/grade steady-state reference, not a second force applied on top of
// the dynamic spring solver. Fx is the actual road-longitudinal force (not
// merely mass*acceleration on a slope, where gravity also acts). Downforce
// applied at its own centre and external positive nose-up pitch moment.
export function quasiStaticAxleLoads({massKg,wheelbaseM,cgFromRearM,cgHeightM,gradeRad=0,roadLongitudinalForceN=0,downforceN=0,downforceFromRearM=cgFromRearM,pitchMomentNm=0}){
 finite(massKg,'vehicle mass',.001);finite(wheelbaseM,'wheelbase',.001);
 finite(cgFromRearM,'CG longitudinal location',0,wheelbaseM);finite(cgHeightM,'CG height',0);
 finite(gradeRad,'grade',-Math.PI/2,Math.PI/2);finite(roadLongitudinalForceN,'road force');
 finite(downforceN,'downforce',0);finite(downforceFromRearM,'centre of pressure');finite(pitchMomentNm,'pitch moment');
 const normalWeight=massKg*g*Math.cos(gradeRad),total=normalWeight+downforceN;
 const rawFrontN=(normalWeight*cgFromRearM+downforceN*downforceFromRearM-roadLongitudinalForceN*cgHeightM-pitchMomentNm)/wheelbaseM;
 const rawRearN=total-rawFrontN;
 return {frontN:clamp(rawFrontN,0,total),rearN:clamp(rawRearN,0,total),rawFrontN,rawRearN,
  totalN:total,frontLift:rawFrontN<=0,rearLift:rawRearN<=0,
  staticMomentBalancePossible:rawFrontN>=0&&rawRearN>=0};
}
export function wheelRate(componentRate,motionRatio){
 return finite(componentRate,'component rate',0)*finite(motionRatio,'component travel / wheel travel',.001,5)**2;
}
// Spring and damper values are at the physical component; wheel rate
// scales with the square of travel motion ratio. Static wheel preload is
// derived from calibrated corner weights. Compression/rebound separate.
export function suspensionCornerForce(spec,{jounceM,jounceVelocityMps,staticSpringN}){
 finite(jounceM,'jounce travel');finite(jounceVelocityMps,'jounce velocity');finite(staticSpringN,'static sprung corner load',0);
 const k=wheelRate(spec.springRateNPerM,spec.springMotionRatio);
 const c=wheelRate(jounceVelocityMps>=0?spec.compressionDamperNsPerM:spec.reboundDamperNsPerM,spec.damperMotionRatio);
 const bump=finite(spec.bumpTravelM,'bump travel',0),droop=finite(spec.droopTravelM,'droop travel',0);
 const bumpForceN=finite(spec.bumpStopRateNPerM,'bump stop rate',0)*Math.max(0,jounceM-bump);
 const droopForceN=-finite(spec.droopStopRateNPerM,'droop stop rate',0)*Math.max(0,-jounceM-droop);
 const springN=Math.max(0,staticSpringN+k*jounceM);
 const damperN=c*jounceVelocityMps;
 return {forceN:springN+damperN+bumpForceN+droopForceN,springN,damperN,bumpForceN,droopForceN,
  dampingPowerW:damperN*jounceVelocityMps,atBump:jounceM>bump,atDroop:jounceM<-droop};
}
function cornerTyreNormal(spec,staticNormalN,hubM,hubVelocityMps,roadHeightM,roadVelocityMps,current=null){
 const referenceK=finite(spec.verticalTyreRateNPerM,'reference tyre vertical stiffness',1);
 const k=finite(current?.verticalTyreRateNPerM??referenceK,'tyre vertical stiffness',1);
 const c=finite(current?.verticalTyreDampingNsPerM??spec.verticalTyreDampingNsPerM,'tyre vertical damping',0);
 const radiusDeltaM=finite(current?.unloadedRadiusDeltaM??0,'unloaded radius change');
 const compressionM=staticNormalN/referenceK+radiusDeltaM+roadHeightM-hubM;
 // No tensile tyre force, including damping while there is an air gap.
 const normalLoadN=compressionM>0?Math.max(0,k*compressionM+c*(roadVelocityMps-hubVelocityMps)):0;
 return {normalLoadN,compressionM,inContact:compressionM>0};
}
// Static corner loads must be consistent with SPRUNG body moments. Chassis
// x/y are measured from sprung CG, +x forward/+y right. At each corner,
// total static scale weight includes the unsprung wheel/axle share.
export function defineSuspension(raw){
 const sprungMassKg=finite(raw.sprungMassKg,'sprung mass',.001),pitchInertiaKgM2=finite(raw.pitchInertiaKgM2,'pitch inertia',.001),rollInertiaKgM2=finite(raw.rollInertiaKgM2,'roll inertia',.001);
 const axleLayouts=Object.freeze({front:defineAxleLayout(raw.axleLayouts?.front??{}),rear:defineAxleLayout(raw.axleLayouts?.rear??{})});
 const corners={};let supported=0,pitch=0,roll=0;
 for(const key of WHEELS){
  const c=raw.corners?.[key];if(!c)throw new RangeError('Missing '+key+' suspension');
  const xM=finite(c.xM,'corner x'),yM=finite(c.yM,'corner y');
  const unsprungMassKg=finite(c.unsprungMassKg,'unsprung corner mass',.001);
  const staticNormalN=finite(c.staticNormalN,'static corner weight',0);
  const staticSpringN=staticNormalN-unsprungMassKg*g;
  finite(staticSpringN,'sprung corner weight',0);
  if((key.startsWith('front')?xM<=0:xM>=0)||(key.endsWith('Left')?yM>=0:yM<=0))throw new RangeError('Incorrect corner coordinates');
  const params={...c,xM,yM,unsprungMassKg,staticNormalN,staticSpringN};
  // Validate every numeric spring/damper/stop/tyre field before simulation.
  suspensionCornerForce(params,{jounceM:0,jounceVelocityMps:0,staticSpringN});
  wheelRate(c.reboundDamperNsPerM,c.damperMotionRatio);
  cornerTyreNormal(params,staticNormalN,0,0,0,0);
  supported+=staticSpringN;pitch+=staticSpringN*xM;roll+=staticSpringN*yM;
  corners[key]=Object.freeze(params);
 }
 const weight=sprungMassKg*g,scale=Math.max(...Object.values(corners).map(c=>Math.abs(c.xM)+Math.abs(c.yM)));
 // Numerical tolerance only. Inconsistent measured weights must be
 // reconciled to the entered sprung CG before use, not renormalised silently.
 if(Math.abs(supported-weight)>weight*.001||Math.abs(pitch)>weight*scale*.001||Math.abs(roll)>weight*scale*.001)throw new RangeError('Inconsistent static corner weights / sprung CG');
 const antiRollFrontNPerM=finite(raw.antiRollFrontNPerM,'front anti-roll coupling',0);
 const antiRollRearNPerM=finite(raw.antiRollRearNPerM,'rear anti-roll coupling',0);
 // Conservative substep bounds account for both component stiffness and
 // damper coefficients, including upgrade bump/droop stops and anti-roll.
 let maxFrequency=0,maxDampingRate=0,kBody=0,cBody=0,kPitch=0,cPitch=0,kRoll=0,cRoll=0;
 for(const [key,c] of Object.entries(corners)){
  const bar=key.startsWith('front')?antiRollFrontNPerM:antiRollRearNPerM;
  const k=wheelRate(c.springRateNPerM,c.springMotionRatio)+c.bumpStopRateNPerM+c.droopStopRateNPerM+2*bar;
  const d=wheelRate(Math.max(c.compressionDamperNsPerM,c.reboundDamperNsPerM),c.damperMotionRatio);
  maxFrequency=Math.max(maxFrequency,Math.sqrt((k+c.verticalTyreRateNPerM)/c.unsprungMassKg));
  maxDampingRate=Math.max(maxDampingRate,(d+c.verticalTyreDampingNsPerM)/c.unsprungMassKg);
  kBody+=k;cBody+=d;kPitch+=k*c.xM**2;cPitch+=d*c.xM**2;kRoll+=k*c.yM**2;cRoll+=d*c.yM**2;
 }
 maxFrequency=Math.max(maxFrequency,Math.sqrt(kBody/sprungMassKg),Math.sqrt(kPitch/pitchInertiaKgM2),Math.sqrt(kRoll/rollInertiaKgM2));
 maxDampingRate=Math.max(maxDampingRate,cBody/sprungMassKg,cPitch/pitchInertiaKgM2,cRoll/rollInertiaKgM2);
 // Rigid beam roll modes can be stiffer than independent hub modes.
 for(const axle of ['front','rear']){
  if(axleLayouts[axle].layout==='independent')continue;
  const l=corners[axle+'Left'],r=corners[axle+'Right'],w=r.yM-l.yM;
  const total=l.unsprungMassKg+r.unsprungMassKg;
  const leftArm=-w*r.unsprungMassKg/total,rightArm=w*l.unsprungMassKg/total;
  let rollK=0,rollC=0;
  for(const [c,arm] of [[l,leftArm],[r,rightArm]]){
   rollK+=(wheelRate(c.springRateNPerM,c.springMotionRatio)+c.verticalTyreRateNPerM+c.bumpStopRateNPerM+c.droopStopRateNPerM)*arm**2;
   rollC+=(wheelRate(Math.max(c.compressionDamperNsPerM,c.reboundDamperNsPerM),c.damperMotionRatio)+c.verticalTyreDampingNsPerM)*arm**2;
  }
  rollK+=(axle==='front'?antiRollFrontNPerM:antiRollRearNPerM)*w*w;
  maxFrequency=Math.max(maxFrequency,Math.sqrt(rollK/axleLayouts[axle].axleRollInertiaKgM2));
  maxDampingRate=Math.max(maxDampingRate,rollC/axleLayouts[axle].axleRollInertiaKgM2);
 }
 const maxStepS=Math.min(.002,.12/maxFrequency,maxDampingRate===0?.002:.12/maxDampingRate);
 return Object.freeze({sprungMassKg,pitchInertiaKgM2,rollInertiaKgM2,corners:Object.freeze(corners),antiRollFrontNPerM,antiRollRearNPerM,axleLayouts,maxStepS});
}
export function initialSuspension(){
 return {heaveM:0,heaveVelocityMps:0,pitchRad:0,pitchRateRadS:0,rollRad:0,rollRateRadS:0,
  wheels:Object.fromEntries(WHEELS.map(key=>[key,{hubM:0,hubVelocityMps:0}]))};
}
function bodyAt(spec,s){
 // Small-angle reference geometry. Large-angle wheelstands need the full
 // rigid-body solver; report this instead of forcing the car level.
 const x=spec.xM,y=spec.yM;
 return {z:s.heaveM+x*s.pitchRad+y*s.rollRad,v:s.heaveVelocityMps+x*s.pitchRateRadS+y*s.rollRateRadS};
}
const roadAt=(input,key,t)=>{
 const r=input.road?.[key];if(!r)throw new RangeError('Missing '+key+' road sample');
 const velocityMps=finite(r.velocityMps,'road vertical velocity');
 return {heightM:finite(r.heightM,'road height')+velocityMps*t,velocityMps};
};
// External vertical force and pitch/roll moments come from the coupled
// force/moment balance (longitudinal road traction, aero, suspension
// geometry, etc.). Don't feed quasiStaticAxleLoads as extra tyre forces.
export function suspensionForces(spec,s,input,t=0){
 const response={};
 for(const key of WHEELS){
  const c=spec.corners[key],w=s.wheels[key],body=bodyAt(c,s),road=roadAt(input,key,t);
  const hubM=finite(w.hubM,'hub height'),hubVelocityMps=finite(w.hubVelocityMps,'hub velocity');
  const jounceM=hubM-body.z,jounceVelocityMps=hubVelocityMps-body.v;
  response[key]={jounceM,jounceVelocityMps,
   ...suspensionCornerForce(c,{jounceM,jounceVelocityMps,staticSpringN:c.staticSpringN}),
   ...cornerTyreNormal(c,c.staticNormalN,hubM,hubVelocityMps,road.heightM,road.velocityMps,input.tyreVertical?.[key])};
 }
 for(const [a,b,k] of [['frontLeft','frontRight',spec.antiRollFrontNPerM],['rearLeft','rearRight',spec.antiRollRearNPerM]]){
  const f=k*(response[a].jounceM-response[b].jounceM);
  response[a].forceN+=f;response[b].forceN-=f;
  response[a].antiRollForceN=f;response[b].antiRollForceN=-f;
 }
 let verticalN=finite(input.verticalForceN,'external vertical force')-spec.sprungMassKg*g;
 let pitchNm=finite(input.pitchMomentNm,'external pitching moment'),rollNm=finite(input.rollMomentNm,'external rolling moment');
 for(const key of WHEELS){const c=spec.corners[key],r=response[key];
  // Suspension linkage virtual-work coupling: force from longitudinal
  // road thrust acting through hub path, in jounce coordinates. Equal
  // and opposite on sprung body and unsprung assembly.
  const linkN=finite(input.linkForcesN?.[key]??0,'longitudinal link vertical reaction');
  r.linkForceN=linkN;
  const bodyForceN=r.forceN-linkN;
  verticalN+=bodyForceN;pitchNm+=c.xM*bodyForceN;rollNm+=c.yM*bodyForceN;
  r.hubAccelerationMps2=(r.normalLoadN-bodyForceN-c.unsprungMassKg*g)/c.unsprungMassKg;
 }
 const axleResponse={};
 for(const axle of ['front','rear']){
  const left=axle+'Left',right=axle+'Right',l=spec.corners[left],r=spec.corners[right];
  const coupling=axleVerticalAccelerations(spec.axleLayouts[axle],{leftForceN:response[left].hubAccelerationMps2*l.unsprungMassKg,
   rightForceN:response[right].hubAccelerationMps2*r.unsprungMassKg,leftMassKg:l.unsprungMassKg,rightMassKg:r.unsprungMassKg,trackWidthM:r.yM-l.yM});
  response[left].hubAccelerationMps2=coupling.leftMps2;response[right].hubAccelerationMps2=coupling.rightMps2;
  axleResponse[axle]=coupling;
 }
 const normalLoadsN=Object.fromEntries(WHEELS.map(key=>[key,response[key].normalLoadN]));
 const frontAirborne=!response.frontLeft.inContact&&!response.frontRight.inContact;
 const rearAirborne=!response.rearLeft.inContact&&!response.rearRight.inContact;
 return {corners:response,normalLoadsN,axleResponse,frontAirborne,rearAirborne,requiresLargeAngleSolver:Math.abs(s.pitchRad)>.25||Math.abs(s.rollRad)>.25,
  heaveAccelerationMps2:verticalN/spec.sprungMassKg,pitchAccelerationRadS2:pitchNm/spec.pitchInertiaKgM2,rollAccelerationRadS2:rollNm/spec.rollInertiaKgM2};
}
export function stepSuspension(spec,previous,input,dt){
 finite(dt,'suspension timestep',0,.1);
 for(const v of ['heaveM','heaveVelocityMps','pitchRad','pitchRateRadS','rollRad','rollRateRadS'])finite(previous[v],v);
 // Pressure or failure may change the wheel's vertical stiffness after
 // setup validation. Shorten the physics substep accordingly.
 let maxStepS=spec.maxStepS;
 for(const key of WHEELS){
  const current=input.tyreVertical?.[key];if(!current)continue;
  const c=spec.corners[key];
  const k=finite(current.verticalTyreRateNPerM,'current vertical stiffness',1);
  const d=finite(current.verticalTyreDampingNsPerM,'current vertical damping',0);
  maxStepS=Math.min(maxStepS,spec.maxStepS*Math.sqrt(c.verticalTyreRateNPerM/Math.max(k,c.verticalTyreRateNPerM)),
   d>c.verticalTyreDampingNsPerM?.12*c.unsprungMassKg/(d+wheelRate(Math.max(c.compressionDamperNsPerM,c.reboundDamperNsPerM),c.damperMotionRatio)):maxStepS);
 }
 const n=Math.max(1,Math.ceil(dt/maxStepS));
 if(n>10000)throw new RangeError('Suspension calibration too stiff for selected step');
 let s={...previous,wheels:Object.fromEntries(WHEELS.map(key=>[key,{...previous.wheels[key]}]))};
 const h=dt/n;
 for(let i=0;i<n;i++){
  const a=suspensionForces(spec,s,input,i*h);
  s.heaveVelocityMps+=a.heaveAccelerationMps2*h;s.heaveM+=s.heaveVelocityMps*h;
  s.pitchRateRadS+=a.pitchAccelerationRadS2*h;s.pitchRad+=s.pitchRateRadS*h;
  s.rollRateRadS+=a.rollAccelerationRadS2*h;s.rollRad+=s.rollRateRadS*h;
  for(const key of WHEELS){const w=s.wheels[key];w.hubVelocityMps+=a.corners[key].hubAccelerationMps2*h;w.hubM+=w.hubVelocityMps*h;}
 }
 return {state:s,...suspensionForces(spec,s,input,dt)};
}

// Optional wheelie-bar ground contact. Fixed attachment coordinate relative
// to body CG; uses exact pitch rotation and unilateral contact. A normal
// force behind the CG creates a nose-down pitch moment. A later full
// chassis integration applies it, never an artificial rear grip bonus.
export function wheelieBarContact(spec,state){
 const x=finite(spec.wheelAxleXFromCgM,'bar wheel x'),z=finite(spec.wheelAxleZFromCgM,'bar wheel z');
 if(x>=0)throw new RangeError('Wheelie bar must be behind CG');
 const radius=finite(spec.wheelRadiusM,'bar wheel radius',.001),pitch=finite(state.pitchRad,'body pitch');
 const xWorld=x*Math.cos(pitch)-z*Math.sin(pitch);
 const zWorld=finite(state.cgHeightM,'CG height')+x*Math.sin(pitch)+z*Math.cos(pitch);
 const contactVelocity=finite(state.cgVerticalVelocityMps,'CG vertical velocity')+xWorld*finite(state.pitchRateRadS,'pitch rate')-finite(state.roadVelocityMps,'road vertical velocity');
 const compressionM=radius+finite(state.roadHeightM,'road height')-zWorld;
 const stiffness=finite(spec.contactRateNPerM,'bar contact stiffness',1),damping=finite(spec.contactDampingNsPerM,'bar contact damping',0);
 const normalLoadN=compressionM>0?Math.max(0,stiffness*compressionM-damping*contactVelocity):0;
 return {inContact:compressionM>0,compressionM,normalLoadN,pitchMomentNm:xWorld*normalLoadN};
}
// Renderer contract: do not invent shake, launch lift or roll animations.
// The body and independently positioned/rotating wheels are driven from
// the authoritative interpolated simulation pose. The camera consumes the
// car position but keeps its approved fixed relative follow offset.
export function raceVehiclePose(suspensionResult,horizontal){
 const s=suspensionResult.state;
 const positionM={downtrack:finite(horizontal.distanceM,'downtrack position'),lateral:finite(horizontal.lateralM,'lateral position'),
  heave:finite(s.heaveM,'body heave')};
 const orientationRad={pitch:finite(s.pitchRad,'body pitch'),roll:finite(s.rollRad,'body roll'),yaw:finite(horizontal.yawRad,'body yaw')};
 const wheels=Object.fromEntries(WHEELS.map(key=>[key,{
  hubTravelM:finite(s.wheels[key].hubM,'wheel hub travel'),
  rotationRad:finite(horizontal.wheelRotationRad?.[key],'wheel rotation'),
  normalLoadN:finite(suspensionResult.normalLoadsN[key],'wheel normal load',0),
  inContact:suspensionResult.corners[key].inContact
 }]));
 return {positionM,orientationRad,wheels,frontAirborne:suspensionResult.frontAirborne,rearAirborne:suspensionResult.rearAirborne,
  requiresLargeAngleSolver:suspensionResult.requiresLargeAngleSolver};
}
