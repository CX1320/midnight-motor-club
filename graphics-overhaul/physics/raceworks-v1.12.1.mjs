// All prices, masses and tuning effects are game values.
import {MOTORS} from './engine-projects-v1.11.0.mjs';
export const CAGES=['none','8.50','6.00','unlimited'];
export const motors=['stock',...Object.keys(MOTORS)];
const prices={cage:[0,2000,10000,25000],chutes:[0,2500,4500],frame:[0,5000,15000,20000,50000],engine:[0,600,1800,3800]};
export function checkedBuild(value={}){
 if(!value||Array.isArray(value)||typeof value!=='object')throw Error('Invalid work order');
 for(const [slot,n] of Object.entries(value)){
  const type=motors.includes(slot)?'engine':slot;
  if(!['cage','chutes','frame',...motors].includes(slot)||!Number.isInteger(n)||!prices[type][n])throw Error('Invalid race build');
 }
 return {...value};
}
export function fittedSafety(safety,build){
 const level=build.frame===4?3:build.cage??0;
 return {...safety,cage:CAGES[Math.max(level,CAGES.indexOf(safety.cage))],parachutes:Math.max(safety.parachutes,build.chutes??0)};
}
export function raceworksMenu(build,motor){
 checkedBuild(build);
 if(!motors.includes(motor))throw Error('Unrecognised engine');
 const frame=build.frame??0,pro=frame===4;
 const name=MOTORS[motor]?.name??'Original motor';
 function job(group,type,slot,target,title,description){
  const key=slot==='engine'?motor:slot,prior=build[key]??0;
  let level=target,installed=prior>=target;
  if(slot==='frame'&&target<4){level=prior|target;installed=pro||!!(prior&target)}
  if(slot==='cage'&&pro)installed=true;
  const credit=slot==='frame'&&target===4?prices.cage[build.cage??0]:0;
  const price=installed?0:prices[slot][level]-prices[slot][prior]-credit;
  return {id:'works-'+slot+'-'+target,source:'raceworks',group,type,slot:key,level:installed?prior:level,price,installed,name:title,description};
 }
 return [
  job('Safety','Roll cages','cage',1,'8.50 cage','Street cage for passes down to 8.50 s. Adds 24 kg.'),
  job('Safety','Roll cages','cage',2,'6.00 cage','Full cage with rear bracing for passes down to 6.00 s. Adds 38 kg.'),
  job('Safety','Roll cages','cage',3,'25.1 cage','Unlimited class with window net. Covers passes quicker than 6.00 s. Adds 49 kg.'),
  job('Safety','Parachutes','chutes',1,'Single chute','For 140–199 mph. Auto release at the finish or pull CHUTE. Adds 6 kg.'),
  job('Safety','Parachutes','chutes',2,'Twin chutes','For 200+ mph. Two canopies with automatic and manual release. Adds 12 kg.'),
  job('Chassis','Fabrication','frame',1,'Tube front','Tubular front clip. Removes 32 kg and shifts weight rearward.'),
  job('Chassis','Fabrication','frame',2,'Back half','Rebuilt rear rails and tubs. Removes 22 kg and changes rear suspension tuning.'),
  job('Chassis','Fabrication','frame',4,'Pro Mod chassis','Full tube chassis with tube front, back half and 25.1 cage. Prior frame and cage work credited.'),
  job('Engine','Machine work','engine',1,'CNC heads & race cams',name+' · Ported heads and cams improve top-end torque by up to 14%.'),
  job('Engine','Machine work','engine',2,'Forged stroker',name+' · Includes head work, forged internals and a longer stroke. Up to 32% more torque.'),
  job('Engine','Machine work','engine',3,'Extreme turbo build',name+' · Forged stroker, race turbo and fuel system. Up to double factory torque at high revs.')
 ];
}
export function chassisTune(frame,cage){
 const pro=frame===4,front=pro||!!(frame&1),back=pro||!!(frame&2);
 return {massDelta:(pro?-140:(front?-32:0)+(back?-22:0))+[0,24,38,49][CAGES.indexOf(cage)],
  drop:pro?.075:0,frontBias:pro?-.035:front?-.015:0,rearRate:pro?.8:back?.9:1};
}
export function tuneMotor(stage,engine){
 if(!stage)return;
 const low=[1,.99,1.15,1.15][stage],peak=[1,1.14,1.32,2][stage];
 engine.torqueCurve=engine.torqueCurve.map(([rpm,nm])=>{
  const u=Math.min(1,Math.max(0,(rpm-1600)/(stage===3?2850:2200)));
  return [rpm,nm*(low+(peak-low)*u*u*(3-2*u))];
 });
 if(stage>=2)engine.displacementM3*=1.1;
 engine.designBmepPa*=peak/(stage>=2?1.1:1);
}
export function chuteHardware(count,length,height){
 return {parachuteInstallation:Array.from({length:count},(_,i)=>({
  id:'pack'+i,mountM:{xM:-length*.46,yM:count===1?0:(i?-.20:.20),zM:height+.06},
  calibrationSource:'MMC Raceworks game tune',dragAreaM2:3.1,releaseDelayS:.095,
  lineStretchDistanceM:4.5,inflationDistanceM:10,minimumInflationAirSpeedMps:12,minimumSustainAirSpeedMps:8,
  tetherElevationRad:.06,canopyUltimateLoadN:39000,mountUltimateLoadN:42000,
  inflationForceByProgress:[[0,0],[.2,.05],[.66,.6],[1,1]],strengthByCondition:[[0,0],[1,1]]
 })),automaticChuteRelease:{delayAfterFinishS:.05,minimumGroundSpeedMps:15}};
}
