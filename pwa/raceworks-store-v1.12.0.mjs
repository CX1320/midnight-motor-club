import {raceworksMenu,checkedBuild} from '../graphics-overhaul/physics/raceworks-v1.12.0.mjs';
import {effectiveEngine} from './engine-store-v1.12.0.mjs';
import {cleanProfile} from './profile-v1.3.29.mjs';
export function createRaceworks({sdk,db,auth}){
 const ref=(path,key)=>sdk.doc(db,path,key);
 function owner(uid){if(!uid||auth.currentUser?.uid!==uid)throw Error('Account changed')}
 const decode=s=>s.exists()?checkedBuild(s.data().work):{};
 async function read(uid,plate){
  owner(uid);const snap=await sdk.getDocFromServer(ref('raceworks',plate));owner(uid);return decode(snap);
 }
 async function order(uid,vehicle,quote=null){
  owner(uid);
  const {plate,modelId}=vehicle,job=ref('raceworks',plate),player=ref('profiles',uid),engine=ref('engineProjects',uid);
  const result=await sdk.runTransaction(db,async tx=>{
   const [p,s,m]=await Promise.all([tx.get(player),tx.get(job),tx.get(engine)]);
   owner(uid);
   const profile=cleanProfile(p.data()),work=decode(s);
   if(profile.id!==modelId||m.exists()&&m.data().plate!==plate)throw Error('Car changed');
   const motor=effectiveEngine(modelId,m.exists()?m.data().installed:'stock');
   const items=raceworksMenu(work,motor);
   if(!quote)return {profile,items,motor,plate};
   const item=items.find(x=>x.id===quote.id);
   if(!item||item.installed||item.price!==quote.price||item.slot!==quote.slot||item.level!==quote.level||quote.plate!==plate)throw Error('Order changed');
   if(profile.cash<item.price)throw Error('Insufficient funds');
   const cash=profile.cash-item.price,next={...work,[item.slot]:item.level};
   tx.set(job,{work:next,slot:item.slot,paid:item.price,at:sdk.serverTimestamp()});
   tx.update(player,{cash,raceworksPlate:plate,raceworksAt:sdk.serverTimestamp()});
   return {profile:{...profile,cash},items:raceworksMenu(next,motor),motor,plate};
  });
  owner(uid);return result;
 }
 return {read,order};
}
