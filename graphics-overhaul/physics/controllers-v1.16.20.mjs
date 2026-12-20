// Values are the vehicle speed in m/s where the selected ramp reaches 100%.
export const controllerPrices={boostRamp:1200,nitrousRamp:850};
export const rampSpeeds=[55,66,80,45,0];
const coolerPrices=[0,450,950];
export function controllerValue(settings={}){
 return Object.keys(tuneOptions(settings)).reduce((n,k)=>n+(k==='transCooler'?coolerPrices[settings[k]]:equipment[k][2]),0)+Object.entries(controllerPrices).reduce((cost,[key,price])=>cost+(rampSpeeds.includes(settings[key])?price:0),0);
}
export function controllerJobs(settings={},shiftLimit=8800){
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
 }).concat(proJobs(settings,shiftLimit));
}

// Purchased once per plate. Values survive turning the device off.
// Older plates stored launch pressure in the retrofit slot. Preserve their
// tune as an ECU setting, including on cars that have since changed boxes.
export function migrateLaunch(settings={}){
 const next={...settings};
 if([12,18,24,30].includes(next.transLaunch)){
  next.launchBoost??=next.transLaunch;
  next.transLaunch=1;
 }
 return next;
}
const equipment={
 transCooler:['Gearbox & diff','Transmission coolers',450,[1,2]],
 twoStep:['Ignition','ECU two-step',0,[3500,2000,2500,3000,4000,4500,5000,5500,6000,6500,0],'Stage in first. Hold TRANSBRAKE or use 2-STEP with the clutch down. The converter can limit actual RPM.',n=>n+' RPM'],
 launchBoost:['Ignition','ECU launch boost',0,[12,6,9,15,18,21,24,27,30,0],'Turbo target while staged. Actual pressure depends on spool and engine load.',n=>n+' PSI'],
 slipper:['Gearbox & diff','Clutch slipper',1650,[750,250,500,1000,1250,1500,0],'Manual only. Stage with the clutch down, then release it. Longer slip builds heat.',n=>n+' ms slip'],
 biteDelay:['Gearbox & diff','Slipper bite delay',0,[40,10,20,30,50,60,80,100],'Time from pedal release until the clutch starts to bite. Requires a clutch slipper.',n=>n+' ms'],
 transLaunch:['Gearbox & diff','Transbrake',3800,[1,0],'Stock auto retrofit. Included in aftermarket autos. Hold TRANSBRAKE at stage in first, then release. Set RPM in Ignition.',()=> 'On'],
 proShift:['Gearbox & diff','Race auto',6400,[7800,7200,8400,8800,4000,4400,4800,5000,5200,5400,5600,5800,6000,6200,6500,6800,0],'Fast shift valve body. Sets full throttle upshift RPM up to your engine limit.',n=>n+' rpm'],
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
 settings=migrateLaunch(settings);const values={};
 for(const [slot,[,,,options]] of Object.entries(equipment))if(options.includes(settings[slot]))values[slot]=settings[slot];
 return values;
}
function proJobs(settings,shiftLimit){
 const saved=tuneOptions(settings);
 return Object.entries(equipment).flatMap(([slot,[group,type,cost,options,description,label]])=>{
  if(slot==='transCooler'){
   const prior=saved[slot]??null;
   return options.map(level=>({
    source:'raceworks',group,type,slot,level,prior,id:'tune-transCooler-'+level,controller:true,
    installed:prior>=level,price:Math.max(0,coolerPrices[level]-coolerPrices[prior??0]),
    name:level===1?'Plate trans cooler':'Fan-assisted trans cooler',
    description:level===1?'Extra fluid and a stacked core shed converter and gearbox heat on the run.':'An electric fan keeps air moving through the larger core while you sit on the transbrake.'
   }));
  }
  if(slot==='biteDelay'&&saved.slipper==null)return [];
  const prior=saved[slot]??(slot==='biteDelay'?40:null),owned=prior!==null||cost===0;
  // Keep old orders readable, but only sell distinct, reachable shift points.
  const choices=slot==='proShift'?options.filter(n=>n<=shiftLimit):options;
  const first=slot==='proShift'?Math.max(...choices.filter(n=>n<=7800)):choices[0];
  return (owned?choices:[first]).map(level=>({
   source:'raceworks',group,type,slot,level,prior,id:'tune-'+slot+'-'+level,controller:true,
   price:owned?0:cost,installed:prior===level,name:type+' · '+(level?label(level):'Off'),description
  }));
 });
}
