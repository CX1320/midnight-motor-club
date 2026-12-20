import {CASH_DAYS_NPCS} from './cash-days-v1.16.11.mjs';
import assert from 'node:assert/strict';
import {allCars,modelIds} from './showroom-v1.16.3.mjs';
import {parking,mounts} from './vehicle-mounts-v1.16.7.mjs';
import {MOTORS} from './engine-projects-v1.16.3.mjs';
import {canSwap} from '../../pwa/engine-store-v1.16.11.mjs';
import {qualified,candidates,localRival} from './cash-builds-v1.16.11.mjs';
import {measured,failed} from './cash-qualifying-v1.16.6.mjs';
import {carMeet,drivers,MACCAS_NPCS,raceSetup} from './maccas-v1.16.11.mjs';
import {OFFLINE_NPCS,createOfflineRace} from './offline-race-v1.16.12.mjs';
import {rating} from './offline-rep-v1.16.11.mjs';
import {TIERS,available,createCashDays} from './cash-days-v1.16.11.mjs';
import {buildOfflineStarter,CASH_DAYS_TRACK} from './offline-starter-build-v1.16.7.mjs';
for(const n of [...MACCAS_NPCS,...OFFLINE_NPCS,...CASH_DAYS_NPCS])if(n.name!=='bowieknife99')assert.doesNotMatch(n.name,/[0-9]/);
const keys=candidates().map(b=>JSON.stringify(b));
assert.deepEqual([...Object.keys(measured),...failed].sort(),keys.sort());
const grid=drivers.filter(d=>d.et);
assert.equal(grid.length,Object.keys(measured).length);
assert.equal(new Set(MACCAS_NPCS.map(d=>d.id)).size,MACCAS_NPCS.length);
assert.equal(new Set(drivers.map(d=>d.name)).size,drivers.length);
assert.equal(grid.filter(d=>d.name==='bowieknife99').length,1);
assert.equal(Math.abs(grid.find(d=>d.name==='bowieknife99').et-10),Math.min(...grid.map(d=>Math.abs(d.et-10))));
assert.deepEqual(OFFLINE_NPCS.map(n=>n.id),modelIds);
for(const {id,name} of allCars){
 assert(mounts[id]&&parking[id],name);
 const model=grid.filter(n=>n.modelId===id);
 assert(model.some(n=>n.build.engineId==='stock'),name);
 assert(model.some(n=>n.build.engineId!=='stock'),name);
 assert(Number.isFinite(rating(id)));
 for(const engine of Object.keys(MOTORS)){
  if(canSwap(id,engine))assert(candidates().some(b=>b.modelId===id&&b.engineId===engine),name+' '+engine);
 }
 for(const r of [.1,.5,.99]){
  const {build}=localRival({id},'strip',()=>r);
  assert.equal(build.modelId,id);
  buildOfflineStarter({...build,plate:'TST-333',mode:'guest',laneId:'left'});
 }
}
for(const n of grid){
 assert.equal(n.et,measured[JSON.stringify(n.build)]);
 assert.equal(n.modelId,n.build.modelId);
 assert(n.build.engineId==='stock'||canSwap(n.modelId,n.build.engineId));
 buildOfflineStarter({...n.build,plate:n.plate,laneId:'right',mode:'guest',track:CASH_DAYS_TRACK});
}
for(const t of TIERS){
 const field=qualified(t);
 assert(field.every(({et})=>et>=t.floor&&et<t.peak));
 assert.equal(available(t),field.length>=7);
 if(available(t))for(const n of [.01,.45,.99]){
  const grid=createCashDays('Player',()=>n,t.index).entrants.slice(1);
  assert.equal(new Set(grid.map(n=>JSON.stringify(n.build))).size,7);
  assert(grid.every(n=>n.measured>=t.floor&&n.measured<t.peak));
 }
}
assert(available(TIERS[1]));
assert(qualified(TIERS[1]).some(n=>n.build.work.jet&&n.build.work.wot&&n.build.work.timer));
const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test'};
for(const n of [drivers[0],grid.find(d=>d.id.startsWith('mc133-')),...modelIds.map(id=>grid.find(d=>d.modelId===id))]){
 const rival=JSON.parse(JSON.stringify(raceSetup(n,()=>.4)));
 const race=createOfflineRace({player,opponentId:n.id,venue:'maccas',rival,randomUnit:.4});
 assert.equal(race.view().lanes[1].modelId,n.modelId);
}
let seed=1,field=[];
const random=()=>((seed=seed*16807%2147483647)/2147483647);
const seen=new Set();
for(let i=0;i<1000;i++){
 const next=carMeet(random,undefined,field);
 assert.equal(next.length,5);
 assert.equal(next.filter(n=>n.name==='Nate').length,1);
 for(const n of next){
  assert(n.stock||!field.includes(n));
  seen.add(n.modelId);
 }
 field=next;
}
assert.deepEqual([...seen].sort(),modelIds);
console.log(modelIds.length,'cars,',grid.length,'qualified builds,',failed.length,'excluded, 1000 line-ups verified.');

import {MACCAS_NPCS as previous} from './maccas-v1.15.1.mjs';
for(const entry of previous){
 const active=MACCAS_NPCS.find(n=>n.id===entry.id);
 assert.equal(active?.plate,entry.plate,entry.id);
 assert.deepEqual(active.build,entry.build);
 if(active.retired&&entry.et){
  assert(!drivers.some(n=>n.id===entry.id));
  assert.equal(rating(entry.id),Math.floor(entry.prize/2));
  const race=createOfflineRace({player,opponentId:entry.id,venue:'maccas',rival:raceSetup(entry,()=>.4)});
  assert.equal(race.view().lanes[1].modelId,entry.modelId);
 }
}
console.log(previous.length+' previous Macca’s identities, plates and bookings preserved.');
