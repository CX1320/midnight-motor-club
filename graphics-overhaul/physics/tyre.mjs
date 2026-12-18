// MMC longitudinal tyre foundation. SI units. All empirical maps must be
// calibrated per actual tyre construction/compound and track surface.
// The module is pure, and intentionally does not supply made-up tyre data.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,name,min=-Infinity,max=Infinity)=>{
 if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+name);
 return v;
};
const percent=(v,name)=>finite(v,name,0,1);
export const WHEELS=Object.freeze(['frontLeft','frontRight','rearLeft','rearRight']);
export const CORD_EXPOSURE_CONDITION=.05;
export function tyreConditionState(condition,reinforcement){
 percent(condition,'remaining tyre condition');
 if(!['steel','textile'].includes(reinforcement))throw new RangeError('Unknown tyre reinforcement');
 return {condition,failed:condition===0,exposed:condition<=CORD_EXPOSURE_CONDITION&&condition>0?
  (reinforcement==='steel'?'wire':'cords'):null};
}
// Nominal, unloaded geometry from conventional metric size designation;
// effective loaded rolling radius is a separate measured input.
export function metricTyreGeometry(size){
 const m=/^(\d{3})\/(\d{2,3})\s*R\s*(\d{2}(?:\.\d+)?)$/i.exec(String(size).trim());
 if(!m)throw new RangeError('Unsupported metric tyre size');
 const widthM=finite(+m[1]/1000,'section width',.08,.6);
 const aspect=finite(+m[2]/100,'aspect ratio',.15,1.2);
 const rimDiameterM=finite(+m[3]*.0254,'rim diameter',.2,1);
 return {widthM,aspect,rimDiameterM,sidewallM:widthM*aspect,nominalRadiusM:rimDiameterM/2+widthM*aspect};
}
// Area = normal load / measured mean contact stress. Inflation pressure
// is NOT assumed to be identical to contact stress. Effective patch width
// (not nominal section width) comes from measured or fitted footprint data.
export function contactPatch({normalLoadN,meanContactStressPa,effectiveWidthM}){
 finite(normalLoadN,'normal load',0);finite(meanContactStressPa,'mean contact stress',1);
 finite(effectiveWidthM,'effective patch width',.001);
 const areaM2=normalLoadN/meanContactStressPa;
 return {areaM2,meanLengthM:areaM2/effectiveWidthM,effectiveWidthM};
}
// Pressure is gauge pressure; the ideal gas relation must use absolute
// pressure and Kelvin. Fixed cavity volume is a first-order approximation.
export function warmGaugePressurePa({coldGaugePa,coldTempC,carcassTempC,ambientPressurePa}){
 finite(coldGaugePa,'cold gauge pressure',0);finite(ambientPressurePa,'atmosphere',1);
 const cold=finite(coldTempC,'cold air temperature',-200,200)+273.15;
 const warm=finite(carcassTempC,'carcass temperature',-200,400)+273.15;
 return Math.max(0,(coldGaugePa+ambientPressurePa)*warm/cold-ambientPressurePa);
}
export function longitudinalSlip({vehicleSpeedMps,wheelOmega,rollingRadiusM,minimumReferenceSpeedMps}){
 finite(vehicleSpeedMps,'vehicle speed');finite(wheelOmega,'wheel speed');
 finite(rollingRadiusM,'effective rolling radius',.001);
 finite(minimumReferenceSpeedMps,'low-speed slip denominator',.001);
 const treadSpeedMps=wheelOmega*rollingRadiusM,slipSpeedMps=treadSpeedMps-vehicleSpeedMps;
 return {treadSpeedMps,slipSpeedMps,slipRatio:slipSpeedMps/Math.max(Math.abs(vehicleSpeedMps),minimumReferenceSpeedMps)};
}
// Experimentally fitted tables: saturating extrapolation, reversible axes
// are explicit instead of claiming grip is proportional to tread width.
function table(points,x,label,minX=-Infinity,maxX=Infinity){
 if(!Array.isArray(points)||points.length<2)throw new RangeError('Missing '+label+' calibration');
 let previous=-Infinity;
 for(const point of points){
  if(!Array.isArray(point)||point.length!==2)throw new RangeError('Invalid '+label+' calibration');
  finite(point[0],label+' axis',minX,maxX);finite(point[1],label+' factor',0);
  if(point[0]<=previous)throw new RangeError('Non-ascending '+label+' calibration');
  previous=point[0];
 }
 if(x<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++)if(x<=points[i][0]){
  const [a,f]=points[i-1],[b,g]=points[i];
  return f+(g-f)*(x-a)/(b-a);
 }
 return points.at(-1)[1];
}
// Each surface profile belongs to this tyre; no generic "drag tyre 3x".
// Curves are magnitude of mu vs absolute slip for drive and braking.
// Pressure, temperature, vertical load and wear factors are calibrated at
// reference conditions. Exposed reinforcement and failed tyre have their
// own profiles because tread compound no longer describes the contact.
export function tyreRoadForce(spec,state,input){
 const health=tyreConditionState(state.condition,spec.reinforcement);
 const surface=spec.surfaces?.[input.surfaceId];
 if(!surface)throw new RangeError('Uncalibrated tyre/surface pairing');
 const load=finite(input.normalLoadN,'normal load',0);
 const pressure=health.failed?0:finite(input.gaugePressurePa,'gauge pressure',0);
 const temperature=finite(state.treadTempC,'tread temperature',-200,1000);
 const phase=health.failed?'failed':health.exposed?'exposed':'intact';
 const profile=surface[phase];
 if(!profile)throw new RangeError('Uncalibrated '+phase+' contact');
 const slip=longitudinalSlip({...input,rollingRadiusM:profile.rollingRadiusM,minimumReferenceSpeedMps:spec.minimumReferenceSpeedMps});
 const gripFactor=table(profile.loadFactor,load,'vertical load',0)*
  table(profile.pressureFactor,pressure,'pressure',0)*
  table(profile.temperatureFactor,temperature,'temperature')*
  table(profile.conditionFactor,state.condition,'condition',0,1);
 // For reverse motion identify drive vs brake by direction of vehicle
 // travel (wheel direction at standstill); forces retain their real sign.
 const travelDirection=Math.sign(input.vehicleSpeedMps)||Math.sign(slip.treadSpeedMps)||1;
 const driving=slip.slipSpeedMps*travelDirection>=0;
 const map=driving?profile.driveMu:profile.brakeMu;
 const mu=table(map,Math.abs(slip.slipRatio),driving?'drive mu':'brake mu',0)*gripFactor;
 if(map[0][0]!==0||map[0][1]!==0)throw new RangeError('Slip curve must pass through zero');
 const peak=map.reduce((best,p)=>p[1]>best[1]?p:best,map[0]);
 const forceN=Math.sign(slip.slipSpeedMps)*mu*load;
 const rollingResistanceN=load*finite(profile.rollingResistanceCoefficient,'rolling resistance coefficient',0);
 return {...health,...slip,phase,mu,gripFactor,forceN,peakForceN:peak[1]*gripFactor*load,peakSlipRatio:peak[0],
  pastPeak:load>0&&Math.abs(slip.slipRatio)>peak[0],wheelspin:load>0&&driving&&Math.abs(slip.slipRatio)>peak[0],
  rollingRadiusM:profile.rollingRadiusM,rollingResistanceN,gaugePressurePa:pressure};
}
// One contact impulse using free velocities after drive/brake forces.
// Equivalent chassis mass is provided by the future coupled chassis solver;
// its inertia contribution must include yaw when that is implemented.
// This passive limiter prevents numerical friction crossing slip=0 and
// creating energy. Do NOT solve four contacts independently against one
// unchanged whole-car velocity then add their results.
export function solveWheelContact(spec,state,input,dt){
 finite(dt,'contact timestep',1e-8,.05);
 const mass=finite(input.effectiveMassKg,'effective chassis contact mass',1e-6);
 const inertia=finite(input.wheelInertiaKgM2,'wheel inertia',1e-8);
 const road=tyreRoadForce(spec,state,input),r=road.rollingRadiusM;
 const inverseContactMass=1/mass+r*r/inertia;
 const impulse=Math.sign(road.slipSpeedMps)*Math.min(Math.abs(road.forceN)*dt,Math.abs(road.slipSpeedMps)/inverseContactMass);
 const frictionEnergyJ=Math.max(0,impulse*road.slipSpeedMps-.5*impulse**2*inverseContactMass);
 return {...road,forceN:impulse/dt,impulseNs:impulse,frictionEnergyJ,
  vehicleSpeedMps:input.vehicleSpeedMps+impulse/mass,wheelOmega:input.wheelOmega-impulse*r/inertia,
  reactionTorqueNm:-impulse*r/dt};
}
function exchangeHeat(a,b,ca,cb,k,dt){
 const average=(a*ca+b*cb)/(ca+cb);
 const delta=(a-b)*Math.exp(-k*(1/ca+1/cb)*dt);
 return [average+delta*cb/(ca+cb),average-delta*ca/(ca+cb)];
}
// Wear by slip work and rolling distance, not a flat loss per pass.
// Two thermal nodes approximate tread/carcass temperature. The caller
// supplies mechanically accounted rolling loss, not arbitrary added energy.
export function stepTyreCondition(spec,state,input,dt){
 finite(dt,'tyre thermal timestep',0,.25);
 const before=tyreConditionState(state.condition,spec.reinforcement);
 const ambient=finite(input.ambientC,'ambient temperature',-100,100);
 const energy=finite(input.frictionEnergyJ,'friction work',0);
 const rolling=finite(input.rollingLossJ,'rolling resistance work',0);
 const metres=finite(input.distanceM,'rolling distance',0);
 const tCap=finite(spec.treadHeatCapacityJPerC,'tread heat capacity',1);
 const cCap=finite(spec.carcassHeatCapacityJPerC,'carcass heat capacity',1);
 const fraction=percent(spec.frictionHeatIntoTyre,'tyre fraction of friction heat');
 let tread=finite(state.treadTempC,'tread temperature',-200,1000)+energy*fraction/tCap;
 let carcass=finite(state.carcassTempC,'carcass temperature',-200,1000)+rolling/cCap;
 [tread,carcass]=exchangeHeat(tread,carcass,tCap,cCap,finite(spec.internalHeatTransferWPerC,'internal heat transfer',0),dt);
 tread=ambient+(tread-ambient)*Math.exp(-finite(spec.treadCoolingWPerC,'tread cooling',0)*dt/tCap);
 carcass=ambient+(carcass-ambient)*Math.exp(-finite(spec.carcassCoolingWPerC,'carcass cooling',0)*dt/cCap);
 const factor=table(spec.wearTemperatureFactor,tread,'wear temperature')*
  table(spec.wearPressureFactor,finite(input.gaugePressurePa,'gauge pressure',0),'wear pressure',0)*
  table(spec.wearLoadFactor,finite(input.normalLoadN,'normal load',0),'wear load',0);
 // The approved in-game 5%/0% limits are gameplay definitions of
 // remaining usable rubber, not a real tyre safety prediction.
 const wear=(energy*finite(spec.wearPerFrictionJ,'slip wear rate',0)+metres*finite(spec.wearPerMetre,'rolling wear rate',0))*factor;
 const condition=input.damageEnabled===false?before.condition:clamp(before.condition-wear,0,1);
 const after=tyreConditionState(condition,spec.reinforcement);
 return {...state,...after,treadTempC:tread,carcassTempC:carcass,
  newlyFailed:!before.failed&&after.failed,wearLost:before.condition-condition};
}
// Existing account has one integer remaining-condition value. Initially
// seed all four equally from that verified value; future authorised storage
// must retain per-wheel fractions and derive this one safety summary.
export function initialTyreConditions(tyreCondition){
 const fraction=finite(tyreCondition,'saved tyre condition',0,100)/100;
 if(!Number.isInteger(tyreCondition))throw new RangeError('Invalid saved tyre condition');
 return Object.fromEntries(WHEELS.map(w=>[w,fraction]));
}
export function safetyConditionPercent(wheels){
 const lowest=Math.min(...WHEELS.map(w=>percent(wheels[w]?.condition??wheels[w],w+' condition')));
 return Math.floor(lowest*100+1e-10);
}
export async function loadTyreConditions(account){
 const before=await account.ensureStarterVehicle();
 const data=await account.loadTrackInspection();
 const after=await account.ensureStarterVehicle();
 if(before.plate!==after.plate||before.modelId!==after.modelId||data.vehicle?.plate!==before.plate||
    data.vehicle?.modelId!==before.modelId||data.safety?.plate!==before.plate)throw Error('Vehicle changed during tyre inspection');
 return {plate:before.plate,modelId:before.modelId,conditions:initialTyreConditions(data.safety.tyreCondition)};
}
// Vertical carcass and footprint calibration is separate from longitudinal
// grip curves. Each tyre specifies intact/exposed/failed response. Use
// measured reference stiffness, deformation/pressure factors and footprint
// width/stress maps; do not substitute inflation pressure for contact stress.
export function tyreVerticalProperties(spec,state,{gaugePressurePa,normalLoadN}){
 const health=tyreConditionState(state.condition,spec.reinforcement);
 const phase=health.failed?'failed':health.exposed?'exposed':'intact';
 const p=spec.verticalProfiles?.[phase];
 if(!p)throw new RangeError('Uncalibrated '+phase+' vertical tyre');
 const pressure=health.failed?0:finite(gaugePressurePa,'gauge pressure',0);
 const load=finite(normalLoadN,'normal load',0);
 const temp=finite(state.carcassTempC,'carcass temperature',-200,1000);
 const pressureFactor=table(p.stiffnessPressureFactor,pressure,'vertical pressure',0);
 const loadFactor=table(p.stiffnessLoadFactor,load,'vertical load',0);
 const temperatureFactor=table(p.stiffnessTemperatureFactor,temp,'vertical temperature');
 const verticalTyreRateNPerM=finite(p.referenceVerticalRateNPerM,'reference vertical tyre stiffness',1)*pressureFactor*loadFactor*temperatureFactor;
 finite(verticalTyreRateNPerM,'effective vertical tyre stiffness',1);
 const verticalTyreDampingNsPerM=finite(p.verticalDampingNsPerM,'vertical tyre damping',0);
 const unloadedRadiusM=finite(p.unloadedRadiusM,'unloaded carcass radius',.001);
 const meanContactStressPa=table(p.contactStressByPressure,pressure,'patch stress',0)*table(p.contactStressLoadFactor,load,'patch load',0);
 const effectiveWidthM=table(p.patchWidthByPressure,pressure,'patch width',0)*table(p.patchWidthLoadFactor,load,'patch width load',0);
 const footprint=contactPatch({normalLoadN:load,meanContactStressPa,effectiveWidthM});
 return {phase,gaugePressurePa:pressure,verticalTyreRateNPerM,verticalTyreDampingNsPerM,unloadedRadiusM,footprint};
}

