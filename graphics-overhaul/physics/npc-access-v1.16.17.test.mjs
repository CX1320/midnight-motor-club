import assert from 'node:assert/strict';
import {modelIds} from './showroom-v1.16.3.mjs';
import {limits,score} from './raceworks-access-v1.16.15.mjs';
import {qualified,localRival,required} from './npc-access-v1.16.17.mjs';
import {carMeet,drivers,MACCAS_NPCS} from './maccas-v1.16.17.mjs';
import {CASH_DAYS_NPCS,createCashDays,TIERS,available} from './cash-days-v1.16.17.mjs';
import {seeds} from './offline-rep-v1.16.17.mjs';
import {CATALOG_BY_ID} from './workshop-catalog-v1.16.17.mjs';
const qualifiedCars=qualified({floor:0,peak:Infinity});
assert.equal(new Set(drivers.map(n=>n.plate)).size,drivers.length);
assert.equal(new Set(MACCAS_NPCS.map(n=>n.id)).size,MACCAS_NPCS.length);
assert.equal(drivers.filter(n=>n.name==='bowieknife99').length,1);
for(const {build} of qualifiedCars){
 const level=required(build);
 if(level<100){
  assert.equal(build.engineId,'stock');assert.deepEqual(build.work,{});
  for(const p of build.upgrades)assert(limits[CATALOG_BY_ID.get(p.catalogId).shopId]<=level);
 }
}
for(const n of [0,24,25,49,50,74,75,99,100]){
 const tier=Math.floor(n/25)*25;
 for(const model of modelIds){
  for(const sc of [false,true]){
   const b=localRival({id:model},'strip',()=>.55,sc?0:n,sc?{scRivals:{[model]:n}}:{}).build;
   assert.equal(required(b),tier,model+' at '+n);
  }
 }
 const ratings=Object.fromEntries([...drivers,...CASH_DAYS_NPCS].map(d=>[d.id,n]));
 for(const d of carMeet(()=>.52,undefined,[],ratings))assert(required(d.build)<=n);
 for(const t of TIERS){
  const event=createCashDays('Player',()=>.5,t.index,undefined,ratings);
  assert.equal(event.entrants.length,available(t,ratings)?8:1);
  for(const d of event.entrants.slice(1))assert(required(d.build)<=n);
 }
}
const low={'cd-1':0,'cd-2':24,'cd-3':49,'cd-4':74,'cd-5':99};
for(const n of createCashDays('Driver',()=>.8,0,undefined,low).entrants.slice(1)){
 assert(required(n.build)<=score(low[n.id]??seeds[n.id],0));
}
assert(available(TIERS[1],low));
const reserves=createCashDays('Driver',()=>.2,1,undefined,low).entrants.slice(1);
assert(reserves.some(n=>n.reserve));
for(const n of reserves)assert(required(n.build)<=score(low[n.id]??seeds[n.id],0));
assert(!available(TIERS[1],Object.fromEntries(CASH_DAYS_NPCS.map(n=>[n.id,0]))));
assert(available(TIERS[1],{...low,scRivals:Object.fromEntries(Object.keys(low).map(id=>[id,100]))}));
console.log(qualifiedCars.length,'qualified packages across',modelIds.length,'models. Tier fields',TIERS.map(t=>qualified(t).length));

assert(available(TIERS[2]));
const top=TIERS[3],keys=qualifiedCars.slice(0,7).map(x=>JSON.stringify(x.build));
const boundary=Object.fromEntries(keys.map((k,i)=>[k,i===6?6:5.99]));
assert(!available(top,{},boundary));
boundary[keys[6]]=5.999;
assert(available(top,{},boundary));
assert.equal(new Set(createCashDays('Driver',()=>.5,3,boundary).entrants.slice(1).map(n=>JSON.stringify(n.build))).size,7);
assert.equal(available(top),qualified(top).length>=7);
