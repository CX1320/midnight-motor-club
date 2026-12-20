import {byId,classics,modelIds} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {randomPlate} from './plates-v1.16.3.mjs';
import {cleanProfile,validTransmission} from './profile-v1.16.3.mjs';
import {LICENCE_RULES_VERSION,acceptedTrackRules} from './track-rules-v1.13.0.mjs';

export const capacity=2;
export const recover=Object.freeze(['Body shell','Suspension & steering','Brakes & wheels','Gearbox & tailshaft','Rear axle & diff','Interior & electrics','Complete stock engine']);
const check=(ok,msg='Garage changed. Reopen My Cars.')=>{if(!ok)throw Error(msg)};
const validPlate=p=>/^[A-Z]{3}-[0-9]{3}$/.test(p);


// The original registration document remains the active car pointer.
// The fleet ledger holds all plates. Existing single-car saves need no reset.
export function garageTransaction({sdk,db,uid,auth,vehicle},request={},plateGenerator=randomPlate){
 const doc=(...args)=>sdk.doc(db,...args);
 const profileRef=doc('profiles',uid),current=doc('starterVehicles',uid),ledger=doc('fleet',uid),engine=doc('engineProjects',uid);
 const owner=()=>check(uid&&auth.currentUser?.uid===uid,'Driver changed.');
 owner();
 return sdk.runTransaction(db,async tx=>{
  const [ps,vs,fs]=await Promise.all([profileRef,current,ledger].map(ref=>tx.get(ref)));
  const profile=cleanProfile(ps.data()),active=vs.data(),saved=fs.data();
  check(active&&active.modelId===profile.id&&vehicle.plate===active.plate&&vehicle.modelId===profile.id);
  const cars=saved?.cars??[{modelId:profile.id,plate:active.plate,transmission:profile.transmission}];
  const here=cars.find(c=>c.plate===active.plate);
  check(here?.modelId===active.modelId&&cars.length<=capacity&&
   new Set(cars.map(c=>c.plate)).size===cars.length&&new Set(cars.map(c=>c.modelId)).size===cars.length&&
   cars.every(c=>modelIds.includes(c.modelId)&&validPlate(c.plate)&&(c===here||validTransmission(c.transmission))));
  here.transmission=profile.transmission;
  const progress={...saved?.progress};
  for(const c of classics)check(Number.isSafeInteger(progress[c.id]??0)&&(progress[c.id]??0)>=0&&(progress[c.id]??0)<=recover.length);
  const result={cars,progress,profile,active:{modelId:profile.id,plate:active.plate}};
  const {action,id,transmission,price,step}=request;
  owner();
  if(!action)return result;
  const [rules,driver]=await Promise.all([doc('driverRuleAcceptances',uid,'versions',LICENCE_RULES_VERSION),doc('driverProfiles',uid)].map(ref=>tx.get(ref)));
  check(driver.exists()&&rules.exists()&&acceptedTrackRules(rules.data(),LICENCE_RULES_VERSION),'Visit VicRoads first.');
  const servicing=action==='workshop'||action==='repairGroup';
  if(servicing||action==='quoteSale'||action==='sell'){
   const car=cars.find(c=>c.plate===request.plate);
   check(car&&(servicing||cars.length>1),'Keep at least one car in the garage.');
   const next=car===here?cars.find(c=>c!==car):here;
   const project=(await tx.get(engine)).data();
   check(!project||project.plate===here.plate);
   const {reviewSale}=await import('./car-sale-v1.16.19.mjs');
   const sale=await reviewSale({doc,tx,uid,car,project,active:car===here});
   owner();
   if(servicing){
    if(action==='workshop')result.plan=sale.plan;
    else{
     sale.repair(request,profile);
     tx.update(profileRef,{cash:profile.cash});
     tx.set(ledger,{cars,progress});
    }
    return result;
   }
   result.quote=sale.quote;
   if(action==='quoteSale')return result;
   check(request.signature===sale.quote.signature,'Build changed. Review the sale again.');
   check(profile.cash+sale.quote.total<=1e12,'Cash limit reached.');
   sale.commit();
   cars.splice(cars.indexOf(car),1);
   if(classics.some(c=>c.id===car.modelId))delete progress[car.modelId];
   if(project){
    const parked={...project.parked};
    delete parked[car.plate];
    if(car===here){
     Object.assign(project,{emptyBay:false},parked[next.plate]??{installed:'stock',swapBlock:null});
     delete parked[next.plate];
    }
    tx.set(engine,{...project,plate:next.plate,parked});
   }
   if(car===here){
    Object.assign(profile,{id:next.modelId,transmission:next.transmission});
    result.active={modelId:next.modelId,plate:next.plate};
    tx.update(current,result.active);
   }
   profile.cash+=sale.quote.total;
   tx.update(profileRef,{cash:profile.cash,id:profile.id,transmission:profile.transmission});
   tx.set(ledger,{cars,progress});
   result.sold=car;
   return result;
  }
  if(action==='select'){
   const next=cars.find(c=>c.plate===request.plate);
   check(next,'That vehicle is not in My Cars.');
   if(next===here)return result;
   const project=(await tx.get(engine)).data();
   owner();
   // Parts on the stand and spares belong to the driver. Block conversions
   // and installed engines stay with their original vehicle.
   if(project){
    check(project.plate===here.plate);
    const parked={...project.parked,[here.plate]:{installed:project.installed,emptyBay:!!project.emptyBay,swapBlock:project.swapBlock??null}};
    const restore=parked[next.plate]??{installed:'stock',swapBlock:null};
    delete parked[next.plate];
    tx.set(engine,{...project,emptyBay:false,...restore,plate:next.plate,parked});
   }
   Object.assign(profile,{id:next.modelId,transmission:next.transmission});
   result.active={modelId:next.modelId,plate:next.plate};
   tx.update(current,result.active);
   tx.update(profileRef,{id:profile.id,transmission:profile.transmission});
   tx.set(ledger,{cars,progress});
   return result;
  }
  const car=byId[id];
  check(car&&car.id===id&&!cars.some(c=>c.modelId===id),'Already in My Cars or unavailable.');
  if(action==='buy'){
   check(car.price!==null&&price===car.price&&car.boxes.includes(transmission),'Check the price and gearbox.');
   check(profile.cash>=price,'Not enough cash.');
  }else{
   check(action==='recover'&&car.price===null&&step===(progress[id]??0)&&step<recover.length,'Reopen the hoist to refresh your progress.');
   result.find=recover[step];
   progress[id]=step+1;
   if(progress[id]<recover.length){
    owner();tx.set(ledger,{cars,progress});return result;
   }
  }
  check(cars.length<capacity,'Garage full');
  for(let attempt=0;attempt<16;attempt++){
   const plate=plateGenerator();
   check(validPlate(plate));
   const ref=doc('vehiclePlates',plate);
   if((await tx.get(ref)).exists()||cars.some(c=>c.plate===plate))continue;
   owner();
   result.added={plate,modelId:id,transmission:car.price===null?'manual':transmission};
   if(action==='recover'){
    const {seedFind}=await import('./car-workshop-v1.16.15.mjs');
    seedFind(tx,doc,result.added);
   }
   cars.push(result.added);
   tx.set(ref,{issuedAt:sdk.serverTimestamp()});
   tx.set(ledger,{cars,progress});
   if(action==='buy'){
    profile.cash-=car.price;
    tx.update(profileRef,{cash:profile.cash});
   }
   return result;
  }
  throw Error('Could not issue a plate. Try again.');
 });
}