// Reduced combined-slip force envelope. Separate measured pure lateral
// curve and cross-slip retention maps account for steering/braking/drive
// interaction; the ellipse is a limiting envelope, not a complete Magic
// Formula model. Forces oppose slip and share the same available contact.
export function tyreCombinedForce(spec,state,input){
 const road=tyreRoadForce(spec,state,input);
 const profile=spec.surfaces[input.surfaceId][road.phase];
 const lateralVelocityMps=finite(input.lateralVelocityMps,'wheel lateral velocity');
 const angle=Math.atan2(lateralVelocityMps,Math.max(Math.abs(input.vehicleSpeedMps),spec.minimumReferenceSpeedMps));
 const lateralMap=profile.lateralMu;
 const lateralMu=table(lateralMap,Math.abs(angle),'lateral slip mu',0,Math.PI/2)*road.gripFactor;
 if(lateralMap[0][0]!==0||lateralMap[0][1]!==0)throw new RangeError('Lateral slip curve must pass through zero');
 const lateralPeakN=Math.max(...lateralMap.map(p=>p[1]))*road.gripFactor*input.normalLoadN;
 const latRetention=percent(table(profile.lateralRetentionByAbsLongitudinalSlip,Math.abs(road.slipRatio),'lateral combined slip',0),'lateral retention');
 const longRetention=percent(table(profile.longitudinalRetentionByAbsSlipAngle,Math.abs(angle),'longitudinal combined slip',0,Math.PI/2),'longitudinal retention');
 let fx=road.forceN*longRetention,fy=-Math.sign(lateralVelocityMps)*lateralMu*input.normalLoadN*latRetention;
 const usage=Math.hypot(road.peakForceN>0?fx/road.peakForceN:0,lateralPeakN>0?fy/lateralPeakN:0);
 if(usage>1){fx/=usage;fy/=usage;}
 return {...road,longitudinalForceN:fx,lateralForceN:fy,lateralPeakN,slipAngleRad:angle,
  lateralRetention:latRetention,longitudinalRetention:longRetention,combinedUtilization:Math.min(1,usage)};
}

