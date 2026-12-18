// Drag racing parachute foundation; calibrated installed chute(s) and
// optional automatic release hardware. Manual release always remains
// available, including with the automatic upgrade. Values are SI.
import {moistAirDensity} from './aerodynamics.mjs';
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function curve(points,n,min=0,max=Infinity){
 if(!Array.isArray(points)||points.length<2||points[0][0]!==0||points.at(-1)[0]!==1)throw new RangeError('Incomplete '+n+' calibration');
 return Object.freeze(points.map((p,i)=>{
  if(!Array.isArray(p)||p.length!==2||i&&p[0]<=points[i-1][0])throw new RangeError('Unordered '+n+' calibration');
  return Object.freeze([finite(p[0],n+' fraction',0,1),finite(p[1],n+' response',min,max)]);
 }));
}
function sample(points,x){
 for(let i=1;i<points.length;i++)if(x<=points[i][0]){
  const [a,y]=points[i-1],[b,z]=points[i];return y+(z-y)*(x-a)/(b-a);
 }
 return points.at(-1)[1];
}
export function defineParachuteSystem(raw,cgPositionM){
 if(!Array.isArray(raw?.chutes)||raw.chutes.length>2)throw new RangeError('Invalid fitted chutes');
 const chutes=raw.chutes.map(c=>{
  if(!c.id||typeof c.id!=='string'||!c.calibrationSource)throw new RangeError('Missing chute ID/calibration');
  const mountFromCgM=Object.freeze(Object.fromEntries(['xM','yM','zM'].map(k=>[k,finite(c.mountM?.[k],'chute mount '+k)-finite(cgPositionM?.[k],'CG '+k)])));
  if(mountFromCgM.xM>=0)throw new RangeError('Chute mount must be aft of CG');
  const inflateCurve=curve(c.inflationForceByProgress,'chute inflation force');
  if(inflateCurve[0][1]!==0||inflateCurve.at(-1)[1]!==1)throw new RangeError('Chute inflation curve must start at zero and finish at one');
  const strength=curve(c.strengthByCondition,'chute strength',0,1);
  if(strength[0][1]!==0)throw new RangeError('Failed chute has no strength');
  const minimumInflationAirSpeedMps=finite(c.minimumInflationAirSpeedMps,'minimum inflation speed',.001);
  return Object.freeze({id:c.id,calibrationSource:c.calibrationSource,mountFromCgM,inflateCurve,strength,
   dragAreaM2:finite(c.dragAreaM2,'fully inflated effective CdA',.001),
   releaseDelayS:finite(c.releaseDelayS,'release/sequence latency',0),
   lineStretchDistanceM:finite(c.lineStretchDistanceM,'line stretch airflow distance',0),
   inflationDistanceM:finite(c.inflationDistanceM,'canopy fill airflow distance',.001),
   minimumInflationAirSpeedMps,minimumSustainAirSpeedMps:finite(c.minimumSustainAirSpeedMps,'minimum sustain speed',0,minimumInflationAirSpeedMps),
   tetherElevationRad:finite(c.tetherElevationRad,'calibrated tether angle',-.6,.6),
   canopyUltimateLoadN:finite(c.canopyUltimateLoadN,'canopy ultimate tension',.001),
   mountUltimateLoadN:finite(c.mountUltimateLoadN,'mount ultimate tension',.001)});
 });
 if(new Set(chutes.map(c=>c.id)).size!==chutes.length)throw new RangeError('Duplicate parachute');
 // This object is provided only by the trusted installed upgrade resolver,
 // never from the user's control flags. Automatic release at the finish
 // when enabled, with the hardware's calibrated delay and speed gate.
 const a=raw.autoRelease;
 const autoRelease=a==null?null:Object.freeze({partId:typeof a.partId==='string'&&a.partId?a.partId:(()=>{throw new RangeError('Missing auto release upgrade');})(),
  delayAfterFinishS:finite(a.delayAfterFinishS,'automatic release delay',0),
  minimumGroundSpeedMps:finite(a.minimumGroundSpeedMps,'automatic release speed',0)});
 return Object.freeze({chutes:Object.freeze(chutes),autoRelease});
}
// Resolve only actual fitted parts from the existing immutable build
// snapshot. Each parachuteInstallation is installed geometry/calibration,
// including unique local IDs and mount coordinates on this chassis.
// Account/parts-shop and condition storage must supply this snapshot.
export function resolveVehicleParachutes(build){
 if(!build?.fitted||!build.mass?.center)throw new RangeError('Missing fitted vehicle build');
 const chutes=[];let autoRelease=null;
 for(const [slot,part] of Object.entries(build.fitted)){
  const installation=part.physics?.parachuteInstallation;
  if(installation!=null){
   if(!Array.isArray(installation))throw new RangeError('Invalid fitted chute installation');
   for(const c of installation){if(typeof c.id!=='string'||!c.id)throw new RangeError('Missing fitted chute ID');chutes.push({...c,id:slot+':'+c.id});}
  }
  const auto=part.physics?.automaticChuteRelease;
  if(auto!=null){
   if(autoRelease!==null)throw new RangeError('Multiple automatic release controllers');
   autoRelease={...auto,partId:part.id};
  }
 }
 return defineParachuteSystem({chutes,autoRelease},build.mass.center);
}
export function initialParachutes(spec,conditions={}){
 return {leverPulled:false,releaseSource:null,finishSeen:false,timeSinceFinishS:0,canopies:Object.fromEntries(spec.chutes.map(c=>[c.id,{
  phase:'packed',condition:finite(conditions[c.id],'saved chute condition',0,1),ageS:0,airTravelM:0,peakTensionN:0,failedReason:null}]))};
}
const rotate=(x,y,a)=>[Math.cos(a)*x-Math.sin(a)*y,Math.sin(a)*x+Math.cos(a)*y];
export function stepParachutes(spec,previous,{active,manualDeploy,autoArmed,finishCrossed,pose,weather},dt){
 finite(dt,'chute step',1e-8,.05);
 const state={...previous,canopies:{...previous.canopies}};
 const groundSpeed=Math.hypot(finite(pose.forwardSpeedMps,'forward speed'),finite(pose.lateralVelocityMps,'lateral speed'));
 const rho=moistAirDensity(weather),vx=pose.forwardSpeedMps-finite(weather.windDowntrackMps,'wind x'),vy=pose.lateralVelocityMps-finite(weather.windLateralMps,'wind y');
 const speed=Math.hypot(vx,vy),q=.5*rho*speed*speed;
 if(finishCrossed)state.finishSeen=true;
 const autoTime=state.finishSeen?state.timeSinceFinishS:0;
 if(state.finishSeen&&active)state.timeSinceFinishS+=dt;
 if(active&&!state.leverPulled&&spec.chutes.length){
  const automatic=spec.autoRelease&&autoArmed===true&&state.finishSeen&&autoTime>=spec.autoRelease.delayAfterFinishS&&groundSpeed>=spec.autoRelease.minimumGroundSpeedMps;
  if(manualDeploy===true||automatic){
   state.leverPulled=true;state.releaseSource=manualDeploy===true?'manual':'automatic';
  }
 }
 const loads={forceXN:0,forceYN:0,verticalForceN:0,pitchMomentNm:0,rollMomentNm:0,yawMomentNm:0};
 const events=[],canopyLoads={};
 for(const c of spec.chutes){
  const old=previous.canopies[c.id];if(!old)throw new RangeError('Missing packed chute state');
  const s={...old};state.canopies[c.id]=s;
  let tensionN=0,appliedHorizontalN=0,progress=0;
  if(state.leverPulled&&active&&s.phase!=='failed'){
   if(s.phase==='packed'){s.phase='releasing';events.push({id:c.id,kind:'released'});}
   const before=s.ageS;s.ageS+=dt;
   const available=Math.max(0,s.ageS-c.releaseDelayS)-Math.max(0,before-c.releaseDelayS);
   if(available>0){
    if((s.phase==='open'||s.phase==='inflating')&&speed<c.minimumSustainAirSpeedMps){s.phase='collapsed';s.airTravelM=c.lineStretchDistanceM;}
    if(s.phase==='collapsed'&&speed>=c.minimumInflationAirSpeedMps)s.phase='inflating';
    if(s.phase!=='collapsed'&&s.phase!=='open'&&speed>=c.minimumInflationAirSpeedMps)s.airTravelM+=speed*available;
    progress=clamp((s.airTravelM-c.lineStretchDistanceM)/c.inflationDistanceM,0,1);
    if(s.phase!=='collapsed')s.phase=progress>=1?'open':s.airTravelM>=c.lineStretchDistanceM&&s.airTravelM>0?'inflating':'streaming';
    if(s.phase!=='collapsed'){
     const horizontalN=q*c.dragAreaM2*sample(c.inflateCurve,progress);
     tensionN=horizontalN/Math.cos(c.tetherElevationRad);
     s.peakTensionN=Math.max(s.peakTensionN,tensionN);
     const strengthN=c.canopyUltimateLoadN*sample(c.strength,s.condition);
     if(tensionN>Math.min(strengthN,c.mountUltimateLoadN)){
      s.phase='failed';s.failedReason=c.mountUltimateLoadN<strengthN?'mount':'canopy';
      events.push({id:c.id,kind:'failed',reason:s.failedReason,predictedTensionN:tensionN});
      // Simplified rupture: no sustained pull from a broken chute.
      // Substep transient opening shock before rupture is not resolved.
     }else appliedHorizontalN=horizontalN;
    }
   }
  }
  if(appliedHorizontalN>0&&speed>0){
   const fx=-appliedHorizontalN*vx/speed,fy=-appliedHorizontalN*vy/speed,fz=appliedHorizontalN*Math.tan(c.tetherElevationRad);
   const [bx,by]=rotate(fx,fy,-finite(pose.yawRad,'chassis yaw')),{xM:x,yM:y,zM:z}=c.mountFromCgM;
   loads.forceXN+=fx;loads.forceYN+=fy;loads.verticalForceN+=fz;
   loads.pitchMomentNm+=x*fz-z*bx;loads.rollMomentNm+=y*fz-z*by;loads.yawMomentNm+=x*by-y*bx;
  }
  canopyLoads[c.id]={phase:s.phase,progress,tensionN,appliedHorizontalN};
 }
 return {state,...loads,canopyLoads,events,relativeAirSpeedMps:speed};
}
