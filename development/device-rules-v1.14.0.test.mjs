// Requires Java, the Firestore emulator JAR and the Firebase JS SDK.
// FIRESTORE_EMULATOR_JAR=/path/to/emulator.jar node development/device-rules-v1.14.0.test.mjs
// Starts its own loopback emulator. Uses only mock identities in demo-mmc.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {CATALOG,pitPrice} from '../graphics-overhaul/physics/performance-catalog.mjs';

const require=createRequire(import.meta.url);
const {initializeApp,deleteApp}=require('firebase/app');
const {getFirestore,connectFirestoreEmulator,terminate,setLogLevel,doc,collection,
 getDocFromServer,getDocsFromServer,setDoc,serverTimestamp,writeBatch}=require('firebase/firestore');
const host='127.0.0.1',projectId='demo-mmc';
const rules=fileURLToPath(new URL('../firestore.rules',import.meta.url));
const jar=process.env.FIRESTORE_EMULATOR_JAR;
assert.ok(jar,'Set FIRESTORE_EMULATOR_JAR to a local Firestore emulator JAR');
setLogLevel('silent');

async function run(port){
 const clients=[];
 function client(name,mockUserToken){
  const app=initializeApp({projectId},name),db=getFirestore(app);
  connectFirestoreEmulator(db,host,port,mockUserToken?{mockUserToken}:{});
  clients.push({app,db});
  return db;
 }
 const denied=(promise,label)=>assert.rejects(promise,{code:'permission-denied'},label);
 try{
  const uid='demo-owner',plate='TST-001',event='test-event-123456789';
  const google={sub:uid,email_verified:true,firebase:{sign_in_provider:'google.com'}};
  const owner=client('verified',google),guest=client('guest');
  const unverified=client('unverified',{...google,email_verified:false});
  const source=readFileSync(rules,'utf8');
  const publisher=client('catalogue-fixture',{
   sub:source.match(/request\.auth\.uid == '([^']+)'/)[1],
   email:source.match(/request\.auth\.token\.email == '([^']+)'/)[1],
   firebase:{sign_in_provider:'password'}
  });
  // Exercise the catalogue exception before the denials so a broken emulator
  // or an accidental blanket freeze cannot produce a passing result.
  const {id,...part}=CATALOG[0];
  const entry={...part,pitPrice:pitPrice(part.price)};
  const item=db=>doc(db,'partsCatalog',id);
  await setDoc(item(publisher),entry);
  for(const db of [owner,publisher])assert.deepEqual((await getDocFromServer(item(db))).data(),entry);
  assert.equal((await getDocsFromServer(collection(owner,'partsCatalog'))).size,1);
  for(const db of [guest,unverified])await denied(getDocFromServer(item(db)),'restricted catalogue read');
  for(const db of [guest,unverified,publisher])await denied(getDocsFromServer(collection(db,'partsCatalog')),'restricted catalogue list');
  await denied(setDoc(item(publisher),{...entry,name:'Updated'}),'immutable revision');
  await denied(setDoc(doc(publisher,'partsCatalog','invalid'),{...entry,partId:'invalid',price:0}),'invalid catalogue entry');
  await denied(setDoc(doc(owner,'partsCatalog','new'),{...entry,partId:'new'}),'player catalogue create');

  // Previously accepted activity and new starter saves must fail even for
  // their verified Google owner, including the paired name and plate claims.
  const stamp=serverTimestamp();
  const profile={id:'01',transmission:'automatic',cash:1500,rep:0,createdAt:stamp};
  await denied(setDoc(doc(owner,'players',uid),{lastSeen:stamp,version:'1.13.10'}),'activity');
  await denied(setDoc(doc(owner,'profiles',uid),profile),'owner creates profile');
  const driver=writeBatch(owner);
  driver.set(doc(owner,'driverProfiles',uid),{name:'Test',key:'test',createdAt:stamp});
  driver.set(doc(owner,'driverNames','test'),{issuedAt:stamp});
  await denied(driver.commit(),'driver name reservation');
  const vehicle=writeBatch(owner);
  vehicle.set(doc(owner,'starterVehicles',uid),{modelId:'01',plate,createdAt:stamp});
  vehicle.set(doc(owner,'vehiclePlates',plate),{issuedAt:stamp});
  await denied(vehicle.commit(),'vehicle registration');
  const paths=[
   ...['players','profiles','driverProfiles','mechanicWork','engineProjects','yardPreferences','starterVehicles'].map(k=>k+'/'+uid),
   ...['vehiclePlates','vehicleOil','vehiclePlugGap','vehicleTune','raceworks','vehicleTrackSafety','vehicleWear'].map(k=>k+'/'+plate),
   'driverNames/test','driverRuleAcceptances/'+uid+'/versions/1','offlineRep/'+uid+'/runs/maccas-'+event,
   'maccasRaces/'+uid+'/races/'+event,'cashDays/'+uid+'/events/'+event,'dynoHistory/'+uid+'/vehicles/'+plate,
   'vehicleService/'+plate+'/items/plug','vehicleBuilds/'+plate+'/slots/cam',
   ...['oilStock','serviceStock','upgradeStock','scrapStock'].map(k=>k+'/'+uid+'/items/'+event),
   'unrecognised/'+uid,'partsCatalog/'+id+'/history/private'
  ];
  for(const path of paths){
   await denied(getDocFromServer(doc(owner,path)),'read '+path);
   await denied(setDoc(doc(owner,path),{cash:1}),'write '+path);
  }
  for(const db of [owner,guest,publisher]){
   await denied(getDocsFromServer(collection(db,'profiles')),'list profiles');
   await denied(setDoc(doc(db,'profiles',uid),profile),'write profiles');
  }
  console.log('Device rules passed for all 26 retired gameplay collections, nested paths and catalogue permissions.');
 }finally{
  await Promise.all(clients.map(async({app,db})=>{await terminate(db);await deleteApp(app)}));
 }
}

const probe=createServer().listen(0,host);
await once(probe,'listening');
const {port}=probe.address();
await new Promise(resolve=>probe.close(resolve));
const emulator=spawn('java',['-jar',jar,'--host',host,'--port',String(port),'--project_id',projectId,'--rules',rules],
 {stdio:['ignore','pipe','pipe']});
try{
 await new Promise((resolve,reject)=>{
  let output='';
  const read=chunk=>{
   output=(output+chunk).slice(-4096);
   if(output.includes('Dev App Server is now running'))resolve();
  };
  emulator.stdout.on('data',read);
  emulator.stderr.on('data',read);
  emulator.once('error',reject);
  emulator.once('exit',()=>reject(Error('Emulator stopped. '+output)));
  setTimeout(()=>reject(Error('Emulator startup timed out. '+output)),20000).unref();
 });
 await run(port);
}finally{
 emulator.kill();
}
