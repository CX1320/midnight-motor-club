// Vertical axle coupling and differential-mount reaction. A rigid beam
// has shared heave/roll inertia; an independent axle has two free hubs.
// No assumption that a spool is a live axle (or vice versa).
const finite=(x,label,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);return x;};
export const AXLE_LAYOUTS=Object.freeze(['independent','live-axle','rigid-undriven']);
export function axleVerticalAccelerations(spec,{leftForceN,rightForceN,leftMassKg,rightMassKg,trackWidthM}){
 if(!AXLE_LAYOUTS.includes(spec.layout))throw new RangeError('Uncalibrated axle layout');
 finite(leftForceN,'left net wheel force');finite(rightForceN,'right net wheel force');
 finite(leftMassKg,'left scale unsprung share',.001);finite(rightMassKg,'right scale unsprung share',.001);
 const width=finite(trackWidthM,'track width',.001);
 if(spec.layout==='independent')return {leftMps2:leftForceN/leftMassKg,rightMps2:rightForceN/rightMassKg,axleHeaveMps2:null,axleRollRadS2:null};
 // The independent wheel mass fields are scale-equivalent shares for a
 // rigid assembly, whose CG may not be exactly midway between the wheels.
 const mass=leftMassKg+rightMassKg,rollI=finite(spec.axleRollInertiaKgM2,'beam roll inertia',1e-6);
 const leftArm=-width*rightMassKg/mass,rightArm=width*leftMassKg/mass;
 const heave=(leftForceN+rightForceN)/mass,roll=(leftArm*leftForceN+rightArm*rightForceN)/rollI;
 return {leftMps2:heave+leftArm*roll,rightMps2:heave+rightArm*roll,axleHeaveMps2:heave,axleRollRadS2:roll};
}
// A driven live axle carries the diff housing unsprung; IRS/front IFS
// generally carry the differential/transaxle on the sprung chassis.
// Explicitly validate the physical fitment, do not apply a mass twice.
export function defineAxleLayout(raw){
 if(!AXLE_LAYOUTS.includes(raw.layout))throw new RangeError('Unsupported axle layout');
 if(typeof raw.driven!=='boolean')throw new RangeError('Unverified axle drive configuration');
 if(raw.layout==='live-axle'&&!raw.driven||raw.layout==='rigid-undriven'&&raw.driven)throw new RangeError('Contradictory axle drive configuration');
 const differentialMount=raw.driven?(raw.layout==='live-axle'?'unsprung-housing':'sprung-chassis'):null;
 const axleRollInertiaKgM2=raw.layout==='independent'?null:finite(raw.axleRollInertiaKgM2,'beam roll inertia',1e-6);
 return Object.freeze({layout:raw.layout,driven:raw.driven,differentialMount,axleRollInertiaKgM2});
}
// Axle housing wrap (live axle) or compliant diff mount (IRS). External
// drive reaction from the actual pinion/axle torques; equal opposite
// spring/damper reaction must be applied to the body/links later. This
// single rotational mode is not yet full link or axle-tramp simulation.
export function axleMountReaction(spec,state,{driveReactionNm},dt){
 finite(dt,'mount step',0,.05);finite(driveReactionNm,'drive housing reaction');
 const I=finite(spec.rotationalInertiaKgM2,'housing inertia',1e-8);
 const k=finite(spec.stiffnessNmPerRad,'mount stiffness',0),c=finite(spec.dampingNmPerRadS,'mount damping',0);
 let angleRad=finite(state.angleRad,'housing wrap'),omegaRadS=finite(state.omegaRadS,'housing wrap rate');
 const hMax=Math.min(.002,k>0?.12*Math.sqrt(I/k):.002,c>0?.12*I/c:.002);
 const steps=Math.max(1,Math.ceil(dt/hMax));if(steps>10000)throw new RangeError('Mount calibration too stiff');
 let dissipatedEnergyJ=0;
 for(let i=0;i<steps;i++){
  const h=dt/steps,transmitted=k*angleRad+c*omegaRadS;
  dissipatedEnergyJ+=c*omegaRadS**2*h;
  omegaRadS+=(driveReactionNm-transmitted)/I*h;angleRad+=omegaRadS*h;
 }
 const transmittedMomentNm=k*angleRad+c*omegaRadS;
 return {angleRad,omegaRadS,transmittedMomentNm,elasticEnergyJ:.5*k*angleRad**2,dissipatedEnergyJ,
  overload:Math.abs(transmittedMomentNm)>finite(spec.designMomentNm,'mount design moment',0)};
}
