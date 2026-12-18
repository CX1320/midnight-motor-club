// Cash Days uses the same race worker and timing/physics pipeline as the strip.
// Other heats are resolved locally from entrant form, without invented time slips.
export const CASH_DAYS_NPCS=Object.freeze([
 {id:'cd-1',modelId:'01',name:'Mitch',plate:'NPC-201',paint:'#a9b5c7',form:3},
 {id:'cd-2',modelId:'02',name:'Dylan',plate:'NPC-202',paint:'#c2a969',form:1},
 {id:'cd-3',modelId:'03',name:'Jess',plate:'NPC-203',paint:'#b94e56',form:2},
 {id:'cd-4',modelId:'01',name:'Brock',plate:'NPC-204',paint:'#727b85',form:3},
 {id:'cd-5',modelId:'02',name:'Rhys',plate:'NPC-205',paint:'#e1e0d9',form:1},
 {id:'cd-6',modelId:'03',name:'Taz',plate:'NPC-206',paint:'#457a9a',form:2},
 {id:'cd-7',modelId:'01',name:'Daz',plate:'NPC-207',paint:'#963c37',form:3}
].map(Object.freeze));
export const CASH_DAYS_ENTRY=100;
export const CASH_DAYS_POT=CASH_DAYS_ENTRY*8;
export const CASH_DAYS_ROUNDS=['Quarter-final','Semi-final','Final'];
export function createCashDays(playerName,random=Math.random){
 const shuffled=[...CASH_DAYS_NPCS];
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 return {round:0,entrants:[{id:'player',name:playerName},...shuffled],history:[],status:'active'};
}
export function cashDaysOpponent(event){return event.status==='active'?event.entrants[1]:null;}
function choose(a,b,random){return random()<(a.form+1)/(a.form+b.form+2)?a:b;}
export function settleCashDays(event,won,random=Math.random){
 if(event.status!=='active')return event;
 const entrants=event.entrants,opponent=entrants[1],winners=[won?entrants[0]:opponent],heats=[{a:entrants[0].name,b:opponent.name,winner:winners[0].name}];
 for(let i=2;i<entrants.length;i+=2){const a=entrants[i],b=entrants[i+1],winner=choose(a,b,random);winners.push(winner);heats.push({a:a.name,b:b.name,winner:winner.name});}
 return {...event,round:event.round+1,entrants:winners,history:[...event.history,heats],status:!won?'eliminated':winners.length===1?'champion':'active'};
}