// Torsional sidewall response calibration relative to the tyre/rim assembly
// reference. Pressure, load, temperature and failed/exposed construction
// may change both stiffness and damping. The upper bound is for numerical
// timestep selection, never a force multiplier applied to the contact.
export function tyreTorsionalFactors(spec,state,{gaugePressurePa,normalLoadN}){
 const health=tyreConditionState(state.condition,spec.reinforcement);
 const phase=health.failed?'failed':health.exposed?'exposed':'intact';
 const p=spec.torsionalProfiles?.[phase];
 if(!p)throw new RangeError('Uncalibrated '+phase+' torsional tyre');
 const pressure=health.failed?0:finite(gaugePressurePa,'gauge pressure',0);
 const load=finite(normalLoadN,'normal load',0),temp=finite(state.carcassTempC,'carcass temperature',-200,1000);
 function factors(name){
  const axes=[['Pressure',pressure,0],['Load',load,0],['Temperature',temp,-Infinity]];
  let value=1,bound=1;
  for(const [axis,x,min] of axes){
   const points=p[name+axis+'Factor'];
   value*=table(points,x,'torsional '+name+' '+axis,min);
   bound*=Math.max(...points.map(pair=>pair[1]));
  }
  return {value,bound};
 }
 const k=factors('stiffness'),c=factors('damping');
 return {stiffnessFactor:finite(k.value,'torsional stiffness factor',1e-9),dampingFactor:finite(c.value,'torsional damping factor',0),
  maxStiffnessFactor:finite(k.bound,'maximum torsional stiffness factor',1e-9),maxDampingFactor:finite(c.bound,'maximum torsional damping factor',0)};
}
