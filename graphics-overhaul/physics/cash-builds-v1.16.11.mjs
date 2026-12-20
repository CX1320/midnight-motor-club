import {SETS,MOTORS} from './engine-projects-v1.16.3.mjs';
import {motorFits} from './swap-fitment-v1.16.3.mjs';
import {swapParts} from './swap-parts-v1.16.0.mjs';
// The catalogue, fitment, engine swaps and gear editor share the player's
// definitions. Only combinations with measured street passes can enter.
import {CATALOG} from './performance-catalog.mjs';
import {fits,range} from './workshop-catalog-v1.16.3.mjs';
import {modelIds,byId} from './showroom-v1.16.3.mjs';
import {canSwap} from '../../pwa/engine-store-v1.16.11.mjs';
import {checkedBuild,raceworksMenu} from './raceworks-v1.16.7.mjs';
const metric={intake:'high',cam:'high',exhaust:'high',converter:'stall',tyres:'grip'};
export function contender(modelId,engineId,drive,launch=.52,frame=4,gears=[235,146,100],rank=0){
 const upgrades=[];
 for(const family of Object.keys(metric)){
  const list=CATALOG.filter(p=>p.enabled&&p.family===family&&fits(p,modelId,'automatic'));
  const key=metric[family];
  list.sort((a,b)=>b.physics[key]-a.physics[key]||a.price-b.price);
  if(list.length)upgrades.push({catalogId:list[Math.min(rank,list.length-1)].id,condition:100});
 }
 const work={...(frame?{frame}:{}),[engineId+'-head']:1,[engineId+'-block']:1,diffRatio:[drive],autoRatios:gears};
 checkedBuild(work);
 return {modelId,engineId,transmission:'automatic',upgrades,work,launch,conditions:{}};
}
// Walk the same Raceworks offers as the owner. Convert the transmission
// before ordering gears. The conversion itself never carries ratios over.
export function racePackage(modelId,engineId,index){
 const manual=index%2===0,transmission=manual?'manual':'automatic';
 const car=contender(modelId,engineId,340,manual?.33:.36,0,undefined,index%3);
 car.transmission=transmission;
 const work={};
 let box=manual?'automatic':'manual';
 function order(slot,level,values){
  const item=raceworksMenu(work,engineId,modelId,box).find(x=>x.slot===slot&&x.level===level);
  if(!item||item.installed)return;
  if(slot==='swap'){delete work.manualRatios;delete work.autoRatios;box=item.level}
  work[slot]=values??item.level;checkedBuild(work);
 }
 order('swap',transmission);
 const frame=[1,2,4,3][index%4];
 if(frame===3){order('frame',1);order('frame',3)}else order('frame',frame);
 if(frame!==4)order('cage',1+index%3);
 order('chutes',1+index%2);
 order(engineId+'-head',1);order(engineId+'-block',1);
 if(manual)order('manualRatios',5,[295,201,145,110,85]);
 else if(index%4===1)order('autoRatios',2,[180,100]);
 else order('autoRatios',3,[248,148,100]);
 order('diffRatio','diff',[manual?315:390]);
 car.work=work;
 car.upgrades=car.upgrades.filter(part=>fits(CATALOG.find(p=>p.id===part.catalogId),modelId,transmission));
 for(const family of ['clutch','pads','diff']){
  const choices=CATALOG.filter(p=>p.enabled&&p.family===family&&fits(p,modelId,transmission));
  if(choices.length)car.upgrades.push({catalogId:choices[index%choices.length].id,condition:100});
 }
 return car;
}
// Keep all old challenge positions fixed. Additions use a full setup identity.
const legacy=['02','01','03'].flatMap((model,i)=>['ls','coyote','barra','k24'].filter(id=>canSwap(model,id))
 .flatMap((id,j)=>[...[300,340,390].map(d=>contender(model,id,d,model==='01'?.43:.36)),racePackage(model,id,i*4+j)]));
