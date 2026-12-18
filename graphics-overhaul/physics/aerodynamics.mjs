// SI, quasi-steady aerodynamics. All force/ moment coefficients are from
// a measured/estimated INSTALLED vehicle configuration. Do not add
// universal wing buffs or assume independent free-air wing coefficients
// describe a wing behind a specific body. No CFD simulation here.
const finite=(v,name,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+name);return v;};
const fields=['cd','cy','cl','cp','cr','cn'];
const axisNames=['yawRad','frontRideHeightM','rearRideHeightM'];
const axesMin=[-Math.PI,0,0],axesMax=[Math.PI,Infinity,Infinity];
const vec=(v,n)=>Object.fromEntries(['xM','yM','zM'].map(k=>[k,finite(v?.[k],n+' '+k)]));
const freezeArray=a=>Object.freeze(a);
// Buck saturation pressure above pure water, -20 to +50 C (NOAA
// handbook). Measured local atmospheric pressure, not sea-level corrected.
// Relative humidity as fraction. Ideal-gas mixture; no altitude double count.
export function moistAirDensity({temperatureC,stationPressurePa,relativeHumidity}){
 const t=finite(temperatureC,'air temperature',-20,50),p=finite(stationPressurePa,'station pressure',1),rh=finite(relativeHumidity,'relative humidity',0,1);
 const saturationPa=611.21*(1.0007+3.46e-8*p)*Math.exp(17.502*t/(240.97+t));
 const vaporPa=rh*saturationPa;
 if(vaporPa>=p)throw new RangeError('Water vapour exceeds ambient pressure');
 return (p-vaporPa)/(287.05*(t+273.15))+vaporPa/(461.495*(t+273.15));
}
// Exactly one rectangular calibration grid per force element. Wind-axis
// cd >=0, cy positive to the right of relative travel; cl positive up.
// Residual moment coefficients cp,cr,cn represent nose-up pitch, right-edge
// up roll, rightward yaw, respectively, about the specified origin. They
// must exclude the moment of the net force about that same origin.
export function defineAeroElement(raw,cgPositionM){
 if(typeof raw.id!=='string'||!raw.id)throw new RangeError('Missing aerodynamic element ID');
 const origin=vec(raw.originM,'force origin'),cg=vec(cgPositionM,'CG');
 const area=finite(raw.referenceAreaM2,'aero reference area',1e-6),length=finite(raw.referenceLengthM,'aero moment reference length',1e-6);
 const axes=Object.fromEntries(axisNames.map((k,i)=>{
  const axis=raw.axes?.[k];if(!Array.isArray(axis)||!axis.length)throw new RangeError('Missing '+k+' aerodynamic axis');
  const values=axis.map((v,j)=>{finite(v,k,axesMin[i],axesMax[i]);if(j&&v<=axis[j-1])throw new RangeError('Unordered '+k+' aerodynamic axis');return v;});
  return [k,freezeArray(values)];
 }));
 const count=axisNames.reduce((n,k)=>n*axes[k].length,1);
 if(!Array.isArray(raw.coefficients)||raw.coefficients.length!==count)throw new RangeError('Incomplete aerodynamic calibration grid');
 const coefficients=freezeArray(raw.coefficients.map(row=>Object.freeze(Object.fromEntries(fields.map(k=>[k,finite(row?.[k],k,k==='cd'?0:-Infinity)])))));
 if(typeof raw.calibrationSource!=='string'||!raw.calibrationSource.trim())throw new RangeError('Missing aerodynamic calibration provenance');
 return Object.freeze({id:raw.id,referenceAreaM2:area,referenceLengthM:length,axes:Object.freeze(axes),coefficients,calibrationSource:raw.calibrationSource,
  originFromCgM:Object.freeze(Object.fromEntries(Object.keys(origin).map(k=>[k,origin[k]-cg[k]])))});
}
export function defineAeroPackage(raw,cgPositionM){
 if(!Array.isArray(raw.elements)||!raw.elements.length)throw new RangeError('Missing installed aerodynamic calibration');
 if(typeof raw.id!=='string'||!raw.id)throw new RangeError('Missing aerodynamic package ID');
 const elements=raw.elements.map(e=>defineAeroElement(e,cgPositionM));
 if(new Set(elements.map(e=>e.id)).size!==elements.length)throw new RangeError('Duplicate aero force element');
 return Object.freeze({id:raw.id,elements:freezeArray(elements),frontReferenceRideHeightM:finite(raw.frontReferenceRideHeightM,'front reference ride height',0),
  rearReferenceRideHeightM:finite(raw.rearReferenceRideHeightM,'rear reference ride height',0)});
}
function bracket(axis,x){
 let lo=0,hi=axis.length-1;
 if(x<=axis[lo])return {a:lo,b:lo,f:0,clamped:x<axis[lo]-1e-10};
 if(x>=axis[hi])return {a:hi,b:hi,f:0,clamped:x>axis[hi]+1e-10};
 while(hi-lo>1){const mid=(hi+lo)>>1;if(x<axis[mid])hi=mid;else lo=mid;}
 return {a:lo,b:hi,f:(x-axis[lo])/(axis[hi]-axis[lo]),clamped:false};
}
// Flattened row order: yaw outermost, front ride height next, rear
// ride height innermost. Interpolate across all three axes. Outside data
// range saturate at measured edge, flag approximation (never extrapolate
// fictional anti-lift or huge downforce). Caller must record the warning.
export function interpolatedAeroCoefficients(element,pose){
 const brackets=axisNames.map(k=>bracket(element.axes[k],finite(pose[k],k))),[a,b,c]=brackets;
 const out=Object.fromEntries(fields.map(k=>[k,0]));
 const options=v=>v.a===v.b?[[v.a,1]]:[[v.a,1-v.f],[v.b,v.f]];
 for(const [i,wa] of options(a))for(const [j,wb] of options(b))for(const [k,wc] of options(c)){
  const row=element.coefficients[(i*element.axes.frontRideHeightM.length+j)*element.axes.rearRideHeightM.length+k],w=wa*wb*wc;
  for(const field of fields)out[field]+=row[field]*w;
 }
 return {...out,clampedAxes:axisNames.filter((_,i)=>brackets[i].clamped)};
}
const rotate=(x,y,yaw)=>[Math.cos(yaw)*x-Math.sin(yaw)*y,Math.sin(yaw)*x+Math.cos(yaw)*y];
// Horizontal relative velocity in track frame: wind is where the air is
// going, not the meteorological direction it comes from. The solver uses
// vehicle-relative airflow, so tailwind reduces drag and crosswind may
// cause actual side/yaw forces. Force moments are expressed about CG in
// body/world vertical axes (small pitch/roll assumption). Aero forces do
// not add grip directly; the suspension computes actual normal loads.
export function aerodynamicLoads(spec,pose,weather){
 const rho=moistAirDensity(weather);
 const vx=finite(pose.forwardSpeedMps,'forward velocity')-finite(weather.windDowntrackMps,'wind downtrack velocity');
 const vy=finite(pose.lateralVelocityMps,'lateral velocity')-finite(weather.windLateralMps,'wind lateral velocity');
 const yaw=finite(pose.yawRad,'body yaw'),[bx,by]=rotate(vx,vy,-yaw);
 const speed=Math.hypot(vx,vy),relativeYawRad=speed===0?0:Math.atan2(by,bx);
 const q=.5*rho*speed*speed,front=finite(pose.frontRideHeightM,'front ride height'),rear=finite(pose.rearRideHeightM,'rear ride height');
 const totals={forceXN:0,forceYN:0,verticalForceN:0,pitchMomentNm:0,rollMomentNm:0,yawMomentNm:0,dragN:0,dragPowerW:0};
 const elements={};let calibrationClamped=false;
 for(const e of spec.elements){
  const c=interpolatedAeroCoefficients(e,{yawRad:relativeYawRad,frontRideHeightM:front,rearRideHeightM:rear});
  const qa=q*e.referenceAreaM2,dragN=qa*c.cd,sideN=qa*c.cy,liftN=qa*c.cl;
  const ex=speed===0?0:vx/speed,ey=speed===0?0:vy/speed;
  const forceXN=-dragN*ex-sideN*ey,forceYN=-dragN*ey+sideN*ex;
  const [fx,fy]=rotate(forceXN,forceYN,-yaw),{xM:x,yM:y,zM:z}=e.originFromCgM,L=e.referenceLengthM;
  const loads={forceXN,forceYN,verticalForceN:liftN,
   pitchMomentNm:x*liftN-z*fx+qa*L*c.cp,rollMomentNm:y*liftN-z*fy+qa*L*c.cr,
   yawMomentNm:x*fy-y*fx+qa*L*c.cn,dragN,dragPowerW:dragN*speed};
  // q=0 means no load even if the current ride pose is outside the aero map.
  calibrationClamped ||= q>0&&c.clampedAxes.length>0;
  elements[e.id]={...loads,coefficients:c};
  for(const k of Object.keys(totals))totals[k]+=loads[k];
 }
 return {...totals,airDensityKgM3:rho,relativeAirSpeedMps:speed,relativeYawRad,dynamicPressurePa:q,calibrationClamped,elements};
}
// Select a whole installed calibration, with fitment and tuning keys from
// the existing resolved build. Do not continue using a stock map after
// swapping a body, wing or other aero-relevant component or changing its
// setting. Catalog must mark aero-affecting fitments; full installation map
// may contain multiple measured load elements, including front/rear wings.
export function resolveVehicleAerodynamics(build,packages,settings={}){
 if(!Array.isArray(packages)||!build?.mass?.center||!build?.chassis||!build?.fitted)throw new RangeError('Missing aero build/calibrations');
 const declared=build.chassis.aeroSlots??[];
 if(!Array.isArray(declared)||declared.some(x=>typeof x!=='string'||!Object.hasOwn(build.fitted,x)))throw new RangeError('Unknown aerodynamic fitment slot');
 const slots=[...new Set([...declared,...Object.keys(build.fitted).filter(k=>build.fitted[k].physics?.affectsAerodynamics===true)])].sort();
 const sameKeys=(a,b)=>Object.keys(a??{}).length===Object.keys(b??{}).length&&Object.keys(a??{}).every(k=>Object.hasOwn(b??{},k));
 for(const [k,v] of Object.entries(settings))finite(v,'aero adjustment '+k);
 const match=packages.filter(p=>p.vehicleId===build.vehicleId&&p.variantId===build.variantId&&p.vehicleRevision===build.revision&&
  sameKeys(p.partRevisions,Object.fromEntries(slots.map(k=>[k,null])))&&slots.every(k=>p.partRevisions[k]?.id===build.fitted[k].id&&p.partRevisions[k]?.revision===build.fitted[k].revision)&&
  sameKeys(p.settings,settings)&&Object.keys(settings).every(k=>p.settings[k]===settings[k]));
 if(match.length!==1)throw new RangeError('Missing or ambiguous installed aero calibration');
 return defineAeroPackage(match[0],build.mass.center);
}
// Convert sprung body motion to heights above the sampled road at each
// axle, based on the calibrated static ride-height reference. Small-angle
// vertical solver only; large pitch/roll and reverse-flow maps must be
// calibrated separately. Road sample height relative to reference ground.
export function aeroPoseFromChassis(spec,suspension,planar,vertical,road){
 const height=a=>{
  const l=a+'Left',r=a+'Right';
  const x=(suspension.corners[l].xM+suspension.corners[r].xM)/2,y=(suspension.corners[l].yM+suspension.corners[r].yM)/2;
  const z=(finite(road[l]?.heightM,'road height')+finite(road[r]?.heightM,'road height'))/2;
  return spec[a+'ReferenceRideHeightM']+vertical.heaveM+x*vertical.pitchRad+y*vertical.rollRad-z;
 };
 return {...planar,frontRideHeightM:height('front'),rearRideHeightM:height('rear')};
}
