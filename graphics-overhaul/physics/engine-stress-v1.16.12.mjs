// Live load index. Never feed the display back into wear or torque.
const parts=['pistons','rods','bearings','headGasket','valvetrain'];
export function engineStress(spec,engine,addedHp,previous,dt){
 if(!engine.running)return 0;
 // Same extra-power reference as the engine's overload model.
 const ratedNm=spec.designBmepPa*spec.displacementM3/(4*Math.PI);
 const pressure=engine.bmepPa>0?Math.max(0,addedHp)/(115+.27*ratedNm):0;
 let peak=0,sum=0;
 for(const key of parts){
  const rating=spec.damage[key];
  const demand=Math.max(engine.stress[key],key==='valvetrain'?0:pressure);
  const load=demand/rating.limit;
  peak=Math.max(peak,load);
  sum+=load;
 }
 // Emphasise the weakest link. Repeated limiter hits and extended high load
 // build a short-lived reserve of stress that bleeds off after lifting.
 const load=.65*peak+.35*sum/parts.length;
 const target=load+.45*Math.max(0,peak-.75)+(engine.limiterActive ? .3 : 0);
 const tau=target>previous ? .85 : 1.6;
 return previous+(target-previous)*(-Math.expm1(-dt/tau));
}
