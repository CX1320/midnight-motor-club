// Match the component sensitivities used for added cylinder pressure in engine-v1.16.15.
const pressureWeight={pistons:1,rods:.85,bearings:.65,headGasket:1.2,valvetrain:0};
const parts=Object.keys(pressureWeight);
// Game tuning. Each new mechanical failure delivers one impulse to linked parts.
const links={bearings:{rods:.19},rods:{pistons:.24,bearings:.22},pistons:{rods:.21,headGasket:.12},
 headGasket:{bearings:.08,pistons:.10},valvetrain:{pistons:.17}};
export function applyPartStress(spec,engine,hp,prior,dt,enabled,oldDamage={}){
 if(!engine.running&&!engine.failedParts.length)return {...engine,partStress:{}};
 const rated=spec.designBmepPa*spec.displacementM3/(4*Math.PI);
 const pressure=engine.bmepPa>0?Math.max(0,hp)/(spec.adderCapacityHp??(115+.27*rated)):0;
 const partStress={};
 let damage=engine.damage,failedParts=engine.failedParts;
 for(const key of parts){
  if(engine.damage[key]>=1){partStress[key]=1;continue}
  const last=prior?.[key]??0;
  const demand=Math.max(engine.stress[key],pressure*pressureWeight[key]);
  const limiter=engine.limiterActive&&(key==='rods'||key==='valvetrain') ? .32 : 0;
  const target=engine.running?(.88*demand+limiter)/spec.damage[key].limit:0;
  const load=last+(target-last)*(-Math.expm1(-dt/(target>last ? .85 : 1.6)));
  partStress[key]=Math.min(1,load);
  if(enabled&&load>=1&&damage[key]<1){
   damage={...damage,[key]:1};
   failedParts=[...failedParts,key];
  }
 }
 // Resolve once at failure, before a DNF can end simulation. Existing failures
 // and a stationary crank cannot repeatedly stress neighbouring components.
 const speed=Math.min(1.25,(engine.omega??0)*30/(Math.PI*spec.designRpm));
 if(enabled&&speed>0){
  const queue=failedParts.filter(k=>oldDamage[k]!==1);
  for(const source of queue){
   for(const [key,impulse] of Object.entries(links[source]??{})){
    if(damage[key]>=1)continue;
    partStress[key]=Math.min(1,partStress[key]+impulse*speed/spec.damage[key].limit);
    if(partStress[key]===1){
     damage={...damage,[key]:1};failedParts=[...failedParts,key];queue.push(key);
    }
   }
  }
 }
 return {...engine,partStress,damage,failedParts,running:engine.running&&!failedParts.length};
}
