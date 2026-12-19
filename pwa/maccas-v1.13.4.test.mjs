import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {carMeet,prizeFor,drivers,raceSetup} from '../graphics-overhaul/physics/maccas-v1.13.4.mjs';
import {createOfflineRace} from '../graphics-overhaul/physics/offline-race-v1.13.4.mjs';
import {createMaccasStore} from './maccas-store-v1.13.4.mjs';
for(const [et,value] of [[22,100],[16.57,343],[12.303,770],[10.001,999],[10,1000],[7,1000]])assert.equal(prizeFor(et),value);
assert.equal(prizeFor(16,true),100);assert.throws(()=>prizeFor(null));
const best=drivers.find(n=>!n.stock);
let seed=78;
const rand=()=> (seed=seed*16807%2147483647)/2147483647;
assert.equal(best.name,'bowieknife99');
assert.equal(drivers.filter(n=>n.name===best.name).length,1);
assert.equal(drivers[0].name,'Nate');
assert.equal(drivers[0].modelId,'03');
const seen=new Set();
let last=[],visits=0;
for(let i=0;i<150;i++){
 const lot=carMeet(rand,undefined,last);
 assert.equal(lot.length,5);assert.equal(new Set(lot.map(n=>n.id)).size,5);
 assert.equal(lot.filter(n=>n.stock).length,1);assert(lot.includes(drivers[0]));
 assert.equal(new Set(lot.map(n=>n.name)).size,5);
 assert(!lot.some(d=>!d.stock&&last.includes(d)));
 visits+=Number(lot.includes(best));last=lot;
 assert.equal(lot.filter(n=>n.prize>100&&n.prize<=best.prize).length,4);
 for(const n of lot)seen.add(n.id);
}
assert(seen.size>=30);assert(visits>0&&visits<75);
const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test'};
for(const n of drivers){
 const rival=raceSetup(n,()=>.5);
 assert.equal(rival.build.modelId,n.modelId);
 const r=createOfflineRace({player,venue:'maccas',opponentId:n.id,rival});
 assert.equal(r.view().lanes.length,2);
}
assert.throws(()=>createOfflineRace({player,venue:'maccas',opponentId:best.id,rival:raceSetup(drivers[0])}),/opponent changed/);
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const table=rules.match(/function maccasPrize\(id\) \{\s*return (\{[^}]+\})\[id\]/)[1];
assert.deepEqual(JSON.parse(table.replaceAll("'",'"')),Object.fromEntries(drivers.map(d=>[d.id,d.prize])));
assert(rules.includes('request.resource.data.entry == 0 && request.resource.data.pot is int'));
assert(rules.includes("pairedCash('win',resource.data.pot)"));
const db=new Map([['profiles/u',{id:'01',cash:0,rep:0}]]);
const sdk={doc:(_, ...p)=>p.join('/'),serverTimestamp:()=>7,runTransaction:(_,fn)=>fn({
 get:k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))}),
 set:(k,v)=>db.set(k,v),update:(k,v)=>db.set(k,{...db.get(k),...v})
})};
const {enter,result}=createMaccasStore({sdk,db,auth:{currentUser:{uid:'u'}}});
const first='first-challenge-001',second='other-challenge-002',old='older-challenge-003';
const balance=()=>db.get('profiles/u').cash;
await assert.rejects(enter('wrong',first,best.id));await assert.rejects(enter('u',first,'mc-1'));
for(let i=0;i<2;i++){
 const {race}=await enter('u',first,best.id);
 assert.equal(race.entry,0);assert.equal(race.pot,best.prize);assert.equal(balance(),0);
}
await assert.rejects(enter('u',first,drivers[0].id));
for(let i=0;i<2;i++)assert.equal((await result('u',first,true)).payout,best.prize);
assert.equal(balance(),best.prize);
await assert.rejects(result('u',first,false));
await enter('u',second,drivers[0].id);
assert.equal((await result('u',second,false)).payout,0);
assert.equal(balance(),best.prize);await assert.rejects(result('u',second,true));
db.set('maccasRaces/u/races/'+old,{status:'active',opponentId:'mc-1',entry:10,pot:20});
await result('u',old,true);assert.equal(balance(),best.prize+20);
console.log(drivers.length,'real builds, parking, prices, wallet retries, loss, $0 entry, prior receipts and rules table passed.');
