import {brands,range,fits} from '../graphics-overhaul/physics/workshop-catalog-v1.13.10.mjs';
import {createPerformanceStore} from './performance-store-v1.13.10.mjs';
import {loadRaceServiceSnapshot} from './race-service-v1.13.7.mjs';
import {TRACK_RULES_VERSION,TRACK_RULES,LICENCE_RULES_VERSION} from './track-rules-v1.13.0.mjs';
import { firebaseConfig } from './firebase-config.js';
import { createProfileStore, cleanProfile, validTransmission } from './profile-v1.3.29.mjs';
import { createPlateStore } from './plates-v1.3.29.mjs';
import { createOilStore } from './oil-v1.3.29.mjs';
import { createShopStore,plugOffer } from './ripco-v1.13.10.mjs';
import { createServiceStore,isIridium } from './service-v1.13.10.mjs';
import { createTrackStore, cleanDriverName, declaredPerformance, inspectTrackVehicle, inspectTrackVehicleAutomatic, evaluateTrackRun } from './scrutineering-v1.13.0.mjs';
const $ = id => document.getElementById(id);
const gate = $('account-gate'), game = $('game'), login = $('google-login'), logout = $('sign-out');
const retry = $('retry-activity'), status = $('login-status'), accountStatus = $('account-status');
const VERSION = '1.13.11', HEARTBEAT_MS = 5 * 60 * 1000;
let auth, db, user = null, sdk, lastSeen = 0, pending = false, loaded = false, attempt = 0, relogTarget = null, relogNavigating = false, profileStore = null, accountProfile = undefined, plateStore = null, starterVehicle = null, platePending = null, oilStore=null, oilInspection=null, oilStock=[], oilLoaded=false, oilLoadPending=null, oilActionPending=null;
// Race-specific code must never prevent Google authentication from starting.
let cashDaysStorePending=null;
function getCashDaysStore(){
  if(!cashDaysStorePending){
    cashDaysStorePending=import('./cash-days-store-v1.13.4.mjs')
      .then(({createCashDaysStore})=>createCashDaysStore({sdk,db,auth}))
      .catch(error=>{cashDaysStorePending=null;throw error;});
  }
  return cashDaysStorePending;
}
let maccasStorePending=null;
function getMaccasStore(){
 if(!maccasStorePending){
  maccasStorePending=import('./maccas-store-v1.13.4.mjs')
   .then(({createMaccasStore})=>createMaccasStore({sdk,db,auth}))
   .catch(error=>{maccasStorePending=null;throw error;});
 }
 return maccasStorePending;
}
let mechanicStorePending=null;
function getMechanicStore(){
 if(!mechanicStorePending)mechanicStorePending=import('./mechanic-store-v1.10.0.mjs')
  .then(({createMechanicStore})=>createMechanicStore({sdk,db,auth}))
  .catch(error=>{mechanicStorePending=null;throw error;});
 return mechanicStorePending;
}
async function mechanicAction(method,...args){
 const uid=auth.currentUser?.uid;
 if(!loaded||!accountProfile||!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account unavailable');
 const store=await getMechanicStore();
 const result=await deadline(store[method](uid,...args),20000);
 if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
 accountProfile=result.profile;
 return result;
}
let shopStore=null,shopPending=null,trackStore=null,performanceStore=null,upgradeInventory=[];
let componentStore=null,componentInspection=null,componentStock=[],componentsLoaded=false,componentLoadPending=null,componentActionPending=null;
function showGate(message) {
  gate.hidden = false; game.hidden = true; window.MMCMenu.setScene('login'); status.textContent = message;
}
function messageFor(error) {
  switch(error?.code) {
    case 'auth/popup-closed-by-user': return 'Sign-in cancelled. Try again when ready.';
    case 'auth/popup-blocked': return 'Allow pop-ups for this site or open the game in your browser and try again.';
    case 'auth/unauthorized-domain': return 'Login setup is incomplete. Contact the game owner.';
    case 'auth/network-request-failed': return 'No connection to Google. Check your internet and try again.';
    default: return 'Unable to sign in. Check your connection and try again.';
  }
}
function deadline(promise, ms = 12000) {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Connection timed out')),ms);})]).finally(()=>clearTimeout(timer));
}
async function track(current) {
  if (!navigator.onLine) throw new Error('Offline');
  await deadline(sdk.setDoc(sdk.doc(db,'players',current.uid),{
    lastSeen: sdk.serverTimestamp(), version: VERSION
  }));
  lastSeen = Date.now();
}
async function ensureVehicle(){
  if(!loaded||!accountProfile||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID)throw Error('Owned starter unavailable');
  if(starterVehicle)return {...starterVehicle};
  if(!platePending){
    const uid=auth.currentUser.uid,modelId=accountProfile.id;
    platePending=plateStore.ensureStarter(uid,modelId).then(vehicle=>{
      if(auth.currentUser?.uid!==uid||accountProfile?.id!==modelId)throw Error('Player account changed');
      starterVehicle=vehicle;return vehicle;
    }).finally(()=>{platePending=null;});
  }
  return {...await platePending};
}
async function loadOilService(){
 const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
 if(auth.currentUser?.uid!==uid)throw Error('Player account changed');
 if(oilActionPending)await oilActionPending;
 if(!oilLoadPending){
  oilLoaded=false;
  oilLoadPending=oilStore.load(uid,vehicle.plate).then(data=>{
   if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
   oilInspection=data.inspection;oilStock=data.stock;oilLoaded=true;
   return {...oilInspection};
  }).finally(()=>{oilLoadPending=null;});
 }
 return {...await oilLoadPending};
}
async function performOilService(action,stockId){
 const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
 if(oilActionPending)throw Error('Oil service in progress');
 if(oilLoadPending)await oilLoadPending;
 if(oilActionPending)throw Error('Oil service in progress');
 if(!oilLoaded||auth.currentUser?.uid!==uid)throw Error('Oil service state unavailable');
 oilActionPending=oilStore.operate(uid,vehicle.plate,action,stockId).then(result=>{
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
  oilInspection=result.inspection;
  if(result.used){
   oilStock=oilStock.filter(p=>p.id!==result.used.id);
   if(result.used.quantity>0)oilStock.push(result.used);
  }
  return {...oilInspection};
 }).catch(error=>{oilLoaded=false;oilInspection=null;throw error;}).finally(()=>{oilActionPending=null;});
 return {...await oilActionPending};
}
async function loadServiceComponents(){
 const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
 if(auth.currentUser?.uid!==uid)throw Error('Player account changed');
 if(componentActionPending)await componentActionPending;
 if(!componentLoadPending){
  componentsLoaded=false;
  componentLoadPending=componentStore.load(uid,vehicle.plate,vehicle.modelId).then(data=>{
   if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
   componentInspection=data.inspection;componentStock=data.stock;componentsLoaded=true;
   return {...componentInspection};
  }).finally(()=>{componentLoadPending=null;});
 }
 return {...await componentLoadPending};
}
async function performComponentService(kind,action,id){
 const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
 if(componentActionPending)throw Error('Service already in progress');
 if(componentLoadPending)await componentLoadPending;
 if(componentActionPending||!componentsLoaded||auth.currentUser?.uid!==uid)throw Error('Service state unavailable');
 componentActionPending=componentStore.operate(uid,vehicle.plate,vehicle.modelId,kind,action,id).then(result=>{
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
  const d=result.state;
  if(kind==='coolant')componentInspection.coolantPercent=d.condition;
  if(kind==='filter')componentInspection.filter={installed:d.installed,condition:d.condition};
  if(kind==='plug')componentInspection.sparkPlug={installed:d.installed,condition:d.condition,appearance:d.appearance,iridium:isIridium(d.stockId)};
  if(result.used){componentStock=componentStock.filter(p=>p.id!==result.used.id);if(result.used.quantity>0)componentStock.push(result.used);}
  if(result.returned)componentStock.push(result.returned);
  return {...componentInspection};
 }).catch(error=>{componentsLoaded=false;componentInspection=null;throw error;}).finally(()=>{componentActionPending=null;});
 return {...await componentActionPending};
}
let firstInspection=null;
function registerOwnedStarter(){
 if(accountProfile)firstInspection=ensureVehicle().then(()=>Promise.all([
  window.MMCAccount.inspectWear(),window.MMCAccount.loadOfflineRaceService()
 ])).catch(error=>{console.warn('Starter service data deferred:',error?.code||error?.message);return null});
}
async function savedRaces(uid,error){
 if(!uid||auth?.currentUser?.uid!==uid)return false;
 try{return await (await import('./race-device-v1.13.11.mjs')).offerSavedRaces(uid,error)}
 catch{return false}
}
function startGame(current,profile) {
  if (loaded) return;
  loaded = true; accountProfile=profile;engineSpares=[];spareRevision=-1;fittedMotor='stock';removedParts=[];factoryParts=[];diagnosis=null;
  window.MMC_ACCOUNT_UID = current.uid;
  status.textContent = ''; gate.hidden = true; game.hidden = false; retry.hidden = true; window.MMCMenu.setScene(profile?'garage':'choose');
  login.disabled = true; logout.hidden = false; accountStatus.textContent = 'Signed in';
  const script = document.createElement('script');
  script.src = JSON.parse($('game-entry').textContent);
  script.onerror = () => { showGate('Game failed to load. Refresh to try again.'); };
  document.body.append(script);
  registerOwnedStarter();
}
async function unlock(current) {
  const currentAttempt = ++attempt;
  login.disabled = true; retry.hidden = true; logout.hidden = false;
  showGate('Connecting your player account…');
  try {
    // An activity ping must not lock a verified player out of a readable save.
    void track(current).catch(()=>{lastSeen=Date.now();});
    if (currentAttempt !== attempt || auth.currentUser?.uid !== current.uid) return;
    showGate('Checking your saved profile…');
    const profile=await profileStore.load(current.uid);
    if (currentAttempt !== attempt || auth.currentUser?.uid !== current.uid) return;
    startGame(current,profile);
  } catch(error) {
    if (currentAttempt !== attempt) return;
    if(await savedRaces(current.uid,error))return;
    showGate('Could not verify your saved profile. Check your connection and retry. No new profile has been created.');
    retry.hidden = false;
    console.warn('MMC activity connection failed:', error?.code || error?.message);
  }
}
async function heartbeat() {
  if (!loaded || !user || document.hidden || pending || Date.now()-lastSeen < HEARTBEAT_MS) return;
  pending = true;
  try { await track(user); if(!$('hud').hasAttribute('data-pending'))accountStatus.textContent = 'Signed in'; }
  catch { if(!$('hud').hasAttribute('data-pending'))accountStatus.textContent = 'Signed in · activity sync delayed'; }
  finally { pending = false; }
}
async function boot() {
  if (!firebaseConfig?.apiKey || !firebaseConfig?.authDomain || !firebaseConfig?.projectId || !firebaseConfig?.appId) {
    showGate('Google sign-in has not been configured yet. The game owner needs to complete setup.');
    return;
  }
  try {
    const base = 'https://www.gstatic.com/firebasejs/11.10.0/';
    const [appModule, authModule, firestoreModule] = await deadline(Promise.all([
      import(base+'firebase-app.js'), import(base+'firebase-auth.js'), import(base+'firebase-firestore.js')
    ]),20000);
    sdk = {...authModule,...firestoreModule};
    const app = appModule.initializeApp(firebaseConfig);
    auth = sdk.getAuth(app); db = sdk.getFirestore(app);
    profileStore=createProfileStore({sdk,db,auth,storage:localStorage,confirmImport:()=>window.confirm('Import the existing save on this device into your signed-in account?'),deadline});
    plateStore=createPlateStore({sdk,db,auth,deadline});
    oilStore=createOilStore({sdk,db,auth,deadline});
    componentStore=createServiceStore({sdk,db,auth,deadline});
    shopStore=createShopStore({sdk,db,auth,deadline});
    performanceStore=createPerformanceStore({sdk,db,auth,deadline});
    trackStore=createTrackStore({sdk,db,auth,deadline});
    // Default Google scopes only; no Gmail permissions.
    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    login.addEventListener('click',async()=>{
      login.disabled = true; status.textContent = 'Continue in the Google sign-in window…';
      try { await sdk.signInWithPopup(auth,provider); }
      catch(error){ if(!auth.currentUser){status.textContent = messageFor(error);login.disabled=false;} }
    });
    logout.addEventListener('click',async()=>{
      ++attempt; showGate('Signing out…'); logout.disabled = true;
      try {
        window.dispatchEvent(new Event('mmc-signout'));
        const {lockDevice}=await import('./race-device-v1.13.11.mjs');
        await lockDevice(auth.currentUser?.uid);
      }catch(error){console.warn('Racing save could not be locked',error.message)}
      try { await sdk.signOut(auth); location.reload(); }
      catch { logout.disabled=false;status.textContent='Sign-out failed. Try again.'; }
    });
    retry.addEventListener('click',()=>{if(auth.currentUser)unlock(auth.currentUser);});
    const authTimer=setTimeout(()=>{
      if(status.textContent==='Connecting…'){
        showGate('Account connection timed out. Refresh to retry.');
      }
    },20000);
    sdk.onAuthStateChanged(auth,current=>{
      clearTimeout(authTimer);
      ++attempt;
      if(loaded && (!current || current.uid!==user?.uid)){game.hidden=true;if(relogTarget)navigateRelog();else location.reload();return;}
      user=current;
      if(!current){logout.hidden=true;login.disabled=false;retry.hidden=true;accountStatus.textContent='Not signed in';showGate('');return;}
      if(!current.providerData.some(p=>p.providerId==='google.com') || !current.emailVerified){login.disabled=true;
        showGate('Use a verified Google account.');logout.hidden=false;return;
      }
      if(!loaded)unlock(current);
    },()=>{clearTimeout(authTimer);showGate('Account connection unavailable. Refresh to retry.');});
    setInterval(heartbeat,60000);
    document.addEventListener('visibilitychange',heartbeat);
    window.addEventListener('online',heartbeat);
  } catch(error) {
    showGate('Google sign-in could not load. Check your internet connection and refresh.');
    console.warn('MMC authentication startup failed:',error?.code||error?.message);
  }
}
function navigateRelog(){
  if(relogNavigating || !relogTarget)return;
  relogNavigating=true;location.replace(relogTarget);
}
async function loadPerformance(options={}){
 const uid=auth.currentUser?.uid,v=await ensureVehicle();
 const result=await performanceStore.load(uid,v.plate,options);
 if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==v.plate)throw Error('Player account changed');
 if(!options.fittedOnly)upgradeInventory=result.inventory;
 accountProfile=result.profile;
 window.dispatchEvent(new Event('mmc-upgrade-stock'));
 return result;
}
let engineSpares=[],spareRevision=-1;
let fittedMotor='stock';
async function raceworksSession(){
 const uid=auth?.currentUser?.uid;
 if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Sign in to see your build');
 const [vehicle,{createRaceworks}]=await Promise.all([ensureVehicle(),import('./raceworks-store-v1.13.10.mjs')]);
 return {uid,vehicle,store:createRaceworks({sdk,db,auth})};
}
let wearSession=null,diagnosis=null,removedParts=[],factoryParts=[];
function refreshTakeoffs(record){
 const api=wearSession.api;
 removedParts=api.takeoffs(record);
 factoryParts=api.factorySpares(record,upgradeInventory.filter(p=>p.fittedPlate===wearSession.plate),fittedMotor);
}
async function wearStore(){
 const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
 if(!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Account changed');
 if(wearSession?.uid!==uid||wearSession.plate!==vehicle.plate){
  const api=await import('./wear-v1.13.7.mjs');
  let storage;try{storage=window.localStorage}catch{}
  wearSession={uid,plate:vehicle.plate,store:api.createWearStore({sdk,db,auth,uid,plate:vehicle.plate,storage}),api};
 }
 return wearSession;
}
let replacing=false;
async function exchangeSession(){
 const {uid,plate,store}=await wearStore();
 await store.load();
 return {uid,plate,sdk,db,auth,performanceStore,componentStore,engine:fittedMotor,modelId:starterVehicle.modelId};
}
async function exclusiveExchange(fn){
 if(replacing||shopPending||componentActionPending)throw Error('Parts are being changed.');
 replacing=true;
 try{return await fn(await exchangeSession())}
 finally{replacing=false}
}
window.MMCAccount={
 takeFirstInspection(){const initial=firstInspection;firstInspection=null;return initial},
 savedRaces(error){return savedRaces(window.MMC_ACCOUNT_UID,error)},
 async replacementQuote(paid=false){
  const [{replacementPlan,LABOUR},context,inspection]=await Promise.all([import('./replacements-v1.13.10.mjs'),window.MMCAccount.inspectWear(),loadServiceComponents()]);
  const rows=replacementPlan(context,window.MMCAccount.getOwnedSpareParts(),inspection,paid);
  return {rows,paid,labour:LABOUR,profile:{...accountProfile},total:rows.reduce((n,x)=>n+(x.total||0),0),context};
 },
 async replaceParts(quote,one=null){
  await window.MMCAccount.beforeCarChange?.();
  return exclusiveExchange(async o=>{
   const {fitBetter,newPart}=await import('./replacements-v1.13.10.mjs');
   const fresh=await window.MMCAccount.replacementQuote(quote.paid);
   // An unchecked part must never reappear when we refresh the quote.
   const requested=new Set(quote.rows.map(r=>r.key));
   const chosen=q=>q.rows.filter(r=>(q.paid?requested.has(r.key):r.item)&&(!one||r.key===one));
   const fingerprint=q=>JSON.stringify(chosen(q).map(r=>[r.plate,r.engine,r.transmission,r.key,r.health,r.fittedId,r.total,r.item?.id,r.next]));
   const selected=chosen(fresh);
   const total=selected.reduce((sum,row)=>sum+(row.total??0),0);
   if(!selected.length||fingerprint(fresh)!==fingerprint(quote)||total!==quote.total)throw Error('Parts changed. Check again.');
   if(total>fresh.profile.cash)throw Error('Not enough cash.');
   let completed=0,spent=0;
   const ctx=fresh.context;
   try{
    for(const row of selected){
     if(auth.currentUser?.uid!==o.uid||starterVehicle?.plate!==o.plate)throw Error('Car changed.');
     if(fresh.paid){accountProfile=await newPart(o,row);spent+=row.total}
     else{
      if(row.item.source==='takeoff')row.item.epoch=ctx.epoch;
      if(row.item.source==='engineSpare')row.item.revision=ctx.project.spareRevision;
      await fitBetter(o,ctx,row);
      if(['engineSpare','takeoff'].includes(row.item.source)||row.item.kind==='headgasket')ctx.epoch++;
      if(row.item.source==='engineSpare')ctx.project.spareRevision++;
     }
     completed++;
    }
   }catch(e){throw Error(completed+' confirmed'+(spent?' · $'+spent:'')+'. '+e.message+' Reopen to check saved parts.')}
   finally{await Promise.all([window.MMCAccount.inspectWear(),loadServiceComponents()]);}
   return {completed,profile:{...accountProfile},spent};
  });
 },
 async yardStock(){
  const [o,api,ctx]=await Promise.all([exchangeSession(),import('./yard-store-v1.13.7.mjs'),window.MMCAccount.inspectWear(),loadServiceComponents()]);
  const listing=await api.inventory(o,ctx,window.MMCAccount.getOwnedSpareParts());
  return {...listing,profile:{...accountProfile},owner:o.uid,plate:o.plate};
 },
 async yardMinimum(owner,n){
  const api=await import('./yard-store-v1.13.7.mjs');
  if(owner!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  await api.setMinimum({uid:owner,sdk,db,auth},n);
 },
 async yardTrade(listing,action,ids,minimum){
  return exclusiveExchange(async o=>{
   if(o.uid!==listing.owner||o.plate!==listing.plate)throw Error('Account changed. Reopen the yard.');
   const api=await import('./yard-store-v1.13.7.mjs');
   let result;
   if(action==='scrap')result=await api.sellScrap(o,listing.scrap);
   else if(action==='worn'){
    const chosen=listing.worn.filter(r=>ids.includes(r.id));
    if(ids.length!==chosen.length)throw Error('Check your selection.');
    result=await api.sellWorn(o,chosen,minimum);
   }else if(action==='cuts')result=await api.importCut(o,ids[0]);
   else throw Error('Choose a yard service.');
   if(auth.currentUser?.uid!==o.uid)throw Error('Account changed.');
   accountProfile=result;
   return {...result};
  });
 },
 async scrapSummary(){
  const {uid}=await wearStore();
  const all=await sdk.getDocsFromServer(sdk.collection(db,'scrapStock',uid,'items'));
  if(auth.currentUser?.uid!==uid)throw Error('Account changed');
  return {count:all.docs.length,kg:all.docs.reduce((sum,d)=>sum+d.data().grams,0)/1000};
 },
 async disposePart(part){
  return exclusiveExchange(async o=>{
   const {dispose}=await import('./replacements-v1.13.10.mjs');
   const result=await dispose(o,part);
   await Promise.all([window.MMCAccount.inspectWear(),loadServiceComponents()]);
   return result;
  });
 },
 async installTotePart(item){
  await window.MMCAccount.beforeCarChange?.();
  const {store,uid,plate,api}=await wearStore();
  let pairedBrake;
  if(item.source==='serviceStock'&&['plug','filter'].includes(item.kind))return performComponentService(item.kind,'fit',item.stockId);
  await store.load();
  if(item.source==='original')await window.MMCAccount.fitPerformanceItem(item.upgradeId,true);
  else if(item.source==='upgradeStock')pairedBrake=(await window.MMCAccount.fitPerformanceItem(item.id,false,true)).pairedBrake;
  else{
   const snapshot=await window.MMCAccount.inspectWear();
   await api.installEnginePart({sdk,auth,db,uid,plate,modelId:starterVehicle.modelId,item,snapshot});
   if(item.kind==='headgasket')await loadServiceComponents();
  }
  await window.MMCAccount.inspectWear();
  return {pairedBrake};
 },
 async loadWear(project){
  const {store}=await wearStore();return store.load(project);
 },
 async inspectWear({fittedOnly=false}={}){
  const {store,plate,uid,api}=await wearStore();
  const [project,work,safety]=await Promise.all([window.MMCAccount.engineProject(),window.MMCAccount.loadRaceBuild(plate),trackStore.loadSafety(uid,plate)]);
  const record=await store.load(project,safety.tyreCondition,work);
  const {fitted,profile,ratings}=await loadPerformance({fittedOnly});
  if(auth.currentUser?.uid!==uid||project.plate!==plate)throw Error('Vehicle changed');
  if(!fittedOnly)refreshTakeoffs(record);
  window.dispatchEvent(new Event('mmc-upgrade-stock'));
  for(const part of Object.values(record.removed??{}))if(part.billet)delete work[part.billet];
  const info=api.currentParts(record,project,fitted,work,profile.transmission);
  diagnosis={...info,modelId:profile.id,plate,project,fitted,work,transmission:profile.transmission,cage:safety.cage,parachutes:safety.parachutes,
   safety,ratings};
  return diagnosis;
 },
 getVehicleDiagnostics(plate){return diagnosis?.plate===plate?diagnosis.rows:null},
 saveWear(context,report){
  if(!wearSession||context.plate!==wearSession.plate)throw Error('Car changed');
  return wearSession.store.save(context,report);
 },
 async dyno(plate,id=null){
  if(id)await window.MMCAccount.beforeCarChange?.();
  const uid=auth.currentUser?.uid;
  const check=()=>{
   if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID||auth.currentUser?.uid!==uid||starterVehicle?.plate!==plate)throw Error('Vehicle or account changed.');
  };
  check();
  const {dynoStore,dynoMeasurement}=await import('./dyno-store-v1.13.10.mjs');
  const store=dynoStore({sdk,db,auth,uid,plate});
  if(!id){const runs=await store.read();check();return runs;}
  const [info,service]=await Promise.all([window.MMCAccount.inspectWear(),window.MMCAccount.loadOfflineRaceService()]);
  check();
  if(info.plate!==plate)throw Error('Vehicle changed.');
  const result=await store.save(id,dynoMeasurement(info,service));
  check();accountProfile=result.profile;
  return result;
 },
 async saveDynoTune(plate,settings){
  const uid=auth.currentUser?.uid;
  const {dynoStore}=await import('./dyno-store-v1.13.10.mjs');
  if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID||starterVehicle?.plate!==plate)throw Error('Vehicle or account changed.');
  return dynoStore({sdk,db,auth,uid,plate}).tune(settings);
 },
 async raceworks(quote=null){
  if(quote)await window.MMCAccount.beforeCarChange?.();
  const {uid,vehicle,store}=await raceworksSession();
  if(quote)await window.MMCAccount.inspectWear();
  let result;
  if(quote?.renewBlock){
   // A worn permanent billet job can only be renewed at its original counter.
   result=await exclusiveExchange(async o=>{
    const {newPart}=await import('./replacements-v1.13.10.mjs');
    const current=await store.order(uid,vehicle);
    const job=current.items.find(p=>p.id===quote.id&&p.slot===current.motor+'-block'&&p.installed);
    if(!job||quote.plate!==vehicle.plate||quote.slot!==job.slot)throw Error('Block changed.');
    const profile=await newPart(o,{slot:'block',key:current.motor+'/block',engine:current.motor,plate:vehicle.plate,
     health:quote.wornHealth,transmission:current.profile.transmission,fittedId:'',premium:job.slot,total:quote.price},false,true);
    return {...current,profile};
   });
  }else result=await store.order(uid,vehicle,quote);
  const wear=await window.MMCAccount.loadWear();
  const detached=new Set(Object.values(wear.removed??{}).map(p=>p.billet).filter(Boolean));
  for(const item of result.items)if(item.installed&&detached.has(item.slot)){
   item.inTote=true;item.description='Owned · Install this part from the Engine tote.';
  }
  const block=result.items.find(p=>p.slot===result.motor+'-block');
  if(block?.installed&&!block.inTote){
   const health=wear.health?.[result.motor+'/block']??100000000;
   if(health<100000000){
    const {raceworksMenu}=await import('../graphics-overhaul/physics/raceworks-v1.13.10.mjs');
    const fresh=raceworksMenu({},result.motor,vehicle.modelId,result.profile.transmission).find(p=>p.slot===block.slot);
    Object.assign(block,{installed:false,renewBlock:true,wornHealth:health,price:fresh.price,
     description:'Replace the fitted billet block. The old block goes to the Engine tote.'});
   }
  }
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==result.plate)throw Error('Vehicle changed');
  accountProfile=result.profile;

  if(result.returned){
   upgradeInventory=upgradeInventory.map(p=>result.returnedIds.includes(p.id)?{...p,fittedSlot:'',fittedPlate:''}:p);
  }
  if(quote){refreshTakeoffs(wear);window.dispatchEvent(new Event('mmc-upgrade-stock'))}
  return result;
 },
 async loadRaceBuild(plate){
  const {uid,vehicle,store}=await raceworksSession();
  if(vehicle.plate!==plate)throw Error('Check your registration');
  return store.read(uid,plate);
 },
 getFittedMotor(){return fittedMotor;},
 async engineProject(method='load',id,previous){
  if(method==='fit'||method==='buy')await window.MMCAccount.beforeCarChange?.();
  const uid=auth.currentUser?.uid;
  const [vehicle,{createEngineStore,toteSpares}]=await Promise.all([ensureVehicle(),import('./engine-store-v1.13.11.mjs')]);
  const result=await createEngineStore({sdk,db,auth,modelId:vehicle.modelId})(uid,vehicle.plate,method,id,previous);
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
  if(result&&(result.spareRevision??0)>=spareRevision){
   fittedMotor=result.installed;engineSpares=toteSpares(result);spareRevision=result.spareRevision??0;
   if(method==='buy'||method==='sell')accountProfile={...accountProfile,cash:result.cash};
   window.dispatchEvent(new Event('mmc-upgrade-stock'));
  }
  return result;
 },
 async loadMechanic(){return mechanicAction('load');},
 async startMechanic(id,kind){return mechanicAction('start',id,kind);},
 async finishMechanic(id,claim){return mechanicAction('finish',id,claim);},
  // A version-2 driver/rules acknowledgement is the in-game licence record.
  // Existing v1 acceptances do not qualify. No new Firestore paths or rules.
  async loadLicence(){
   const uid=auth.currentUser?.uid;
   if(!loaded||!accountProfile||!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account unavailable');
   const [driver,licensed]=await Promise.all([trackStore.loadDriver(uid),trackStore.loadRulesAcceptance(uid,LICENCE_RULES_VERSION)]);
   if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
   return {driver,licensed:!!driver&&licensed===true};
  },
  async issueLicence(name){
   const uid=auth.currentUser?.uid;
   if(!loaded||!accountProfile||!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account unavailable');
   const driver=await trackStore.loadDriver(uid)||await trackStore.createDriver(uid,name);
   const licensed=await trackStore.acceptRules(uid,LICENCE_RULES_VERSION);
   if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID||licensed!==true)throw Error('Licence unavailable');
   return {driver,licensed:true};
  },

 async loadOfflineRep(){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const raw=(await sdk.getDocFromServer(sdk.doc(db,'profiles',uid))).data();
  if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  accountProfile=cleanProfile(raw);return raw.repRivals??{};
 },
 async settleOfflineRep(id,report){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const {settleStrip}=await import('./rep-store-v1.13.4.mjs');
  const result=await settleStrip({sdk,db,auth,uid,id,report});
  if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  accountProfile=result.profile;return result;
 },
 async enterMaccas(id,opponentId,price){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const result=await (await getMaccasStore()).enter(uid,id,opponentId,price);
  if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');accountProfile=result.profile;return result;
 },
 async settleMaccas(id,won,report){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const result=await (await getMaccasStore()).result(uid,id,won,report);
  if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');accountProfile=result.profile;return result;
 },
 async enterCashDays(id,tier,amount){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const result=await (await getCashDaysStore()).enter(uid,id,tier,amount);
  if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  accountProfile=result.profile;return result;
 },
 async settleCashDays(id,round,won,report){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const result=await (await getCashDaysStore()).result(uid,id,round,won,report);
  if(auth.currentUser?.uid!==uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  accountProfile=result.profile;return result;
 },
 async loadPerformanceShop(shop){
  if(shop==='raceworks'||shop==='ripco'){
   const profile=window.MMCAccount.getProfile();
   const items=range.filter(p=>p.shopId===shop&&fits(p,profile.id,profile.transmission));
   if(shop==='raceworks')items.push(plugOffer(profile.id,await window.MMCAccount.engineProject(),shop));
   return {profile,items};
  }
  const r=await loadPerformance({includeCatalog:shop!=='pits',pits:shop==='pits',supplier:shop});
  const items=shop==='pits'?r.replacements:r.offers.filter(p=>p.shopId===shop);
  if(shop!=='pits')items.push(plugOffer(r.profile.id,await window.MMCAccount.engineProject(),shop));
  return {profile:r.profile,items};
 },
 async purchasePerformanceItem(item,shop){
  await window.MMCAccount.beforeCarChange?.();
  const uid=auth.currentUser?.uid,v=await ensureVehicle();
  if(shopPending)throw Error('Purchase in progress');
  const pitSwap=async()=>{
   const {newPart}=await import('./replacements-v1.13.10.mjs');
   const ctx=await window.MMCAccount.inspectWear();
   const r=ctx.rows.find(r=>ctx.bindings[r.slot]?.id===item.id&&r.health===0);
   if(!r)throw Error('Part is not failed.');
   const profile=await newPart(await exchangeSession(),{...r,physicalSlot:item.slot,plate:v.plate,engine:ctx.engine,transmission:ctx.transmission,fittedId:item.id,catalogId:item.catalogId,total:item.price},true);
   await window.MMCAccount.inspectWear();return {profile};
  };
  shopPending=(shop==='pits'?pitSwap():performanceStore.purchase(uid,{id:item.id,expectedPrice:item.price,shop})).finally(()=>{shopPending=null;});
  const result=await shopPending;
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==v.plate)throw Error('Player account changed');
  accountProfile=result.profile;await loadPerformance();
  if(shop==='pits')await loadServiceComponents();
  return result;
 },
 async loadFittedUpgrades(){return (await loadPerformance()).fitted;},
 async fitPerformanceItem(id,remove=false,details=false){
  await window.MMCAccount.beforeCarChange?.();
  const uid=auth.currentUser?.uid,v=await ensureVehicle();
  await window.MMCAccount.loadWear();
  const result=await performanceStore.fit(uid,v.plate,id,remove);
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==v.plate)throw Error('Player account changed');
  upgradeInventory=result.inventory;window.dispatchEvent(new Event('mmc-upgrade-stock'));
  const session=await wearStore();refreshTakeoffs(await session.store.load());
  return details?result:result.fitted;
 },
  async loadOfflineRaceService(){return loadRaceServiceSnapshot({account:window.MMCAccount,sdk,db,auth});},
  getProfile(){
    if(!loaded||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID||accountProfile===undefined)throw Error('Profile has not been verified');
    return accountProfile?{...accountProfile}:null;
  },
  ensureStarterVehicle:ensureVehicle,
  async loadTrackInspection({street=false}={}){
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    const [driver,rulesAccepted,info,{fittedSafety}]=await Promise.all([trackStore.loadDriver(uid),street?null:trackStore.loadRulesAcceptance(uid).catch(()=>null),window.MMCAccount.inspectWear({fittedOnly:true}),import('../graphics-overhaul/physics/raceworks-v1.13.10.mjs')]);
    const work=info.work,safety={...info.safety,tyreCondition:Math.floor(info.conditions.tyres*100+1e-10)};
    if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
    return {vehicle,safety:fittedSafety(safety,work),driver,rulesAccepted,...(street?{inspection:info}:{})};
  },
  trackRulesVersion:TRACK_RULES_VERSION,trackRules:TRACK_RULES,
  cleanDriverName,declaredPerformance,inspectTrackVehicle,inspectTrackVehicleAutomatic,evaluateTrackRun,
  loadOilService,
  performOilService,
  isOilServiceReady(){return !!(oilLoaded&&loaded&&auth?.currentUser?.uid===window.MMC_ACCOUNT_UID&&starterVehicle);},
  async loadShop(venue='town'){
    if(venue!=='town')throw Error('Pits only replace failed fitted parts');
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    const project=await window.MMCAccount.engineProject();
    const result=await shopStore.load(uid,vehicle.modelId,venue,project);
    if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
    accountProfile=result.profile;
    return {...result,project};
  },
  async purchaseShopItem(id,venue='town',expectedPrice){
  await window.MMCAccount.beforeCarChange?.();
    // Ripco uses 'town'. Only the four aftermarket suppliers can sell
    // iridium sets. The transaction checks the exact SKU, engine and price.
    if(venue!=='town'&&(venue==='ripco'||!Object.hasOwn(brands,venue)))throw Error('Invalid shop for service parts');
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    if(shopPending)throw Error('Purchase already in progress');
    shopPending=shopStore.purchase(uid,vehicle.modelId,id,venue,expectedPrice).then(result=>{
      if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
      accountProfile=result.profile;
      for(const part of result.stock){
        if(part.source==='oilStock'){oilStock=oilStock.filter(p=>p.id!==part.id);oilStock.push(part);}
        else{componentStock=componentStock.filter(p=>p.id!==part.id);componentStock.push(part);}
      }
      return result;
    }).finally(()=>{shopPending=null;});
    return await shopPending;
  },
  async loadTiming(){
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    return componentStore.loadTiming(uid,vehicle.plate,vehicle.modelId);
  },
  async saveTiming(timing){
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    return componentStore.saveTiming(uid,vehicle.plate,vehicle.modelId,timing);
  },
  async loadPlugSettings(){
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    return componentStore.loadPlugSettings(uid,vehicle.plate,vehicle.modelId);
  },
  async savePlugSettings(gap,heatRange){
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    return componentStore.savePlugSettings(uid,vehicle.plate,vehicle.modelId,gap,heatRange);
  },
  loadServiceComponents,
  performComponentService,
  isComponentServiceReady(){return !!(componentsLoaded&&loaded&&auth?.currentUser?.uid===window.MMC_ACCOUNT_UID&&starterVehicle);},
  getVehicleInspection(plate){
    if(!loaded||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID||starterVehicle?.plate!==plate)return null;
    return {...(oilLoaded&&oilInspection?{oilPercent:oilInspection.oilPercent,oilCondition:oilInspection.oilCondition}:{}),...(componentsLoaded&&componentInspection?componentInspection:{})};
  },
  getOwnedSpareParts(){
    if(!loaded||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID)return [];
    return [...removedParts,...factoryParts,...engineSpares,...(oilLoaded?oilStock:[]),...(componentsLoaded?componentStock:[]),...upgradeInventory.filter(p=>p.fittedPlate==='')].map(p=>({...p}));
  },
  async createProfile(candidate){
    if(!loaded||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID||accountProfile===undefined)throw Error('Profile has not been verified');
    if(accountProfile)return {...accountProfile};
    if(!validTransmission(candidate?.transmission))throw Error('Select a transmission');
    const uid=auth.currentUser.uid;
    accountProfile=await profileStore.createOnce(uid,candidate);
    registerOwnedStarter();
    return {...accountProfile};
  },
  async assignStarterTransmission(modelId,transmission){
    if(!loaded||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID||!accountProfile||accountProfile.id!==modelId)throw Error('Owned starter unavailable');
    if(accountProfile.transmission)return {...accountProfile};
    const uid=auth.currentUser.uid;
    accountProfile=await profileStore.assignTransmissionOnce(uid,modelId,transmission);
    return {...accountProfile};
  },
  async relogForUpdate(url){
    if(!auth?.currentUser || !sdk)throw Error('Signed-in account unavailable');
    const target=new URL(url,location.href);
    if(target.origin!==location.origin||target.pathname!==new URL('index.html',location.href).pathname)throw Error('Invalid update address');
    relogTarget=target.href;
    try{await sdk.signOut(auth);navigateRelog();}
    catch(error){relogTarget=null;relogNavigating=false;throw error;}
  }
};
boot();
