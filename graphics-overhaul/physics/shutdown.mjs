// Course and granular arrestor contract. Sand is a real contact surface,
// not a magic stop trigger. Calibrate fitted tyre/bed coefficients from
// appropriate measured data; truck escape-ramp data cannot be blindly
// substituted for a drag car on a particular sand/gravel bed.
import {trackAt} from './vehicle-config.mjs';
const finite=(x,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+n);return x;};
export function defineSandBed(raw){
 if(!raw.calibrationSource)throw new RangeError('Missing bed calibration source');
 const depthM=finite(raw.depthM,'sand depth',.001);
 const points=raw.sinkageByContactStressPa;
 if(!Array.isArray(points)||points.length<2)throw new RangeError('Missing tyre sinkage calibration');
 const sinkage=points.map(([s,d],i)=>{finite(s,'contact stress',0);finite(d,'sinkage',0,depthM);
  if(i&&s<=points[i-1][0])throw new RangeError('Invalid sinkage calibration');return Object.freeze([s,d]);});
 return Object.freeze({depthM,sinkage:Object.freeze(sinkage),bulkDensityKgM3:finite(raw.bulkDensityKgM3,'granular density',.001),
  quasiStaticResistanceCoefficient:finite(raw.quasiStaticResistanceCoefficient,'bed resistance',0),
  inertialDragCoefficient:finite(raw.inertialDragCoefficient,'bed inertial resistance',0),calibrationSource:raw.calibrationSource});
}
function sinkageAt(bed,stress){
 const p=bed.sinkage;
 if(stress<=p[0][0])return p[0][1];
 for(let i=1;i<p.length;i++)if(stress<=p[i][0]){
  const [a,x]=p[i-1],[b,y]=p[i];return x+(y-x)*(stress-a)/(b-a);
 }
 return p.at(-1)[1];
}
// Reduced rolling/ploughing model; separately measured *additional*
// resistance above the sand surface's tyre rolling-resistance profile.
// Depth/pressure footprint affects sinkage; dynamic resistance scales
// with swept frontal area and speed squared, in addition to load drag.
export function sandBedResistance(bed,{normalLoadN,contactAreaM2,patchWidthM,speedMps}){
 const n=finite(normalLoadN,'wheel load',0),speed=finite(speedMps,'wheel ground speed',0);
 const area=finite(contactAreaM2,'patch area',0),width=finite(patchWidthM,'patch width',.001);
 if(n===0||speed===0)return {forceN:0,sinkageM:n===0?0:sinkageAt(bed,n/Math.max(area,1e-9))};
 if(area<=0)throw new RangeError('Loaded wheel requires positive footprint');
 const sinkageM=sinkageAt(bed,n/area);
 const staticN=n*bed.quasiStaticResistanceCoefficient;
 const inertialN=.5*bed.bulkDensityKgM3*bed.inertialDragCoefficient*width*sinkageM*speed**2;
 return {forceN:staticN+inertialN,sinkageM,staticN,inertialN};
}
export function defineShutdownCourse({track,finishSensorXFromCgM,sandBeds,stopSpeedMps,stopYawRateRadS,stopDwellS}){
 if(!track?.segments?.length||!track.lanes?.length)throw new RangeError('Missing track');
 const sandStartM=track.timedLengthM+track.shutdownLengthM;
 const tail=track.segments.filter(s=>s.toM>sandStartM);
 if(!tail.length||tail[0].fromM!==sandStartM||tail.some(s=>s.zone!=='trap'))throw new RangeError('Track requires terminal trap zone');
 const beds={};
 for(const s of tail)beds[s.surfaceId]=defineSandBed(sandBeds?.[s.surfaceId]??{});
 return Object.freeze({track,sandStartM,beds:Object.freeze(beds),finishSensorXFromCgM:finite(finishSensorXFromCgM,'timing sensor offset',0),
  stopSpeedMps:finite(stopSpeedMps,'stopped speed tolerance',.001),stopYawRateRadS:finite(stopYawRateRadS,'stopped yaw tolerance',.001),stopDwellS:finite(stopDwellS,'stopped dwell',.001)});
}
export function shutdownWheelSurface(course,pose,corner,laneId){
 const d=pose.distanceM+Math.cos(pose.yawRad)*corner.xM-Math.sin(pose.yawRad)*corner.yM;
 // The front wheels may reach sand before the CG; retain the last
 // surface after the terminal line for any residual impact integration.
 const sample=trackAt(course.track,Math.max(0,Math.min(course.track.endM,d)),laneId);
 return {surfaceId:sample.surfaceId,zone:sample.zone,bed:sample.zone==='trap'?course.beds[sample.surfaceId]:null};
}
export function finishSensorCrossed(course,pose){
 return pose.distanceM+course.finishSensorXFromCgM*Math.cos(pose.yawRad)>=course.track.timedLengthM;
}
export function initialShutdown(){return {finished:false,trapEntered:false,trapEntrySpeedMps:null,trapWorkJ:0,peakTrapForceN:0,stationaryS:0,stopped:false};}
export function advanceShutdown(course,previous,{pose,finishCrossed,inSand,trapWorkJ,peakTrapForceN,wheelRimSpeedMps},dt){
 finite(dt,'shutdown tick',1e-8,.05);
 const state={...previous};
 state.finished||=finishCrossed===true||finishSensorCrossed(course,pose);
 if(inSand&&!state.trapEntered){state.trapEntered=true;state.trapEntrySpeedMps=Math.hypot(pose.forwardSpeedMps,pose.lateralVelocityMps);}
 state.trapWorkJ+=finite(trapWorkJ,'sand dissipation work',0);
 state.peakTrapForceN=Math.max(state.peakTrapForceN,finite(peakTrapForceN,'sand force',0));
 const stopped=state.finished&&Math.hypot(pose.forwardSpeedMps,pose.lateralVelocityMps)<=course.stopSpeedMps&&Math.abs(pose.yawRateRadS)<=course.stopYawRateRadS&&
  finite(wheelRimSpeedMps,'maximum wheel rim speed',0)<=course.stopSpeedMps;
 state.stationaryS=stopped?state.stationaryS+dt:0;
 state.stopped=state.stationaryS>=course.stopDwellS;
 return state;
}
