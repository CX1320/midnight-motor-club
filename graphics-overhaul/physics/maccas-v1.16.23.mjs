import {MACCAS_NPCS as original} from './maccas.mjs';
import {byId} from './showroom-v1.16.3.mjs';
import {form,namedQualifiers as qualified,eligible,required} from './npc-access-v1.16.23.mjs';
import {MACCAS_NPCS as oldGrid} from './maccas-v1.16.15.mjs';
export {isStreetVenue} from './maccas.mjs';

// Macca's and Cash Days use the same dry quarter-mile. These times are
// qualifying results only. All five opponents run the regular race worker.
export function prizeFor(et,stock=false){
 if(!Number.isFinite(et)||et<=0)throw Error('A clean qualifying pass is required.');
 if(stock)return 100;
 if(et<=10)return 1000;
 return Math.max(100,Math.min(999,100+Math.round((19-et)*100)));
}
import {driverName} from './driver-names-v1.16.1.mjs';
// Keep both retired V1.13.3 stock IDs resolvable for saved races.
const stock=original.map(n=>({...n,id:'mc133-stock-'+n.modelId,prize:100,
 ...(n.modelId==='03'?{name:'Nate',stock:true}:{retired:true}),
 build:{modelId:n.modelId,transmission:'automatic',engineId:'stock',work:{},upgrades:[],conditions:{},launch:.48}}));
const nate=stock.find(n=>n.stock);
export function timedDrivers(records){
 const previous=new Map(oldGrid.filter(n=>n.build&&!n.retired).map(n=>[JSON.stringify(n.build),n]));
 const grid=qualified({floor:0,peak:Infinity},records).flatMap(({build,et})=>{
  const former=previous.get(JSON.stringify(build));
  if(former?.stock)return [];
  const car=original.find(n=>n.modelId===build.modelId)??{modelId:build.modelId,model:byId[build.modelId].name};
  const pro=['vanta','overpass','rookline'].findIndex(shop=>build.upgrades.some(p=>p.catalogId.startsWith('pro16_'+shop+'_')));
  const level=required(build),i=pro>=0?500+pro:Number(build.modelId)*5+level/25;
  const id=pro>=0?'mc1616-pro-'+pro:former?.id??'mc1615-'+build.modelId+'-'+level+'-'+build.transmission;
  const name=former&&former.name!=='bowieknife99'?former.name:driverName(900+i);
  return [{...car,id,name,plate:former?.plate??'MCA-'+(100+i),build,et,prize:prizeFor(et)}];
 });
 // Reserve the name across the entire qualifying grid, before drawing bays.
 const ace=grid.reduce((a,b)=>Math.abs(b.et-10)<Math.abs(a.et-10)?b:a,grid[0]);
 if(ace)ace.name='bowieknife99';
 return grid;
}
const tuned=timedDrivers();
export const drivers=[nate,...tuned];
// Retired opponents remain addressable only by existing bookings.
const live=new Set(drivers.map(n=>n.id));
export const resumeOnly=oldGrid.filter(n=>!live.has(n.id)).map(n=>({...n,retired:true}));
export const MACCAS_NPCS=[...drivers,...resumeOnly];
export function carMeet(random=Math.random,pool=tuned,previous=[],ratings={}){
 pool=pool.filter(n=>eligible(n,Math.floor(n.prize/2),ratings));
 const pick=a=>a[Math.floor(random()*a.length)];
 if(pool.length<4)throw Error('Not enough measured builds for the car park.');
 const field=[nate],last=new Set(previous.map(n=>n.id));
 const varied=pool.filter(n=>n.modelId!==nate.modelId||n.build.engineId!=='stock');
 const ranked=varied.length>=4?varied:pool;
 // One draw per quarter. Even the quickest racer has to draw a bay.
 for(let i=0;i<4;i++){
  const group=ranked.slice(Math.floor(i*ranked.length/4),Math.floor((i+1)*ranked.length/4));
  const fresh=group.filter(n=>!last.has(n.id));
  const choices=fresh.length?fresh:group;
  const different=choices.filter(n=>!field.some(d=>d.modelId===n.modelId));
  field.push(pick(different.length?different:choices));
 }
 for(let i=field.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [field[i],field[j]]=[field[j],field[i]];
 }
 return field;
}
export const raceSetup=(n,random=Math.random,rep=Math.floor(n.prize/2))=>form(n.build,random,rep);
