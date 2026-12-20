import {pileParts,SETS,PART_LABELS} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {foundPercent} from './wear-v1.16.11.mjs';
import {damagePrice} from './replacements-v1.16.20.mjs';
const FULL=1e8;
export const salvage=id=>Object.hasOwn(SETS,id)&&pileParts.includes(SETS[id][0]);
export const inUse=(d,id)=>[d,...Object.values(d.parked??{})].some(v=>v.installed===id||v.swapBlock?.previous===id||v.swapBlock?.motor===id);
const check=(v,m='Stand changed. Reopen the project.')=>{if(!v)throw Error(m)};
export async function restore({sdk,db,tx,ref,uid,plate,d,id,method,previous,prices,modelId}){
 check(salvage(id)&&!inUse(d,id),'Only loose salvage engines can be restored.');
 const doc=(...keys)=>sdk.doc(db,...keys),wallet=doc('profiles',uid);
 const player=(await tx.get(wallet)).data(),cars=(await tx.get(doc('fleet',uid))).data()?.cars??[{plate}];
 check(player?.id===modelId&&Number.isSafeInteger(player.cash)&&cars.some(c=>c.plate===plate));
 const wear=await Promise.all(cars.map(async car=>{
  const ref=doc('vehicleWear',car.plate),snap=await tx.get(ref);
  return {ref,value:snap.data()??{epoch:0,removed:{},health:{}}};
 }));
 const job=d.restorations?.[id]??{spent:0,origin:plate,done:[]};
 const rows=SETS[id].map(key=>{
  const slot=key.split('/')[1],name=PART_LABELS[slot];
  if(!d.parts.includes(key))return {key,slot,name,missing:true};
  const known=wear.map(w=>w.value.health?.[key]).filter(v=>v!=null);
  const health=known.length?Math.min(...known):job.done.includes(key)?FULL:foundPercent(job.origin,key)*1e6;
  return {key,slot,name,health,cost:damagePrice(prices[slot],health)};
 });
 const remaining=rows.reduce((s,r)=>s+(r.cost??0),0),spent=job.spent;
 const price=Math.max(1000,spent+remaining+350),revision=d.spareRevision??0;
 const ready=rows.every(r=>r.health===FULL);
 if(method==='stand')return {...d,cash:player.cash,quote:{rows,spent,remaining,price,revision,ready}};
 check(previous?.revision===revision&&previous.plate===plate);
 const restorations={...d.restorations},change={restorations,spareRevision:revision+1};
 let cash;
 if(method==='restore'){
  const part=rows.find(r=>r.key===previous.key);
  check(part?.cost>0&&part.health===previous.health&&part.cost===previous.cost);
  cash=player.cash-part.cost;check(cash>=0,'Not enough cash.');
  restorations[id]={...job,spent:spent+part.cost,done:[...new Set([...job.done,part.key])]};
 }else{
  check(method==='sellEngine'&&ready&&previous.price===price,'Complete all eleven repairs first.');
  cash=player.cash+price;
  delete restorations[id];
  change.parts=d.parts.filter(p=>!SETS[id].includes(p));
  change.discovered=[...new Set([...(d.discovered??[]),...SETS[id]])];
  change.fuelling={...d.fuelling};delete change.fuelling[id];
 }
 check(Number.isSafeInteger(cash));
 for(const {ref:wr,value} of wear){
  const health={...value.health};
  if(method==='restore')health[previous.key]=FULL;
  else for(const key of SETS[id])delete health[key];
  tx.set(wr,{...value,health,epoch:value.epoch+1});
 }
 tx.update(ref,change);tx.update(wallet,{cash});
 return {...d,...change,cash};
}
