// Values are the vehicle speed in m/s where the selected ramp reaches 100%.
export const controllerPrices={boostRamp:1200,nitrousRamp:850};
export const rampSpeeds=[55,66,80,45,0];
export function controllerValue(settings={}){
 return Object.keys(tuneOptions(settings)).reduce((n,k)=>n+equipment[k][2],0)+Object.entries(controllerPrices).reduce((cost,[key,price])=>cost+(rampSpeeds.includes(settings[key])?price:0),0);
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
 }).concat(proJobs(settings));
}

// Purchased once per plate. Values survive turning the device off.
const equipment={
 transLaunch:['Gearbox & diff','Transbrake',3800,[24,12,18,30,0],'Hold handbrake + throttle in D at stage. Release to launch. RWD auto only.',n=>n+' psi launch limit'],
 proShift:['Gearbox & diff','Race auto',6400,[7800,7200,8400,8800,0],'Fast shift valve body. Sets full throttle upshift RPM up to your engine limit.',n=>n+' rpm'],
 coupling:['Gearbox & diff','Race converter',4200,[85,75,95,0],'Automatic only. Higher coupling tightens the converter. Set stall under Torque converter.',n=>n+'% coupling'],
 lockup:['Gearbox & diff','Lock-up clutch',2200,[220,180,260,300,0],'Race converter required. Locks in top gear under load.',n=>n+' km/h'],
 antiLag:['Ignition','Anti-lag',2900,[1,0],'Retains turbo speed on a loaded upshift. Adds exhaust heat.',()=> 'On'],
 squat:['Chassis','Rear squat',3600,[100,80,120,0],'Rear spring and compression damping. Higher values resist squat.',n=>n+'% stiffness'],
 aero:['Chassis','Aero package',5800,[2,1,3,0],'Streamlined body and adjustable wing. More downforce adds drag.',n=>['','Low drag','Balanced','High downforce'][n]],
 boostMode:['Fuel system','Boost strategy',950,[1,2,3,0],'Requires boost controller. Select speed, time from launch or gear.',n=>['','By speed','By time · 2 s','By gear · 60% in first'][n]],
 nitrousStart:['Nitrous','Initial shot',650,[20,40,60,80,0],'Requires nitrous controller. Fraction of the armed shot at launch.',n=>n+'%'],
 nitrousTime:['Nitrous','Spray ramp',850,[2,1,3,4,0],'Requires nitrous controller. Overrides speed ramp from first activation.',n=>n+' s to full']
};
export function tuneOptions(settings={}){
 const values={};
 for(const [slot,[,,,options]] of Object.entries(equipment))if(options.includes(settings[slot]))values[slot]=settings[slot];
 return values;
}
function proJobs(settings){
 const saved=tuneOptions(settings);
 return Object.entries(equipment).flatMap(([slot,[group,type,cost,options,description,label]])=>{
  const prior=saved[slot]??null,owned=prior!==null;
  return (owned?options:[options[0]]).map(level=>({
   source:'raceworks',group,type,slot,level,prior,id:'tune-'+slot+'-'+level,controller:true,
   price:owned?0:cost,installed:prior===level,name:type+' · '+(level?label(level):'Off'),description
  }));
 });
}
