import {ALL,complete,drawPart} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
function check(ok,message){if(!ok)throw Error(message)}
export function createEngineStore({sdk,db,auth}){
 const owner=uid=>check(uid&&auth.currentUser?.uid===uid,'Account changed. Reopen the stand.');
 function decode(s,plate){
  if(!s.exists())return {plate,parts:[],installed:'stock'};
  const d=s.data();
  check(d.plate===plate&&Array.isArray(d.parts)&&d.parts.every(p=>ALL.includes(p))&&new Set(d.parts).size===d.parts.length&&
   (d.installed==='stock'||complete(d.parts,d.installed)),'Engine inventory unavailable for this car.');
  return d;
 }
 return async function action(uid,plate,method='load',id,previous){
  owner(uid);
  const ref=sdk.doc(db,'engineProjects',uid);
  if(method==='load'){
   const doc=await sdk.getDocFromServer(ref);owner(uid);return decode(doc,plate);
  }
  const result=await sdk.runTransaction(db,async tx=>{
   owner(uid);const d=decode(await tx.get(ref),plate);owner(uid);
   if(method==='begin'){
    check(d.parts.length<ALL.length,'All builds complete.');
    if(id===d.search)throw Error('Start a fresh search.');
    tx.set(ref,{plate,parts:d.parts,installed:d.installed,search:id,startedAt:sdk.serverTimestamp(),claimed:false});
    return;
   }
   if(method==='claim'){
    check(id===d.search,'Search replaced. Hold again to start a new one.');
    if(d.claimed)return d;
    const part=drawPart(d.parts);
    check(part,'All builds complete.');
    const parts=[...d.parts,part];
    tx.update(ref,{parts,claimed:true});
    return {...d,parts,claimed:true};
   }
   check(method==='fit'&&(id==='stock'||complete(d.parts,id)),'Collect all the parts before swapping.');
   if(id===d.installed)return d;
   check(d.installed===previous,'Engine changed on another device. Reopen the stand.');
   tx.update(ref,{installed:id});
   return {...d,installed:id};
  });
  owner(uid);return result;
 };
}
