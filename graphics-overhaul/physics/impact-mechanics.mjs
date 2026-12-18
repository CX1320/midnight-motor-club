// Reduced planar rigid-body collision impulse with a fixed boundary.
// Not a deformable-body crash FEM or injury model. Restitution, friction
// and energy routing are explicit barrier/vehicle calibration data.
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
function atContact(previous,next,event){
 const f=finite(event.fraction,'impact fraction',0,1),pose={...next};
 for(const key of ['distanceM','lateralM','forwardSpeedMps','lateralVelocityMps','yawRad','yawRateRadS']){
  pose[key]=finite(previous[key],'previous '+key)+(finite(next[key],'next '+key)-previous[key])*f;
 }
 for(const key of ['wheelOmega','wheelRotationRad'])if(previous[key]&&next[key])pose[key]=Object.fromEntries(Object.keys(next[key]).map(k=>[k,previous[key][k]+(next[key][k]-previous[key][k])*f]));
 return pose;
}
export function impactRegion(chassis,event){
 const p=event.contactPointBodyM;
 const x=p.xM-(chassis.bodyCenterXFromCgM??0),y=p.yM-(chassis.bodyCenterYFromCgM??0);
 const fore=Math.abs(x)>chassis.lengthM*.05?(x>0?'front':'rear'):'';
 const side=Math.abs(y)>chassis.widthM*.05?(y>0?'right':'left'):'';
 return fore&&side?fore+'-'+side:fore||side||(event.side==='end'?'front':event.side);
}
export function resolveCrashImpact(chassis,previous,next,event,material){
 if(!['wall','end-arrestor','grass'].includes(event.kind))throw new RangeError('Not a crash event');
 const pose=atContact(previous,next,event),region=impactRegion(chassis,event);
 const empty={vehicle:pose,region,dissipatedEnergyJ:0,vehicleAbsorbedEnergyJ:0,normalImpulseNs:0,tangentialImpulseNs:0,remainingStepFraction:1-event.fraction};
 // Grass entry is a crash under MMC rules, but it is not a solid wall.
 // Surface/tyre loads determine later damage; no arbitrary impact impulse.
 if(event.kind==='grass')return {...empty,needsOffTrackSurfaceResponse:true};
 const e=finite(material?.restitution,'boundary restitution',0,1),mu=finite(material?.friction,'boundary friction',0),energyFraction=finite(material?.vehicleEnergyFraction,'vehicle energy fraction',0,1);
 const m=finite(chassis.massKg,'vehicle mass',.001),I=finite(chassis.yawInertiaKgM2,'yaw inertia',.001);
 const nx=finite(event.outwardNormal?.x,'normal x'),ny=finite(event.outwardNormal?.y,'normal y');
 if(Math.abs(Math.hypot(nx,ny)-1)>1e-8)throw new RangeError('Invalid contact normal');
 const tx=-ny,ty=nx,p=event.contactPointBodyM,c=Math.cos(pose.yawRad),s=Math.sin(pose.yawRad);
 const rx=p.xM*c-p.yM*s,ry=p.xM*s+p.yM*c;
 const armN=cross(rx,ry,nx,ny),armT=cross(rx,ry,tx,ty);
 const cvx=pose.forwardSpeedMps-ry*pose.yawRateRadS,cvy=pose.lateralVelocityMps+rx*pose.yawRateRadS;
 const vn=cvx*nx+cvy*ny,vt=cvx*tx+cvy*ty;
 if(vn<=0)return empty;
 const nn=1/m+armN**2/I,tt=1/m+armT**2/I,nt=armN*armT/I;
 // Solve normal restitution first, then project tangential impulse onto
 // Coulomb cone while maintaining the same post-impact normal velocity.
 const normalMagnitude=(1+e)*vn/nn,coupling=nt/nn,vt0=vt-nt*normalMagnitude,eff=tt-nt*coupling;
 const desired=-vt0/eff,sign=Math.sign(desired);
 const coneDenom=1-mu*coupling*sign;
 const cap=coneDenom>0?mu*normalMagnitude/coneDenom:Infinity;
 const positiveNormalCap=coupling*sign<0?normalMagnitude/(-coupling*sign):Infinity;
 const jt=sign*Math.min(Math.abs(desired),cap,positiveNormalCap);
 const jn=-normalMagnitude-coupling*jt;
 const jx=jn*nx+jt*tx,jy=jn*ny+jt*ty;
 const initial=.5*m*(pose.forwardSpeedMps**2+pose.lateralVelocityMps**2)+.5*I*pose.yawRateRadS**2;
 const vehicle={...pose,forwardSpeedMps:pose.forwardSpeedMps+jx/m,lateralVelocityMps:pose.lateralVelocityMps+jy/m,
  yawRateRadS:pose.yawRateRadS+(armN*jn+armT*jt)/I};
 const final=.5*m*(vehicle.forwardSpeedMps**2+vehicle.lateralVelocityMps**2)+.5*I*vehicle.yawRateRadS**2;
 if(final>initial+Math.max(1e-7,initial*1e-10))throw new RangeError('Impact created energy');
 const lost=Math.max(0,initial-final);
 return {...empty,vehicle,normalImpulseNs:-jn,tangentialImpulseNs:jt,dissipatedEnergyJ:lost,vehicleAbsorbedEnergyJ:lost*energyFraction};
}
