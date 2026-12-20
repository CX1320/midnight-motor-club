import {requireComplete} from '../graphics-overhaul/physics/swap-fitment-v1.16.0.mjs';
import {validPlugGap,validPlugHeat,validTimingOffset} from './service-v1.16.0.mjs';
import {cleanProfile} from './profile-v1.16.0.mjs';
import {effectiveEngine} from './engine-store-v1.16.0.mjs';
import {hubPull} from '../graphics-overhaul/physics/dyno-v1.16.0.mjs';
export const DYNO_FEE=250;
export const ECU_REQUIRED='Fit an ECU at C&S › Ignition › ECUs to tune.';

export function dynoMeasurement(info,service){
 const {modelId,plate,transmission,conditions,project,fitted,work,cage,parachutes}=info;
 if(plate!==project.plate||plate!==service.plate)throw Error('The selected car changed.');
 requireComplete(info);
 return hubPull({modelId,plate,transmission,conditions,service,work,cage,parachutes,
  engineId:effectiveEngine(modelId,project.installed),upgrades:fitted.map(({catalogId,condition,bottleRemaining})=>({catalogId,condition,...(bottleRemaining!=null?{bottleRemaining}:{})}))});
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
 async function tune({timing,gap,heatRange}){
  check();
  if(!validTimingOffset(timing)||!validPlugGap(gap)||!validPlugHeat(heatRange))throw Error('Invalid engine settings.');
  await sdk.runTransaction(db,async tx=>{
   const [plugs,build]=await Promise.all([
    tx.get(sdk.doc(db,'vehicleService',plate,'items','plug')),
    tx.get(sdk.doc(db,'raceworks',plate))
   ]);
   check();
   if(build.data()?.work?.ecu!==1)throw Error(ECU_REQUIRED);
   if(plugs.exists()&&!plugs.data().installed)throw Error('Fit spark plugs first.');
   const updatedAt=sdk.serverTimestamp();
   tx.set(sdk.doc(db,'vehicleTune',plate),{ignitionTimingOffset:timing,updatedAt});
   tx.set(sdk.doc(db,'vehiclePlugGap',plate),{gap,heatRange,updatedAt});
  });
 }
 return {read,save,tune};
}
