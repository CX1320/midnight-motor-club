import {steps} from './staged-turbos-v1.16.20.mjs';
import {competitionParts,competitionKits} from './pro-hardware-v1.16.16.mjs';
import {bottles} from './cs-hardware-v1.16.3.mjs';
import {sizeClass} from './showroom-v1.16.3.mjs';
import {swapAdders} from './swap-adders-v1.16.0.mjs';
import {swapParts} from './swap-parts-v1.16.0.mjs';
import {powerAdders} from './power-adder-catalog-v1.16.0.mjs';
import {naParts} from './high-compression-v1.16.0.mjs';
// Published supplier revisions remain available alongside these house ranges.
import {aftermarketStock} from './aftermarket-stock-v1.16.3.mjs';
import {CATALOG_BY_ID as published,SHOPS as suppliers,fits as fitsClass,pitPrice} from './performance-catalog.mjs';
export {pitPrice};
// Common platform fitments keep the supplier's original receipt ID.
export const fits=(part,model,box)=>fitsClass(part,sizeClass(model),box);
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
const entries=[];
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
   entries.push({id,partId:id,revision:'mm7',retail:true,factory,shopId,brand:brands[shopId],family,slot,
    type:factory&&slot==='tyres'?'Street tyres':type,group,category,componentType,transmission,
    name:brands[shopId]+' '+name,price:factory?stock:price,enabled:true,initialCondition:100,
    fitmentModelIds:[model],fitmentTransmissions:transmission?[transmission]:both,
    massDelta:factory?0:mass,description:factory?'':note,physics:factory?{}:legacy[family]??{}});
  }
 }
}
// A retired SKU still identifies the original part for fitting, wear and sale.
for(const block of entries.filter(p=>p.slot==='block'&&p.shopId==='raceworks')){
 block.name='C&S Reinforced factory block';
 block.description='Reinforced factory casting. Handles 18% more cylinder pressure at full condition. No power gain by itself.';
 block.physics={pressureMargin:.18};
 const id=block.id.replace(/_block$/,'_race-block');
 entries.push({...block,id,partId:id,name:'C&S Aftermarket race block',price:6000,massDelta:5,
  description:'Race casting. Handles 32% more cylinder pressure at full condition. No power gain by itself.',
  physics:{pressureMargin:.32}});
}
// Each new C&S product has its own receipt ID. An older casting or gear
// set in a save retains its original state, specifications and resale record.
// The price is AUD per set. None of the simulation reads the price.
const raceHardware={
 crankshaft:['4340 forged crankshaft',2450,-.7,{inertia:.94},'Balanced forged crank. Cuts rotational inertia by 6% while retaining flywheel energy.'],
 pistons:['Forged piston set',1590,-.12,{limit:1.23,ultimate:1.32,fatigue:.66},'Stronger crowns raise the load threshold by 23%. Detonation still damages them.'],
 rods:['H-beam rod set',1750,.15,{limit:1.27,ultimate:1.38,fatigue:.65},'27% more load margin for high RPM. The thicker beams add weight.'],
 bearings:['Race main & rod bearings',350,0,{drag:.955,limit:1.25,ultimate:1.3,fatigue:.67},'Coated shells cut drag at high revs and withstand more load. Oil starvation still hurts.'],
 'cylinder-head':['CNC ported heads',3980,-1.5,{low:.965,high:1.085},'Big ports improve high-RPM flow. Expect less torque below the power band.'],
 cam:['Long-duration race cams',695,.1,{low:.875,high:1.135},'Strong top end with weaker low-speed torque. Match gearing and stall to keep revs up.'],
 'valve-springs':['Dual valve springs',700,.12,{low:.996,high:1.018,drag:1.012},'Higher seat pressure helps control the valves at high RPM but adds drag.'],
 valvetrain:['Lightweight valvetrain',965,-.31,{limit:1.28,ultimate:1.36,fatigue:.65},'Lighter valve gear raises the stress threshold by 28% at sustained high RPM.'],
 headGasket:['MLS head gasket kit',550,.04,{limit:1.3,ultimate:1.4,fatigue:.6},'Layered steel adds 30% more sealing margin. Severe knock or heat can still cause a leak.'],
 radiator:['Alloy race radiator',1580,1.65,{cooling:1.32},'Larger core adds 32% cooling capacity with extra weight over the nose.'],
 'engine-cooling':['High-flow pump kit',650,.55,{cooling:1.14,drag:1.018},'Moves more coolant at speed. Adds 14% cooling and a small drive load.'],
 auto:['Built automatic gearbox',8500,4.8,{shift:.72,capacity:1.62,ultimate:1.52},'62% higher input torque rating and quicker shifts. Keeps current ratios.'],
 manual:['Close-shift manual gearbox',6550,2.4,{shift:.72,capacity:1.62,ultimate:1.52},'Reinforced gears and shorter shift time. Keeps current ratios and needs a suitable clutch.'],
 converter:['High-stall converter',2600,-.9,{stall:1.25,multiplication:1.02},'Higher launch RPM helps a big cam. Extra slip builds heat and can spin the tyres.'],
 clutch:['Twin-plate ceramic clutch',2940,.7,{clamp:1.62,heat:1.48},'62% more clamp force and 48% more heat capacity. A hard launch can overwhelm the tyres.'],
 diff:['Short-ratio race diff',2990,3.2,{ratio:1.13,efficiency:.995},'13% shorter gearing. Stronger launch, earlier shifts. A custom final drive takes priority.'],
 intake:['High-rise intake',2350,1.45,{low:.955,high:1.07},'Large runners favour high RPM and trade away some low-speed response.'],
 exhaust:['Competition headers',1250,-1.8,{low:.975,high:1.078},'Large primaries help top-end flow. Smaller pipes can pull harder off the line.'],
 tyres:['Drag radial set',2950,5.1,{grip:1.14,prep:1.23,wear:1.36},'Best on a prepared strip. Less bite on the street than some softer tyres. Wears quickly.'],
 'front-brake':['Front brakes · race kit',3395,2.9,{braking:1.13,fade:130},'Front fade starts 130°C later. Race pads trade some cold bite for heat resistance.'],
 'rear-brake':['Rear brakes · race kit',1395,1.55,{braking:1.09,fade:105},'Rear fade starts 105°C later. Less cold bite helps manage rear lock-up.']
};
for(const part of entries.filter(p=>p.shopId==='raceworks'&&p.slot!=='block')){
 const [title,price,massDelta,physics,description]=raceHardware[part.id.split('_')[3]];
 const id=part.id.replace(/^mm7_/,'mm9_');
 const product={...part,id,partId:id,revision:'mm9',name:'C&S '+title,price,massDelta,physics,description};
 if(part.slot==='tyres'){
  const model=part.fitmentModelIds[0],axle=model==='03'?'front':'rear';
  const [widthMm,rimWidthIn]={'01':[275,10],'02':[235,8],'03':[225,8]}[model];
  Object.assign(product,{widthMm,rimWidthIn,axle,requiresTubs:true,name:'C&S '+(widthMm/25.4).toFixed(1)+'″ drag radials',
   description:rimWidthIn+'″ wheels. Fit big-tyre '+axle+' wheel tubs at C&S. Sold in pairs.'});
 }
 entries.push(product);
}
// Leave mm7 and r1 receipts in the resolver, outside the new-sale range.
entries.push(...aftermarketStock(entries,published));
// A kit assembly can only be built from its separate pieces. The swap
// variants have a dedicated, motor-filtered shelf and no direct order.
entries.push(...powerAdders,...naParts,...swapParts,...swapAdders);
import {dragTyres} from './drag-tyres-v1.16.1.mjs';
// Retain the older inventory and fitted IDs on their original calibration.
// Each pair uses the stock rolling diameter. Keep mm9 receipts for the widest.
const sizes={
 '01':[[205,6],[225,7],[235,7],[245,8],[255,8.5],[275,10]],
 '02':[[155,4.5],[175,5],[195,6],[205,6],[225,7],[235,8]],
 '03':[[175,5],[185,5.5],[195,6],[205,7],[215,7],[225,8]]
};
for(const max of entries.filter(p=>p.revision==='mm9'&&p.slot==='tyres')){
 entries.push(...dragTyres(max));
 const model=max.fitmentModelIds[0],rows=sizes[model];
 for(const [widthMm,rimWidthIn] of rows.slice(0,-1)){
  const id=max.id+'-'+widthMm,requiresTubs=widthMm!==rows[0][0];
  const mini=widthMm<=({ '01':235,'02':205,'03':195 })[model];
  const price=2950-10*(max.widthMm-widthMm);
  entries.push({...max,id,partId:id,revision:'cs16',csSize:true,widthMm,rimWidthIn,price,requiresTubs,
   clearance:mini?'mini':'big',massDelta:5.1-(max.widthMm-widthMm)*.05,treadPattern:'drag-radial',
   name:'C&S '+(widthMm/25.4).toFixed(1)+'″ drag radials',description:rimWidthIn+'″ rims · driven pair. '+
    (!requiresTubs?'Factory clearance.':mini?'Mini or big tubs required.':'Big tubs required.')});
 }
}
entries.push(...bottles,...competitionParts,...steps,...competitionKits);
export const range=entries.filter(p=>p.id.startsWith("step17_")||p.id.startsWith("pro16_")||!(p.shopId==='raceworks'&&(p.blockMotor==='ls'||p.slot==='tyres'&&!p.dragUse||['diff','gearbox'].includes(p.slot)))&&
 (p.revision==='cs161'||p.revision==='cs16'||p.revision==='mm12'||p.revision==='mm11'||p.shopId==='ripco'||p.revision==='mm10'||
 (p.shopId==='raceworks'&&(p.slot==='block'||p.revision==='mm9'))));