export const oldCount=legacy.length;
// Select only hardware that can be ordered together for this chassis.
function streetHemi(modelId,[drive,launch,stall,jet,delay,first,top]){
 const transmission='automatic',engineId='hemi';
 if(!canSwap(modelId,engineId))return null;
 const shelf=range.filter(p=>p.enabled&&fits(p,modelId,transmission)&&motorFits(p,engineId));
 const order=[...shelf.filter(p=>p.requiredMotor===engineId),
  shelf.find(p=>p.dragUse==='Street'&&p.diameterIn===30&&p.widthMm&&p.id.endsWith('-125-15')),
  ...['gearbox','coupler','diff'].map(slot=>shelf.filter(p=>p.slot===slot).sort((a,b)=>b.price-a.price)[0]),
  ...(jet?[shelf.find(p=>p.id==='cs16-bottle-10')]:[]),
  ...shelf.filter(p=>p.id.includes('rookline')&&['front-shocks','rear-shocks','rear-springs'].includes(p.slot))];
 if(order.some(p=>!p)||!order.some(p=>p.blockMotor===engineId))return null;
 const upgrades=order.map(p=>({catalogId:p.id,condition:100,...(p.modular?{bottleRemaining:1}:{})}));
 const work={swap:transmission,frame:4,autoRatios:[first,top],customBox:1,diffRatio:[drive],stallRpm:[stall],chutes:2,reduction:3};
 if(modelId==='04'||modelId==='15')work.drivetrain='AWD';
 if(jet)Object.assign(work,{jet,nozzle:'Direct port',solenoid:'Wet',timer:1,wot:1,delay:[delay]});
 checkedBuild(work);
 return {modelId,engineId,transmission,upgrades,work,launch,conditions:{}};
}
let pool;
export function candidates(){
 if(pool)return pool;
 const all=[...legacy];
 for(const model of modelIds){
  // Stock examples retain a real factory box. The tuned examples can use
  // the Raceworks gearbox conversions available to the player.
  for(const transmission of byId[model]?.boxes??['manual','automatic']){
   all.push({modelId:model,engineId:'stock',transmission,work:{},upgrades:[],conditions:{},launch:.55});
  }
  for(const motor of Object.keys(MOTORS)){
   if(!canSwap(model,motor))continue;
   const code=Array.from(model+motor).reduce((n,s)=>n+s.charCodeAt(0),0);
   if(!byId[model]&&['ls','coyote','barra','k24'].includes(motor))continue;
   // Include a converted automatic alongside each manual swap. A manual
   // that stalls in qualifying must not rule out the other gearbox.
   const index=code%12;
   for(const variant of index%2?[index]:[index,index+1]){
    const build=racePackage(model,motor,variant);
    if(!SETS[motor]){
     build.upgrades=build.upgrades.filter(part=>motorFits(CATALOG.find(p=>p.id===part.catalogId),motor));
     build.upgrades.push(...swapParts.filter(p=>p.requiredMotor===motor).map(p=>({catalogId:p.id,condition:100})));
     delete build.work[motor+'-head'];delete build.work[motor+'-block'];
    }
    all.push(build);
   }
  }
 }
 // Preserve the V1.15 plate and driver indices. The qualifier keys are
 // full builds, so new setups can be appended without changing an old ID.
 const added=b=>Number(b.engineId==="ls60"||b.engineId.startsWith("oem"));
 all.sort((a,b)=>added(a)-added(b));
 // Append variants so booked challenges keep their original IDs and builds.
 for(const [i,modelId] of modelIds.entries()){
  const base=all.find(b=>b.modelId===modelId&&b.engineId!=='stock'&&b.transmission==='automatic');
  if(!base)continue;
  for(const [brand,size] of [['Street',i%2?'28 × 12.5 R15':'26 × 9.5 R15'],['Track',i%2?'26 × 9-15':'31 × 14-15']]){
   const tyre=range.find(p=>p.dragUse===brand&&p.size===size&&fits(p,modelId,base.transmission));
   const upgrades=base.upgrades.filter(u=>!u.catalogId.startsWith('tyres-'));
   all.push({...base,work:{...base.work,tubs:tyre.clearance==='big'?1:2},upgrades:[...upgrades,{catalogId:tyre.id,condition:100}]});
  }
 }
 const added162=b=>Number(b.modelId==='17'||b.engineId==='oem17');
 all.sort((a,b)=>added162(a)-added162(b));
 // Append only, so paid bookings keep their original build and plate.
 for(const model of ['04','15','16','17']){
  for(const spec of [[365,.70,2800,0,0,148,100],[355,.71,3100,150,480,159,100],
   [355,.65,3300,250,470,169,100],[335,.64,3300,250,430,175,97],
   [335,.67,2900,200,420,162,95],[320,.70,2900,200,460,160,96]]){
   const build=streetHemi(model,spec);
   if(build)all.push(build);
  }
 }
 pool=Array.from(new Map(all.map(b=>[JSON.stringify(b),b])).values());
 return pool;
}
// Regenerated by qualify-cash-days when the car/parts catalogue changes.
// Store full build signatures. A changed build cannot inherit another time.
import {measured} from './cash-qualifying-v1.16.6.mjs';
export function qualified(t,records=measured){
 const cars=[];
 for(const build of candidates()){
  const et=records[JSON.stringify(build)];
  if(Number.isFinite(et)&&et>0&&et>=t.floor&&et<t.peak)cars.push({build,et});
 }
 return cars.sort((a,b)=>a.et-b.et);
}
// One incident draw per booked pass. All three bands narrow together
// with the opponent's own REP. Mechanical wear and officials still apply.
export function mistakeChance(rep=200){
 return .012+.168/(1+Math.max(0,rep)/105);
}
export function form(build,random=Math.random,rep){
 const risk=random()/mistakeChance(rep),weak=risk<.25;
 return {build:{...build,conditions:{...build.conditions,...(weak?{gearbox:.000001+random()*.000008}:{})}},
  incident:weak||risk>=1?'':risk<.65?'red-light':'centerline',reaction:.07+random()*.2};
}
export function localRival(n,venue,random=Math.random,rep){
 const model=n.modelId??n.id;
 const eligible=candidates().filter(b=>b.modelId===model&&measured[JSON.stringify(b)]>0);
 const stock=random()<.26;
 const matches=eligible.filter(b=>(b.engineId==='stock')===stock);
 const pool=matches.length?matches:eligible;
 if(!pool.length)throw Error('No qualified opponent for '+model);
 const build=pool[Math.floor(random()*pool.length)];
 const work={...build.work};
 if(venue==='strip'&&build.engineId!=='stock'){
  work.cage=work.cage??3;work.chutes=work.chutes??2;
 }
 return form({...build,work},random,rep);
}
