// Values are the vehicle speed in m/s where the selected ramp reaches 100%.
export const controllerPrices={boostRamp:1200,nitrousRamp:850};
export const rampSpeeds=[55,66,80,45,0];
export function controllerValue(settings={}){
 return Object.entries(controllerPrices).reduce((cost,[key,price])=>cost+(rampSpeeds.includes(settings[key])?price:0),0);
}
export function controllerJobs(settings={}){
 return Object.entries(controllerPrices).flatMap(([slot,cost])=>{
  const boost=slot==='boostRamp',prior=settings[slot]??null,owned=rampSpeeds.includes(prior);
  const type=boost?'Boost controller':'Nitrous controller';
  return (owned?rampSpeeds:[55]).map(level=>({
   source:'raceworks',group:'Fuel system',type,slot,level,prior,id:'ramp-'+slot+'-'+level,
   controller:true,installed:level===prior,price:owned?0:cost,
   name:owned?(level?'Full at '+level*3.6+' km/h':'Off · instant request'):'Progressive '+type.toLowerCase(),
   description:owned?(level?'Higher speeds soften the hit. Retune free.':'Use normal delivery. Controller stays fitted.'):
    (boost?'Build boost with road speed. Requires forced induction.':'Ramp an armed shot with speed. Requires a working nitrous kit.')+' Full at 198 km/h. Free retunes.'
  }));
 });
}
