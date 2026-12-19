// Run against the local demo Firestore emulator with the project rules loaded.
import assert from 'node:assert/strict';
import {initializeApp} from 'firebase/app';
import * as sdk from 'firebase/firestore';
import {createEngineStore,drawFind,toteSpares,offers,SALE_PRICE,PRICES} from './engine-store-v1.11.3.mjs';
import {ALL} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {randomUUID} from 'node:crypto';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host??'',/^127\.0\.0\.1:\d+$/);
const uid=randomUUID(),plate='ABC-123',projectId='demo-mmc';
const db=sdk.getFirestore(initializeApp({projectId}));
sdk.connectFirestoreEmulator(db,'127.0.0.1',Number(host.split(':')[1]),{mockUserToken:{sub:uid,email_verified:true,firebase:{sign_in_provider:'google.com'}}});
const ref=sdk.doc(db,'engineProjects',uid),wallet=sdk.doc(db,'profiles',uid);
const api=createEngineStore({sdk,db,modelId:'01',auth:{currentUser:{uid}},random:()=>.1});
const act=(...args)=>api(uid,plate,...args);
const part=ALL[0],spare={[part]:1};
const deny=p=>assert.rejects(p,e=>e.code==='permission-denied');
const pair=(change,cash)=>sdk.writeBatch(db).update(ref,change).update(wallet,{cash}).commit();
const seed=async(name,fields)=>{
 const r=await fetch('http://'+host+'/v1/projects/demo-mmc/databases/(default)/documents/'+name+'/'+uid,
 {method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields})});
 assert.ok(r.ok,await r.text());
};
try{
 assert.equal(drawFind([],0),part);
 assert.equal(drawFind([part],.2499),part);
 assert.notEqual(drawFind([part],.25),part);
 assert.ok(ALL.includes(drawFind(ALL,.999)));
 await seed('starterVehicles',{modelId:{stringValue:'01'},plate:{stringValue:plate}});
 await sdk.setDoc(wallet,{id:'01',cash:500,rep:0,createdAt:sdk.serverTimestamp()});
 await seed('engineProjects',{plate:{stringValue:plate},installed:{stringValue:'stock'},parts:{arrayValue:{values:[{stringValue:part}]}},
   search:{stringValue:randomUUID()},claimed:{booleanValue:true},startedAt:{timestampValue:'2026-01-01T00:00:00Z'}});
 const id=randomUUID();
 await act('begin',id);
 const extra={claimed:true,duplicate:part,spares:spare,spareRevision:1};
 await deny(sdk.updateDoc(ref,extra));
 await deny(sdk.updateDoc(wallet,{cash:510}));
 console.log('Early duplicate and unpaired credit rejected. Waiting for the server timer.');
 await new Promise(r=>setTimeout(r,30200));
 await deny(sdk.updateDoc(ref,{...extra,duplicate:ALL[1],spares:{[ALL[1]]:1}}));
 await deny(sdk.updateDoc(ref,{...extra,spares:{[part]:2}}));
 await deny(sdk.updateDoc(ref,{...extra,spares:{...spare,[ALL[1]]:1}}));
 const found=await act('claim',id);
 assert.equal(found.duplicate,part);
 assert.deepEqual((await act('claim',id)).spares,spare);
 assert.equal(toteSpares(await act())[0].quantity,1);
 const sale={tradedPart:part,spares:{[part]:0},spareRevision:2};
 await deny(sdk.updateDoc(ref,sale));
 await deny(pair(sale,511));
 await deny(pair({...sale,spares:spare},510));
 await deny(pair({...sale,parts:[]},510));
 await act('begin',randomUUID());
 assert.deepEqual((await act()).spares,spare);
 const outcomes=await Promise.allSettled([act('sell',part,1),act('sell',part,1)]);
 assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await sdk.getDocFromServer(wallet)).data().cash,500+SALE_PRICE);
 assert.deepEqual((await act()).parts,[part]);
 assert.deepEqual(toteSpares(await act()),[]);
 await deny(pair({...sale,spareRevision:3,spares:{[part]:-1}},520));
 await deny(sdk.updateDoc(wallet,{cash:520}));
 const project=await act();
 assert.deepEqual(offers(project).map(p=>p.part),[part]);
 await assert.rejects(act('buy',ALL[1],2));
 const buy={tradedPart:part,spares:spare,spareRevision:3};
 await deny(pair({...buy,tradedPart:ALL[1],spares:{[ALL[1]]:1}},430));
 await deny(pair(buy,509));
 await deny(pair(buy,510));
 await deny(pair({...buy,spares:{[part]:2}},390));
 const bought=await act('buy',part,2);
 assert.equal(bought.cash,510-PRICES.block);
 assert.deepEqual(bought.spares,spare);
 await assert.rejects(act('buy',part,2));
 assert.equal((await act('sell',part,3)).cash,400);
 // Exercise every catalogue key and its server-checked price on a completed save.
 await seed('engineProjects',{plate:{stringValue:plate},installed:{stringValue:'ls'},parts:{arrayValue:{values:ALL.map(stringValue=>({stringValue}))}},
   search:{stringValue:randomUUID()},claimed:{booleanValue:true},startedAt:{timestampValue:'2026-01-01T00:00:00Z'}});
 await seed('profiles',{id:{stringValue:'01'},cash:{integerValue:'5000'},rep:{integerValue:'0'}});
 await act('begin',randomUUID());
 let balance=5000,rev=0;
 for(const part of ALL){
  const result=await act('buy',part,rev++);
  balance-=PRICES[part.split('/')[1]];
  assert.equal(result.cash,balance);
  assert.equal(result.installed,'ls');
 }
 assert.equal(toteSpares(await act()).length,44);
 await seed('profiles',{id:{stringValue:'01'},cash:{integerValue:'5'},rep:{integerValue:'0'}});
 await assert.rejects(act('buy',part,rev),/Not enough cash/);
 assert.equal((await act()).spareRevision,rev);
 console.log('All 44 purchases, installed build and insufficient cash passed.');
 console.log('Exact discovery gate, price, purchase and resale passed.');
 console.log('Legacy save, duplicate, retry, carry-over, rejected invalid sales, concurrent sale and persistence passed.');
}finally{await sdk.terminate(db)}
