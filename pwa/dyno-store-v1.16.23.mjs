import {readyNitrous,raceUpgrades} from './nitrous-fit-v1.16.20.mjs';
import {buttonSetup} from '../graphics-overhaul/physics/race-button-v1.16.10.mjs';
import {CATALOG_BY_ID} from '../graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs';
import {timingRange,stockLimit} from '../graphics-overhaul/physics/ignition-range-v1.16.7.mjs';
import {secondarySettings,validTrim,validOpening} from '../graphics-overhaul/physics/secondaries-v1.16.6.mjs';
import {fuelSystem} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';
import {requireComplete} from '../graphics-overhaul/physics/swap-fitment-v1.16.16.mjs';
import {validPlugGap,validPlugHeat,validTimingOffset} from './service-v1.16.11.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';
import {effectiveEngine} from './engine-store-v1.16.11.mjs';
import {hubPull} from '../graphics-overhaul/physics/dyno-v1.16.23.mjs';
export const DYNO_FEE=250;
export const ECU_REQUIRED='Fit an ECU at C&S to adjust timing beyond ±'+stockLimit+'°.';

export function dynoMeasurement(info,service){
 const {modelId,plate,transmission,conditions,project,fitted,work,cage,parachutes}=info;
 if(plate!==project.plate||plate!==service.plate)throw Error('The selected car changed.');
 requireComplete(info);
 return hubPull({controllers:info.controllers,modelId,plate,transmission,conditions,service,work,cage,parachutes,
  engineId:effectiveEngine(modelId,project.installed),upgrades:raceUpgrades(fitted)});
}

