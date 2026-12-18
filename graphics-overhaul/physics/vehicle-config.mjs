// Data-only build and track contracts. No vehicle-specific branches in the
// solver; no account writes or shop price/fitment authority in this module.
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const id=(v,n)=>{if(typeof v!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(v))throw new RangeError('Invalid '+n);return v;};
const own=(obj,k)=>Object.hasOwn(obj,k)?obj[k]:undefined;
const clone=v=>JSON.parse(JSON.stringify(v));
function freezeTree(v){if(v&&typeof v==='object'){for(const value of Object.values(v))freezeTree(value);Object.freeze(v);}return v;}
export const GRAVITY_MPS2=9.80665;
// Mount coordinates in vehicle space: x forward from rear axle, y right,
// z above reference ground, metres. Local inertias are around each actual
// component's centre, aligned with the body axes. A null means unverified.
export function massProperties(components){
 if(!Array.isArray(components)||!components.length)throw new RangeError('Missing mass components');
 const axes=['xM','yM','zM'];
 const items=components.map((p,i)=>{
  const massKg=finite(p.massKg,'part mass '+i,0);
  const position=Object.fromEntries(axes.map(a=>[a,finite(p.position?.[a],'mount '+a)]));
  const inertia={};
  for(const axis of ['roll','pitch','yaw']){
   const value=p.inertiaKgM2?.[axis];
   inertia[axis]=value==null?null:finite(value,axis+' component inertia',0);
  }
  return {massKg,position,inertia};
 });
 const total=items.reduce((s,p)=>s+p.massKg,0);
 finite(total,'total mass',.001);
 const center=Object.fromEntries(axes.map(a=>[a,items.reduce((s,p)=>s+p.massKg*p.position[a],0)/total]));
 const planes={roll:['yM','zM'],pitch:['xM','zM'],yaw:['xM','yM']};
 const inertiaKgM2=Object.fromEntries(Object.entries(planes).map(([key,pair])=>[key,items.some(p=>p.inertia[key]===null&&p.massKg>0)?null:
  items.reduce((s,p)=>s+(p.inertia[key]??0)+p.massKg*pair.reduce((r,a)=>r+(p.position[a]-center[a])**2,0),0)]));
 return {massKg:total,center,inertiaKgM2};
}
// A catalog slot identifies one fitted component, never "base part PLUS
// replacement". Parts declare category, supported platform and a per-slot
// fitment mount. Variants can use different factory component IDs.
export function resolveVehicleBuild(vehicle,parts,installed={}){
 id(vehicle.id,'vehicle ID');id(vehicle.platformId,'platform ID');id(vehicle.variantId,'variant ID');
 id(vehicle.revision,'vehicle data revision');
 if(!Array.isArray(vehicle.baseMassComponents)||!vehicle.baseMassComponents.length)throw new RangeError('Missing chassis base masses');
 if(!vehicle.slots||typeof vehicle.slots!=='object')throw new RangeError('Missing build slots');
 for(const key of Object.keys(installed))if(!Object.hasOwn(vehicle.slots,key))throw new RangeError('Unavailable fitment slot '+key);
 const chosen={},masses=vehicle.baseMassComponents.map(clone);
 for(const [key,slot] of Object.entries(vehicle.slots)){
  id(key,'slot ID');id(slot.category,'part category');
  const partId=id(own(installed,key)??slot.factoryPartId,'fitted part ID'),part=own(parts,partId);
  if(!part||part.id!==partId||part.category!==slot.category||
    !Array.isArray(part.fitments)||!part.fitments.some(f=>f.platformId===vehicle.platformId&&f.slot===key&&(!f.variantIds||f.variantIds.includes(vehicle.variantId))))
   throw new RangeError('Incompatible part '+partId+' for '+key);
  id(part.revision,'part data revision');
  // The fitment locates the component on this chassis, including swaps.
  // A part may have multiple mounts (e.g. a brake kit or spring pair).
  const mounts=slot.mounts;
  if(!Array.isArray(mounts)||!mounts.length)throw new RangeError('Missing fitment mounts '+key);
  if(!Array.isArray(part.massAtMounts)||part.massAtMounts.length!==mounts.length)throw new RangeError('Unverified mass layout '+partId);
  part.massAtMounts.forEach((m,i)=>{
   const position=Object.fromEntries(['xM','yM','zM'].map(axis=>[axis,finite(mounts[i]?.[axis],'mount '+axis)+finite(m.offsetFromMountM?.[axis]??0,'part centre offset '+axis)]));
   masses.push({...clone(m),position});
  });
  chosen[key]={id:partId,revision:part.revision,category:part.category,physics:clone(part.physics??{})};
 }
 // Pure immutable race snapshot. Future subsystem assemblers consume their
 // own typed parameters from slots; do not add arbitrary performance buffs.
 return freezeTree({vehicleId:vehicle.id,platformId:vehicle.platformId,variantId:vehicle.variantId,revision:vehicle.revision,
  chassis:clone(vehicle.chassis??{}),fitted:chosen,mass:massProperties(masses)});
}
// Every course supplies lengths and surfaces as data, not constants hidden
// in race logic. Each lane has its own centre and boundaries. Track
// preparation/calibration is identified independently of map artwork.
export function defineTrack(raw){
 id(raw.id,'track ID');id(raw.revision,'track revision');
 const requiresScrutineering=raw.requiresScrutineering??true;
 if(typeof requiresScrutineering!=='boolean')throw new RangeError('Invalid venue tech policy');
 const timedLengthM=finite(raw.timedLengthM,'timed length',.1),shutdownLengthM=finite(raw.shutdownLengthM,'shutdown length',0);
 const endM=finite(raw.endM,'track end',timedLengthM+shutdownLengthM);
 if(!Array.isArray(raw.lanes)||!raw.lanes.length)throw new RangeError('Missing track lanes');
 const lanes=raw.lanes.map(l=>{id(l.id,'lane ID');const leftM=finite(l.leftM,'left lane boundary'),rightM=finite(l.rightM,'right lane boundary',leftM+.01);return {id:l.id,leftM,rightM,centerM:(leftM+rightM)/2};});
 if(new Set(lanes.map(l=>l.id)).size!==lanes.length)throw new RangeError('Duplicate lane ID');
 const ordered=[...lanes].sort((a,b)=>a.leftM-b.leftM);
 for(let i=1;i<ordered.length;i++)if(ordered[i].leftM<ordered[i-1].rightM)throw new RangeError('Overlapping lanes');
 if(!Array.isArray(raw.segments)||!raw.segments.length)throw new RangeError('Missing track segments');
 let cursor=0;
 const segments=raw.segments.map(seg=>{
  const fromM=finite(seg.fromM,'segment start',0),toM=finite(seg.toM,'segment finish',fromM+.001,endM);
  if(Math.abs(fromM-cursor)>1e-7)throw new RangeError('Track gap or overlap');
  cursor=toM;id(seg.surfaceId,'surface calibration ID');id(seg.zone,'track zone');
  return {...clone(seg),fromM,toM,gradeRad:finite(seg.gradeRad,'road grade',-Math.PI/2,Math.PI/2)};
 });
 if(Math.abs(cursor-endM)>1e-7)throw new RangeError('Uncalibrated track extent');
 return freezeTree({id:raw.id,revision:raw.revision,timedLengthM,shutdownLengthM,endM,lanes,segments,requiresScrutineering});
}
export function trackAt(track,distanceM,laneId){
 finite(distanceM,'track distance');
 const lane=track.lanes.find(l=>l.id===laneId);if(!lane)throw new RangeError('Unknown lane');
 if(distanceM<0||distanceM>track.endM)return {lane,zone:'outside',surfaceId:null,gradeRad:null};
 const s=track.segments.find((s,i)=>distanceM>=s.fromM&&(distanceM<s.toM||i===track.segments.length-1&&distanceM===s.toM));
 if(!s)throw new RangeError('Missing surface segment');
 return {lane,...s,passedFinish:distanceM>=track.timedLengthM,passedShutdown:distanceM>=track.timedLengthM+track.shutdownLengthM};
}