import {houseRanges} from './house-ranges-v1.16.20.mjs';
import {supplier as houseSeller} from './progression-v1.16.20.mjs';
const house=houseRanges(range,brands,houseSeller);
range.push(...house);entries.push(...house);
import {exhaustSystem} from './exhaust-systems-v1.16.23.mjs';
export const CATALOG_BY_ID=new Map([...published,...entries.map(p=>[p.id,p])]);
for(const [id,p] of CATALOG_BY_ID)if(p.slot==='exhaust')CATALOG_BY_ID.set(id,exhaustSystem(p));
for(const [i,p] of range.entries())if(p.slot==='exhaust')range[i]=CATALOG_BY_ID.get(p.id);
export function trustedPart(id,model,transmission){
 const p=CATALOG_BY_ID.get(id);return fits(p,model,transmission)?p:null;
}
export function resolveFitted(items,model,transmission){
 const out={};
 for(const item of items||[]){
  const p=trustedPart(item.catalogId,model,transmission);
  if(!p||out[p.slot]||!Number.isInteger(item.condition)||item.condition<0||item.condition>100)throw Error('Invalid fitted part');
  out[p.slot]={...p,condition:item.condition};
  if(p.slot==='nitrous'){
   const remaining=item.bottleRemaining??1;
   if(!Number.isFinite(remaining)||remaining<0||remaining>1)throw Error('Invalid bottle level');
   out.nitrous.bottleRemaining=remaining;
  }
 }
 if(out['brake-pads']&&(out['front-brake']||out['rear-brake']))throw Error('Conflicting brake sets');
 return out;
}
