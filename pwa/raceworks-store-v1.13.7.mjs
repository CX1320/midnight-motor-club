import {raceworksMenu,checkedBuild,validRatios} from '../graphics-overhaul/physics/raceworks-v1.13.0.mjs';
import {effectiveEngine} from './engine-store-v1.13.7.mjs';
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
   const items=raceworksMenu(work,motor,modelId,profile.transmission);
   if(!quote)return {profile,items,motor,plate};
   const item=items.find(x=>x.id===quote.id);
   if(!item||item.installed||item.price!==quote.price||item.slot!==quote.slot||item.level!==quote.level||quote.plate!==plate)throw Error('Order changed');
   if(profile.cash<item.price)throw Error('Insufficient funds');
   const swap=item.slot==='swap',cash=profile.cash-item.price;
   const transmission=swap?item.level:profile.transmission;
   if(item.transmission&&item.transmission!==quote.transmission)throw Error('Transmission changed');
   if(item.editor){
    if(!validRatios(item.slot,quote.ratios)||quote.ratios.length!==(item.editor==='diff'?1:item.editor)
      ||JSON.stringify(item.prior)!==JSON.stringify(quote.prior)||JSON.stringify(item.prior??item.factory)===JSON.stringify(quote.ratios))
     throw Error('Gear ratios changed or invalid');
   }
   const next={...work,[item.slot]:item.editor?[...quote.ratios]:item.level};
   let returned=null;
   const newParts=swap?['gearbox','coupler']:item.slot.endsWith('-head')?[motor+'/cylinder-head']:item.slot.endsWith('-block')?[motor+'/block']:[];
   const wearRef=ref('vehicleWear',plate);
   const wear=newParts.length?await tx.get(wearRef):null;
   if(swap){delete next.autoRatios;delete next.manualRatios}
   const returnedIds=[];
   // A conversion replaces the box and coupler. Billet work replaces the
   // corresponding casting. Finish every read before writing the swaps.
   const displaced=await Promise.all(newParts.map(async key=>{
    const physical=key.split('/').at(-1),slot=sdk.doc(db,'vehicleBuilds',plate,'slots',physical);
    const id=(await tx.get(slot)).data()?.instanceId;
    if(!id)return null;
    const stock=sdk.doc(db,'upgradeStock',uid,'items',id),part=await tx.get(stock);
    if(part.data()?.fittedPlate!==plate||part.data().fittedSlot!==physical)throw Error('Fitted part changed');
    return {id,slot,stock};
   }));
   for(const part of displaced)if(part){
    tx.update(part.stock,{fittedPlate:'',fittedSlot:''});
    tx.set(part.slot,{instanceId:''});returnedIds.push(part.id);returned=part.id;
   }
   owner(uid);
   if(wear){
    const {health,epoch,removed:prior}=wear.exists()?wear.data():{health:{},epoch:0};
    const nextHealth={...health},removed={...prior},output=crypto.randomUUID();
    // Adding a second chute leaves the first one and its wear untouched.
    for(const [index,key] of newParts.entries()){
     const id=index?output+'-b':output,marker='vacant-'+key;
     if(removed[marker])delete removed[marker];
     else removed[id]={key,health:health[key]??100000000,billet:'',...(swap?{transmission:profile.transmission}:{})};
     nextHealth[key]=100000000;
    }
    tx.set(wearRef,{health:nextHealth,removed,output,epoch:epoch+1,job:'replace',at:sdk.serverTimestamp()});
   }
   tx.set(job,{work:next,slot:item.slot,paid:item.price,at:sdk.serverTimestamp()});
   tx.update(player,{cash,...(swap?{transmission}:{}),raceworksPlate:plate,raceworksAt:sdk.serverTimestamp()});
   return {profile:{...profile,cash,transmission},items:raceworksMenu(next,motor,modelId,transmission),motor,plate,returned,returnedIds};
  });
  owner(uid);return result;
 }
 return {read,order};
}
