import {TRACK_RULES_VERSION,validTrackRulesVersion,acceptedTrackRules} from './track-rules-v1.13.0.mjs';
// MMC's fictional track rules; actual race systems will consume the same
// validated policy and write verified outcomes through an authorised backend.
export const CAGES=Object.freeze(['none','8.50','6.00','unlimited']);
const PLATE=/^[A-Z]{3}-[0-9]{3}$/;
export const DRIVER_NAME_PATTERN=/^[A-Za-z0-9][A-Za-z0-9 _-]{0,22}[A-Za-z0-9]$/;
export function cleanDriverName(value){
 const name=String(value??'').trim().replace(/ +/g,' ');
 if(!DRIVER_NAME_PATTERN.test(name))throw Error('Use 2–24 letters, numbers, spaces, underscores or hyphens.');
 return {name,key:name.toLowerCase()};
}
function readDriver(value){
 const clean=cleanDriverName(value?.name);
 if(clean.name!==value.name||clean.key!==value.key)throw Error('Invalid driver profile');
 return clean;
}
export function starterTrackSafety(plate){
 if(!PLATE.test(plate))throw Error('Invalid vehicle registration');
 // The randomly issued plate fixes the initial used-tyre value for every
 // device and future inspection, rather than rerolling on refresh.
 let hash=2166136261;
 for(const char of plate)hash=Math.imul(hash^char.charCodeAt(0),16777619);
 return {plate,cage:'none',parachutes:0,tyreCondition:50+((hash>>>0)%51),flag:null};
}
export function cleanTrackSafety(plate,data){
 if(!PLATE.test(plate))throw Error('Invalid vehicle registration');
 if(data===null)return starterTrackSafety(plate);
 if(!data||!CAGES.includes(data.cage)||!Number.isInteger(data.parachutes)||data.parachutes<0||data.parachutes>2||!Number.isInteger(data.tyreCondition)||data.tyreCondition<0||data.tyreCondition>100)throw Error('Invalid vehicle safety record');
 const flag=data.flag??null;
 if(flag!==null&&(!Number.isSafeInteger(flag.etHundredths)||flag.etHundredths<=0||!Number.isFinite(flag.trapMph)||flag.trapMph<=0))throw Error('Invalid track safety restriction');
 return {plate,cage:data.cage,parachutes:data.parachutes,tyreCondition:data.tyreCondition,flag:flag?{etHundredths:flag.etHundredths,trapMph:flag.trapMph}:null};
}
export function declaredPerformance(et,mph){
 const etText=String(et??'').trim(),mphText=String(mph??'').trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(etText)||!/^\d+(?:\.\d{1,2})?$/.test(mphText))return null;
 const etHundredths=Math.round(Number(etText)*100),trapMph=Number(mphText);
 if(!Number.isSafeInteger(etHundredths)||etHundredths<=0||!Number.isFinite(trapMph)||trapMph<=0)return null;
 return {etHundredths,trapMph};
}
export function requiredCage(etHundredths){
 if(!Number.isSafeInteger(etHundredths)||etHundredths<=0)throw Error('Invalid quarter-mile ET');
 return etHundredths>=1000?'none':etHundredths>=850?'8.50':etHundredths>=600?'6.00':'unlimited';
}
export function requiredParachutes(trapMph){
 if(!Number.isFinite(trapMph)||trapMph<=0)throw Error('Invalid trap speed');
 return trapMph>=200?2:trapMph>=140?1:0;
}
const cageLabel=type=>type==='none'?'No cage':type==='unlimited'?'Unlimited cage':type+' cage';
export function inspectTrackVehicle(mode,vehicle,declared){
 if(!['driver','guest'].includes(mode))throw Error('Invalid check-in mode');
 const spec=cleanTrackSafety(vehicle.plate,vehicle);
 const tyres={pass:spec.tyreCondition>=50,detail:(100-spec.tyreCondition)+'% wear · max 50%'};
 if(mode==='guest')return {tyres,cage:{pass:true,exempt:true,detail:'Guest solo passes exempt'},parachutes:{pass:true,exempt:true,detail:'Guest solo passes exempt'}};
 if(!declared)return {tyres,cage:{pass:false,detail:'Enter estimated ET and MPH'},parachutes:{pass:false,detail:'Enter estimated ET and MPH'}};
 const ratedEt=spec.flag?Math.min(declared.etHundredths,spec.flag.etHundredths):declared.etHundredths;
 const ratedSpeed=spec.flag?Math.max(declared.trapMph,spec.flag.trapMph):declared.trapMph;
 const cage=requiredCage(ratedEt),parachutes=requiredParachutes(ratedSpeed);
 return {tyres,cage:{pass:CAGES.indexOf(spec.cage)>=CAGES.indexOf(cage),detail:cageLabel(spec.cage)+' fitted · '+cageLabel(cage)+' required'},parachutes:{pass:spec.parachutes>=parachutes,detail:spec.parachutes+' fitted · '+parachutes+' required'}};
}
// NPC has no player-declared ET/MPH. Use a measured safety restriction if
// one exists. Otherwise inspect fitted equipment and allow the first pass
// under the existing actual-run DQ/lockout policy, without predicting speed.
export function inspectTrackVehicleAutomatic(mode,vehicle){
 if(!['driver','guest'].includes(mode))throw Error('Invalid check-in mode');
 const spec=cleanTrackSafety(vehicle.plate,vehicle);
 if(mode==='guest')return inspectTrackVehicle(mode,spec,null);
 if(spec.flag)return inspectTrackVehicle(mode,spec,spec.flag);
 return {tyres:{pass:spec.tyreCondition>=50,detail:(100-spec.tyreCondition)+'% wear · max 50%'},
  cage:{pass:true,detail:cageLabel(spec.cage)+' fitted · actual run determines requirement'},
  parachutes:{pass:true,detail:spec.parachutes+' fitted · actual run determines requirement'}};
}
// Future race-result policy: guest tests cannot trigger safety DQs/rewards/
// damage; official breaches create a persistent measured safety requirement.
// This is a pure contract, not an implementation of a race or a client write.
export function evaluateTrackRun(mode,vehicle,actual){
 if(!['driver','guest'].includes(mode))throw Error('Invalid check-in mode');
 const spec=cleanTrackSafety(vehicle.plate,vehicle);
 if(mode==='guest')return {dq:false,kickOut:false,rewards:false,damage:false,flag:spec.flag};
 const cage=requiredCage(actual.etHundredths),chutes=requiredParachutes(actual.trapMph);
 const dq=CAGES.indexOf(spec.cage)<CAGES.indexOf(cage)||spec.parachutes<chutes;
 const flag=dq?{etHundredths:Math.min(spec.flag?.etHundredths??actual.etHundredths,actual.etHundredths),trapMph:Math.max(spec.flag?.trapMph??actual.trapMph,actual.trapMph)}:spec.flag;
 return {dq,kickOut:dq,rewards:!dq,damage:true,flag};
}
export function createTrackStore({sdk,db,auth,deadline=promise=>promise}){
 function owner(uid){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');}
 async function loadDriver(uid){
  owner(uid);const snap=await deadline(sdk.getDocFromServer(sdk.doc(db,'driverProfiles',uid)));owner(uid);
  return snap.exists()?readDriver(snap.data()):null;
 }
 async function createDriver(uid,value){
  owner(uid);const candidate=cleanDriverName(value);
  const profile=sdk.doc(db,'driverProfiles',uid),registry=sdk.doc(db,'driverNames',candidate.key);
  const saved=await deadline(sdk.runTransaction(db,async tx=>{
   owner(uid);const current=await tx.get(profile);
   if(current.exists())return readDriver(current.data());
   const reserved=await tx.get(registry);owner(uid);
   if(reserved.exists())throw Error('That driver name is already taken.');
   tx.set(registry,{issuedAt:sdk.serverTimestamp()});
   tx.set(profile,{...candidate,createdAt:sdk.serverTimestamp()});
   return candidate;
  }));
  owner(uid);return saved;
 }
 async function loadSafety(uid,plate){
  owner(uid);if(!PLATE.test(plate))throw Error('Invalid vehicle registration');
  const snap=await deadline(sdk.getDocFromServer(sdk.doc(db,'vehicleTrackSafety',plate)));owner(uid);
  return cleanTrackSafety(plate,snap.exists()?snap.data():null);
 }
 async function loadRulesAcceptance(uid,version=TRACK_RULES_VERSION){
  owner(uid);if(!validTrackRulesVersion(version))throw Error('Invalid rules version');
  const ref=sdk.doc(db,'driverRuleAcceptances',uid,'versions',version);
  const snap=await deadline(sdk.getDocFromServer(ref));owner(uid);
  return snap.exists()&&acceptedTrackRules(snap.data(),version);
 }
 async function acceptRules(uid,version=TRACK_RULES_VERSION){
  owner(uid);if(version!==TRACK_RULES_VERSION)throw Error('Rules version changed');
  const ref=sdk.doc(db,'driverRuleAcceptances',uid,'versions',version),profile=sdk.doc(db,'driverProfiles',uid);
  const result=await deadline(sdk.runTransaction(db,async tx=>{
   owner(uid);const driver=await tx.get(profile),current=await tx.get(ref);owner(uid);
   if(!driver.exists())throw Error('Driver profile required');
   if(current.exists()){
    if(!acceptedTrackRules(current.data(),version))throw Error('Invalid rules acceptance');
    return true;
   }
   tx.set(ref,{version,acceptedAt:sdk.serverTimestamp()});return true;
  }));
  owner(uid);return result;
 }
 return {loadDriver,createDriver,loadSafety,loadRulesAcceptance,acceptRules};
}