function sheets(snapshot){
 if(!snapshot.exists())return [];
 const {latest,previous,third}=snapshot.data();
 const list=[latest,previous,third].filter(Boolean);
 if(!latest||list.some(s=>!Number.isSafeInteger(s.number)||s.number<1||typeof s.id!=='string'||
   !Array.isArray(s.points)||s.points.length<5||s.points.length>220||
   s.points.some((p,i)=>!Number.isFinite(p.rpm)||!Number.isFinite(p.hub)||!Number.isFinite(p.nm)||
    p.hub<=0||p.nm<=0||p.rpm<1||i&&s.points[i-1].rpm>=p.rpm)))throw Error('Invalid dyno history.');
 return list;
}
export function dynoStore({sdk,db,auth,uid,plate}){
 const check=()=>{
  if(!uid||auth.currentUser?.uid!==uid||!(/^[A-Z]{3}-\d{3}$/).test(plate))throw Error('Check the selected vehicle and sign in again.');
 };
 check();
 const ref=sdk.doc(db,'dynoHistory',uid,'vehicles',plate),wallet=sdk.doc(db,'profiles',uid);
 async function read(){
  check();const snapshot=await sdk.getDocFromServer(ref);check();return sheets(snapshot);
 }
 async function save(id,pull){
  check();
  if(!/^[a-zA-Z0-9_-]{16,80}$/.test(id))throw Error('Invalid dyno run.');
  return sdk.runTransaction(db,async tx=>{
   const [profileDoc,history]=await Promise.all([tx.get(wallet),tx.get(ref)]);
   check();
   const profile=cleanProfile(profileDoc.data()),runs=sheets(history);
   const prior=runs.find(s=>s.id===id);
   if(prior)return {profile,sheet:prior};
   if(profile.id!==pull.modelId||profile.transmission!==pull.transmission)throw Error('Car changed. Reopen Raceworks.');
   if(profile.cash<DYNO_FEE)throw Error('Not enough cash.');
   const at=sdk.serverTimestamp(),sheet={...pull,id,number:(runs[0]?.number??0)+1,at};
   const cash=profile.cash-DYNO_FEE;
   tx.update(wallet,{cash,dynoAt:at,dynoPlate:plate});
   tx.set(ref,{latest:sheet,previous:runs[0]??null,third:runs[1]??null});
   return {profile:{...profile,cash},sheet:{...sheet,at:new Date()}};
  });
 }
 const carb=sdk.doc(db,'vehicleCarby',plate);
 async function options(get=ref=>sdk.getDocFromServer(ref)){
  check();
  const [profile,motor,build,plugs,tune,registration]=await Promise.all([wallet,sdk.doc(db,'engineProjects',uid),
   sdk.doc(db,'raceworks',plate),sdk.doc(db,'vehicleService',plate,'items','plug'),carb,sdk.doc(db,'starterVehicles',uid)].map(ref=>get(ref)));
  check();
  const modelId=cleanProfile(profile.data()).id,project=motor.data(),work=build.data()?.work??{};
  if(registration.exists()&&(registration.data().plate!==plate||registration.data().modelId!==modelId)||
    project?.plate&&project.plate!==plate)throw Error('Selected car changed.');
  const engineId=effectiveEngine(modelId,project?.installed??'stock'),fuel=fuelSystem(modelId,engineId,work);
  const byEngine=tune.data()?.byEngine??{};
  const attached=async slot=>{
   const id=(await get(sdk.doc(db,'vehicleBuilds',plate,'slots',slot))).data()?.instanceId;
   if(!id)return null;
   const part=(await get(sdk.doc(db,'upgradeStock',uid,'items',id))).data();
   if(part?.fittedPlate!==plate||part.fittedSlot!==slot||!part.condition)return null;
   const product=CATALOG_BY_ID.get(part.catalogId);
   if(slot==='nitrous'&&!readyNitrous({...product,...part,id},plate,id,work,fuel))return null;
   return product;
  };
  const [kit,bottle]=await Promise.all(['induction','nitrous'].map(attached));
  const turbo=kit?.adderKind==='turbo'?kit.physics:null;
  const button=buttonSetup(turbo,bottle,tune.data()?.raceButton);
  return {button:{...button,both:!!(turbo&&bottle)},modelId,engineId,fuel,ecu:work.ecu===1,work,plugs:!plugs.exists()||plugs.data().installed,byEngine};
 }
 async function tune(draft){
  const {timing,gap,heatRange,mixture,mainJet}=draft;
  check();
  if(!validTimingOffset(timing))throw Error('Invalid engine settings.');
  await sdk.runTransaction(db,async tx=>{
   const now=await options(ref=>tx.get(ref));
   const {engineId,fuel,byEngine,ecu,plugs}=now;
   for(const key of ['modelId','engineId','fuel','plugs']){
    if(draft[key]!==undefined&&draft[key]!==now[key])throw Error('Setup changed. Reopen tuning.');
   }
   if(Math.abs(timing)>timingRange(ecu))throw Error(ECU_REQUIRED);
   if(!plugs&&(gap!=null||heatRange!=null))throw Error('Fit spark plugs first.');
   if(plugs&&(!validPlugGap(gap)||!validPlugHeat(heatRange)))throw Error('Invalid plug settings.');
   const adjust=[mixture,mainJet,draft.secondaryJet,draft.secondaryOpen].some(n=>n!=null);
   const prior=secondarySettings(byEngine[engineId]);
   const secondaryJet=draft.secondaryJet??prior.secondaryJet,secondaryOpen=draft.secondaryOpen??prior.secondaryOpen;
   if(adjust&&(fuel!=='Carby'||![mixture,mainJet,secondaryJet].every(validTrim)||!validOpening(secondaryOpen)))
    throw Error('Invalid carby settings.');
   const updatedAt=sdk.serverTimestamp();
   tx.set(sdk.doc(db,'vehicleTune',plate),{ignitionTimingOffset:timing,updatedAt});
   if(plugs)tx.set(sdk.doc(db,'vehiclePlugGap',plate),{gap,heatRange,updatedAt});
   const patch={};
   if(adjust)patch.byEngine={...byEngine,[engineId]:{mixture,mainJet,secondaryJet,secondaryOpen}};
   if(draft.raceButton){
    const {mode,psi}=draft.raceButton;
    if(!now.button.limit||!(mode==='boost'||mode==='nitrous'&&now.button.both)||
      !Number.isInteger(psi)||psi<1||psi>now.button.limit)throw Error('Race button hardware changed. Reopen tuning.');
    patch.raceButton={mode,psi};
   }
   if(Object.keys(patch).length)tx.set(carb,{...patch,updatedAt},{merge:true});
  });
 }
 return {read,save,tune,options};
}
