import assert from 'node:assert/strict';
import {ALL,MOTORS} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {createEngineStore,canSwap,compatibleDrive,effectiveEngine} from './engine-store-v1.11.3.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.11.0.mjs';
for(const car of ['FWD','RWD','AWD'])for(const motor of ['FWD','RWD','AWD']){
 assert.equal(compatibleDrive(car,motor),car!=='FWD'||motor==='FWD');
}
const plate='ABC-123',uid='owner',auth={currentUser:{uid}};
for(const modelId of ['01','02','03']){
 const data={plate,installed:'stock',parts:ALL};
 const snap=()=>({exists:()=>true,data:()=>structuredClone(data)});
 const sdk={doc:()=>1,getDocFromServer:snap,runTransaction:(_,fn)=>fn({get:snap,update:(_,change)=>Object.assign(data,change)})};
 const store=createEngineStore({sdk,db:{},auth,modelId});
 const fit=(id,from)=>store(uid,plate,'fit',id,from);
 for(const id of Object.keys(MOTORS)){
  const allowed=modelId!=='03'||id==='k24';
  assert.equal(canSwap(modelId,id),allowed);
  if(allowed){
   assert.equal((await fit(id,'stock')).installed,id);
   assert.equal((await fit('stock',id)).installed,'stock');
  }else{
   await assert.rejects(fit(id,'stock'),/drivetrain/);
   data.installed=id;
   const result=await store(uid,plate);
   assert.equal(result.installed,'stock');
   assert.deepEqual(result.parts,ALL);
   assert.equal((await fit('k24','stock')).installed,'k24');
   await fit('stock','k24');
  }
  for(const transmission of ['manual','automatic']){
   const base={plate,laneId:'left',modelId,transmission};
   const {spec}=buildOfflineStarter({...base,engineId:effectiveEngine(modelId,id)});
   const expected=allowed?MOTORS[id].displacementCc/1e6:buildOfflineStarter(base).spec.engine.displacementM3;
   assert.equal(spec.engine.displacementM3,expected);
  }
 }
}
console.log('9 drive combinations, saved swaps, legacy fallback, and 24 race engine selections passed.');
