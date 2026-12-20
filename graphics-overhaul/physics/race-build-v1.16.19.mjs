// Trusted data assembler. All parts resolve through the fitted, revisioned
// vehicle snapshot; no car names or individual upgrade IDs in the solver.
import {resolveVehicleBuild,GRAVITY_MPS2 as g} from './vehicle-config.mjs';
import {resolveDamageManifest} from './component-damage.mjs';
import {createEngineConfig} from './engine-v1.16.19.mjs';
import {defineEngineEnvironment} from './engine-environment.mjs';
import {definePlanarChassis} from './chassis-planar.mjs';
import {defineSuspension} from './suspension.mjs';
import {defineCoupledLaunch} from './coupled-launch.mjs';
import {defineBrakeSystem} from './brakes-and-controls.mjs';
import {resolveVehicleAerodynamics} from './aerodynamics.mjs';
import {resolveVehicleParachutes} from './parachute.mjs';
import {definePowertrain} from './powertrain-v1.16.19.mjs';
import {WHEELS} from './tyre.mjs';
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const per=f=>Object.fromEntries(WHEELS.map(k=>[k,f(k)]));
const clone=v=>JSON.parse(JSON.stringify(v));
const read=(o,keys)=>{for(const k of keys){if(!o||!Object.hasOwn(o,k))throw new RangeError('Missing fitted physics field '+keys.join('.'));o=o[k];}return o;};
// A calibration recipe can reference named physics fields on fitted parts.
// Full engine/aero calibration may explicitly depend on combinations of
// fitted revisions; do not add generic horsepower percentages to internals.
export function resolveRaceRecipe(value,build){
 if(Array.isArray(value))return value.map(v=>resolveRaceRecipe(v,build));
 if(value&&typeof value==='object'){
  if(Object.hasOwn(value,'$slot')){
   if(typeof value.$slot!=='string'||!Array.isArray(value.path)||!value.path.every(s=>typeof s==='string')||!value.path.length)throw new RangeError('Invalid part field reference');
   return clone(read(read(build.fitted,[value.$slot]).physics,value.path));
  }
  if(Object.hasOwn(value,'$merge')){
   if(!Array.isArray(value.$merge)||!value.$merge.length)throw new RangeError('Invalid assembly merge');
   const components=value.$merge.map(v=>resolveRaceRecipe(v,build));
   if(components.some(v=>!v||typeof v!=='object'||Array.isArray(v)))throw new RangeError('Invalid assembly object');
   return Object.assign({},...components);
  }
  if(Object.hasOwn(value,'$variants')){
   const slots=value.slots;
   if(!Array.isArray(slots)||!slots.length||!Array.isArray(value.$variants))throw new RangeError('Missing combination calibration');
   const matches=value.$variants.filter(v=>Object.keys(v.parts??{}).length===slots.length&&slots.every(k=>{
    const p=read(build.fitted,[k]),r=v.parts[k];return r?.id===p.id&&r.revision===p.revision;
   }));
   if(matches.length!==1)throw new RangeError('No unique calibrated fitted combination: '+slots.join(', '));
   return resolveRaceRecipe(matches[0].value,build);
  }
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolveRaceRecipe(v,build)]));
 }
 return value;
}
// All geometry is absolute in the trusted vehicle datum, not pixels.
// Derive total/sprung CG and inertia from installed masses; the provisional
// static cross-weight assumption distributes sprung lateral load on each
// axle according to its measured left/right track width. No fixed stock
// mass or duplicate fitted mass, and no guessed unknown inertia.
export function assembleRaceChassis(build,{geometry,suspension,wheels}){
 const {massKg,center,inertiaKgM2}=build.mass;
 for(const axis of ['pitch','roll','yaw'])finite(inertiaKgM2[axis],axis+' installed inertia',.001);
 const c=geometry.corners,unsprungMass= WHEELS.reduce((sum,k)=>sum+finite(suspension.corners[k].unsprungMassKg,'unsprung mass',.001),0);
 const sprungMassKg=finite(massKg-unsprungMass,'sprung mass',.001);
 const hub=per(k=>{const p=c[k],z=finite(suspension.corners[k].unsprungCenterZM,'unsprung centre height',0);return {xM:finite(p.xM,'wheel location'),yM:finite(p.yM,'wheel location'),zM:z};});
 const sprungCenter=Object.fromEntries(['xM','yM','zM'].map(axis=>[axis,(massKg*center[axis]-WHEELS.reduce((n,k)=>n+suspension.corners[k].unsprungMassKg*hub[k][axis],0))/sprungMassKg]));
 const inertia=(axis,axes)=>{
  const total=inertiaKgM2[axis];
  const corner= WHEELS.reduce((sum,k)=>sum+finite(suspension.corners[k].unsprungInertiaKgM2?.[axis],'unsprung '+axis+' inertia',0)+suspension.corners[k].unsprungMassKg*axes.reduce((n,a)=>n+(hub[k][a]-center[a])**2,0),0);
  return finite(total-corner-sprungMassKg*axes.reduce((n,a)=>n+(sprungCenter[a]-center[a])**2,0),'sprung '+axis+' inertia',.001);
 };
 const front=c.frontLeft.xM,rear=c.rearLeft.xM;
 if(Math.abs(front-c.frontRight.xM)>1e-6||Math.abs(rear-c.rearRight.xM)>1e-6)throw new RangeError('Staggered axle geometry needs additional calibration');
 const frontShare=finite((sprungCenter.xM-rear)/(front-rear),'sprung front share',0,1);
 const corners=per(k=>{
  const a=k.startsWith('front')?'front':'rear';
  const left=c[a+'Left'].yM,right=c[a+'Right'].yM;
  const rightShare=finite((sprungCenter.yM-left)/(right-left),'sprung lateral share',0,1);
  const loadShare=(a==='front'?frontShare:1-frontShare)*(k.endsWith('Right')?rightShare:1-rightShare);
  return {...suspension.corners[k],xM:c[k].xM-sprungCenter.xM,yM:c[k].yM-sprungCenter.yM,staticNormalN:g*(sprungMassKg*loadShare+suspension.corners[k].unsprungMassKg)};
 });
 const planar=definePlanarChassis({massKg,yawInertiaKgM2:inertiaKgM2.yaw,widthM:geometry.widthM,lengthM:geometry.lengthM,
  bodyCenterXFromCgM:geometry.bodyCenterM.xM-center.xM,bodyCenterYFromCgM:geometry.bodyCenterM.yM-center.yM,
  corners:per(k=>({xM:c[k].xM-center.xM,yM:c[k].yM-center.yM,wheelInertiaKgM2:wheels[k].rimInertiaKgM2+wheels[k].beltInertiaKgM2,tyreHalfWidthM:wheels[k].tyreHalfWidthM}))});
 return {chassis:planar,suspension:defineSuspension({...suspension,corners,sprungMassKg,pitchInertiaKgM2:inertia('pitch',['xM','zM']),rollInertiaKgM2:inertia('roll',['yM','zM'])}),cgHeightM:center.zM};
}
// Assembly uses the same immutable part catalog as inventory and damage.
// Course, weather and input/SC policies are separate, not vehicle buffs.
export function assembleRaceBuild({vehicle,plate,parts,installed,recipe,shutdownCourse,aeroPackages,aeroSettings}){
 if(typeof plate!=='string'||!(/^[A-Z]{3}-[0-9]{3}$/).test(plate))throw new RangeError('Missing registered vehicle identity');
 const build=resolveVehicleBuild(vehicle,parts,installed);
 const r=resolveRaceRecipe(recipe,build);
 const geometry=assembleRaceChassis(build,r);
 const launch=defineCoupledLaunch({...geometry,wheels:r.wheels,axles:r.axles,
  aero:resolveVehicleAerodynamics(build,aeroPackages,aeroSettings),parachutes:resolveVehicleParachutes(build),
  brakeSystem:defineBrakeSystem(r.brakes),shutdownCourse,maxStepS:r.maxStepS,integrationSafety:r.integrationSafety});
 const engine=createEngineConfig(r.engine),environment=defineEngineEnvironment(r.engineEnvironment);
 return {build,plate,launch,engine,environment,powertrain:definePowertrain({engine,transmission:r.transmission,launch}),
  tyreDefinitions:r.tyreDefinitions,damageManifest:Object.freeze({...resolveDamageManifest(build,parts),vehicleId:plate,modelId:build.vehicleId}),damageBindings:r.damageBindings,
  differentialThermal:r.differentialThermal};
}
