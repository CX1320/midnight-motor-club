import {modelIds} from '../graphics-overhaul/physics/showroom-v1.15.1.mjs';
// One permanent registry document per plate. Starter ownership is created once
// alongside that reservation in the same Firestore transaction.
const PLATE=/^[A-Z]{3}-[0-9]{3}$/;
const MODELS=new Set(modelIds);
const PLATE_SPACE=26**3*1000;
export function plateFromIndex(index){
 if(!Number.isInteger(index)||index<0||index>=PLATE_SPACE)throw Error('Invalid plate index');
 const digits=String(index%1000).padStart(3,'0');let letters=Math.floor(index/1000);
 const c=[];for(let i=0;i<3;i++){c.unshift(String.fromCharCode(65+letters%26));letters=Math.floor(letters/26);}
 return c.join('')+'-'+digits;
}
export function randomPlate(crypto=globalThis.crypto){
 const limit=Math.floor(2**32/PLATE_SPACE)*PLATE_SPACE;
 const sample=new Uint32Array(1);do{crypto.getRandomValues(sample);}while(sample[0]>=limit);
 return plateFromIndex(sample[0]%PLATE_SPACE);
}
function cleanVehicle(value,modelId){
 if(!value||!MODELS.has(modelId)||value.modelId!==modelId||typeof value.plate!=='string'||!PLATE.test(value.plate))throw Error('Invalid starter vehicle registration');
 return {modelId,plate:value.plate};
}
export function createPlateStore({sdk,db,auth,deadline=promise=>promise,makePlate=randomPlate}){
 function assertAccount(uid){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');}
 async function ensureStarter(uid,modelId){
  assertAccount(uid);if(!MODELS.has(modelId))throw Error('Invalid starter model');
  const starter=sdk.doc(db,'starterVehicles',uid);
  const saved=await deadline(sdk.getDocFromServer(starter));assertAccount(uid);
  if(saved.exists())return cleanVehicle(saved.data(),modelId);
  if(!['01','02','03'].includes(modelId))throw Error('Missing vehicle registration.');
  // Candidates are only accepted if the corresponding registry document does not exist.
  // On transaction retry, re-read both records before issuing any writes.
  for(let i=0;i<16;i++){
   const plate=makePlate();
   if(typeof plate!=='string'||!PLATE.test(plate))throw Error('Invalid generated plate');
   const registration=sdk.doc(db,'vehiclePlates',plate);
   const result=await deadline(sdk.runTransaction(db,async tx=>{
    assertAccount(uid);
    const current=await tx.get(starter);
    if(current.exists())return cleanVehicle(current.data(),modelId);
    const collision=await tx.get(registration);
    if(collision.exists())return null;
    assertAccount(uid);
    tx.set(registration,{issuedAt:sdk.serverTimestamp()});
    tx.set(starter,{modelId,plate,createdAt:sdk.serverTimestamp()});
    return {modelId,plate};
   }));
   assertAccount(uid);
   if(result)return result;
  }
  throw Error('Could not find a free plate. Retry registration.');
 }
 return {ensureStarter};
}
