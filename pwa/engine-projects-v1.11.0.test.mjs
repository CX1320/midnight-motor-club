import assert from 'node:assert/strict';
import {createEngineStore} from './engine-store-v1.11.0.mjs';
import {MOTORS,ALL,SETS,PART_LABELS,COMPONENTS,complete,discoveries,drawPart} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.11.0.mjs';
import {createOfflineRace,neutral} from '../graphics-overhaul/physics/offline-race-v1.11.0.mjs';
import {instrumentValues} from '../graphics-overhaul/physics/race-instruments-v1.11.0.mjs';
assert.equal(new Set(ALL).size,44);
assert.deepEqual(COMPONENTS,Object.keys(PART_LABELS));
for(const [id,parts] of Object.entries(SETS)){
 assert.deepEqual(discoveries(parts.slice(0,1)),[id]);
 assert.equal(complete(parts,id),true);
 for(const p of parts)assert.equal(complete(ALL.filter(item=>item!==p),id),false);
}
const auth={currentUser:{uid:'one'}},state=new Map();
const snap=key=>({exists:()=>state.has(key),data:()=>structuredClone(state.get(key))});
const sdk={
 doc:(_,a,b)=>a+'/'+b,serverTimestamp:()=>123,getDocFromServer:snap,
 runTransaction:(_,fn)=>fn({get:snap,set:(key,obj)=>state.set(key,obj),update:(key,fields)=>state.set(key,{...state.get(key),...fields})})
};
const api=createEngineStore({sdk,auth,db:{}}),act=(...args)=>api('one','AAA-123',...args);
assert.deepEqual(discoveries((await act()).parts),[]);
await assert.rejects(act('fit','ls','stock'));
await act('begin','superseded');await act('begin','real');
await assert.rejects(act('claim','superseded'));
for(let i=0;i<ALL.length;i++){
 const id='session-'+i;
 await act('begin',id);
 const reward=await act('claim',id);
 assert.equal(reward.parts.length,i+1);
 assert.deepEqual((await act('claim',id)).parts,reward.parts);
}
const inventory=(await act()).parts;
assert.equal(drawPart(inventory),null);
assert.deepEqual([...inventory].sort(),[...ALL].sort());
await assert.rejects(act('begin','finished'));
await assert.rejects(act('fit','constructor','stock'));
await assert.rejects(api('one','XXX-456','load'));
for(const id of Object.keys(MOTORS)){
 await act('fit',id,'stock');
 assert.equal((await act()).installed,id);
 assert.deepEqual((await act()).parts,inventory);
 await assert.rejects(act('fit','stock','stock'));
 await act('fit','stock',id);
}
auth.currentUser.uid='two';
await assert.rejects(act('load'));
assert.equal((await api('two','BBB-321')).parts.length,0);

const base={plate:'TST-001',laneId:'left',tyreCondition:94,service:{oilLevel:.88,ignitionTimingOffset:1}};
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const stock=buildOfflineStarter({...base,modelId,transmission});
 for(const [engineId,m] of Object.entries(MOTORS)){
  const player={...base,modelId,transmission,engineId,driverName:'Test',admission:{mode:'driver',plate:base.plate}};
  const {spec,initial,shiftRpm}=buildOfflineStarter(player);
  assert.equal(initial.service.oilLevel,.88);
  assert.equal(initial.service.ignitionTimingOffset,1);
  assert.equal(spec.engine.displacementM3,m.displacementCc/1e6);
  assert.equal(spec.engine.limiter.cutRpm,m.cut);
  assert.equal(shiftRpm,m.shift);
  assert.equal(spec.build.mass.massKg-stock.spec.build.mass.massKg,m.engineMass-({'01':175,'02':95,'03':110})[modelId]);
  assert.ok(spec.engine.torqueCurve.some(([rpm,n])=>rpm===m.torqueRpm&&n===m.torqueNm));
  const race=createOfflineRace({player,mode:'guest'});
  const lane=race.advance(neutral(),.02).lanes[0];
  assert.ok(Number.isFinite(lane.rpm)&&lane.rpm>0);
  assert.ok(lane.swapped&&instrumentValues(lane).max>m.cut);
 }
}
assert.throws(()=>buildOfflineStarter({...base,modelId:'01',transmission:'automatic',engineId:'proto'}));
console.log('44 unique rewards, retry, stale search, isolation, refit and all 24 swaps passed.');
