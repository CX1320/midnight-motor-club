// MMC hardware estimates. Actual installed weight depends on tubing,
// shell and cut lines. Figures are kg, signed for net changes.
import {STARTER_SPECS} from './starter-specs-v1.16.3.mjs';
// 1 5/8 x .083 chromoly (2.04 kg/m), with mounting plates.
// The chassis comparison includes the metal cut out of the shell.
export const cageKg=[0,36,54,72],frameKg=[0,-11.34,-9.07,-20.41,-140],chuteKg=5;
export const reductionKg=[0,-18,-38,-62];
export const awdModels=['04','14','15','16','17'];
export function drivetrain(model,work={}){
 const original=STARTER_SPECS[model]?.drive,drive=work.drivetrain??original;
 if(!original||drive==='AWD'&&!awdModels.includes(model)||drive==='FWD'&&original!=='FWD')throw Error('This conversion does not fit the car.');
 return drive;
}
export function driveDelta(model,work){
 const original=STARTER_SPECS[model].drive,drive=drivetrain(model,work);
 return drive===original?0:drive==='AWD'?82:original==='AWD'?-56:24;
}
const carburetted=['02','08','09','10','11','12','13'];
export function fuelSystem(model,motor,work={}){
 const code=motor==='stock'?model:motor.replace(/^oem/,'');
 return work['fuel-'+motor]??(carburetted.includes(code)||['bbf','sbf'].includes(code)?'Carby':'EFI');
}
// NOS bottle tares in lb from Holley A5094-SNOS. Model one tare per size.
export const bottles=[[5,8.3,360],[10,15,540],[15,23.9,735],[20,27,940]].map(([lb,tare,price])=>{
 const id='cs16-bottle-'+lb;
 return {id,partId:id,slot:'nitrous',family:'nitrous',type:'Nitrous bottles',componentType:'nitrous-kit',category:'Intake & boost',
  group:'Nitrous',brand:'C&S',shopId:'raceworks',retail:true,enabled:true,revision:'cs16',modular:true,
  name:'C&S '+lb+' lb bottle',price,physics:{bottleLb:lb},massDelta:(lb+tare)*.45359237,
  description:'Full '+lb+' lb charge. Empty '+(tare*.45359237).toFixed(2)+' kg. Fit via Intake & boost.',
  fitmentModelIds:['01','02','03'],fitmentTransmissions:['manual','automatic']};
});
export const jets=[25,35,50,75,100,125,150,175,200,250,300,350,400,450,500,600,700,800,900,1000,1100,1200];
export const nozzles=['Plate','Fogger','Direct port'],solenoids=['Wet','Dry'];
export const selectable={jet:jets,nozzle:nozzles,solenoid:solenoids,drivetrain:['FWD','RWD','AWD'],reduction:[1,2,3],button:[0,1],wot:[0,1],timer:[0,1]};
export const activeTrigger=w=>!!(w.button||w.wot||w.timer);
export function spraySpec(w){
 if(!w.jet||!w.nozzle||!w.solenoid||!activeTrigger(w))return null;
 return {shotHp:w.jet,delivery:w.nozzle,solenoid:w.solenoid};
}
export function sprayRequest(w,controls,elapsed){
 return activeTrigger(w)&&elapsed!=null&&elapsed>=0&&(!w.button||!!controls.nitrous)&&
  (!w.wot||controls.throttle>=.99)&&(!w.timer||elapsed>=(w.delay?.[0]??0)/100);
}
export function options(build,model,motor){
 const list=[];
 function add(group,type,slot,level,name,description,price,art,kg,extra={}){
  const prior=build[slot]??null,installed=prior===level;
  list.push({id:'cs16-'+slot+'-'+level,source:'raceworks',group,type,slot,level,name,description,
   installed,price:installed?0:price,prior,art,kg,...extra});
 }
 const drive=drivetrain(model,build),factory=STARTER_SPECS[model].drive;
 for(const next of new Set(['RWD',...(awdModels.includes(model)?['AWD']:[]),factory])){
  if(next===drive)continue;
  const kg=driveDelta(model,{drivetrain:next})-driveDelta(model,build);
  add('Gearbox & diff','Conversion','drivetrain',next,drive+' to '+next,
   (next==='AWD'?'50/50 centre split. ':next==='RWD'?'Rear wheels driven. ':'Front wheels driven. ')+'Keeps your gear ratios.',
   next===factory?2600:next==='AWD'?12500:8500,'diff',kg);
 }
 const from=fuelSystem(model,motor,build),to=from==='EFI'?'Carby':'EFI';
 add('Fuel system','Conversion','fuel-'+motor,to,from+' to '+to,
  'For this engine. '+(to==='EFI'?'Electronic injection restores precise part-throttle fuelling.':'Carburettor and manifold. Softer part-throttle response. Dry nitrous needs EFI.'),
  to==='EFI'?2450:1650,'intake',to==='EFI'?2:-2);
 for(const [i,title] of ['Rear seat delete','Interior strip','Lightweight panels'].entries()){
  const n=i+1,old=build.reduction??0;
  add('Chassis','Weight reduction','reduction',n,title,'Stage '+n+' · '+(-reductionKg[n])+' kg total saved. Includes earlier stages.',
   [0,350,1450,4600][n]-[0,350,1450,4600][Math.min(n,old)],'front',reductionKg[n],{installed:old>=n});
 }
 for(const hp of jets)add('Nitrous','Jets','jet',hp,hp+' hp'+(hp>=600?' · Pro Mod':''),'Rated total shot. Requires bottle, solenoid, nozzle and wiring.',45+hp,'nitrous',.03);
 for(const name of solenoids)add('Nitrous','Solenoids','solenoid',name,name,name==='Wet'?'Adds fuel with nitrous.':'Uses engine fuelling. '+(from==='EFI'?'Requires EFI.':'Disabled on this carby. Convert to EFI first.'),name==='Wet'?395:250,'nitrous',name==='Wet'?1.1:.55);
 for(const [i,name] of nozzles.entries())add('Nitrous','Nozzles','nozzle',name,name,
  ['Under the throttle body.','Fogger at the intake.','One outlet per port.'][i],[310,425,1290][i],'nitrous',[.65,.3,1.6][i]);
 for(const [slot,label] of [['button','Button'],['wot','Wide open throttle'],['timer','Timed opening']]){
  const on=!!build[slot],owned=build[slot]!=null;
  add('Nitrous','Wiring',slot,on?0:1,label+' · '+(on?'On':'Off'),
   'Switch '+(on?'off':'on')+'. All enabled triggers must agree.'+(slot==='timer'?' Delay from launch.':''),
   owned?0:slot==='timer'?225:90,'nitrous',.12,{toggle:true});
 }
 if(build.timer)add('Nitrous','Wiring','delay','delay','Delay · '+((build.delay?.[0]??0)/100).toFixed(2)+' s',
  'Adjust the delay after launch. Other enabled triggers still apply.',0,'nitrous',0,{editor:'delay'});
 return list;
}
