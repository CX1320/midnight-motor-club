// Planar rigid chassis (downtrack, lateral, yaw), four separate tyre
// contacts. Positive y/yaw = track right. Uses the vertical solver's actual
// wheel normal loads and the driveline/brakes' free wheel speeds. QTE is
// a separate, explicit arcade stability intervention, not altered grip.
import {WHEELS,tyreCombinedForce} from './tyre.mjs';
import {sandBedResistance} from './shutdown.mjs';
const finite=(x,label,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);return x;};
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
const rotate=(x,y,a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
export function definePlanarChassis(raw){
 const massKg=finite(raw.massKg,'chassis mass',.001),yawInertiaKgM2=finite(raw.yawInertiaKgM2,'yaw inertia',.001);
 const widthM=finite(raw.widthM,'body width',.01),lengthM=finite(raw.lengthM,'body length',.01);
 const corners={};
 for(const key of WHEELS){
  const c=raw.corners?.[key];if(!c)throw new RangeError('Missing '+key+' contact');
  const xM=finite(c.xM,'wheel x from CG'),yM=finite(c.yM,'wheel y from CG');
  if((key.startsWith('front')?xM<=0:xM>=0)||(key.endsWith('Left')?yM>=0:yM<=0))throw new RangeError('Incorrect wheel position');
  corners[key]=Object.freeze({xM,yM,wheelInertiaKgM2:finite(c.wheelInertiaKgM2,'wheel rotational inertia',1e-8),
   tyreHalfWidthM:finite(c.tyreHalfWidthM,'tyre half width',.001)});
 }
 return Object.freeze({massKg,yawInertiaKgM2,widthM,lengthM,bodyCenterXFromCgM:finite(raw.bodyCenterXFromCgM,'body centre x'),bodyCenterYFromCgM:finite(raw.bodyCenterYFromCgM,'body centre y'),
  corners:Object.freeze(corners)});
}
export function initialPlanarChassis(spec,{distanceM=0,lateralM=0,forwardSpeedMps=0,lateralVelocityMps=0,yawRad=0,yawRateRadS=0,wheelOmega}={}){
 return {distanceM:finite(distanceM,'distance'),lateralM:finite(lateralM,'lateral position'),forwardSpeedMps:finite(forwardSpeedMps,'forward speed'),
  lateralVelocityMps:finite(lateralVelocityMps,'side velocity'),lateralAccelerationMps2:0,yawRad:finite(yawRad,'yaw'),yawRateRadS:finite(yawRateRadS,'yaw rate'),
  lengthM:spec.lengthM,widthM:spec.widthM,bodyCenterXFromCgM:spec.bodyCenterXFromCgM,bodyCenterYFromCgM:spec.bodyCenterYFromCgM,
  wheelOmega:Object.fromEntries(WHEELS.map(w=>[w,finite(wheelOmega?.[w]??0,'wheel omega')])),
  wheelRotationRad:Object.fromEntries(WHEELS.map(w=>[w,0])),physicsTick:0};
}
export function wheelContactKinematics(chassis,s,key,headingOffsetRad){
 const c=chassis.corners[key],yaw=finite(s.yawRad,'yaw'),heading=yaw+finite(headingOffsetRad,'physical tyre heading offset');
 const [rx,ry]=rotate(c.xM,c.yM,yaw),ex=Math.cos(heading),ey=Math.sin(heading),nx=-ey,ny=ex;
 const vx=s.forwardSpeedMps-ry*s.yawRateRadS,vy=s.lateralVelocityMps+rx*s.yawRateRadS;
 return {rx,ry,ex,ey,nx,ny,vehicleSpeedMps:vx*ex+vy*ey,lateralVelocityMps:vx*nx+vy*ny,armX:cross(rx,ry,ex,ey),armY:cross(rx,ry,nx,ny)};
}
function roadAt(chassis,s,key,contact){
 const k=wheelContactKinematics(chassis,s,key,contact.headingOffsetRad);
 const input={...k,vehicleSpeedMps:k.vehicleSpeedMps+finite(contact.longitudinalVelocityOffsetMps??0,'hub path longitudinal velocity'),lateralVelocityMps:k.lateralVelocityMps,wheelOmega:s.wheelOmega[key],
  normalLoadN:contact.normalLoadN,gaugePressurePa:contact.gaugePressurePa,surfaceId:contact.surfaceId};
 return {k,road:tyreCombinedForce(contact.tyreSpec,contact.tyreState,input)};
}
// Exact energy change for a 2D impulse on chassis translation, yaw, and
// one wheel's spin. Clamp desired force impulse along its own direction
// to avoid numerically creating energy or overshooting the contact's
// dissipative optimum. Other contacts observe the updated velocities.
function applySandResistance(chassis,s,key,contact,dt){
 if(!contact.sandBed)return {worldX:0,worldY:0,angular:0,alongWheel:0,sandEnergyJ:0,sandForceN:0,sinkageM:0};
 const k=wheelContactKinematics(chassis,s,key,contact.headingOffsetRad);
 const vx=k.vehicleSpeedMps*k.ex+k.lateralVelocityMps*k.nx,vy=k.vehicleSpeedMps*k.ey+k.lateralVelocityMps*k.ny;
 const speed=Math.hypot(vx,vy);
 const f=sandBedResistance(contact.sandBed,{normalLoadN:contact.normalLoadN,contactAreaM2:contact.sandFootprint.areaM2,
   patchWidthM:contact.sandFootprint.effectiveWidthM,speedMps:speed});
 if(speed===0)return {worldX:0,worldY:0,angular:0,alongWheel:0,sandEnergyJ:0,sandForceN:0,sinkageM:f.sinkageM};
 const ex=vx/speed,ey=vy/speed,arm=cross(k.rx,k.ry,ex,ey),inv=1/chassis.massKg+arm*arm/chassis.yawInertiaKgM2;
 const j=Math.min(f.forceN*dt,speed/inv),worldX=-j*ex,worldY=-j*ey,angular=-j*arm;
 s.forwardSpeedMps+=worldX/chassis.massKg;s.lateralVelocityMps+=worldY/chassis.massKg;s.yawRateRadS+=angular/chassis.yawInertiaKgM2;
 return {worldX,worldY,angular,alongWheel:worldX*k.ex+worldY*k.ey,sandEnergyJ:Math.max(0,j*speed-.5*j*j*inv),sandForceN:j/dt,sinkageM:f.sinkageM};
}
function applyContact(chassis,s,key,contact,dt){
 const c=chassis.corners[key],mass=chassis.massKg,I=chassis.yawInertiaKgM2,Iw=c.wheelInertiaKgM2;
 let {k,road}=roadAt(chassis,s,key,contact);
 // Hysteretic rolling loss as a wheel torque, not a second longitudinal
 // tyre force. Cap at zero spin so it cannot reverse a stationary wheel.
 const beforeOmega=s.wheelOmega[key];
 const rollingImpulse=Math.sign(beforeOmega)*Math.min(Math.abs(beforeOmega)*Iw,road.rollingResistanceN*road.rollingRadiusM*dt);
 s.wheelOmega[key]-=rollingImpulse/Iw;
 const rollingLossJ=Math.max(0,.5*Iw*(beforeOmega**2-s.wheelOmega[key]**2));
 ({k,road}=roadAt(chassis,s,key,contact));
 const r=road.rollingRadiusM;
 const xx=1/mass+k.armX*k.armX/I+r*r/Iw,yy=1/mass+k.armY*k.armY/I,xy=k.armX*k.armY/I;
 let jx=road.longitudinalForceN*dt,jy=road.lateralForceN*dt;
 const sx=road.slipSpeedMps,sy=-k.lateralVelocityMps;
 const dot=jx*sx+jy*sy,quadratic=xx*jx*jx+2*xy*jx*jy+yy*jy*jy;
 const scale=quadratic>0?Math.max(0,Math.min(1,dot/quadratic)):0;
 jx*=scale;jy*=scale;
 const worldX=jx*k.ex+jy*k.nx,worldY=jx*k.ey+jy*k.ny;
 const angular=k.armX*jx+k.armY*jy;
 s.forwardSpeedMps+=worldX/mass;s.lateralVelocityMps+=worldY/mass;s.yawRateRadS+=angular/I;
 s.wheelOmega[key]-=r*jx/Iw;
 const frictionEnergyJ=Math.max(0,jx*sx+jy*sy-.5*(xx*jx*jx+2*xy*jx*jy+yy*jy*jy));
 const sand=applySandResistance(chassis,s,key,contact,dt);
 return {...road,longitudinalImpulseNs:jx+sand.alongWheel,impulseX:worldX+sand.worldX,impulseY:worldY+sand.worldY,
  angularImpulseNmS:angular+sand.angular,wheelReactionImpulseNmS:-r*jx,
  rollingLossJ,frictionEnergyJ,sandEnergyJ:sand.sandEnergyJ,sandForceN:sand.sandForceN,sinkageM:sand.sinkageM};
}
// Wheel speeds supplied as free (after drive/brake coupling) on every
// step. No additional torque injection here. Symmetric half passes reduce
// wheel processing bias; the complete coupled solver still needs iteration
// across contact, diff, shafts and suspension at a shared fixed timestep.
export function stepPlanarChassis(chassis,previous,input,dt){
 finite(dt,'planar timestep',1e-8,.01);
 const s={...previous,wheelOmega:{},wheelRotationRad:{...previous.wheelRotationRad}};
 for(const key of WHEELS){
  const c=input.contacts?.[key];if(!c)throw new RangeError('Missing '+key+' tyre contact');
  s.wheelOmega[key]=finite(c.freeWheelOmega,'free wheel speed');
 }
 s.forwardSpeedMps+=finite(input.externalForceXN,'external forward force')*dt/chassis.massKg;
 s.lateralVelocityMps+=finite(input.externalForceYN,'external lateral force')*dt/chassis.massKg;
 s.yawRateRadS+=finite(input.externalYawMomentNm,'external yaw moment')*dt/chassis.yawInertiaKgM2;
 const results={};
 const first=previous.physicsTick%2===0?[...WHEELS]:[...WHEELS].reverse(),second=[...first].reverse();
 for(const order of [first,second])for(const key of order){
  const current=applyContact(chassis,s,key,input.contacts[key],dt/2);
  const old=results[key];
  results[key]=old?{...current,...Object.fromEntries(['longitudinalImpulseNs','impulseX','impulseY','angularImpulseNmS','wheelReactionImpulseNmS','rollingLossJ','frictionEnergyJ','sandEnergyJ'].map(k=>[k,current[k]+old[k]])),sandForceN:Math.max(old.sandForceN,current.sandForceN),sinkageM:Math.max(old.sinkageM,current.sinkageM)}:current;
 }
 // Retain world velocity and unwrapped yaw; body pose and tyre slip are
 // calculated from the actual state without adding random movement.
 s.distanceM+=s.forwardSpeedMps*dt;s.lateralM+=s.lateralVelocityMps*dt;
 s.yawRad+=s.yawRateRadS*dt;
 s.lateralAccelerationMps2=(s.lateralVelocityMps-previous.lateralVelocityMps)/dt;
 s.physicsTick=previous.physicsTick+1;
 for(const key of WHEELS)s.wheelRotationRad[key]+=s.wheelOmega[key]*dt;
 return {state:s,contacts:results,wheelspin:Object.values(results).some(r=>r.wheelspin),
  lateralAccelerationMps2:s.lateralAccelerationMps2};
}
