// Part IDs, fitments and economy values are mirrored in the Firestore rules.
// Published supplier revisions remain available alongside these house ranges.
import {CATALOG_BY_ID as published,SHOPS as suppliers,fits,pitPrice} from './performance-catalog.mjs';
export {fits,pitPrice};
export const SHOPS={...suppliers,raceworks:'Cut & Shut Raceworks',ripco:'Ripco'};
export const brands={rookline:'Rookline',vanta:'Vanta',overpass:'Overpass',raceworks:'C&S',ripco:'Stock'};
const models=['01','02','03'];
const both=['automatic','manual'];
// Slot, label, tote type, shop section, aftermarket price, factory price,
// mass change (kg), function. An absent stock price uses Ripco's engine
// spare or consumables store, preserving unlocks and existing stacks.
const parts=[
 ['block','Engine block','Blocks','Short block',1200,0,3,'Reinforced bores cope with higher cylinder pressure.'],
 ['crankshaft','Crankshaft','Crankshafts','Short block',650,0,-1.1,'A balanced lighter crank lets the engine pick up revs faster.'],
 ['pistons','Piston set','Pistons','Short block',480,0,-.18,'Forged crowns tolerate more heat and load before cracking.'],
 ['rods','Connecting rods','Connecting rods','Short block',540,0,-.2,'Stronger rods resist stretching at high revs.'],
 ['bearings','Bearing set','Bearings','Short block',95,0,0,'Coated shells reduce friction and protect the crank under load.'],
 ['cylinder-head','Cylinder head set','Cylinder heads','Cylinder head',1150,0,-1.8,'Ported runners improve breathing near the top of the rev range.'],
 ['cam','Camshaft set','Camshafts','Cylinder head',320,0,.1,'Longer valve opening trades low-end pull for top-end flow.'],
 ['valve-springs','Valve springs','Valve springs','Cylinder head',165,0,.08,'Stiffer springs keep the valves following the cams at high RPM.'],
 ['valvetrain','Valvetrain','Valvetrain','Cylinder head',385,0,-.25,'Lighter valve gear reduces stress at high RPM.'],
 ['radiator','Radiator','Radiators','Cooling',240,0,.8,'A larger core sheds more heat from the coolant.'],
 ['engine-cooling','Cooling system','Cooling systems','Cooling',210,0,.45,'A high-flow pump improves heat transfer through the cooling system.'],
 ['headGasket','Head gasket','Head gaskets','Cylinder head',110,0,.03,'Layered steel resists combustion pressure and heat better than a stock gasket.'],
 ['gearbox','Gearbox','Gearboxes','Transmission',4200,2500,3,'Reinforced gears handle higher input torque and shift faster.'],
 ['coupler','Torque converter','Torque converters','Transmission',1150,750,-1.2,'Higher stall speed lets the motor build revs before launch.','automatic'],
 ['coupler','Clutch','Clutches','Transmission',980,750,-.55,'More clamp force and heat capacity help prevent slip under load.','manual'],
 ['diff','Differential','Differentials','Transmission',1550,1200,1.5,'Shorter gearing increases wheel torque. A custom final drive overrides it.'],
 ['intake','Intake','Intake manifolds','Intake & exhaust',280,160,.6,'Larger runners favour airflow at higher revs.'],
 ['exhaust','Headers','Headers','Intake & exhaust',340,200,-1.7,'Tuned runners improve scavenging as revs rise.'],
 ['tyres','Drag tyres','Drag tyres','Wheels & tyres',760,500,3.5,'A softer compound increases launch grip at the expense of tread life.'],
 ['front-brake','Front brakes','Front brakes','Brakes',415,250,.65,'Higher-friction front pads add stopping force at the front wheels.'],
 ['rear-brake','Rear brakes','Rear brakes','Brakes',330,200,.45,'Higher-friction rear pads add stopping force at the rear wheels.']
];
const legacy={intake:{low:.99,high:1.055},exhaust:{low:1,high:1.06},cam:{low:.96,high:1.105},
 converter:{stall:1.18,multiplication:1.06},clutch:{clamp:1.4,heat:1.32},diff:{ratio:1.08,efficiency:1.002},tyres:{grip:1.18,wear:1.16}};
export const range=[];
for(const [slot,title,type,group,price,stock,mass,note,box] of parts){
 for(const shopId of Object.keys(brands))for(const model of models){
  const factory=shopId==='ripco';
  if(factory&&!stock)continue;
  for(const transmission of slot==='gearbox'?both:[box]){
   const auto=transmission==='automatic';
   const key=slot==='gearbox'?(auto?'auto':'manual'):slot==='coupler'?(auto?'converter':'clutch'):slot;
   const name=slot==='gearbox'?(auto?'Automatic':'Manual')+' gearbox':factory&&slot==='tyres'?'Tyres':title;
   const id=['mm7',shopId,model,key].join('_');
   const family=slot==='coupler'?key:slot;
   const category=group==='Transmission'?'Drivetrain':group==='Brakes'?'Suspension & brakes':
    slot==='intake'?'Intake & boost':slot==='exhaust'?'Exhaust & cooling':slot==='tyres'?group:slot==='headGasket'?'Consumables':'Engine';
   const componentType=slot==='engine-cooling'?slot:slot.endsWith('-brake')?slot+'s':undefined;
   range.push({id,partId:id,revision:'mm7',retail:true,factory,shopId,brand:brands[shopId],family,slot,
    type:factory&&slot==='tyres'?'Street tyres':type,group,category,componentType,transmission,
    name:brands[shopId]+' '+name,price:factory?stock:price,enabled:true,initialCondition:100,
    fitmentModelIds:[model],fitmentTransmissions:transmission?[transmission]:both,
    massDelta:factory?0:mass,description:factory?'':note,physics:factory?{}:legacy[family]??{}});
  }
 }
}
export const CATALOG_BY_ID=new Map([...published,...range.map(p=>[p.id,p])]);
export function trustedPart(id,model,transmission){
 const p=CATALOG_BY_ID.get(id);return fits(p,model,transmission)?p:null;
}
export function resolveFitted(items,model,transmission){
 const out={};
 for(const item of items||[]){
  const p=trustedPart(item.catalogId,model,transmission);
  if(!p||out[p.slot]||!Number.isInteger(item.condition)||item.condition<0||item.condition>100)throw Error('Invalid fitted part');
  out[p.slot]={...p,condition:item.condition};
 }
 if(out['brake-pads']&&(out['front-brake']||out['rear-brake']))throw Error('Conflicting brake sets');
 return out;
}
