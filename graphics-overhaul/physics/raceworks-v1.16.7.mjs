import {stockLimit,raceLimit} from './ignition-range-v1.16.7.mjs';
import {drivetrain,options,selectable,cageKg,frameKg} from './cs-hardware-v1.16.3.mjs';
import {cutLayouts,selectData,sizeClass} from './showroom-v1.16.3.mjs';
// All prices, masses and tuning effects are game values.
import {STARTER_SPECS} from './starter-specs-v1.16.3.mjs';
import {factoryField,MOTORS} from './engine-projects-v1.16.3.mjs';
import {range as workshopParts} from './workshop-catalog-v1.16.3.mjs';
export const CAGES=['none','8.50','6.00','unlimited'];
export const motors=['stock',...Object.keys(MOTORS)];
const prices={cage:[0,2000,10000,25000],chutes:[0,2500,4500],frame:[0,5000,15000,20000,50000],engine:[0,600,1800,3800]};
// AU game pricing for a complete set of heads and one block, respectively.
const billet={rotary:[10000,11000],i4:[10000,11000],i6:[16000,18000],v6:[15000,16000],v8:[15000,17000]};
const layouts={...cutLayouts,...factoryField('family'),ls60:'v8',ls:'v8',coyote:'v8',barra:'i6',k24:'i4',hemi:'v8',bbf:'v8',sbf:'v8'};
const layoutsByCar={...selectData('layout'),'01':'v6','02':'i4','03':'i4'};
export const ratioDefaults={2:[180,100],3:[248,148,100],5:[320,210,148,110,85],diff:[390],stall:[3000],delay:[0]};
export const stallRange={min:1800,max:5500,step:100};
export function validRatios(slot,values){
 if(!Array.isArray(values))return false;
 if(slot==='delay')return values.length===1&&Number.isInteger(values[0])&&values[0]>=0&&values[0]<=3000;
 if(slot==='stallRpm')return values.length===1&&Number.isInteger(values[0])&&
  values[0]>=stallRange.min&&values[0]<=stallRange.max&&values[0]%stallRange.step===0;
 if(slot==='diffRatio')return values.length===1&&Number.isInteger(values[0])&&values[0]>=200&&values[0]<=600;
 const count=values.length;
 if(slot==='autoRatios'?![2,3].includes(count):slot!=='manualRatios'||count!==5)return false;
 return Array.from(values).every((n,i)=>Number.isInteger(n)&&n>=50&&n<=500&&(!i||n<values[i-1]));
}
// Legacy level 1 is the full tub. Level 2 is the less expensive mini tub,
// so neither a numeric comparison nor a second saved slot is appropriate.
export const TUB_PRICE=2950,SMALL_TUB_PRICE=1650;
const tubSizes=Object.fromEntries(Object.keys(STARTER_SPECS).map(model=>{
 const axle=workshopParts.filter(p=>p.requiresTubs&&p.fitmentModelIds.includes(sizeClass(model)));
 return [model,{small:axle.find(p=>p.revision==='mm10'),big:axle.find(p=>p.dragUse&&p.clearance==='big')}];
}));
const frameClearance=(frame,modelId)=>frame===4||(sizeClass(modelId)!=='03'&&[2,3].includes(frame));
export function hasWheelTubs(build,modelId,part){
 if(build?.tubs===1||frameClearance(build?.frame,modelId))return true;
 if(build?.tubs!==2)return false;
 if(!part)return true;
 if(part.dragUse)return part.clearance==='mini';
 const limit=tubSizes[modelId]?.small;
 return !!limit&&(part.revision==='mm10'||part.clearance==='mini')&&(part.widthMm??limit.widthMm)<=limit.widthMm&&
  (part.rimWidthIn??limit.rimWidthIn)<=limit.rimWidthIn;
}
export function checkedBuild(value={}){
 if(!value||Array.isArray(value)||typeof value!=='object')throw Error('Invalid work order');
 for(const [slot,n] of Object.entries(value)){
  if(Object.hasOwn(selectable,slot)&&selectable[slot].includes(n))continue;
  if(slot.startsWith('fuel-')&&motors.includes(slot.slice(5))&&['EFI','Carby'].includes(n))continue;
  if(slot==='customBox'&&n===1&&value.autoRatios)continue;
  if(slot==='bars'&&n===1||slot==='ecu'&&n===1||slot==='tubs'&&(n===1||n===2))continue;
  if(slot==='swap'&&['manual','automatic'].includes(n))continue;
  if(validRatios(slot,n))continue;
  if(n===1&&motors.some(id=>slot===id+'-head'||slot===id+'-block'))continue;
  // Existing engine packages remain active. No new orders for those levels.
  const type=motors.includes(slot)?'engine':slot;
  if(!['cage','chutes','frame',...motors].includes(slot)||!Number.isInteger(n)||!prices[type][n])throw Error('Invalid race build');
 }
 return {...value};
}
export function fittedSafety(safety,build){
 const level=build.frame===4?3:build.cage??0;
 return {...safety,cage:CAGES[Math.max(level,CAGES.indexOf(safety.cage))],parachutes:Math.max(safety.parachutes,build.chutes??0)};
}
export function raceworksMenu(build,motor,modelId,transmission){
 checkedBuild(build);
 if(!motors.includes(motor))throw Error('Unrecognised engine');
 const frame=build.frame??0,pro=frame===4;
 const name=MOTORS[motor]?.name??'Original motor';
 const layout=motor==='stock'?layoutsByCar[modelId]:layouts[motor];
 if(!layout||!['automatic','manual'].includes(transmission))throw Error('Unknown vehicle');
 const [head,block]=billet[layout],pair=layout==='v8'||layout==='v6',auto=transmission==='automatic';
 const group='Gearbox & diff',other=auto?'manual':'automatic';
 const layoutName={rotary:'Twin rotor',i4:'4 cylinder',i6:'Straight six',v6:'V6',v8:'V8'}[layout];
 function extra(category,type,slot,title,description,cost,level=1,editor=null){
  const installed=level===1&&build[slot]===1;
  return {id:'works-'+slot+(editor?'-'+editor:''),source:'raceworks',group:category,type,slot,level,
   name:title,description,price:installed?0:cost,installed,editor,prior:build[slot]??null,transmission};
 }
 function ratio(count){
  const diff=count==='diff',slot=diff?'diffRatio':auto?'autoRatios':'manualRatios';
  const active=build[slot],current=active?.length===ratioDefaults[count].length?active:null;
  const stock=STARTER_SPECS[modelId][transmission].ratios??[2.45,1.45,1];
  const factory=!active&&!diff&&stock.length===count?stock.map(n=>Math.round(n*100)):null;
  const title=diff?'Custom final drive':'C&S built '+(auto?'auto':'manual')+' · '+count+' custom ratios';
  const desc=current?'Fitted · '+current.map(n=>(n/100).toFixed(2)).join(' / ')+' · Price per change':
   diff?'Higher ratios give more wheel torque and less speed per gear. Overrides the fitted diff.':
   (active?active.length+'-speed custom':stock.length+'-speed stock')+' fitted. Closer ratios reduce RPM drop on shifts.';
  return {...extra(group,diff?'Diff ratio':'Gear ratios',slot,title,desc,{2:2500,3:3500,5:10000,diff:1500}[count],count,count),factory};
 }
 const paidTubs=build.tubs===1?TUB_PRICE:build.tubs===2?SMALL_TUB_PRICE:0;
 function tubJob(small){
  const part=tubSizes[modelId][small?'small':'big'];
  const axle=({FWD:'Front',RWD:'Rear',AWD:'AWD'})[drivetrain(modelId,build)],bigFitted=build.tubs===1||frameClearance(frame,modelId);
  const installed=bigFitted||(small&&build.tubs===2);
  const size=small?'Small Tyre.':'Small Tyre + Big Tyre.';
  const note=small&&bigFitted?'Larger tubs already fitted.':
   !small&&!installed&&paidTubs?'Small tubs credited.':'Driven axle only.';
  return {id:small?'works-tubs-small':'works-tubs',source:'raceworks',group:'Chassis',type:'Wheel tubs',
   slot:'tubs',level:small?2:1,name:axle+(small?' mini tubs · Small tyre':' wheel tubs · Big tyre'),
   description:axle+' · '+size+' '+note,installed,superseded:small&&bigFitted,
   price:installed?0:small?SMALL_TUB_PRICE:TUB_PRICE-paidTubs,prior:build.tubs??null,transmission};
 }
 function job(group,type,slot,target,title,description){
  const key=slot==='engine'?motor:slot,prior=build[key]??0;
  let level=target,installed=prior>=target;
  if(slot==='frame'&&target<4){level=prior|target;installed=pro||!!(prior&target)}
  if(slot==='cage'&&pro)installed=true;
  const credit=slot==='frame'&&target===4?prices.cage[build.cage??0]:0;
  // Credit standalone tubs exactly once, when the frame first includes them.
  const tubCredit=slot==='frame'&&!frameClearance(prior,modelId)&&frameClearance(level,modelId)?paidTubs:0;
  const price=installed?0:prices[slot][level]-prices[slot][prior]-credit-tubCredit;
  return {id:'works-'+slot+'-'+target,source:'raceworks',group,type,slot:key,level:installed?prior:level,price,installed,name:title,description};
 }
 function fixedBox(count,title){
  const ratios=ratioDefaults[count],fitted=!build.customBox&&JSON.stringify(build.autoRatios)===JSON.stringify(ratios);
  return {...extra(group,'Gearboxes','autoRatios',title,'Fixed ratios '+ratios.map(n=>(n/100).toFixed(2)).join(' / ')+'. Replaces the current gear set.',count===2?2100:2900,count),
   id:'works-fixed-'+count,installed:fitted,preset:ratios};
 }
 return [
  job('Safety','Roll cages','cage',1,'8.50 cage','Street cage for passes down to 8.50 s. Adds weight and braces the cabin.'),
  job('Safety','Roll cages','cage',2,'6.00 cage','Full cage with rear bracing for passes down to 6.00 s. Stiffens the shell.'),
  job('Safety','Roll cages','cage',3,'Unlimited cage','Unlimited class with window net. Covers passes quicker than 6.00 s.'),
  job('Safety','Parachutes','chutes',1,'Single chute','For 140–199 mph. Auto release at the finish or pull CHUTE.'),
  job('Safety','Parachutes','chutes',2,'Twin chutes','For 200+ mph. Two canopies with automatic and manual release.'),
  job('Chassis','Fabrication','frame',1,'Tube front','Tubular front clip. Lightens the nose and shifts weight rearward.'),
  job('Chassis','Fabrication','frame',2,'Back half','Rebuilt rear rails and tubs. Lightens the rear and controls squat on launch.'),
  job('Chassis','Fabrication','frame',4,'Pro Mod chassis','Full tube chassis with tube front, back half and Unlimited cage. Prior frame and cage work credited.'),
  tubJob(false),tubJob(true),
  {...extra('Chassis','Wheelie bars','bars','Twin wheelie bars','Limits nose lift. Chalk rollers mark the road on contact.',1450),art:'back',kg:12},
  extra('Engine','CNC billet',motor+'-head',pair?'CNC billet heads (pair)':'CNC billet head',name+' · '+layoutName+' · More top-end airflow with a small low-RPM torque trade-off.',head),
  extra('Engine','CNC billet',motor+'-block','CNC billet block',name+' · '+layoutName+' · More cylinder pressure capacity under load. No extra power by itself.',block),
  extra('Ignition','ECUs','ecu','C&S programmable ECU','Fitted to this car. Extends ignition timing from ±'+stockLimit+'° to ±'+raceLimit+'°. No preset power gain.',3350),
  ...(auto?[fixedBox(2,'Powerglide'),fixedBox(3,'T400'),ratio(2),ratio(3),
   extra(group,'Torque converter','stallRpm','Adjustable stall · '+(build.stallRpm?.[0]??3000)+' RPM',
    'Overrides the fitted converter stall. Free adjustments from 1,800 to 5,500 RPM. Manual conversion removes this upgrade.',
    build.stallRpm?0:2500,1,'stall')]:[ratio(5)]),
  ratio('diff'),
  extra(group,'Conversion','swap',auto?'Auto to manual':'Manual to auto',
   auto&&build.stallRpm?'Removes adjustable stall and custom gears. Your diff stays and the converter returns to your tote.':
    'Fit '+(auto?'a manual':'an automatic')+' gearbox with stock ratios. Custom gears are lost. Diff stays. Fitted '+(auto?'converter':'clutch')+' returns to your tote.',auto?6500:8500,other),
  ...options(build,modelId,motor)
 ];
}
export function chassisTune(frame,cage,drive='rear'){
 const pro=frame===4,front=pro||!!(frame&1),back=pro||!!(frame&2);
 return {massDelta:frameKg[frame]+cageKg[CAGES.indexOf(cage)],
  drop:pro?.075:0,frontBias:pro?(drive==='front'?.015:-.035):(front?-.015:0)+(back?.009:0),
  // Effective roll coupling increases with shell stiffness. Retune the
  // rear dampers for squat control, retaining load on the driven axle.
  roll:1+[0,.04,.07,.1][CAGES.indexOf(cage)]+(pro?.05:0),
  rearRate:!back?1:drive==='front'?(pro?1.32:1.2):(pro?.8:.9),
  compression:!back?1:drive==='front'?1.45:1.18,rebound:!back?1:pro?1.4:1.25};
}
export function applyBillet(work,motor,engine){
 if(work[motor+'-head']){
  // Larger runners trade a little port velocity for top-end flow.
  engine.torqueCurve=engine.torqueCurve.map(([rpm,nm])=>{
   const x=Math.max(0,Math.min(1,(rpm/engine.designRpm-.32)/.52));
   return [rpm,nm*(rpm<=engine.idleRpm?1:.98+.12*x*x*(3-2*x))];
  });
 }
 if(work[motor+'-block'])engine.designBmepPa*=1.45;
}
// Compatibility for motors built before the billet catalogue.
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
