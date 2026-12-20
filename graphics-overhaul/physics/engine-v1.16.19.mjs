// MMC engine model, SI units internally. This is a simulation foundation,
// not a real-engine failure predictor, or a complete drivetrain.
export const TAU = Math.PI * 2;
export const FOUR_STROKE = 4 * Math.PI;
const clamp = (n,min,max)=>Math.min(max,Math.max(min,n));
const finite = (n,name,min=-Infinity,max=Infinity)=>{
  if (!Number.isFinite(n)||n<min||n>max) throw new RangeError('Invalid '+name);
  return n;
};
export const rpmToOmega = rpm => finite(rpm,'rpm',0)*TAU/60;
export const omegaToRpm = omega => finite(omega,'angular velocity',0)*60/TAU;
export const torqueToKW = (torqueNm,rpm)=>finite(torqueNm,'torque')*rpmToOmega(rpm)/1000;
export function torqueAtPower(powerKW,rpm){
  return 1000*finite(powerKW,'power',0)/rpmToOmega(finite(rpm,'rpm',1));
}
export function brakeMeanEffectivePressurePa(torqueNm,displacementM3){
  return FOUR_STROKE*finite(torqueNm,'torque',0)/finite(displacementM3,'displacement',1e-8);
}
// Net brake torque measured at the crankshaft at full throttle,
// not wheel torque; interpolation is explicit, not fabricated extra power.
export function validateTorqueCurve(points){
  if(!Array.isArray(points)||points.length<2)throw new TypeError('Torque curve must contain at least two points');
  let last=-1;
  const curve=points.map(point=>{
    if(!Array.isArray(point)||point.length!==2)throw new TypeError('Invalid curve point');
    const rpm=finite(point[0],'curve RPM',0),torque=finite(point[1],'curve torque',0);
    if(rpm<=last)throw new RangeError('RPM values must increase strictly');
    last=rpm;return Object.freeze([rpm,torque]);
  });
  if(curve[0][0]!==0||curve[0][1]!==0||curve.at(-1)[1]!==0)throw new RangeError('Curve must begin at zero and end at zero torque');
  return Object.freeze(curve);
}
export function interpolateTorque(points,rpm){
  finite(rpm,'rpm',0);
  if(rpm<=points[0][0])return points[0][1];
  if(rpm>=points.at(-1)[0])return points.at(-1)[1];
  for(let i=1;i<points.length;i++){
    const [b,y]=points[i], [a,x]=points[i-1];
    if(rpm<=b)return x+(y-x)*(rpm-a)/(b-a);
  }
  throw Error('Unreachable curve segment');
}
// Inertial loading increases with the square of crank speed for fixed
// crank radius and reciprocating mass. Brake MEP is a load proxy, NOT peak
// cylinder pressure. The part-specific calibration models fatigue empirically.
export function inertialLoadRatio(rpm,referenceRpm){
  return (finite(rpm,'rpm',0)/finite(referenceRpm,'design rpm',1))**2;
}
export const DAMAGE_PARTS=Object.freeze(['bearings','valvetrain','rods','pistons','headGasket']);
const STRESS_TERMS=Object.freeze(['speed','load','loadExcess','lack','lubricationLoad','hotCoolant','hotOil','knock']);
function cleanDamage(d={}){
  return Object.fromEntries(DAMAGE_PARTS.map(part=>[part,finite(d[part]??0,part+' damage',0,1)]));
}
// Required parameters are deliberately not given universal "real" values.
// Fill them using a documented engine calibration, preferably measurements.
// Limits may differ between rods, valve springs, pistons and gaskets.
export function createEngineConfig(input){
  const c={...input,torqueCurve:validateTorqueCurve(input.torqueCurve)};
  for(const key of ['displacementM3','inertiaKgM2','idleRpm','stallRpm','dragNmAtIdle','dragNmAtReference','dragReferenceRpm','designRpm','designBmepPa','idleGovernorGain','idleMaxThrottle'])finite(c[key],key,0.000001);
  if(c.stallRpm>=c.idleRpm||c.idleRpm>=c.designRpm||c.dragReferenceRpm<=c.idleRpm||c.dragNmAtReference<c.dragNmAtIdle||c.idleMaxThrottle>1)throw new RangeError('Inconsistent engine calibration');
  if(c.limiter!==null){
    if(!c.limiter)throw new TypeError('Explicit limiter configuration required: null for a verified ungoverned engine');
    const cut=finite(c.limiter.cutRpm,'fuel cutoff rpm',c.idleRpm),resume=finite(c.limiter.resumeRpm,'fuel resume rpm',c.stallRpm,cut);
    if(resume>=cut)throw new RangeError('Limiter requires hysteresis');
    c.limiter=Object.freeze({cutRpm:cut,resumeRpm:resume});
  }
  // Per-component threshold and fatigue calibration. Fatigue increments
  // per crank revolution (cycles per cylinder are derived by the model).
  c.damage=Object.freeze(Object.fromEntries(DAMAGE_PARTS.map(part=>{
    const p=c.damage?.[part];
    if(!p)throw new TypeError('Missing damage calibration: '+part);
    finite(p.limit,part+' normal stress',0.01);
    finite(p.fatiguePerCycle,part+' fatigue coefficient',0);
    finite(p.exponent,part+' fatigue exponent',1,10);
    finite(p.ultimate,part+' ultimate stress',p.limit);
    if(p.ultimate<=p.limit)throw new RangeError('Ultimate stress must exceed normal stress');
    const weights=Object.freeze(Object.fromEntries(STRESS_TERMS.map(term=>[term,finite(p.weights?.[term]??0,part+' '+term+' stress weight',0)])));
    if(!Object.values(weights).some(w=>w>0))throw new RangeError('Missing part-specific stress weights: '+part);
    if(p.combine!==undefined&&!['sum','maxBase'].includes(p.combine))throw new RangeError('Invalid stress combination');
    return [part,Object.freeze({...p,weights})];
  })));
  for(const key of ['normalCoolantC','normalOilC','hotCoolantC','hotOilC'])finite(c[key],key,0,300);
  if(c.hotCoolantC<=c.normalCoolantC||c.hotOilC<=c.normalOilC)throw new RangeError('Invalid thermal reference');
  return Object.freeze(c);
}
export function initialEngine(config,{rpm=config.idleRpm,running=true,damage={}}={}){
  const wear=cleanDamage(damage);
  const failedParts=DAMAGE_PARTS.filter(part=>wear[part]>=1);
  return {omega:rpmToOmega(rpm),running:!!running&&!failedParts.length,limiterActive:false,damage:wear,failedParts,elapsedSeconds:0,netTorqueNm:0,bmepPa:0,shaftKW:0};
}
export function engineDragNm(config,rpm){
  finite(rpm,'rpm',0);
  // Pumping and friction calibration: interpolate between measured friction
  // reference points, with low-speed resistance tending to zero at rest.
  if(rpm<=config.idleRpm)return config.dragNmAtIdle*rpm/config.idleRpm;
  return config.dragNmAtIdle+(config.dragNmAtReference-config.dragNmAtIdle)*
    (rpm-config.idleRpm)/(config.dragReferenceRpm-config.idleRpm);
}
function heatSeverity(temp,normal,hot){return Math.max(0,(temp-normal)/(hot-normal));}
// Gameplay calibration for extra firing pressure. Valve train fatigue stays
// speed driven. Both power adders share one load, so they compound under load.
const sensitivity={pistons:1,rods:.85,bearings:.65,headGasket:1.2,valvetrain:0};
export function componentStress(config,{rpm,bmepPa,oilFilm,coolantC,oilC,knock,adderLoad=0}){
  const speed=inertialLoadRatio(rpm,config.designRpm),load=finite(bmepPa,'brake MEP',0)/config.designBmepPa;
  // oilFilm is a normalised estimate of actual film support from the future
  // lubrication system; oil quantity alone does not directly equal pressure.
  const lack=1-finite(oilFilm,'oil film',0,1);
  const hotC=heatSeverity(finite(coolantC,'coolant temp',-100,350),config.normalCoolantC,config.hotCoolantC);
  const hotO=heatSeverity(finite(oilC,'oil temp',-100,350),config.normalOilC,config.hotOilC);
  const detonation=finite(knock,'knock severity',0,1);
  // Relative stress weights are calibration parameters, not universal
  // failure constants. Different upgrades can change strength and fatigue.
  const terms={speed,load,loadExcess:Math.max(0,load-1),lack,lubricationLoad:lack*load,hotCoolant:hotC,hotOil:hotO,knock:detonation};
  return Object.fromEntries(DAMAGE_PARTS.map(part=>{
    const p=config.damage[part],weighted=Object.fromEntries(STRESS_TERMS.map(term=>[term,terms[term]*p.weights[term]]));
    let stress=Object.values(weighted).reduce((a,b)=>a+b,0);
    if(part==='valvetrain')stress+=2*Math.max(0,rpm/(config.floatRpm??Infinity)-1);
    if(p.combine==='maxBase')stress-=Math.min(weighted.speed,weighted.load);
    return [part,stress+.18*sensitivity[part]*adderLoad];
  }));
}
function applyStress(config,damage,stress,revolutions,combustionCycles,enabled,adderLoad,addedHp,dt){
  if(!enabled)return damage;
  const after={...damage};
  // MMC balance curve. Infer the motor's supported torque from the same
  // pressure margin used by block wear and billet upgrades. Sustained excess
  // power damages the weakest internals rapidly, even below burst pressure.
  const ratedNm=config.designBmepPa*config.displacementM3/FOUR_STROKE;
  const demand=addedHp/(config.adderCapacityHp??(115+.27*ratedNm));
  for(const part of DAMAGE_PARTS){
    const p=config.damage[part],s=stress[part];
    // A calibrated ultimate strength failure is not delayed by a generic timer.
    // It still requires rotation, not damage from a stopped engine.
    if(revolutions>0&&s>=p.ultimate){after[part]=1;continue;}
    const excess=Math.max(0,s/p.limit-1);
    const cycles=part==='headGasket'?combustionCycles:revolutions;
    // Also accumulate sub-limit fatigue with time under boost or spray.
    // Part limits, fatigue ratings and block pressure margin still apply.
    const cyclic=sensitivity[part]*(adderLoad/p.limit)**2;
    const overload=Math.max(0,demand/p.limit-1);
    const overloadLoss=dt*sensitivity[part]*Math.min(12,8*overload**3)*(p.fatiguePerCycle/1e-5);
    after[part]=clamp(after[part]+cycles*p.fatiguePerCycle*(excess**p.exponent+cyclic)+overloadLoss,0,1);
  }
  return after;
}
function advanceSubstep(config,previous,input,dt){
  const rpm=omegaToRpm(previous.omega);
  // A negative shaft load drives the crank from the wheels during downshift.
  // Fuel cut never caps the crank speed mechanically.
  const cut=config.limiter!==null && (rpm>=config.limiter.cutRpm || (previous.limiterActive&&rpm>config.limiter.resumeRpm));
  let running=previous.running&&!previous.failedParts.length;
  if(rpm<config.stallRpm)running=false;
  if(input.starter && rpm>=config.stallRpm && !previous.failedParts.length)running=true;
  const idle=running?clamp((config.idleRpm-rpm)*config.idleGovernorGain,0,config.idleMaxThrottle):0;
  const throttle=Math.max(input.throttle,idle);
  const drag=engineDragNm(config,rpm);
  const wideOpen=interpolateTorque(config.torqueCurve,rpm);
  // The map is already net torque; add drag back before estimating gross
  // combustion torque at partial throttle, then subtract it once.
  // Loss of ring and gasket seal applies throughout the pull. Valve
  // control matters most at speed. Keep separate losses for each part.
  const speed=clamp(rpm/config.designRpm,0,1);
  const float=clamp((rpm/(config.floatRpm??Infinity)-1)*5,0,1);
  const condition=(1-.5*previous.damage.pistons)*(1-.4*previous.damage.headGasket)*
    (1-.55*speed*speed*previous.damage.valvetrain)*(1-.38*float);
  const combustion=running&&!cut&&input.ignitionAvailable?(wideOpen+drag)*throttle*condition*input.airChargeFactor*input.combustionEfficiency:0;
  const net=combustion-drag;
  const appliedTorque=net-input.shaftLoadNm+input.starterTorqueNm;
  const omega=Math.max(0,previous.omega+appliedTorque/config.inertiaKgM2*dt);
  const newRpm=omegaToRpm(omega);
  const meanRpm=(rpm+newRpm)*0.5;
  // Use the more severe end-point for short spikes, so a mechanical
  // over-rev doesn't disappear between two display frames.
  const bmep=brakeMeanEffectivePressurePa(Math.max(0,net),config.displacementM3);
  const adderLoad=combustion>0?input.adderShare*bmep/config.designBmepPa:0;
  const stress=componentStress(config,{adderLoad,rpm:Math.max(rpm,newRpm),bmepPa:bmep,oilFilm:input.oilFilm,coolantC:input.coolantC,oilC:input.oilC,knock:combustion>0?input.knock:0});
  const revs=meanRpm*dt/60;
  const damage=applyStress(config,previous.damage,stress,revs,combustion>0?revs/2:0,input.damageEnabled,adderLoad,combustion>0?input.addedHp:0,dt);
  const failedParts=DAMAGE_PARTS.filter(part=>damage[part]>=1);
  return {omega,running:running&&!failedParts.length&&newRpm>=config.stallRpm,limiterActive:cut,damage,failedParts,elapsedSeconds:previous.elapsedSeconds+dt,netTorqueNm:net,bmepPa:bmep,shaftKW:net*omega/1000,stress};
}
export function stepEngine(config,previous,controls,dt){
  finite(dt,'timestep',0,0.25);
  const input={
    throttle:finite(controls.throttle,'throttle',0,1),
    shaftLoadNm:finite(controls.shaftLoadNm,'shaft load'),
    starter:!!controls.starter,
    starterTorqueNm:finite(controls.starterTorqueNm??0,'starter torque',0),
    oilFilm:finite(controls.oilFilm,'oil film',0,1),
    coolantC:finite(controls.coolantC,'coolant temp',-100,350),
    oilC:finite(controls.oilC,'oil temp',-100,350),
    addedHp:finite(controls.addedHp??0,'delivered additional hp',0),
    adderShare:finite(controls.adderShare??0,'adder share',0,1),
    knock:finite(controls.knock,'knock severity',0,1),
    ignitionAvailable:controls.ignitionAvailable!==false,
    airChargeFactor:finite(controls.airChargeFactor??1,'air charge factor',0),
    combustionEfficiency:finite(controls.combustionEfficiency??1,'combustion efficiency',0,1),
    damageEnabled:controls.damageEnabled!==false
  };
  // Deterministic small physics steps, independent of render frame rate.
  if(dt===0)return previous;
  const count=Math.ceil(dt*240-1e-9),h=dt/Math.max(1,count);
  let next=previous;
  for(let i=0;i<Math.max(1,count);i++)next=advanceSubstep(config,next,input,h);
  return next;
}
