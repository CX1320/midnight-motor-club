import {qualified,form,required,rivalScore} from './npc-access-v1.16.25.mjs';
// Cash Days uses the same race worker and timing/physics pipeline as the strip.
// Other heats are resolved locally from entrant form, without invented time slips.
export const CASH_DAYS_NPCS=Object.freeze([
 {id:'cd-1',modelId:'01',name:'Mitch',plate:'NPC-201',paint:'#a9b5c7',form:3},
 {id:'cd-2',modelId:'02',name:'Dylan',plate:'NPC-202',paint:'#c2a969',form:1},
 {id:'cd-3',modelId:'03',name:'Jess',plate:'NPC-203',paint:'#b94e56',form:2},
 {id:'cd-4',modelId:'01',name:'Brock',plate:'NPC-204',paint:'#727b85',form:3},
 {id:'cd-5',modelId:'02',name:'Rhys',plate:'NPC-205',paint:'#e1e0d9',form:1},
 {id:'cd-6',modelId:'03',name:'Taz',plate:'NPC-206',paint:'#457a9a',form:2},
 {id:'cd-7',modelId:'01',name:'Daz',plate:'NPC-207',paint:'#963c37',form:3},
 ...['Kelly','Ash','Mick','Tessa','Ben','Jai','Rae'].map((name,i)=>({
  name,id:'cd-'+(8+i),plate:'NPC-'+(208+i),modelId:'01',form:2,reserve:true,paint:'#727b85'
 }))
].map(Object.freeze));
const fieldSize=8;
export const CASH_DAYS_ROUNDS=['Quarter-final','Semi-final','Final'];
export const TIERS=[
 ['Backstreet Bandits','10.0 & slower',10000,Infinity,10],
 ['Midnight Outlaws','8.5 – 9.99',25000,10,8.5],
 ['Six-Second Syndicate','6.0 – 8.49',50000,8.5,6],
 ['Street Kings','Unlimited',100000,6,0]
].map(([name,label,pot,peak,floor],index)=>Object.freeze({name,label,fee:pot/fieldSize,pot,peak,floor,index}));
export const CASH_DAYS_ENTRY=TIERS[0].fee;
export const CASH_DAYS_POT=TIERS[0].pot;
export function tierAt(i){
 if(!Number.isInteger(i)||!TIERS[i])throw Error('Choose a Cash Days tier.');
 return TIERS[i];
}
export function stakes(index,amount,balance){
 const {fee,pot}=tierAt(index);
 if(amount!==undefined&&amount!==fee)throw Error('Buy-in changed. Reopen Cash Days.');
 if(balance!=null&&(!Number.isFinite(balance)||fee>balance))throw Error('Not enough cash.');
 if(balance!=null&&balance+(pot-fee)>1e12)throw Error('Winnings would exceed the garage cash limit.');
 return {fee,pot};
}
// Reserve the least expensive builds for the most restricted drivers.
function entrants(pool,ratings){
 // Select the least demanding seven builds first. Keep the regulars
 // whenever eligible, calling in a reserve only for a vacant seat.
 const needs=pool.map(c=>required(c.build)).sort((a,b)=>a-b).slice(0,fieldSize-1);
 if(needs.length!==fieldSize-1)return [];
 const roster=CASH_DAYS_NPCS.map(n=>({n,limit:rivalScore(n,100*n.form,ratings)}))
  .sort((a,b)=>Number(!!a.n.reserve)-Number(!!b.n.reserve)||a.limit-b.limit);
 const field=[];
 for(const need of needs.reverse()){
  const i=roster.findIndex(d=>d.limit>=need);
  if(i<0)return [];
  field.push(...roster.splice(i,1));
 }
 return field.sort((a,b)=>a.limit-b.limit);
}
export function available(t,ratings={},records){
 return entrants(qualified(t,records),ratings).length===fieldSize-1;
}
export function createCashDays(playerName,random=Math.random,tier=0,records,ratings={}){
 const pool=qualified(tierAt(tier),records);
 const shuffled=[];
 for(const {n,limit} of entrants(pool,ratings)){
  const choices=pool.filter(c=>required(c.build)<=limit);
  if(!choices.length){shuffled.length=0;break}
  const car=choices[Math.floor(random()*choices.length)];
  pool.splice(pool.indexOf(car),1);
  shuffled.push({...n,modelId:car.build.modelId,build:car.build,measured:car.et,passes:Array.from({length:3},()=>form(car.build,random,ratings[n.id]??100*n.form))});
 }
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 return {tier,round:0,entrants:[{id:'player',name:playerName},...shuffled],history:[],status:'active'};
}
export function cashDaysOpponent(event){return event.status==='active'?event.entrants[1]:null;}
export function settleCashDays(event,won,random=Math.random){
 if(event.status!=='active')return event;
 const entrants=event.entrants,opponent=entrants[1],winners=[won?entrants[0]:opponent],heats=[{a:entrants[0].name,b:opponent.name,winner:winners[0].name}];
 for(let i=2;i<entrants.length;i+=2){
  const a=entrants[i],b=entrants[i+1];
  const draw=n=>{
   const p=n.passes?.[event.round];
   if(!p)return {et:0,reaction:random(),incident:''}; // already-paid legacy brackets
   const incident=p.incident||(p.build.conditions.gearbox<.000005?'breakage':'');
   return {et:n.measured,reaction:p.reaction,incident};
  };
  const left=draw(a),right=draw(b);
  // A double retirement is rerun off-screen to keep the bracket full.
  const score=p=>p.et+p.reaction;
  const winner=left.incident&&!right.incident?b:right.incident&&!left.incident?a:score(left)<=score(right)?a:b;
  winners.push(winner);heats.push({a:a.name,b:b.name,winner:winner.name,left:left.incident,right:right.incident});
 }
 return {...event,round:event.round+1,entrants:winners,history:[...event.history,heats],status:!won?'eliminated':winners.length===1?'champion':'active'};
}
