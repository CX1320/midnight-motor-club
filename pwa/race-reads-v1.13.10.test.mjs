import assert from 'node:assert/strict';
import {createPerformanceStore} from './performance-store-v1.13.10.mjs';
const plate='TST-001',uid='tester',calls=[];
const sdk={
 doc:(_,key)=>key,collection:(_,...path)=>path.join('/'),where:(...p)=>p,query:(key,q)=>({key,q}),
 getDocFromServer:()=>({exists:()=>true,data:()=>({id:'01',transmission:'automatic',cash:104,rep:17,repRivals:{'01':12}})}),
 getDocsFromServer:ref=>{
  calls.push(ref);
  if(ref.key==='partsCatalog')return {docs:[]};
  const docs=Array.from({length:100},(_,n)=>({id:'fixture-part-0000'+n,data:()=>({
   catalogId:'mm7_vanta_01_rods',condition:80,fittedPlate:n===0?plate:'',fittedSlot:n===0?'rods':''
  })}));
  return {docs:ref.q?docs.filter(p=>p.data()[ref.q[0]]===ref.q[2]):docs};
 }
};
const store=createPerformanceStore({db:{},sdk,auth:{currentUser:{uid}}});
const car=await store.load(uid,plate,{fittedOnly:true});
assert.deepEqual(calls,[{key:'upgradeStock/tester/items',q:['fittedPlate','==',plate]}]);
assert.equal(car.inventory.length,1);assert.equal(car.fitted[0].slot,'rods');
assert.deepEqual(car.ratings,{'01':12});
const all=await store.load(uid,plate,{includeCatalog:true,supplier:'vanta'});
assert.equal(all.inventory.length,100);
assert.deepEqual(calls.at(-1),{key:'partsCatalog',q:['shopId','==','vanta']});
console.log('Race read one fitted part out of 100. Garage, ratings and supplier reads passed.');
