import {MACCAS_NPCS as original} from './maccas.mjs';
import {byId} from './showroom-v1.16.0.mjs';
import {candidates,form,oldCount} from './cash-builds-v1.16.0.mjs';
import {measured} from './cash-qualifying-v1.16.0.mjs';
export {isStreetVenue} from './maccas.mjs';

// Macca's and Cash Days use the same dry quarter-mile. These times are
// qualifying results only. All five opponents run the regular race worker.
export function prizeFor(et,stock=false){
 if(!Number.isFinite(et)||et<=0)throw Error('A clean qualifying pass is required.');
 if(stock)return 100;
 if(et<=10)return 1000;
 return Math.max(100,Math.min(999,100+Math.round((19-et)*100)));
}
const names='Mitch Jess Damo Bec Josh Dylan Kylie Jai Mel Corey Jaiya Ben Jade Blake Dani Baz Ash Brock Mick Jay Loz Pat Luke Steve Tay Jack Maddie Cam Izzy Sam Rach Daz Zac Leah Matt Rhys'.split(' ');
// Keep both retired V1.13.3 stock IDs resolvable for saved races.
const stock=original.map(n=>({...n,id:'mc133-stock-'+n.modelId,prize:100,
 ...(n.modelId==='03'?{name:'Nate',stock:true}:{retired:true}),
 build:{modelId:n.modelId,transmission:'automatic',engineId:'stock',work:{},upgrades:[],conditions:{},launch:.48}}));
const nate=stock.find(n=>n.stock);
export function timedDrivers(records=measured){
 const grid=candidates().flatMap((build,i)=>{
  const et=records[JSON.stringify(build)];
  if(!Number.isFinite(et)||et<=0)return [];
  const car=original.find(n=>n.modelId===build.modelId)??{modelId:build.modelId,model:byId[build.modelId].name};
  const id=i<oldCount?'mc133-'+i:['mc15',build.modelId,build.engineId,build.transmission].join('-');
  const name=names[i]??names[i%names.length]+Math.floor(i/names.length);
  return [{...car,id,plate:'MCA-'+(200+i),name,build,et,prize:prizeFor(et)}];
 }).sort((a,b)=>a.et-b.et);
 // Reserve the name across the entire qualifying grid, before drawing bays.
 const ace=grid.reduce((a,b)=>Math.abs(b.et-10)<Math.abs(a.et-10)?b:a,grid[0]);
 if(ace)ace.name='bowieknife99';
 return grid;
}
const tuned=timedDrivers();
export const drivers=[nate,...tuned];
// Retain driver IDs on paid V1.13.2 challenges resumed after an update.
// Four earlier qualifiers did not pass this release's timing run. Keep
// their existing bookings and REP resolvable without offering new races.
export const resumeOnly=[
 [19,'mc133-19','Jay'],[35,'mc133-35','Rhys'],
 [135,'mc15-07-sbf-manual','Cam3'],[277,'mc15-16-k24-manual','Jack7']
].filter(([,id])=>!tuned.some(n=>n.id===id)).map(([index,id,name])=>{
 const build=candidates()[index],modelId=build.modelId;
 const car=original.find(n=>n.modelId===modelId)??{modelId,model:byId[modelId].name};
 return {...car,id,name,build,plate:'MCA-'+(200+index),retired:true,prize:100};
});
export const MACCAS_NPCS=[...drivers,...resumeOnly,...stock.filter(n=>n.retired),...original.map(n=>({...n,legacy:true,prize:10}))];
export function carMeet(random=Math.random,pool=tuned,previous=[]){
 const pick=a=>a[Math.floor(random()*a.length)];
 if(pool.length<4)throw Error('Not enough measured builds for the car park.');
 const field=[nate],last=new Set(previous.map(n=>n.id));
 const eligible=pool.filter(n=>n.modelId!==nate.modelId||n.build.engineId!=='stock');
 const ranked=eligible.length>=4?eligible:pool;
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
export const raceSetup=(n,random=Math.random)=>form(n.build,random);
