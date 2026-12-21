async function readBodyDamage(plate,engine,fitted,transmission){
 const [{parkedDamage},systems,wear]=await Promise.all([import('./systems-store-v1.16.23.mjs'),
  sdk.getDocFromServer(sdk.doc(db,'vehicleSystems',plate)),sdk.getDocFromServer(sdk.doc(db,'vehicleWear',plate))]);
 return parkedDamage(systems.data(),wear.data(),engine,fitted,transmission);
}
import {supplier,shopCopy,guide} from '../graphics-overhaul/physics/progression-v1.16.20.mjs';
import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {readyNitrous} from './nitrous-fit-v1.16.20.mjs';
import {fuelSystem as fuelForSpray} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';
import {factoryMotors,complete} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {motorFits,requireComplete,swapStatus} from '../graphics-overhaul/physics/swap-fitment-v1.16.16.mjs';
import {shopPieces} from '../graphics-overhaul/physics/kit-shelves-v1.16.20.mjs';
import {brands,range,fits} from '../graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs';
import {createPerformanceStore,refillOffer} from './performance-store-v1.16.23.mjs';
import {loadRaceServiceSnapshot} from './race-service-v1.16.23.mjs';
import {TRACK_RULES_VERSION,TRACK_RULES,LICENCE_RULES_VERSION} from './track-rules-v1.13.0.mjs';
import { createProfileStore, cleanProfile, validTransmission } from './profile-v1.16.3.mjs';
import { createPlateStore } from './plates-v1.16.3.mjs';
import { createOilStore } from './oil-v1.16.23.mjs';
import { createShopStore,plugOffer } from './ripco-v1.16.23.mjs';
import { createServiceStore,inspectPlug } from './service-v1.16.23.mjs';
import { createTrackStore, cleanDriverName, declaredPerformance, inspectTrackVehicle, inspectTrackVehicleAutomatic, evaluateTrackRun } from './scrutineering-v1.13.0.mjs';
const $ = id => document.getElementById(id);
const gate = $('account-gate'), game = $('game'), login = $('google-login'), logout = $('sign-out');
const retry = $('retry-activity'), status = $('login-status'), accountStatus = $('account-status');
const VERSION = '1.19.0';
let auth,db,sdk,loaded=false,profileStore = null, accountProfile = undefined, plateStore = null, starterVehicle = null, platePending = null, oilStore=null, oilInspection=null, oilStock=[], oilLoaded=false, oilLoadPending=null, oilActionPending=null;
// Race-specific code must never prevent Google authentication from starting.
let cashDaysStorePending=null;
function getCashDaysStore(){
  if(!cashDaysStorePending){
    cashDaysStorePending=import('./cash-days-store-v1.16.25.mjs')
      .then(({createCashDaysStore})=>createCashDaysStore({sdk,db,auth}))
      .catch(error=>{cashDaysStorePending=null;throw error;});
  }
  return cashDaysStorePending;
}
let maccasStorePending=null;
function getMaccasStore(){
 if(!maccasStorePending){
  maccasStorePending=import('./maccas-store-v1.16.25.mjs')
   .then(({createMaccasStore})=>createMaccasStore({sdk,db,auth}))
   .catch(error=>{maccasStorePending=null;throw error;});
 }
 return maccasStorePending;
}
let mechanicStorePending=null;
function getMechanicStore(){
 if(!mechanicStorePending)mechanicStorePending=import('./mechanic-store-v1.16.3.mjs')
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
  if(kind==='coolant')Object.assign(componentInspection,{coolantPercent:d.condition,coolantQuality:d.quality,coolantRevision:d.revision});
  if(kind==='filter')componentInspection.filter={installed:d.installed,condition:d.condition};
  if(kind==='plug')componentInspection.sparkPlug=inspectPlug(d);
  if(result.used){componentStock=componentStock.filter(p=>p.id!==result.used.id);if(result.used.quantity>0)componentStock.push(result.used);}
  if(result.returned)componentStock.push(result.returned);
  return {...componentInspection};
 }).catch(error=>{componentsLoaded=false;componentInspection=null;throw error;}).finally(()=>{componentActionPending=null;});
 return {...await componentActionPending};
}
function registerOwnedStarter(){
 if(accountProfile)void ensureVehicle().then(()=>Promise.all([
  window.MMCAccount.inspectWear(),window.MMCAccount.loadOfflineRaceService()
 ])).catch(error=>{console.warn('Starter service data deferred:',error?.code||error?.message);return null});
}
function startGame(current,profile) {
  if (loaded) return;
  loaded = true; accountProfile=profile;engineSpares=[];spareRevision=-1;fittedMotor='stock';fittedProject=null;removedParts=[];factoryParts=[];diagnosis=null;
  window.MMC_ACCOUNT_UID = current.uid;
  status.textContent = ''; gate.hidden = true; game.hidden = false; retry.hidden = true; window.MMCMenu.setScene(profile?'garage':'choose');
  login.disabled=true;switchButton.hidden=false;logout.hidden=!googleSession;
  describeGarage();
  const script = document.createElement('script');
  script.src = JSON.parse($('game-entry').textContent);
  script.onerror = () => { showGate('Game failed to load. Refresh to try again.'); };
  document.body.append(script);
  registerOwnedStarter();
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
let fittedMotor='stock',fittedProject=null;
async function raceworksSession(){
 const uid=auth?.currentUser?.uid;
 if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Sign in to see your build');
 const [vehicle,{createRaceworks}]=await Promise.all([ensureVehicle(),import('./raceworks-store-v1.16.23.mjs')]);
 return {uid,vehicle,store:createRaceworks({sdk,db,auth})};
}
let wearSession=null,diagnosis=null,removedParts=[],factoryParts=[];
function refreshTakeoffs(record){
 const api=wearSession.api;
 removedParts=api.takeoffs(record);
 factoryParts=api.factorySpares(record,upgradeInventory.filter(p=>p.fittedPlate===wearSession.plate),fittedMotor,fittedProject);
}
async function wearStore(){
 const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
 if(!uid||uid!==window.MMC_ACCOUNT_UID)throw Error('Account changed');
 if(wearSession?.uid!==uid||wearSession.plate!==vehicle.plate){
  const api=await import('./wear-v1.16.23.mjs');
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
// A Google identity can be attached to a session, but never selects a wallet.
// Only a deliberate sign-in loads Google code. No login is required to play.
const params=new URL(location.href).searchParams;
const testButton=$('device-play'),switchButton=$('change-garage');
const prefKey='mmc-test-autoplay-v1';
let googleSession=null,opening=false,offlineState='Saves on this device';
function describeGarage(){
 accountStatus.textContent=(googleSession?'Google signed in · ':'Test garage · ')+offlineState;
}
function remember(autoplay){
 try{if(autoplay)localStorage.setItem(prefKey,'yes');else localStorage.removeItem(prefKey)}catch{}
}
function setupStores(){
 // The old importer and localStorage profile backup are deliberately
 // disconnected. Only the signed test database is authoritative here.
 profileStore=createProfileStore({sdk,db,auth,storage:{getItem:()=>null,setItem:()=>{}},confirmImport:()=>false,deadline});
 plateStore=createPlateStore({sdk,db,auth,deadline});
 oilStore=createOilStore({sdk,db,auth,deadline});
 componentStore=createServiceStore({sdk,db,auth,deadline});
 shopStore=createShopStore({sdk,db,auth,deadline});
 performanceStore=createPerformanceStore({sdk,db,auth,deadline});
 trackStore=createTrackStore({sdk,db,auth,deadline});
}
async function cacheRequest(type,timeout=15000){
 const worker=navigator.serviceWorker;
 if(!worker)throw Error('No service worker');
 const active=(await deadline(worker.ready,12000)).active;
 if(!active)throw Error('No active worker');
 const channel=new MessageChannel();
 try{
  return await deadline(new Promise((resolve,reject)=>{
   channel.port1.onmessage=event=>resolve(event.data);
   channel.port1.onmessageerror=reject;
   active.postMessage({type,version:VERSION},[channel.port2]);
  }),timeout);
 }finally{channel.port1.close()}
}
let caching=false,again=false;
async function prepareTestFiles(){
 if(caching){again=true;return}
 caching=true;
 try{
  const status=await cacheRequest('MMC_TEST_STATUS');
  if(!status?.ok)throw Error('Update pending');
  if(!status.ready||!status.enabled){
   offlineState='Saving offline files…';describeGarage();
   const result=await cacheRequest('MMC_CACHE_TEST',300000);
   if(!result?.ok||!result.ready)throw Error('Download incomplete');
  }
  offlineState='Ready offline';describeGarage();
 }catch{
  offlineState='Saves here · Offline files incomplete';describeGarage();
 }finally{
  caching=false;
  if(again){again=false;void prepareTestFiles()}
 }
}
async function openDevice(){
 if(opening||loaded)return;
 opening=true;
 testButton.disabled=login.disabled=true;
 showGate('Opening your device save…');
 try{
  const {openTestStore}=await import('./device-store-v1.14.0.mjs');
  const store=await openTestStore();
  sdk=store.sdk;db=store.db;auth={currentUser:{uid:store.uid}};
  setupStores();
  const profile=await profileStore.load(store.uid);
  remember(true);
  $('mmc-shell').dataset.deviceTest='true';
  startGame(auth.currentUser,profile);
  navigator.serviceWorker?.addEventListener('controllerchange',prepareTestFiles);
  window.addEventListener('online',prepareTestFiles);
  void prepareTestFiles();
 }catch(error){
  console.warn('Device save unavailable',error.message);
  showGate('Could not open the device save. Check browser storage and free space. No save was reset.');
  retry.hidden=false;retry.textContent='Retry device save';
  retry.onclick=()=>location.reload();
  testButton.disabled=login.disabled=false;
 }finally{opening=false}
}
let googleModules=null;
async function googleLogin(){
 if(opening||loaded||login.disabled)return;
 if(!navigator.onLine){showGate('Google needs a connection. You can still play on this device.');return}
 login.disabled=true;
 showGate('Connecting to Google…');
 try{
  if(!googleModules){
   const base='https://www.gstatic.com/firebasejs/11.10.0/';
   const [app,identity,{firebaseConfig}]=await deadline(Promise.all([
    import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import('./firebase-config.js')
   ]));
   if(loaded||opening)return;
   const session=identity.initializeAuth(app.initializeApp(firebaseConfig,'mmc-test-identity'),{
    persistence:identity.inMemoryPersistence,popupRedirectResolver:identity.browserPopupRedirectResolver
   });
   const provider=new identity.GoogleAuthProvider();
   provider.setCustomParameters({prompt:'select_account'});
   googleModules={session,identity,provider};
  }
  const {session,identity,provider}=googleModules;
  const result=await identity.signInWithPopup(session,provider);
  if(loaded||opening){await identity.signOut(session);return}
  if(!result.user?.emailVerified||!result.user.providerData?.some(p=>p.providerId==='google.com')){
   await identity.signOut(session);throw Error('Unverified account');
  }
  googleSession=session;
  await openDevice();
 }catch(e){
  if(!loaded&&!opening)showGate(messageFor(e)+' You can play on this device.');
 }finally{if(!loaded&&!opening)login.disabled=false}
}
function boot(){
 testButton.disabled=login.disabled=false;
 testButton.onclick=openDevice;
 login.onclick=googleLogin;
 logout.onclick=async()=>{
  if(!googleSession)return;
  try{
   await googleModules.identity.signOut(googleSession);
   googleSession=null;logout.hidden=true;describeGarage();
  }catch{accountStatus.textContent='Sign-out failed. Close this tab to end the session.'}
 };
 switchButton.onclick=()=>{
  if(window.MMCAccount.canSwitchGarage?.()===false){
   accountStatus.textContent='Finish the current action and leave the track before switching.';
   return;
  }
  remember(false);
  const url=new URL('index.html',location.href);
  url.searchParams.set('choose','1');
  location.replace(url);
 };
 let resume=false;
 try{resume=localStorage.getItem(prefKey)==='yes'}catch{}
 if(!params.has('choose')&&(params.has('device')?params.get('device')==='1':resume))return openDevice();
 showGate('');
}

let previewFleet;
window.MMCAccount={
 async clubToken(){if(! googleSession?.currentUser?.getIdToken)throw Error('Use Google sign-in for online leagues. Device saves stay separate.');return googleSession.currentUser.getIdToken()},
 deviceOnly:true,
 async fleet(request){
  const vehicle=await ensureVehicle(),uid=auth.currentUser.uid;
  const {garageTransaction}=await import('./fleet-v1.16.23.mjs');
  const result=await garageTransaction({sdk,db,auth,vehicle,uid},request);
  if(uid!==auth.currentUser?.uid||vehicle.plate!==starterVehicle?.plate)throw Error('Driver changed');
  previewFleet={uid,cars:result.cars.map(({plate,modelId})=>({plate,modelId}))};
  accountProfile=result.profile;
  if(request?.action==='repairGroup'&&request.plate===vehicle.plate){
   oilInspection=componentInspection=diagnosis=null;
   oilLoaded=componentsLoaded=false;
  }
  if(result.sold){
   upgradeInventory=upgradeInventory.filter(p=>p.fittedPlate!==result.sold.plate);
   fittedProject=null;spareRevision=-1;engineSpares=[];
  }
  if(vehicle.plate!==result.active.plate){
   starterVehicle=result.active;
   oilInspection=componentInspection=wearSession=diagnosis=fittedProject=null;
   oilLoaded=componentsLoaded=false;
   oilStock=[];componentStock=[];upgradeInventory=[];removedParts=[];factoryParts=[];
   spareRevision=-1;engineSpares=[];fittedMotor='stock';
   registerOwnedStarter();
  }
  window.dispatchEvent(new CustomEvent('mmc-fleet',{detail:result}));
  return result;
 },
 async replacementQuote(paid=false){
  const [{replacementPlan,LABOUR},context,inspection]=await Promise.all([import('./replacements-v1.16.23.mjs'),window.MMCAccount.inspectWear(),loadServiceComponents()]);
  const rows=replacementPlan(context,window.MMCAccount.getOwnedSpareParts(),inspection,paid);
  return {rows,paid,labour:paid==='garage'?0:LABOUR,profile:{...accountProfile},total:rows.reduce((n,x)=>n+(x.total||0),0),context};
 },
 async replaceParts(quote,one=null){
  return exclusiveExchange(async o=>{
   const {fitBetter,newPart}=await import('./replacements-v1.16.23.mjs');
   const fresh=await window.MMCAccount.replacementQuote(quote.paid);
   // An unchecked part must never reappear when we refresh the quote.
   const requested=new Set(quote.rows.map(r=>r.key));
   const chosen=q=>q.rows.filter(r=>(q.paid?requested.has(r.key):r.item)&&(!one||r.key===one));
   const fingerprint=q=>JSON.stringify(chosen(q).map(r=>[r.plate,r.engine,r.transmission,r.key,r.health,r.fittedId,r.catalogId,r.premium,r.plugId,r.missing,r.total,r.item?.id,r.next]));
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
  const [o,api,ctx]=await Promise.all([exchangeSession(),import('./yard-store-v1.16.11.mjs'),window.MMCAccount.inspectWear(),loadServiceComponents()]);
  const listing=await api.inventory(o,ctx,window.MMCAccount.getOwnedSpareParts());
  return {...listing,profile:{...accountProfile},owner:o.uid,plate:o.plate};
 },
 async yardMinimum(owner,n){
  const api=await import('./yard-store-v1.16.11.mjs');
  if(owner!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  await api.setMinimum({uid:owner,sdk,db,auth},n);
 },
 async yardTrade(listing,action,ids,minimum){
  return exclusiveExchange(async o=>{
   if(o.uid!==listing.owner||o.plate!==listing.plate)throw Error('Account changed. Reopen the yard.');
   const api=await import('./yard-store-v1.16.11.mjs');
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
   const {dispose}=await import('./replacements-v1.16.23.mjs');
   const result=await dispose(o,part);
   await Promise.all([window.MMCAccount.inspectWear(),loadServiceComponents()]);
   return result;
  });
 },
 async installTotePart(item){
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
  const current=await window.MMCAccount.inspectWear();
  return {pairedBrake,swapStatus:swapStatus(current.project,current.fitted)};
 },
 async loadWear(project){
  const {store}=await wearStore();return store.load(project);
 },
 async inspectWear({fittedOnly=false}={}){
  const {store,plate,uid,api}=await wearStore();
  const [project,{work,controllers},safety]=await Promise.all([window.MMCAccount.engineProject(),window.MMCAccount.loadRaceBuild(plate,true),trackStore.loadSafety(uid,plate)]);
  const record=await store.load(project,safety.tyreCondition,work);
  const {fitted,profile,ratings}=await loadPerformance({fittedOnly});
  if(auth.currentUser?.uid!==uid||project.plate!==plate)throw Error('Vehicle changed');
  if(!fittedOnly)refreshTakeoffs(record);
  window.dispatchEvent(new Event('mmc-upgrade-stock'));
  for(const part of Object.values(record.removed??{}))if(part.billet)delete work[part.billet];
  if(project.swapBlock)for(const suffix of ['','-block','-head'])delete work[project.installed+suffix];
  const info=api.currentParts(record,project,fitted,work,profile.transmission,profile.id);
  const fuel=fuelForSpray(profile.id,project.installed,work);
  for(const part of fitted)if(part.slot==='nitrous')part.sprayReady=readyNitrous(part,plate,part.mountedInstance,work,fuel);
  diagnosis={...info,controllers,engineBlown:api.hasBlownEngine(info.rows),modelId:profile.id,plate,project,fitted,work,transmission:profile.transmission,cage:safety.cage,parachutes:safety.parachutes,
   safety,ratings};
  return diagnosis;
 },
 getVehicleDiagnostics(plate){return diagnosis?.plate===plate?diagnosis.rows:null},
 saveWear(context,report,seconds){
  if(!wearSession||context.plate!==wearSession.plate)throw Error('Car changed');
  return wearSession.store.save(context,report,seconds).then(async()=>{
   if(starterVehicle?.plate===context.plate&&Object.entries(report).some(([k,value])=>value===0&&context.conditions[k]>0)){
    // A race can end on a failure while another service view is cached.
    await loadOilService();
   }
  });
 },
 async dyno(plate,id=null,drive=null){
  const uid=auth.currentUser?.uid;
  const check=()=>{
   if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID||auth.currentUser?.uid!==uid||starterVehicle?.plate!==plate)throw Error('Vehicle or account changed.');
  };
  check();
  const {dynoStore,dynoMeasurement}=await import('./dyno-store-v1.16.23.mjs');
  const store=dynoStore({sdk,db,auth,uid,plate});
  if(!id){const runs=await store.read();check();return runs;}
  const [info,service]=await Promise.all([window.MMCAccount.inspectWear(),window.MMCAccount.loadOfflineRaceService()]);
  check();
  if(info.plate!==plate)throw Error('Vehicle changed.');
  if(info.project.emptyBay)throw Error('Fit an engine before using the dyno.');
  const pull=dynoMeasurement(info,service);
  if(drive){
   const kit=info.fitted.find(p=>p.slot==='induction'&&p.condition>0);
   // Only the interactive sweep needs sound metadata, not saved sheets.
   if(!await drive({...pull,induction:kit?.adderKind,compressor:kit?.physics}))return null;
  }
  check();
  const result=await store.save(id,pull);
  check();accountProfile=result.profile;
  return result;
 },
 async dynoOptions(plate){
  const uid=auth.currentUser?.uid;
  const {dynoStore}=await import('./dyno-store-v1.16.23.mjs');
  if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID||starterVehicle?.plate!==plate)throw Error('Vehicle or account changed.');
  return dynoStore({sdk,db,auth,uid,plate}).options();
 },
 async saveDynoTune(plate,settings){
  const uid=auth.currentUser?.uid;
  const {dynoStore}=await import('./dyno-store-v1.16.23.mjs');
  if(!loaded||!uid||uid!==window.MMC_ACCOUNT_UID||starterVehicle?.plate!==plate)throw Error('Vehicle or account changed.');
  return dynoStore({sdk,db,auth,uid,plate}).tune(settings);
 },
 async checkShop(shop='raceworks'){
  const uid=auth.currentUser?.uid;
  await requireAccess({sdk,db,uid,shop});
  if(auth.currentUser?.uid!==uid)throw Error('Player account changed');
 },
 async raceworks(quote=null,shop='raceworks'){
  if(!['vanta','overpass','rookline','raceworks'].includes(shop)||quote?.renewBlock&&shop!=='raceworks')throw Error('Invalid supplier.');
  const {uid,vehicle,store}=await raceworksSession();
  // Chassis work, wiring and other non-replacement orders don't depend on
  // a full mechanical/safety inspection. Seed wear only for displaced parts.
  const replaces=quote&&(quote.slot==='swap'||quote.slot?.endsWith('-block')||quote.slot?.endsWith('-head'));
  if(replaces)await window.MMCAccount.inspectWear();
  let result;
  if(quote?.renewBlock){
   // A worn permanent billet job can only be renewed at its original counter.
   result=await exclusiveExchange(async o=>{
    const {newPart}=await import('./replacements-v1.16.23.mjs');
    const current=await store.order(uid,vehicle);
    const job=current.items.find(p=>p.id===quote.id&&p.slot===current.motor+'-block'&&p.installed);
    if(!job||quote.plate!==vehicle.plate||quote.slot!==job.slot)throw Error('Block changed.');
    const profile=await newPart(o,{slot:'block',key:current.motor+'/block',engine:current.motor,plate:vehicle.plate,
     health:quote.wornHealth,transmission:current.profile.transmission,fittedId:'',premium:job.slot,total:quote.price},false,true);
    return {...current,profile};
   });
  }else result=await store.order(uid,vehicle,quote,shop);
  const wear=await window.MMCAccount.loadWear();
  const detached=new Set(Object.values(wear.removed??{}).map(p=>p.billet).filter(Boolean));
  for(const item of result.items)if(item.installed&&detached.has(item.slot)){
   item.inTote=true;item.description='Owned · Install this part from the Engine tote.';
  }
  const block=result.items.find(p=>p.slot===result.motor+'-block');
  if(block?.installed&&!block.inTote){
   const health=wear.health?.[result.motor+'/block']??100000000;
   if(health<100000000){
    const {raceworksMenu}=await import('../graphics-overhaul/physics/raceworks-v1.16.7.mjs');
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
  if(replaces)refreshTakeoffs(wear);
  if(quote)window.dispatchEvent(new Event('mmc-upgrade-stock'));
  return result;
 },
 async garagePreviews(){
  // Read each owned car by plate without selecting it or swapping the engine stand.
  const {uid,vehicle,store}=await raceworksSession();
  const list=previewFleet;
  const motor=(await sdk.getDocFromServer(sdk.doc(db,"engineProjects",uid))).data();
  const owned=list?.uid===uid?list.cars:[vehicle];
  const views=await Promise.all(owned.map(async ({plate,modelId})=>{
   const [work,{fitted}]=await Promise.all([store.read(uid,plate),performanceStore.load(uid,plate,{fittedOnly:true})]);
   const engineId=motor?.plate===plate?motor.installed:motor?.parked?.[plate]?.installed??'stock';
   return {plate,modelId,work,fitted,engineId,damage:await readBodyDamage(plate,engineId,fitted)};
  }));
  if(auth.currentUser?.uid!==uid||previewFleet!==list)throw Error('Garage changed');
  return views;
 },
 async garageChutes(){
  const {uid,vehicle,store}=await raceworksSession();
  const [motor,work,safety,{fitted}]=await Promise.all([sdk.getDocFromServer(sdk.doc(db,"engineProjects",uid)),store.read(uid,vehicle.plate),trackStore.loadSafety(uid,vehicle.plate),performanceStore.load(uid,vehicle.plate,{fittedOnly:true})]);
  const engineId=motor.data()?.plate===vehicle.plate?motor.data().installed:'stock';
  const damage=await readBodyDamage(vehicle.plate,engineId,fitted,vehicle.transmission);
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Vehicle changed');
  return {plate:vehicle.plate,id:vehicle.modelId,work,fitted,engineId,damage,count:Math.max(work.chutes??0,safety.parachutes??0)};
 },
 async systems(shop='',order=null){
  const {workshop}=await import('./systems-store-v1.16.23.mjs');
  const ctx=await window.MMCAccount.inspectWear({fittedOnly:true});
  const data=await workshop({sdk,db,auth,ctx,shop,order});
  accountProfile=data.profile;
  return data;
 },
 async loadRaceBuild(plate,withSettings=false){
  const {uid,vehicle,store}=await raceworksSession();
  if(vehicle.plate!==plate)throw Error('Check your registration');
  return store.read(uid,plate,withSettings);
 },
 getFittedMotor(){return fittedMotor;},
 async engineProject(method='load',id,previous){
  if(method==='crate')await window.MMCAccount.checkShop();
  const uid=auth.currentUser?.uid;
  const [vehicle,{createEngineStore,toteSpares}]=await Promise.all([ensureVehicle(),import('./engine-store-v1.16.23.mjs')]);
  const result=await createEngineStore({sdk,db,auth,modelId:vehicle.modelId})(uid,vehicle.plate,method,id,previous);
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
  if(result&&(result.spareRevision??0)>=spareRevision){
   fittedMotor=result.installed;fittedProject=result;engineSpares=toteSpares(result);spareRevision=result.spareRevision??0;
   if(['buy','sell','crate','stand','restore','sellEngine'].includes(method))accountProfile={...accountProfile,cash:result.cash};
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
  accountProfile=cleanProfile(raw);return {...raw.repRivals,...(raw.scRivals?{scRivals:raw.scRivals}:{})};
 },
 async settleOfflineRep(id,report){
  const uid=auth.currentUser?.uid;if(!loaded||uid!==window.MMC_ACCOUNT_UID)throw Error('Player account changed');
  const {settleStrip}=await import('./rep-store-v1.16.25.mjs');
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
  await window.MMCAccount.checkShop(shop);
  if(shop==='pits'){
   const {profile,replacements}=await loadPerformance({pits:true});
   return {profile,items:replacements};
  }
  if(!Object.hasOwn(brands,shop))throw Error('Invalid parts supplier');
  const profile=window.MMCAccount.getProfile();
  const project=await window.MMCAccount.engineProject();
  const items=range.filter(p=>!p.adderKind&&supplier(p)===shop&&fits(p,profile.id,profile.transmission)&&motorFits(p,project.swapBlock?.motor));
  let progress='';
  if(['vanta','raceworks','overpass','rookline'].includes(shop)){
   const {inventory,fitted}=await loadPerformance();
   progress=project.emptyBay?'Engine bay empty':swapStatus(project,fitted);
   if(shop!=='raceworks'){
    items.push(...shopPieces(shop,profile.id,inventory,project.swapBlock?.motor));
    const {uid,vehicle,store}=await raceworksSession();
    const jobs=await store.order(uid,vehicle,null,shop);
    items.push(...jobs.items);
   }
   if(shop==='raceworks'){
    for(const [id,m] of Object.entries(factoryMotors)){
     items.push({id:'crate-'+id,crate:id,group:'Complete engines',type:m.make,name:m.code+' · '+m.source,
      line:m.code,retail:true,slot:'engine',art:'block',kg:m.engineMass,price:m.price,owned:complete(project.parts,id),
      description:'New · '+m.drive+' donor. Delivered to your engine stand.'});
    }
    for(const part of inventory){
     if(!part.modular||part.fittedPlate||part.condition<=0)continue;
     items.push({...part,id:'fit-'+part.id,bottleId:part.id,inTote:true,price:0,
      name:part.name+' · '+Math.round((part.bottleRemaining??1)*100)+'%',
      description:'Your bottle. Fit it to the current car at no charge.'});
    }

    const topUp=refillOffer(fitted.find(p=>p.slot==='nitrous'));
    if(topUp)items.push(topUp);
   }
  }
  if(shop!=='ripco')items.push(plugOffer(profile.id,project,shop),plugOffer(profile.id,project,shop,true));
  return {profile,guide:guide[shop],items:items.map(p=>{
   const item=shopCopy(p);
   if(p.house)item.description=p.description;
   if(item.adderKind==='turbo'){
    for(const key of ['name','kitName','description'])if(item[key])item[key]=item[key].replace(/^(Vanta|Rookline) /,'Overpass ');
   }
   return item;
  }),swapStatus:progress,plate:project.plate};
 },
 async kitAction(shop,id,action,key){
  await window.MMCAccount.checkShop(shop);
  const uid=auth.currentUser?.uid,v=await ensureVehicle();
  if(!['kit','buyPiece','installKit'].includes(action)||shopPending)throw Error('Kit unavailable. Reopen the list.');
  if(action==='installKit')await window.MMCAccount.loadWear();
  shopPending=performanceStore[action](uid,v.plate,shop,id,key).finally(()=>{shopPending=null});
  const result=await shopPending;
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==v.plate)throw Error('Player account changed');
  if(action!=='kit')await loadPerformance();
  return result;
 },
 async buyAndInstall(item,shop){
  await window.MMCAccount.checkShop(shop);
  return exclusiveExchange(async session=>{
   const {buyAndInstall}=await import('./shop-install-v1.16.23.mjs');
   const snapshot=item.source==='engineSpare'||item.kind==='headgasket'?await window.MMCAccount.inspectWear():null;
   const profile=await buyAndInstall(session,item,shop,snapshot);
   accountProfile=profile;
   return profile;
  });
 },
 async purchasePerformanceItem(item,shop){
  await window.MMCAccount.checkShop(shop);
  const uid=auth.currentUser?.uid,v=await ensureVehicle();
  if(shopPending)throw Error('Purchase in progress');
  const pitSwap=async()=>{
   const {newPart}=await import('./replacements-v1.16.23.mjs');
   const ctx=await window.MMCAccount.inspectWear();
   const r=ctx.rows.find(r=>ctx.bindings[r.slot]?.id===item.id&&r.health===0);
   if(!r)throw Error('Part is not failed.');
   const profile=await newPart(await exchangeSession(),{...r,physicalSlot:item.slot,plate:v.plate,engine:ctx.engine,transmission:ctx.transmission,fittedId:item.id,catalogId:item.catalogId,total:item.price},true);
   await window.MMCAccount.inspectWear();return {profile};
  };
  const instanceId=item.modular?crypto.randomUUID():undefined;
  shopPending=(shop==='pits'?pitSwap():item.refill?performanceStore.refill(uid,v.plate,shop,item):performanceStore.purchase(uid,{id:item.id,expectedPrice:item.price,shop,instanceId})).finally(()=>{shopPending=null;});
  const result=await shopPending;
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==v.plate)throw Error('Player account changed');
  accountProfile=result.profile;await loadPerformance();
  if(shop==='pits')await loadServiceComponents();
  return instanceId?{...result,instanceId}:result;
 },
 async loadFittedUpgrades(){return (await loadPerformance()).fitted;},
 async fitPerformanceItem(id,remove=false,details=false){
  const uid=auth.currentUser?.uid,v=await ensureVehicle();
  await window.MMCAccount.loadWear();
  const result=await performanceStore.fit(uid,v.plate,id,remove);
  if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==v.plate)throw Error('Player account changed');
  upgradeInventory=result.inventory;
  await window.MMCAccount.engineProject();
  const session=await wearStore();refreshTakeoffs(await session.store.load());
  window.dispatchEvent(new Event('mmc-upgrade-stock'));
  return details?result:result.fitted;
 },
  async loadOfflineRaceService(){return loadRaceServiceSnapshot({account:window.MMCAccount,sdk,db,auth});},
  getProfile(){
    if(!loaded||auth?.currentUser?.uid!==window.MMC_ACCOUNT_UID||accountProfile===undefined)throw Error('Profile has not been verified');
    return accountProfile?{...accountProfile}:null;
  },
  ensureStarterVehicle:ensureVehicle,
  async checkRoadworthy(plate){
    const {classics}=await import('../graphics-overhaul/physics/showroom-v1.16.3.mjs');
    const active=await ensureVehicle();
    if(active.plate!==plate)throw Error('Vehicle changed.');
    if(!classics.some(c=>c.id===active.modelId))return;
    const {plan}=await window.MMCAccount.fleet({action:'workshop',plate});
    if(!plan.roadworthy)throw Error('Open My Cars → Repairs. Found cars need 70% in each category to drive.');
  },
  async loadTrackInspection({street=false}={}){
    const uid=auth.currentUser?.uid,vehicle=await ensureVehicle();
    const [driver,rulesAccepted,info,{fittedSafety}]=await Promise.all([trackStore.loadDriver(uid),street?null:trackStore.loadRulesAcceptance(uid).catch(()=>null),window.MMCAccount.inspectWear({fittedOnly:true}),import('../graphics-overhaul/physics/raceworks-v1.16.7.mjs')]);
    const work=info.work,safety={...info.safety,tyreCondition:Math.floor(info.conditions.tyres*100+1e-10)};
    if(auth.currentUser?.uid!==uid||starterVehicle?.plate!==vehicle.plate)throw Error('Player account changed');
    if(info.project.emptyBay)throw Error('Fit an engine at the stand or install a compatible block first.');
    requireComplete(info);
    await window.MMCAccount.checkRoadworthy(vehicle.plate);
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
  await window.MMCAccount.checkShop(venue);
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
    return {...(oilLoaded&&oilInspection?{oilPercent:oilInspection.oilPercent,oilCondition:oilInspection.oilCondition,oilFailure:oilInspection.source==='failure',engineBlown:diagnosis?.plate===plate&&diagnosis.engineBlown}:{}),...(componentsLoaded&&componentInspection?componentInspection:{})};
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
};
boot();
