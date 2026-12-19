import {MACCAS_NPCS as original} from './maccas.mjs';
import {candidates,form} from './cash-builds-v1.13.1.mjs';
import {measured} from './cash-qualifying-v1.13.1.mjs';
export {isStreetVenue} from './maccas.mjs';

// Macca's and Cash Days use the same dry quarter-mile. These times are
// qualifying results only. All five opponents run the regular race worker.
export function prizeFor(et,stock=false){
 if(!Number.isFinite(et)||et<=0)throw Error('A clean qualifying pass is required.');
 if(stock)return 100;
 if(et<=10)return 1000;
 return Math.max(100,Math.min(999,100+Math.round((19-et)*100)));
}
const names='Mitch Jess Damo Bec Josh Dylan Kylie Jai Mel Corey Jaiya Nate Jade Blake Dani Baz Ash Brock Mick Jay Loz Pat Luke Steve Tay Jack Maddie Cam Izzy Sam Rach Daz Zac Leah Matt Rhys'.split(' ');
const stock=original.map((n,i)=>({...n,id:'mc133-stock-'+n.modelId,prize:100,stock:true,
 build:{modelId:n.modelId,transmission:'automatic',engineId:'stock',work:{},upgrades:[],conditions:{},launch:.48}}));
export function timedDrivers(records=measured){
 return candidates().flatMap((build,i)=>{
  const et=records[JSON.stringify(build)];
  if(!Number.isFinite(et)||et<=0)return [];
  const car=original.find(n=>n.modelId===build.modelId);
  return [{...car,id:'mc133-'+i,plate:'MCA-'+(200+i),name:names[i]??'Driver '+(i+1),build,et,prize:prizeFor(et)}];
 }).sort((a,b)=>a.et-b.et);
}
const tuned=timedDrivers();
export const drivers=[...stock,...tuned];
// Retain driver IDs on paid V1.13.2 challenges resumed after an update.
export const MACCAS_NPCS=[...drivers,...original.map(n=>({...n,legacy:true,prize:10}))];
export function carMeet(random=Math.random,pool=tuned){
 const pick=a=>a[Math.floor(random()*a.length)];
 const best=pool[0];
 if(!best||pool.length<4)throw Error('Not enough measured builds for the car park.');
 const field=[pick(stock),best],used=new Set(field.map(n=>n.modelId));
 const middle=pool.filter(n=>n!==best&&n.prize>100&&n.prize<best.prize);
 // Sample one build from each third of the available performance range.
 // Prefer an unseen model when possible, without duplicating a build.
 const ranked=middle.length>=3?middle:pool.slice(1);
 for(let i=2;i>=0;i--){
  const group=ranked.slice(Math.floor(i*ranked.length/3),Math.floor((i+1)*ranked.length/3));
  const fresh=group.filter(n=>!used.has(n.modelId));
  const n=pick(fresh.length?fresh:group);
  field.push(n);used.add(n.modelId);
 }
 for(let i=field.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [field[i],field[j]]=[field[j],field[i]];
 }
 return field;
}
export const raceSetup=(n,random=Math.random)=>form(n.build,random);
