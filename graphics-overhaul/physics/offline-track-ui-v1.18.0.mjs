import {names} from './systems-v1.16.23.mjs';
import {support} from './support-systems-v1.16.20.mjs';
import {DEFAULT_RACE_REACTION_BUTTONS as dpad} from './lane-qte.mjs';
import {savedFinish,savedTint,hiddenKit} from './factory-paint-v1.16.25.mjs';
import {sprint,difficulty} from './matchup-v1.16.7.mjs';
import {opponentSetup} from './opponent-setup-v1.16.8.mjs';
import {lot as plan,bayPosition,boundaryX} from './parking-scale-v1.16.7.mjs';
import {rating,offer,classify,seeds} from './offline-rep-v1.16.25.mjs';
const lastLots=new Map();
// Only interpret these errors at a known account operation. A storage
// exception can occur after a successful server transaction.
function quotaFailure(error){
 const code=String(error?.code??'').toLowerCase(),message=String(error?.message??'');
 if(['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error?.name)||code==='22'||code==='1014'||
    /(?:localstorage|sessionstorage|indexeddb|device storage).*quota|quota.*(?:storage|disk)/i.test(message))return 'device';
 if(/^(?:firestore\/)?resource[-_]exhausted$/.test(code)||(!code&&/\b(?:quota exceeded|resource[-_]exhausted)\b/i.test(message)))return 'server';
 return null;
}
import {visibleBuild} from './visible-build-v1.16.23.mjs';
import {localRival,eligible,qualified} from './npc-access-v1.16.25.mjs';
import {canSeeFinishBoards} from './timing-boards-v1.10.7.mjs';
import {licencePassed,licenceCoach} from './licence-lesson-v1.16.3.mjs';
import {skinDriveButton,reflectDriveControls} from './race-controls-v1.16.10.mjs';
import {MACCAS_NPCS,carMeet,raceSetup,isStreetVenue} from './maccas-v1.16.25.mjs';
import {createCashDays,cashDaysOpponent,settleCashDays,CASH_DAYS_ROUNDS,TIERS,tierAt,available,stakes} from './cash-days-v1.16.25.mjs';
import {OFFLINE_NPCS} from './offline-race-v1.18.0.mjs';
import {loadOfflineRaceArt,renderOfflineRace} from './offline-race-renderer-v1.18.0.mjs';
import {OFFLINE_CALIBRATION_NOTICE} from './offline-starter-build-v1.16.23.mjs';
const CSS=new URL('./offline-track-v1.16.21.css',import.meta.url).href;
const make=(doc,name,cls,text)=>{const n=doc.createElement(name);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
// The roster supplies verified membership and an optional profile picture.
 // NPCs and unknown membership records default to Free; a failed photo keeps
 // the original dark-grey racing helmet visible.
export function createDriverPortrait(doc,driver){
 const bubble=make(doc,'span','offline-driver-bubble');
 const face=make(doc,'span','offline-driver-face');
 const helmet=make(doc,'span','offline-driver-helmet');
 helmet.setAttribute('aria-hidden','true');
 helmet.append(make(doc,'span','offline-helmet-visor'),make(doc,'span','offline-helmet-vent'));
 face.append(helmet);bubble.append(face);
 const name=make(doc,'span','offline-driver-name',driver.name);
 name.dataset.membership=driver.isMember===true?'member':'free';
 bubble.append(name);
 const picture=driver.profilePicture??driver.photoURL;
 if(typeof picture==='string'&&picture.trim()){
  try{
   const url=new URL(picture,doc.baseURI);
   // Permit secure photo URLs and same-origin assets, never executable URLs.
   const sameOrigin=doc.baseURI&&url.origin===new URL(doc.baseURI).origin;
   if((url.protocol==='https:'||(sameOrigin&&url.protocol==='http:'))&&!url.username&&!url.password){
    const image=make(doc,'img','offline-driver-photo');
    image.alt='';image.referrerPolicy='no-referrer';image.decoding='async';image.hidden=true;
    image.addEventListener('load',()=>{image.hidden=false;helmet.hidden=true;});
    image.addEventListener('error',()=>{helmet.hidden=false;image.remove();});
    face.append(image);image.src=url.href;
   }
  }catch{}
 }
 return bubble;
}
const heldKeys={KeyT:'launchButton',KeyW:'throttle',KeyS:'footBrake',Space:'clutchPedal',KeyH:'handbrake',KeyE:'upshift',KeyQ:'downshift',KeyR:'selectReverse',KeyN:'selectNeutral',KeyD:'selectForward',KeyF:'selectForward',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
const arrows=['up','down','left','right'];
const values=(v,places=3)=>Number.isFinite(v)?v.toFixed(places):'—';
// Trust the timing decision, including red lights and disqualifications.
export function stripResultLine({phase,result}){
 if(phase==='aborted')return 'Run abandoned';
 if(result.cancelled)return 'Staging cancelled';
 const winner=result.slips.find(s=>s.laneId===result.winnerLaneId);
 const other=result.slips.find(s=>s.laneId!==result.winnerLaneId);
 if(winner?.driverName&&other?.driverName)return winner.driverName+' beat '+other.driverName;
 return 'Race complete · No winner';
}
// Small, non-interactive telltales. No lamp for a stall, wheelspin or
// ordinary wear. Only the locally driven car can trigger them.
const faultIcons=[
 ['service','Auxiliaries',Object.keys(support),'M5 22l10-10a7 7 0 0 1 8-9l-4 5 3 3 5-4a7 7 0 0 1-9 9L9 26z'],
 ['chassis','Chassis',['chassis'],'M6 3v22 M26 3v22 M6 6h20 M6 22h20 M6 6l20 16 M26 6L6 22'],
 ['engine','Engine',['block','bearings','crankshaft','rods','pistons','headGasket','cylinder-head','cams','valve-springs','valvetrain','radiator','engine-cooling','intake','exhaust'],
  'M8 9h3l3-3h8v3h3v4l4-2v11l-4-2v3H12l-4-4z M4 11v8 M4 15h4 M15 3h6 M18 3v3'],
 ['coupler','Clutch',['coupler'],
  'M28 14a12 12 0 1 1-24 0 12 12 0 1 1 24 0 M20 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 2v8 M16 18v8 M4 14h8 M20 14h8 M8 6l5 5 M19 17l5 5 M8 22l5-5 M19 11l5-5'],
 ['gearbox','Gearbox',['gearbox'],
  'M9 5v17 M23 5v17 M16 5v9 M9 14h14 M6 5h6 M13 5h6 M20 5h6 M6 22h6 M20 22h6'],
 ['diff','Differential',['diff'],
  'M2 7v14h4V7z M26 7v14h4V7z M6 12h4a6.4 6.4 0 0 1 12 0h4v4h-4a6.4 6.4 0 0 1-12 0H6z M14 8V3h4v5 M18 14a2 2 0 1 1-4 0 2 2 0 1 1 4 0'],
 ['tyres','Tyres',['tyres'],
  'M8 4C4 8 4 17 9 22h14c5-5 5-14 1-18 M7 22l-1 2 M12 22v2 M20 22v2 M25 22l1 2 M16 6v8 M16 18v.2']
];
function mountFailures(doc,view,automatic){
 const bar=make(doc,'div','mmc-failures');bar.hidden=true;bar.setAttribute('role','status');view.append(bar);
 const lamps=faultIcons.map(([id,label,keys,path])=>{
  const lamp=make(doc,'span','mmc-failure');lamp.hidden=true;lamp.dataset.part=id;
  lamp.title=(id==='coupler'&&automatic?'Torque converter':label)+' failed';lamp.setAttribute('role','img');lamp.setAttribute('aria-label',lamp.title);
  lamp.innerHTML='<svg viewBox="0 0 32 28" aria-hidden="true"><path d="'+path+'" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/></svg>';
  bar.append(lamp);return {lamp,keys};
 });
 return (frame,paused)=>{
  const active=frame?.phase==='racing'&&frame.underway&&!frame.paused&&!paused&&frame.condition;
  let any=false;
  for(const {lamp,keys} of lamps){
   const failed=!!active&&keys.some(key=>active[key]===0);
   if(lamp.hidden===failed)lamp.hidden=!failed;
   any||=failed;
  }
  if(bar.hidden===any)bar.hidden=!any;
 };
}
const dollars=n=>'$'+n.toLocaleString('en-AU');
export async function openOfflineTrack(host,{player,mode,onExit,onPhase,readService,saveCondition,drawDriverCarPreview,accountKey='local',onSafetyDQ,venue='strip',cashDaysWallet,maccasWallet=null,ratings={},saveRep=null,licenceTest=null,updateResume=null,localCareer=false,fromTown=false,onOffline=null}){
 const doc=host.ownerDocument,win=doc.defaultView;
 if(licenceTest&&(mode!=='guest'||venue!=='strip'))throw Error('Licence tests must be solo guest practice.');
 const cashDays=venue==='cash-days',maccas=venue==='maccas',street=isStreetVenue(venue),soloStyle=mode==='guest'||street,mapDestination=street||licenceTest?'map':'track-map';
 // The caller supplies the device wallet and wear store. A paid event can
 // resume only against its original wallet, never across storage modes.
 if(updateResume?.paid&&(updateResume.localCareer===true)!==localCareer)
  throw Error('Finish the saved challenge in its original mode first.');
 if(localCareer&&(!saveCondition||(!street&&mode==='driver'&&!saveRep)||licenceTest))
  throw Error('Offline race saves are unavailable.');
 const menuLabel=localCareer&&!fromTown?'Race menu':street?'Town map':'Track map';
 function checkReceipt(receipt,result=false){
  if(!localCareer)return;
  if(!Number.isSafeInteger(receipt?.profile?.cash)||receipt.profile.cash<0||
     result&&(!Number.isSafeInteger(receipt.payout)||receipt.payout<0))
   throw Error('Waiting for the save on this device. Retry the same event.');
 }
 const rivals=new Map();
 const setup=n=>{
  if(!rivals.has(n.id)){
   const rep=ratings[n.id]??seeds[n.id];
   rivals.set(n.id,maccas&&n.build?raceSetup(n,Math.random,rep):localRival(n,venue,Math.random,rep,ratings));
  }
  return rivals.get(n.id);
 };
 const buildLabel=n=>n.model;
 const rivalFor=()=>!selected?null:(cashDays?selected.passes?.[tournament.round]:null)??setup(selected);
 let pendingRep=null,bookedPrize=null;
 let practice=false,practiceService=player.service,quota=null,retryTimer=null;
 const coolingDown=()=>quota&&quota.until>Date.now();
 function rememberQuota(error){
  const kind=maccas&&!localCareer&&quotaFailure(error);
  if(kind)quota={kind,until:Date.now()+30000};
  return kind;
 }
 function quotaNotice(box,label,retry){
  const issue=quota;
  box.append(make(doc,'p','',issue.kind==='server'?'MMC has reached its server limit. Rewards may have to wait until it resets.':'Device storage is full. Free some space before retrying.'));
  const b=button(box,label,()=>{if(!b.disabled)retry()});
  const delay=Math.max(0,issue.until-Date.now());
  b.disabled=true;b.textContent='Retry after '+Math.ceil(delay/1000)+'s';
  retryTimer=win.setTimeout(()=>{retryTimer=null;issue.until=0;b.disabled=false;b.textContent=label;},delay);
 }
 const repLabel=n=>Object.hasOwn(seeds,n.id)?' · '+rating(n.id,ratings)+' REP':'';
 let tournament=cashDays?createCashDays(player.driverName,Math.random,TIERS.find(t=>available(t,ratings))?.index??0,undefined,ratings):null,eventId=null,entryPaid=false,settlementPending=false,pendingResult=null;
 if(maccas&&(!maccasWallet?.makeId||!maccasWallet?.enter||!maccasWallet?.result||!maccasWallet?.balance))throw Error('Macca’s wallet unavailable.');
 if(cashDays&&(!cashDaysWallet?.makeId||!cashDaysWallet?.enter||!cashDaysWallet?.result))throw Error('Cash Days wallet unavailable.');
 if(!doc.querySelector('link[data-mmc-offline]')){const css=make(doc,'link');css.rel='stylesheet';css.href=CSS;css.dataset.mmcOffline='true';doc.head.append(css);}
 const atlas=await loadOfflineRaceArt(venue);
 let closed=false,worker=null,frame=null,busy=false,phase='lobby',selected=null,laneChoice='left',raf=0,lastTime=0,accum=0,paused=false,pauseEdge=false,scoreSaved=false,request=0,loading=false,queued=null,dispatchTimer=null,dialogBack=null,popupAnchor=null,popupBox=null;
 const resume=updateResume?.venue===venue&&updateResume?.modelId===player.modelId&&updateResume?.transmission===player.transmission?updateResume:null;
 if(resume?.paid&&typeof resume.eventId==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(resume.eventId)){
  if(cashDays&&resume.tournament?.status==='active'&&Number.isInteger(resume.tournament.round)&&resume.tournament.round>=0&&resume.tournament.round<3&&Array.isArray(resume.tournament.entrants)&&resume.tournament.entrants[0]?.id==='player'){
   tournament={tier:0,...resume.tournament};selected=cashDaysOpponent(tournament);entryPaid=true;eventId=resume.eventId;
  }else if(maccas&&MACCAS_NPCS.some(n=>n.id===resume.opponentId)){
   selected=MACCAS_NPCS.find(n=>n.id===resume.opponentId);if(resume.rival)rivals.set(selected.id,resume.rival);entryPaid=true;eventId=resume.eventId;
  }
  if(entryPaid){
   pendingRep=resume.pendingRep??null;
   bookedPrize=resume.bookedPrize??selected?.prize;
  }
  if(entryPaid&&typeof resume.pendingWin==='boolean')pendingResult=resume.pendingWin;
  if(['left','right','coin'].includes(resume.laneChoice))laneChoice=resume.laneChoice;
 }
 if(localCareer&&updateResume?.paid&&(!entryPaid||resume.plate!==player.plate))
  throw Error('Open the saved race with its original car and venue.');
 const hasChute=Math.max(player.parachutes??0,player.work?.chutes??0)>0;
 let deploy=false;
 const keys=new Set(),pointers=new Map(),buttons=new Map();
 const automatic=player.transmission==='automatic',selectorKeys=['selectReverse','selectNeutral','selectForward'];
 let touchReverse=false,quickShift=null,pendingRange=null,rangeStep=0,directionHeld=false;
 const selectKey=gear=>gear===-1?'selectReverse':gear===0?'selectNeutral':'selectForward';
 // Preserve a real pedal + gear overlap between worker replies. On a busy
 // frame both controls may already be released by the time getControl runs.
 let manualAuto=false,modeEdge=false;
 function toggleAutoMode(){
  const own=frame?.lanes?.find(l=>l.laneId===frame.myLane);
  if(!automatic||!own?.aftermarketAuto||own.gear<1||own.pendingRange||paused||own.finishOverlay)return;
  manualAuto=!manualAuto;pendingRange=null;quickShift=null;leverPresses=rangeStep=0;
  reflectRange();
 }
 let shiftClutch=0,padEdge=0,leverPresses=0;
 // One tap may begin and end between worker replies. Keep only taps for
 // the visible cue. A stale tap can never answer a subsequent arrow.
 const pendingArrows=new Map(),heldPad=new Set();
 function currentCue(){return frame?.lanes?.find(l=>l.laneId===frame.myLane)?.qte}
 function captureArrow(key){
  const cue=currentCue();
  if(!paused&&cue?.status==='pending')pendingArrows.set(key,cue.index);
 }
 function sampleArrows(controller){
  const active=!paused&&!doc.hidden&&doc.hasFocus?.()!==false&&controller?.index!=null;
  for(const key of arrows){
   const down=active&&Number(controller.buttons?.[dpad[key]])>.5;
   if(down&&!heldPad.has(key))captureArrow(key);
   if(down)heldPad.add(key);else heldPad.delete(key);
  }
 }
 function queueRange(key,pad=win.MMCInput?.getState?.().race??{}){
  if(!automatic||manualAuto){
   if(key==='upshift'||key==='downshift'){
    if(quickShift!==key)shiftClutch=0;
    quickShift=key;leverPresses++;
   }
   if(quickShift)shiftClutch=Math.max(shiftClutch,pad.clutch??0,
     keys.has('clutchPedal')||[...pointers.values()].includes('clutchPedal')?1:0);
  }
  if(selectorKeys.includes(key)){pendingRange=key;touchReverse=false;}
  if(arrows.includes(key))captureArrow(key);
 }
 function currentRange(){const own=frame?.lanes?.find(l=>l.laneId===frame.myLane);return own?.pendingRange??selectKey(own?.targetGear??own?.gear??1);}
 function queueRangeStep(key){
  if(!automatic||manualAuto||!['upshift','downshift'].includes(key))return;
  const index=selectorKeys.indexOf(currentRange()),step=key==='upshift'?1:-1;
  pendingRange=selectorKeys[Math.max(0,Math.min(2,index+step))];
 }
 const root=make(doc,'section','mmc-offline-track');root.dataset.practice=String(soloStyle);root.dataset.licenceTest=String(!!licenceTest);root.dataset.maccas=String(maccas);root.setAttribute('aria-label',licenceTest?'VicRoads licence test':maccas?"Macca's car park":cashDays?'Cash Days tournament':mode==='guest'?'Solo practice':'Offline race lobby');
 const top=make(doc,'div','offline-header'),head=make(doc,'strong','',licenceTest?'VIC ROADS · PRACTICAL TEST':maccas?"Macca's":cashDays?'Cash Days':mode==='guest'?'Solo practice':'Public lobby · offline'),info=make(doc,'small','',licenceTest?'Free · training car':maccas?'Free entry':cashDays?'$800 pot · Quarter-final':'NPC racing — no public records'),exit=make(doc,'button','',licenceTest?'VicRoads':street?'Town map':'Track map');exit.type='button';
 if(localCareer){
  root.dataset.localCareer='true';
  if(!street&&mode==='driver')head.textContent='NPC strip';
  exit.textContent=menuLabel;
  const label=make(doc,'div'),sync=make(doc,'small','offline-sync',fromTown?'Device save':'Offline · Sync pending');
  sync.style.display='block';sync.style.color='#f6d18b';
  label.append(head,sync);top.append(label,info,exit);
 }else top.append(head,info,exit);
 head.textContent=player.category==='dry'?'1/8 • No prep':'1/8 • Prep';
 root.append(top);
 const coach=make(doc,'aside','mmc-licence-coach');coach.hidden=true;const coachTitle=make(doc,'strong'),coachCopy=make(doc,'span');coach.append(coachTitle,coachCopy);root.append(coach);
 const view=make(doc,'div','offline-view'),canvas=make(doc,'canvas');canvas.width=1200;canvas.height=625;view.append(canvas);
 const showFailures=mountFailures(doc,view,automatic);
 const instruments=make(doc,'canvas','mmc-instruments');instruments.width=208;instruments.height=220;instruments.hidden=true;instruments.setAttribute('aria-label','Tachometer, speed, gear and traction');view.append(instruments);
 const controls=make(doc,'div','offline-controls');controls.hidden=true;view.append(controls);
 const adders=make(doc,'div','mmc-adders');adders.hidden=true;view.append(adders);
 const boost=make(doc,'div','mmc-boost'),pressure=make(doc,'strong','','0.0');
 boost.append(make(doc,'span','','BOOST'),pressure,make(doc,'span','','PSI'));adders.append(boost);
 const stress=make(doc,'div','mmc-boost mmc-stress'),load=make(doc,'strong','','0%');
 stress.append(make(doc,'span','','STRESS'),load);
 const warning=make(doc,'span','mmc-stress-part','');
 const frameLoad=make(doc,'span','mmc-frame-load','');
 stress.append(frameLoad);
 const partNames={...names,...Object.fromEntries(Object.entries(support).map(([k,v])=>[k,v[0]])),chassis:'Chassis',block:'Block',crankshaft:'Crankshaft',cams:'Camshaft','valve-springs':'Valve springs','cylinder-head':'Cylinder head','engine-cooling':'Cooling',intake:'Intake',exhaust:'Exhaust',radiator:'Radiator',induction:'Induction',nitrous:'Nitrous',tyres:'Tyres',diff:'Differential',chute0:'Chute 1',chute1:'Chute 2',rods:'Rods',bearings:'Bearings',pistons:'Pistons',headGasket:'Head gasket',valvetrain:'Valvetrain',clutch:'Clutch',gearbox:'Gearbox',converter:'Converter'};
 for(const end of ['front','rear'])for(const k of ['brake','springs','shocks'])partNames[end+'-'+k]=end+' '+k;
 warning.hidden=true;stress.append(warning);
 stress.title='Highest component stress. Lift at 80%. Failure at 100%.';
 adders.append(stress);
 const serviceLamp=make(doc,'span','mmc-frame-load','');
 serviceLamp.hidden=true;stress.append(serviceLamp);
 let waitForRB=false;
 const overlay=make(doc,'div','offline-overlay');overlay.hidden=true;view.append(overlay);
 const driverOverlay=make(doc,'div','offline-overlay offline-driver-overlay');driverOverlay.hidden=true;
 const bottom=make(doc,'div','offline-bottom'),queuePanel=make(doc,'section','offline-panel'),driverPanel=make(doc,'section','offline-panel'),chatPanel=make(doc,'section','offline-panel');
 function panel(el,label){el.append(make(doc,'h3','',label));const body=make(doc,'div','panel-body');el.append(body);return body;}
 const queue=panel(queuePanel,'Race queue'),list=panel(driverPanel,'Drivers · NPC'),chat=make(doc,'div','offline-chat');list.className+=' offline-driver-list';chatPanel.append(make(doc,'h3','','Track chat · local'),chat);
 chat.setAttribute('role','log');
 function appendLine(p){chat.append(p);chat.scrollTop=chat.scrollHeight;}
 function message(name,text){
  const p=make(doc,'p');
  p.append(make(doc,'strong','',name+': '),doc.createTextNode(text));appendLine(p);
 }
 message('Track',localCareer?'Offline racing. Changes save to this device and sync later.':'Offline session. Opponents are computer controlled.');
 const practiceNote=make(doc,'span','offline-notice',OFFLINE_CALIBRATION_NOTICE);
 bottom.append(queuePanel,driverPanel,chatPanel,practiceNote);if(mode!=='guest')practiceNote.hidden=true;
 root.append(view,bottom,driverOverlay);host.append(root);
 const button=(parent,text,fn,cls='')=>{const b=make(doc,'button',cls,text);b.type='button';b.addEventListener('click',fn);parent.append(b);return b;};
 const controlsHelp=make(doc,'div','offline-notice',player.transmission==='manual'?'First gear ready · W/S stage · H hold · Space clutch to launch and shift · E/Q gears · L3 foot brake · T / A for 2-step with clutch down at stage · R reverse · Forcing R wears the gearbox · N for neutral · F or + for first from reverse · Lift to engage · Shift / RB race button · LT brake in shutdown · arrows QTE.':'W throttle · S brake · H / LB stock handbrake · T / A fitted transbrake at stage · M / L3 manual mode on race autos · R/N/D select range (F also Drive) · Q/E or controller X/B cycle range · lift off and tap R/D while staging (Y toggles before stage) · LT controller brake · Shift / RB race button · LT brake in shutdown.');
 queue.setAttribute('aria-live','polite');
 const status=make(doc,'div','offline-notice','No races queued.');
 const queueEntry=make(doc,'div','offline-queue-entry');queueEntry.hidden=true;
 const matchup=make(doc,'strong','offline-matchup'),queueState=make(doc,'small','offline-queue-state');
 queueEntry.append(matchup,queueState);
 const cancelQueue=button(queueEntry,'Cancel',()=>cancelQueued());cancelQueue.hidden=true;
 queue.append(status,queueEntry);
 const driverButtons=OFFLINE_NPCS.map(n=>{const b=button(list,'',()=>openDriver(n),'offline-driver');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label',n.name);b.title=n.name;const portrait=createDriverPortrait(doc,n);b.append(portrait);return [n,b,portrait];});
 const parking=make(doc,'div','maccas-parking');parking.hidden=true;
 const parkedButtons=[];
 let refreshParking=()=>{};
 let lastCondition=null;
 function estimate(build){
  try{return sprint(build)}
  catch{return null} // Missing parts or a stale save must not block the car park.
 }
 function currentCar(){
  if(!lastCondition)return player;
  const {systems,bottleRemaining,coolantQuality,coolantLevel,coolantRevision,...wear}=lastCondition;
  return {...player,conditions:{...player.conditions,...wear},upgrades:player.upgrades?.map(u=>
   u.bottleRemaining==null||bottleRemaining==null?u:{...u,bottleRemaining})};
 }
 const cashLabel=amount=>'$'+amount.toLocaleString('en-AU');
 if(maccas){
  const bays=make(doc,'div','parking-bays');parking.append(bays);
  // Keep the scene and its buttons in the same 2172 x 724 coordinate space.
  const lot=make(doc,'div','maccas-lot');bays.append(lot);
  const image=make(doc,'img','maccas-scene');image.alt='';image.src=new URL('../assets/locations/maccas/parking-v1.15.1.webp',import.meta.url).href;lot.append(image);
  // Extend only the margins. Never rescale the bay plane or its contact coordinates.
  for(const [part,start,height] of [['sky',0,405],['ground',558,166]]){
   const band=make(doc,'canvas','lot-margins lot-'+part);band.width=2172;band.height=height;
   const paint=()=>band.getContext('2d').drawImage(image,0,start,2172,height,0,0,2172,height);
   if(image.naturalWidth)paint();else image.addEventListener('load',paint,{once:true});
   lot.append(band);
  }
  // Align the painted boundaries and the cars on the same ground plane.
  const stripes=make(doc,'canvas','maccas-scene');stripes.width=plan.width;stripes.height=plan.height;
  const asphalt=stripes.getContext('2d');
  asphalt.lineWidth=4;asphalt.strokeStyle='rgba(239,232,203,.46)';
  for(let j=0;j<=5;j++){
   asphalt.beginPath();asphalt.moveTo(boundaryX(j,417),417);asphalt.lineTo(boundaryX(j,550),550);asphalt.stroke();
  }
  lot.append(stripes);
  refreshParking=(rotate=false)=>{
   for(const b of parkedButtons)b.remove();
   parkedButtons.length=0;
   const previous=lastLots.get(accountKey);
   const field=previous&&!rotate&&previous.every(n=>eligible(n,seeds[n.id],ratings))?previous:carMeet(Math.random,undefined,previous,ratings);
   lastLots.set(accountKey,field);
   const playerTime=estimate(currentCar());
   for(const [i,n] of field.entries()){
    const prize=offer(n,ratings),level=difficulty(playerTime,estimate(n.build));
    const {x,y,width,contact,label}=bayPosition(n.modelId,i);
    const b=button(lot,'',()=>openMaccas(n,b,level),'maccas-car');
    b.style.setProperty('--row',Math.floor(i/2));
    b.style.setProperty('--column',i===4?'50%':i%2?'74%':'26%');
    b.style.setProperty('--park-x',100*x/plan.width+'%');
    b.style.setProperty('--park-y',100*y/plan.height+'%');
    b.style.setProperty('--park-width',100*width/plan.width+'%');
    b.style.setProperty('--rear-contact',100*contact+'%');
    b.setAttribute('aria-label','Challenge '+n.name+' — '+n.model+(n.stock?' · Stock':'')+' · Win '+cashLabel(prize)+' · '+level);b.setAttribute('aria-haspopup','dialog');
    const cv=make(doc,'canvas','maccas-parked-car');cv.width=1024;cv.height=608;cv.setAttribute('aria-hidden','true');drawDriverCarPreview?.(cv,n.modelId,'maccas',n.plate,visibleBuild(n.modelId,n.build));
    const tag=make(doc,'span','maccas-driver-tag');
    tag.style.setProperty('top',100*label+'%');
    const amount=make(doc,'strong','maccas-prize',cashLabel(prize));
    amount.dataset.difficulty=level;amount.title=level;
    tag.append(make(doc,'span','maccas-driver-name',n.name),amount);
    b.append(cv,tag);parkedButtons.push(b);
   }
  };
  refreshParking();
  view.insertBefore(parking,overlay);
 }
 function parkInfo(){if(maccas)info.textContent='Free entry · Choose a driver';}
 function returnToParking(){
  if(selected)rivals.delete(selected.id);
  ++request;practice=false;
  worker?.terminate();worker=null;frame=null;eventId=null;entryPaid=false;selected=null;clearQueue();setPhase('lobby');dismiss();parkInfo();
 }
 function canPractice(){
  return maccas&&!localCareer&&selected&&!entryPaid&&!settlementPending&&pendingResult===null&&quota?.kind==='server'&&
   player.practiceReady===true&&practiceService&&player.conditions&&Object.keys(player.conditions).length>0&&
   Object.values(player.conditions).every(n=>Number.isFinite(n)&&n>0&&n<=1)&&player.tyreCondition>0;
 }
 function showEntryLimit(){
  const back=entryPaid?resumedEntry:returnToParking;
  modal(entryPaid?'Challenge saved':'Unable to start race',box=>{
   quotaNotice(box,'Retry race',()=>void start());
   if(canPractice()&&typeof onOffline==='function'){
    box.append(make(doc,'p','offline-notice','Race offline to save cash, REP and wear on this device for later sync.'));
    button(box,'Race offline',()=>{
     if(closed||loading||!canPractice())return;
     const choice={venue,modelId:player.modelId,transmission:player.transmission,opponentId:selected.id,laneChoice};
     close(mapDestination);
     if(closed)onOffline(choice);
    });
   }else if(canPractice()){
    box.append(make(doc,'p','offline-notice','Use the last inspection for practice. No cash, REP or wear will be saved.'));
    button(box,'Free practice',()=>void start(true));
   }
   button(box,'Back',back);
  },back);
 }
 function openMaccas(n,origin,level){
  if(!maccas||closed||phase!=='lobby'||loading||entryPaid)return;
  selected=n;eventId=null;const prize=bookedPrize=offer(n,ratings);
  const cancel=()=>{
   selected=null;bookedPrize=null;dismiss();origin.focus({preventScroll:true});
  };
  modal('Challenge '+n.name,box=>{
   box.append(make(doc,'p','',buildLabel(n)+repLabel(n)));
   const {engine,gearbox}=opponentSetup(n.build);
   const specs=make(doc,'table','offline-slip maccas-specs');
   for(const [label,value] of [['Engine',engine],['Gearbox',gearbox]]){
    const row=make(doc,'tr'),heading=make(doc,'th','',label);
    heading.setAttribute('scope','row');
    row.append(heading,make(doc,'td','',value));specs.append(row);
   }
   box.append(specs);
   const reward=make(doc,'p','maccas-offer'),amount=make(doc,'strong','maccas-prize',cashLabel(prize));
   amount.dataset.difficulty=level;
   reward.append(doc.createTextNode('Win '),amount,doc.createTextNode(' · '+level+' · Free entry'));
   box.append(reward);
   box.append(make(doc,'p','offline-notice','Launch on the flashlight. No cash lost if you lose or pull out.'));
   const a=make(doc,'div','offline-actions');box.append(a);
   laneBoard(a,value=>{if(loading)return;laneChoice=value;void start()});
   button(a,'Cancel',cancel);
  },cancel);
 }
 function renderQueue(){
  status.hidden=!!queued;queueEntry.hidden=!queued;
  if(!queued)return;
  matchup.textContent=player.driverName+' vs '+queued.opponent.name;
  queueState.textContent=queued.state==='active'?'On track':'Next up · '+(queued.laneChoice==='coin'?'Coin flip':queued.laneChoice==='left'?'Left lane':'Right lane');
  cancelQueue.hidden=queued.state!=='queued'||loading;
 }
 function renderRoster(){
  for(const [n,b] of driverButtons){b.setAttribute('aria-pressed',String(n.id===selected?.id));b.disabled=phase!=='lobby'||loading||!!queued;}
  for(const b of parkedButtons)b.disabled=phase!=='lobby'||loading||entryPaid;
  renderQueue();
 }
 function clearQueue(){
  if(dispatchTimer!==null){win.clearTimeout(dispatchTimer);dispatchTimer=null;}
  queued=null;renderRoster();
 }
 function cancelQueued(){
  if(queued?.state!=='queued'||loading)return;
  clearQueue();selected=null;renderRoster();message('Track','Challenge cancelled.');
 }
 renderRoster();
 function fitTrackView(){
  // Match the backing store to the viewport. Extra horizontal pixels
  // are scene area, independent of the HUD and touch targets.
  const w=view.clientWidth,h=view.clientHeight;
  const adaptive=phase==='racing'||phase==='lobby'||phase==='results';
  // Limit the number of road scanlines on tall phones and keep HUD text legible.
  let width=1200;
  if(phase==='racing'&&w>0&&h>0){
   width=h>w?Math.min(1200,Math.max(600,Math.round(w*1.5))):Math.min(2560,Math.max(1200,Math.round(675*w/h)));
  }
  if(canvas.width!==width)canvas.width=width;
  const height=adaptive&&w>0&&h>0?Math.max(1,Math.min(4096,Math.round(canvas.width*h/w))):625;
  if(canvas.height!==height)canvas.height=height;
  // Use the rendered dial size, including the mobile and controller layouts.
  canvas.dialClearance=h>0&&!instruments.hidden?Math.ceil((instruments.clientHeight+5)*height/h+.01*height):0;
  if(phase==='lobby'&&!maccas)renderOfflineRace(canvas,atlas,null,player.transmission,venue);
 }
 function setPhase(p){
  phase=p;root.dataset.phase=p;
  win.MMCDriveAudio?.phase(p==='racing',maccas&&p==='lobby');
  const racing=p==='racing';showFailures(null,true);
  top.hidden=racing;bottom.hidden=racing;
  controls.hidden=!racing;instruments.hidden=!racing;
  adders.hidden=true;
  coach.hidden=!licenceTest||!racing;
  parking.hidden=!maccas||p!=='lobby';canvas.hidden=maccas&&p==='lobby';
  if(maccas&&p==='lobby')parkInfo();
  onPhase?.(racing?'race':'offline-lobby');
  fitTrackView();renderRoster();
  if(p==='lobby')chat.scrollTop=chat.scrollHeight;
 }
 function positionDriverPopup(){
  if(!popupAnchor||!popupBox||driverOverlay.hidden)return;
  const r=root.getBoundingClientRect(),a=popupAnchor.getBoundingClientRect();
  if(!r.width||!r.height)return;
  // Bounding boxes can be transformed by the shared responsive scene; map
  // screen coordinates back to local CSS pixels before placing the popup.
  const w=root.clientWidth,h=root.clientHeight;
  const x=(a.left+a.width/2-r.left)*w/r.width,y=(a.top+a.height/2-r.top)*h/r.height;
  popupBox.style.left=x+'px';popupBox.style.top=y+'px';
  popupBox.style.maxWidth=Math.max(0,w-x-4)+'px';popupBox.style.maxHeight=Math.max(0,y-4)+'px';
  popupBox.style.setProperty('--driver-popup-height',popupBox.style.maxHeight);
 }
 let flipTimer=null;
 function laneBoard(parent,commit){
  const board=make(doc,'div','lane-board');parent.append(board);
  let pointing=false,committed=false,aborted=false;
  const pick=side=>{
   if(loading||closed||flipTimer!==null||committed)return;
   committed=true;commit(side);
  };
  const lanes=['left','right'].map(side=>{
   const b=button(board,side==='left'?'Left lane':'Right lane',e=>{if(!aborted||!e?.detail)pick(side)},'road-choice');
   b.dataset.side=side;b.setAttribute('aria-label',side==='left'?'Left lane':'Right lane');
   b.addEventListener('pointerenter',()=>{board.dataset.aim=side});
   b.addEventListener('focus',()=>{board.dataset.aim=side});
   b.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    aborted=false;pointing=true;b.setPointerCapture(e.pointerId);board.dataset.aim=side;
   });
   b.addEventListener('pointermove',e=>{
    if(!pointing||!b.hasPointerCapture(e.pointerId))return;
    const r=board.getBoundingClientRect();
    board.dataset.aim=e.clientX<r.left+r.width*.5?'left':'right';
   });
   b.addEventListener('pointercancel',()=>{pointing=false;aborted=true;delete board.dataset.aim});
   b.addEventListener('pointerup',e=>{
    if(!pointing||!b.hasPointerCapture(e.pointerId))return;
    pointing=false;
    const r=board.getBoundingClientRect();
    aborted=e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
    if(!aborted)pick(e.clientX<r.left+r.width*.5?'left':'right');
    else delete board.dataset.aim;
   });
   return b;
  });
  const coin=button(board,'Coin flip',flip,'lane-coin');
  const result=make(doc,'span','lane-result');result.setAttribute('role','status');board.append(result);
  coin.setAttribute('title','Flick up or tap to flip');
  let y=null;
  coin.addEventListener('pointerdown',e=>{
   if(e.isPrimary&&e.button===0){y=e.clientY;coin.setPointerCapture(e.pointerId)}
  });
  coin.addEventListener('pointercancel',()=>{y=null});
  coin.addEventListener('pointerup',e=>{if(y!==null&&y-e.clientY>=18)flip();y=null});
  function flip(){
   if(loading||closed||flipTimer!==null||committed)return;
   const side=Math.random()<.5?'left':'right';
   for(const b of [...lanes,coin])b.disabled=true;
   delete board.dataset.aim;board.dataset.flip='true';
   const ms=win.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:560;
   flipTimer=win.setTimeout(()=>{
    board.dataset.aim=side;board.dataset.flip='landed';
    result.textContent=side==='left'?'Heads · Left lane':'Tails · Right lane';
    flipTimer=win.setTimeout(()=>{flipTimer=null;if(!closed)commit(side)},640);
   },ms);
  }
 }
 function resetOverlays(){
  if(flipTimer!==null){win.clearTimeout(flipTimer);flipTimer=null}
  if(retryTimer!==null){win.clearTimeout(retryTimer);retryTimer=null;}
  for(const el of [overlay,driverOverlay]){el.hidden=true;el.replaceChildren();}
  popupAnchor=null;popupBox=null;
 }
 function modal(title,content,back=null,anchor=null){
  resetOverlays();const target=anchor?driverOverlay:overlay,box=make(doc,'div','offline-dialog');
  box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label',title);box.setAttribute('tabindex','-1');
  box.append(make(doc,'h2','',title));target.append(box);target.hidden=false;dialogBack=back;top.inert=true;bottom.inert=true;controls.inert=true;parking.inert=true;
  if(localCareer&&!anchor&&phase!=='racing'&&(!fromTown||phase==='results'))
   box.append(make(doc,'p','offline-notice',fromTown?'Saved on device. Sync starts when you leave.':'Offline · Changes save on this device. Sync pending.'));
  content(box);
  if(anchor){popupAnchor=anchor;popupBox=box;positionDriverPopup();}
  box.focus({preventScroll:true});
 }
 function dismiss(){
  resetOverlays();dialogBack=null;top.inert=false;bottom.inert=false;controls.inert=false;parking.inert=false;
  if(phase==='lobby'&&!queued&&!loading)driverButtons.find(([n])=>n.id===selected?.id)?.[1].focus({preventScroll:true});
 }

 const resizeLobby=()=>{fitTrackView();positionDriverPopup();};
 win.addEventListener('resize',resizeLobby);
 const layoutObserver=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resizeLobby):null;layoutObserver?.observe(view);
 function openDriver(n){
  if(phase!=='lobby'||loading||queued)return;
  const anchor=driverButtons.find(([driver])=>driver.id===n.id)?.[2];
  if(!anchor)return;
  selected=n;renderRoster();
  modal(n.name,box=>{
   box.children[0].className='offline-driver-popup-name';box.children[0].dataset.membership=n.isMember===true?'member':'free';
   // Use the same preview and opponent fitment as the car park.
   const preview=make(doc,'canvas','offline-driver-car-preview');
   preview.width=550;preview.height=310;preview.setAttribute('role','img');preview.setAttribute('aria-label',n.model+' — front three-quarter view');
   if(drawDriverCarPreview?.(preview,n.id,'strip',n.plate,visibleBuild(n.id,setup(n).build))===true)box.append(preview);
   box.append(make(doc,'p','',buildLabel(n)+repLabel(n)));
   const a=make(doc,'div','offline-actions');box.append(a);
   button(a,'Challenge',()=>chooseOpponent(n));button(a,'Close',dismiss);
  },dismiss,anchor);
 }
 function chooseOpponent(n){
  if(phase!=='lobby'||loading||queued||selected!==n)return;
  modal('Challenge '+n.name,box=>{
   box.append(make(doc,'p','',buildLabel(n)+repLabel(n)));
   box.append(make(doc,'p','offline-notice',localCareer?'Race for REP. Wear counts. No wager or public records.':'Offline heads-up · no cash wager, SC or public records.'));
   box.append(make(doc,'p','','Choose your lane'));
   const a=make(doc,'div','offline-actions');box.append(a);
   laneBoard(a,value=>acceptChallenge(n,value));
   box.append(controlsHelp);
   button(box,'Cancel',()=>openDriver(n));
  },()=>openDriver(n));
 }
 function acceptChallenge(n,value){
  if(closed||phase!=='lobby'||loading||queued||selected!==n)return;
  // The local NPC accepts the direct challenge immediately. Other NPCs are
  // not auto-matched and no fictitious public queue or wager is created.
  laneChoice=value;queued={opponent:n,laneChoice:value,state:'queued'};
  dismiss();renderRoster();
  message('Track',n.name+' accepted your challenge.');
  dispatchTimer=win.setTimeout(()=>{dispatchTimer=null;if(queued?.state==='queued'&&!closed)void start();},900);
 }
 function getControl(){
  if(frame?.lanes.find(l=>l.laneId===frame.myLane)?.shutdownHold)
   return {throttle:0,handbrake:1,footBrake:1,clutchPedal:1,nitrous:false};
  const held=new Set([...keys,...pointers.values()]);const input=win.MMCInput?.getState?.(),pad=input?.race??{},live=input?.controller?.index!=null;
  const b=input?.controller?.buttons??[],pressed=k=>held.has(k);
  const shutdown=!!frame?.lanes.find(l=>l.laneId===frame.myLane)?.finishOverlay;
  const digitalBrake=pressed('footBrake')||!shutdown&&live&&(!automatic?!!pad.manualBrake:launchButton.hidden&&Number(b[0])>.5);
  const up=quickShift==='upshift'||pressed('upshift')||!!pad.upshift,down=quickShift==='downshift'||pressed('downshift')||!!pad.downshift;
  const pedalAtShift=shiftClutch,shiftPresses=leverPresses;quickShift=null;shiftClutch=leverPresses=0;
  const footBrake=Math.max(digitalBrake?1:0,automatic||shutdown?(pad.clutch??0):0);
  const throttle=Math.max(pressed('throttle')?1:0,pad.throttle??0);
  const step=Number(up)-Number(down);
  if(automatic&&!manualAuto&&step!==rangeStep&&step&&!pendingRange)queueRangeStep(step>0?'upshift':'downshift');
  rangeStep=step;
  const direct=selectorKeys.filter(pressed);
  const range=direct.length>1?null:pendingRange;
  const assistReverse=touchReverse&&range==='selectReverse';
  touchReverse=false;
  pendingRange=null;
  const release=hasChute&&(deploy||live&&(Number(b[11])>.5||shutdown&&Number(b[0])>.5));
  deploy=false;
  if(waitForRB&&!pad.nitrous&&doc.hasFocus?.()!==false&&!doc.hidden)waitForRB=false;
  const nitrous=!adders.hidden&&!spray.hidden&&!spray.disabled&&
   (pressed('nitrous')||pressed('ShiftLeft')||pressed('ShiftRight')||!waitForRB&&!!pad.nitrous);
  const own=frame?.lanes?.find(l=>l.laneId===frame.myLane);
  const replacesHand=automatic&&!!own?.aftermarketAuto&&!shutdown;
  const holdBrake=pressed('handbrake')||pad.handbrake;
  const launch=!!(own?.atStage&&own.gear===1&&!launchButton.hidden&&!shutdown&&
    (pressed('launchButton')||pad.launch||(replacesHand&&pressed('handbrake'))));
  const c={transbrake:automatic&&launch,twoStep:!automatic&&launch,manualDeploy:release,autoArmed:hasChute,throttle,footBrake,nitrous,digitalBrake:!!digitalBrake,
   clutchPedal:automatic?0:shutdown?1:Math.max(pedalAtShift,pressed('clutchPedal')?1:0,pad.clutch??0),handbrake:!replacesHand&&holdBrake?1:0,
   shiftPresses,manualAuto,upshift:(!automatic||manualAuto)&&up,downshift:(!automatic||manualAuto)&&down,
   assistReverse,selectReverse:range==='selectReverse',selectNeutral:range==='selectNeutral',selectForward:range==='selectForward',
   heldDirections:Object.fromEntries(arrows.map(d=>[d,pressed(d)||heldPad.has(d)||
    (pendingArrows.has(d)&&pendingArrows.get(d)===currentCue()?.index)]))};
  pendingArrows.clear();
  return c;
 }
 function releaseAll(){
  pendingArrows.clear();heldPad.clear();
  // The controller layer masks held buttons while focus is lost.
  waitForRB=doc.hidden||doc.hasFocus?.()===false||!!win.MMCInput?.getState?.().race?.nitrous;
  touchReverse=false;quickShift=null;shiftClutch=padEdge=leverPresses=0;deploy=false;keys.clear();pointers.clear();pendingRange=null;rangeStep=0;directionHeld=false;reflectDriveControls(buttons,{});
 }
 function holdButton(parent,label,key,pedal=false){
  const b=make(doc,'button',pedal?'pedal':'',label);b.type='button';b.setAttribute('aria-label',label);buttons.set(key,b);skinDriveButton(doc,b,key);parent.append(b);
  b.addEventListener('pointerdown',e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{}pointers.set(e.pointerId,key);queueRange(key);if(key==='selectReverse')touchReverse=e.pointerType==='touch';b.dataset.held='true';});
  const release=e=>{pointers.delete(e.pointerId);b.dataset.held=String([...pointers.values()].includes(key));};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,release);
  b.addEventListener('keydown',e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();keys.add(key);if(!e.repeat)queueRange(key);b.dataset.held='true';}});
  b.addEventListener('keyup',e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();keys.delete(key);b.dataset.held='false';}});
  return b;
 }
 function updateAdders(own){
  const visible=phase==='racing'&&frame?.phase==='racing'&&!paused&&!frame.paused&&!licenceTest;
  adders.hidden=!visible||!own;
  const telemetry=own?.gauges;
  const notice=telemetry?.flame>.35?'Fire':telemetry?.brake<50?'Brake pressure':
    telemetry?.oilPsi<12&&own?.rpm>1000?'Oil pressure':telemetry?.coolant>121?'Overheating':
    telemetry?.volts<11?'Low voltage':telemetry?.knock>.38?'Knock':telemetry?.spark>.34?'Misfire':
    own?.fuelLitres<6?'Fuel '+own.fuelLitres.toFixed(1)+' L':'';
  serviceLamp.hidden=!visible||!notice;
  if(serviceLamp.textContent!==notice)serviceLamp.textContent=notice;
  serviceLamp.style.color='#ff9b75';
  const percent=own?.stressPct??0;
  const chassis=own?.chassisPct;
  frameLoad.hidden=!visible||chassis==null;
  if(!frameLoad.hidden){
   const label='Chassis '+chassis+'%';
   if(frameLoad.textContent!==label)frameLoad.textContent=label;
   frameLoad.style.color=chassis>=95?'#ff8074':chassis>=80?'#ffce71':'#c1ccd2';
  }
  if(own?.hasBoost)partNames.induction=own.supercharger?'Supercharger':'Turbo';
  const name=percent>=80?partNames[own?.stressPart]:'';
  warning.hidden=!visible||!name;
  if(warning.textContent!==(name||''))warning.textContent=name||'';
  warning.dataset.critical=String(percent>=95);
  if(load.textContent!==percent+'%'){
   load.textContent=percent+'%';
   const colour=percent>=100?'#ff5959':percent>=75?'#ffc052':'#7ee8bd';
   load.style.color=colour;
   stress.style.borderColor=colour;
   stress.style.background='linear-gradient(to right,'+colour+'33 '+Math.min(100,percent)+'%,transparent 0),#091119f5';
  }
  const scramble=own?.buttonMode==='boost';
  spray.hidden=!visible||(!own?.hasNitrous&&!scramble);
  gauge.hidden=!own?.hasNitrous;
  if(adders.hidden)return;
  boost.hidden=!own.hasBoost;
  if(own.hasBoost){
   const psi=values(own.boostPsi,1);
   if(pressure.textContent!==psi)pressure.textContent=psi;
  }

  if(spray.hidden)return;
  const hint=own.trigger??'Hold Shift / RB';
  gauge.title=hint;
  const fraction=Number.isFinite(own.nitrousRemaining)?Math.max(0,Math.min(1,own.nitrousRemaining)):0;
  const label=fraction===0?'EMPTY':fraction<.01?'<1%':Math.floor(fraction*100+1e-8)+'%';
  if(bottle.textContent!==label){
   bottle.textContent=label;
   gauge.setAttribute('aria-label','Nitrous · '+hint+' · '+label+' remaining');
   gauge.style.setProperty('--bottle',fraction*100+'%');
  }
  spray.setAttribute('aria-label',scramble?'Scramble boost · Shift / RB':'Nitrous · '+hint);
  spray.disabled=(!scramble&&!fraction)||!!own.shutdownHold||!!own.finishOverlay;
  spray.dataset.active=String(!!(scramble?own.scrambling:own.nitrousActive)&&!spray.disabled);
 }
 const deck=make(doc,'div','mmc-drive-deck');controls.append(deck);
 const gears=make(doc,'div','offline-gear mmc-selector');deck.append(gears);
 const pedals=make(doc,'div','mmc-pedal-box');deck.append(pedals);
 const launchLabel=automatic?'TRANSBRAKE':'2-STEP';
 const launchButton=holdButton(pedals,launchLabel,'launchButton');
 launchButton.className='mmc-launch-button';launchButton.hidden=true;
 launchButton.setAttribute('aria-label',launchLabel+' · Hold when staged');
 const handHint=make(doc,'span','mmc-hand-prompt','');
 const launchHint=make(doc,'small','','T');launchButton.append(launchHint);
 if(player.transmission==='manual'){holdButton(gears,'− Gear','downshift');holdButton(gears,'+ Gear','upshift');holdButton(pedals,'Clutch','clutchPedal',true);}
 holdButton(pedals,'Brake','footBrake',true);holdButton(pedals,'Throttle','throttle',true);const handButton=holdButton(pedals,'Handbrake','handbrake');
 handButton.append(handHint);
 if(automatic)pedals.append(launchButton);
 const modeButton=make(doc,'button','mmc-range','M');
 modeButton.type='button';modeButton.hidden=true;
 modeButton.setAttribute('aria-label','Toggle manual auto shifts · M / L3');
 modeButton.addEventListener('click',toggleAutoMode);
 if(automatic){
  for(const [label,key] of [['−','downshift'],['+','upshift']])holdButton(gears,label,key).hidden=true;
  gears.append(modeButton);
 }
 holdButton(gears,'R','selectReverse');
 holdButton(gears,'N','selectNeutral');
 holdButton(gears,automatic?'D':'1','selectForward');
 for(const k of selectorKeys){
  const b=buttons.get(k);if(!b)continue;
  b.title=k==='selectReverse'&&!automatic?'Tap for reverse. Forcing it under load adds gearbox wear.':k==='selectNeutral'?'Neutral':'Lift off and tap '+b.textContent+' while staging';
  b.setAttribute('aria-pressed',String(automatic&&k==='selectForward'));b.dataset.selected=String(automatic&&k==='selectForward');
  b.setAttribute('aria-label',k==='selectReverse'?'Reverse':k==='selectNeutral'?'Neutral':automatic?'Drive':'Forward');
 }
 const lever=hasChute?button(controls,'CHUTE',()=>{if(!paused&&phase==='racing')deploy=true},'works-chute'):null;
 if(lever){
  lever.title='Deploy parachute · P or right stick click · automatic at finish';
  controlsHelp.textContent+=' · Chute · P / right stick / A after finish. Auto at finish.';
 }
 const rangeNote=make(doc,'div','range-note','');rangeNote.hidden=true;rangeNote.setAttribute('role','status');deck.insertBefore(rangeNote,gears);
 let healthWorker=null,previousWear=0,warningUntil=0,shownGrind=0,clutchFlash=null;
 function clutchCue(own){
  const pedal=buttons.get('clutchPedal');if(!pedal)return;
  const active=!!own.shiftHint&&!paused;
  pedal.dataset.missed=String(active);
  if(!active){clutchFlash?.cancel();clutchFlash=null}
  const count=own.grindCount??0;
  if(active&&count>shownGrind&&!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   // Rapid taps extend a single subtle pulse. Avoid strobing at tap speed.
   if(clutchFlash?.playState==='running')clutchFlash.currentTime=110;
   else clutchFlash=pedal.animate?.([
    {filter:'drop-shadow(0 0 0px transparent)'},
    {filter:'drop-shadow(0 0 5px #ffb53c)',offset:.22},
    {filter:'drop-shadow(0 0 0px transparent)'}
   ],{duration:490,easing:'ease-out'});
  }
  shownGrind=count;
 }
 function reflectRange(){
  const own=frame.lanes?.find(l=>l.laneId===frame.myLane);updateAdders(own);if(!own)return;
  if(automatic){
   if(!own.aftermarketAuto||own.gear<=0||own.finishOverlay)manualAuto=false;
   modeButton.hidden=!own.aftermarketAuto||own.gear<=0||!!own.finishOverlay;
   modeButton.textContent=manualAuto?'D':'M';
   modeButton.setAttribute('aria-pressed',String(manualAuto));
   for(const k of ['downshift','upshift'])buttons.get(k).hidden=!manualAuto;
   for(const k of selectorKeys)buttons.get(k).hidden=manualAuto;
  }
  launchButton.hidden=!!own.finishOverlay||(automatic?!own.aftermarketAuto:own.twoStepRpm===0);
  handButton.hidden=automatic&&!launchButton.hidden;
  const holding=automatic?!!own.transbrakeActive:!!own.launchLimit;
  launchButton.dataset.ready=String(!!own.atStage&&own.gear===1);
  launchButton.dataset.active=String(holding);
  launchButton.setAttribute('aria-pressed',String(holding));
  if(healthWorker!==worker){healthWorker=worker;previousWear=0;warningUntil=0;shownGrind=0}
  clutchCue(own);
  if(own.hardReverseWear>previousWear){
   rangeNote.textContent='Hard reverse · '+((own.hardReverseWear-previousWear)*100).toFixed(1)+'% wear';
   previousWear=own.hardReverseWear;warningUntil=frame.clockS+1.5;
  }
  const warning=warningUntil>frame.clockS;
  rangeNote.hidden=!own.pendingRange&&!warning;
  if(!rangeNote.hidden&&!warning){
   const request=own.pendingRange==='selectReverse'?'R':own.pendingRange==='selectNeutral'?'N':automatic?'D':'1';
   rangeNote.textContent=own.waitingLift?'Lift off for '+request:request==='R'&&own.brakingForReverse?'Stopping for R':request==='R'||request==='N'||own.targetGear!=null?'Shifting to '+request:'Stopping for '+request;
  }
  if(!automatic&&!warning&&!own.pendingRange&&own.shiftHint){
   rangeNote.hidden=false;rangeNote.textContent='Press clutch to shift';
  }
  if(rangeNote.hidden&&(own.transbrakeActive||own.launchLimit||own.slippingClutch||manualAuto)){
   rangeNote.hidden=false;
   rangeNote.textContent=[manualAuto?'M'+own.gear:'',own.transbrakeActive?'TRANSBRAKE':own.slippingClutch?'CLUTCH SLIP':'',own.launchLimit?own.launchLimit+' RPM':''].filter(Boolean).join(' · ');
  }
  if(lever){
   const phase=own.canopies?.[0]?.phase??'packed';
   lever.disabled=phase!=='packed';
   lever.textContent=phase==='packed'?'CHUTE':phase==='collapsed'?'DOWN':phase==='failed'?'FAILED':phase==='open'?'OPEN':'OUT';
  }
  for(const k of selectorKeys){
   const b=buttons.get(k);if(!b)continue;
   if(!automatic&&k==='selectNeutral')b.hidden=!!frame.underway;
   const active=k===selectKey(own.gear);
   b.dataset.pending=String(own.pendingRange===k&&!active);b.dataset.selected=String(active);b.setAttribute('aria-pressed',String(active));
   const label=k==='selectReverse'?'R':k==='selectNeutral'?'N':automatic?'D':'1';
   const text=label+(own.pendingRange===k&&!active?'…':'');
   if(b.textContent!==text)b.textContent=text;
  }
 }
 const spray=holdButton(gears,'','nitrous'),bottle=make(doc,'strong','','100%');
 const gauge=make(doc,'div','mmc-boost mmc-bottle');
 gauge.append(make(doc,'span','','N₂O'),bottle);adders.append(gauge);
 spray.setAttribute('aria-label','Hold for nitrous · Shift / RB');
 spray.setAttribute('aria-keyshortcuts','Shift');
 spray.hidden=true;
 const qte=make(doc,'div','offline-gear mmc-qte-controls');controls.insertBefore(qte,deck);for(const [i,d] of arrows.entries())holdButton(qte,['↑','↓','←','→'][i],d);qte.hidden=true;
 const pauseButton=button(gears,'Pause',()=>togglePause(),'mmc-race-pause');
 // Display the binding the player actually uses. Ranges show the next
 // available direction, while manual mode uses the same inputs for gears.
 const padNames=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','↑','↓','←','→'];
 const defaultPad={throttle:7,clutch:6,nitrous:5,handbrake:4,upshift:1,downshift:2,bump:3,pause:9,launch:0,manualBrake:10};
 let promptKey='';
 function showBindings(sample){
  const c=sample?.controller,live=c?.index!=null;
  const race=sample?.bindings?.race??defaultPad;
  const own=frame?.lanes?.find(l=>l.laneId===frame.myLane);
  const range=currentRange(),after=!!own?.finishOverlay;
  const key=live?[c.mapping,...Object.values(race),range,after,manualAuto,own?.atStage,launchButton.hidden].join('|'):'none';
  if(promptKey===key)return;
  promptKey=key;
  const name=i=>c?.mapping==='raw'?'#'+i:padNames[i]??'#'+i;
  const tag=(b,index)=>{
   if(!b)return;
   if(!live||index==null)delete b.dataset.pad;
   else b.dataset.pad=name(index);
  };
  for(const [action,b] of buttons)tag(b,race[action]??dpad[action]);
  tag(buttons.get('clutchPedal'),after?null:race.clutch);
  tag(buttons.get('footBrake'),automatic||after?race.clutch:race.manualBrake);
  tag(modeButton,10);tag(lever,11);tag(pauseButton,race.pause);
  const launchReady=own?.atStage&&!launchButton.hidden&&range==='selectForward';
  tag(buttons.get('selectReverse'),!launchReady&&range!=='selectReverse'?race.bump:null);
  tag(buttons.get('selectNeutral'),range==='selectForward'&&automatic?race.downshift:range==='selectReverse'?(automatic?race.upshift:race.downshift):null);
  tag(buttons.get('selectForward'),range==='selectReverse'?race.bump:range==='selectNeutral'?race.upshift:null);
  handHint.hidden=!live;handHint.textContent=live?name(race.handbrake):'';
  launchHint.textContent=live?name(race.launch??0):'T';
  launchButton.setAttribute('aria-label',launchLabel+' · Hold '+launchHint.textContent+' when staged');
 }
 const shiftKey=code=>code==='ShiftLeft'||code==='ShiftRight';
 function keydown(e){
  if(phase!=='racing'){if(e.code==='Escape'&&!e.repeat&&dialogBack){e.preventDefault();e.stopImmediatePropagation();dialogBack();}return;}
  if(e.code==='Escape'&&!e.repeat){e.preventDefault();togglePause();return;}
  if(paused)return;
  if(e.code==='KeyM'&&!e.repeat){toggleAutoMode();return;}
  if(e.code==='KeyP'&&hasChute&&!e.repeat){e.preventDefault();deploy=true;return;}
  if(shiftKey(e.code)){
   if(!e.repeat&&!adders.hidden&&!spray.hidden&&!spray.disabled)keys.add(e.code);
   return;
  }
  const k=heldKeys[e.code];
  if(k&&(automatic||e.code!=='KeyD')){e.preventDefault();keys.add(k);if(!e.repeat){queueRange(k);queueRangeStep(k);}}
 }
 function keyup(e){const k=shiftKey(e.code)?e.code:heldKeys[e.code];if(k)keys.delete(k);}
 win.addEventListener('keydown',keydown,true);win.addEventListener('keyup',keyup,true);win.addEventListener('blur',releaseAll);
 let lastSave=0,lastReverse=0,saving=false;
 async function checkpoint(f){
  if(!f?.condition||!saveCondition||licenceTest||practice||coolingDown())return;
  lastSave=f.clockS;
  const token=request;
  try{await saveCondition(f.condition,f.clockS)}catch(e){
   if(!closed&&token===request){rememberQuota(e);info.textContent='Wear pending · retrying at finish';}
  }
 }
 async function settleWear(f,failed=null){
  if(saving||closed||practice)return;
  saving=true;paused=true;showFailures(null,true);loading=true;releaseAll();worker?.terminate();worker=null;
  function waitForSave(){
   saving=false;
   modal('Wear save pending',box=>{
    if(coolingDown())quotaNotice(box,'Retry save',()=>void settleWear(f,failed));
    else{
     box.append(make(doc,'p','',localCareer?'Check device storage. Your run is waiting to save.':'Check your connection. Your run is waiting to save.'));
     button(box,'Retry save',()=>void settleWear(f,failed));
    }
   });
  }
  if(coolingDown()){waitForSave();return;}
  try{
   await saveCondition(f.condition,f.clockS);
   if(maccas)lastCondition=f.condition;
   saving=loading=paused=false;
   if(closed)return;
   dismiss();
   if(failed)raceError(failed);else finishView(f);
  }catch(e){
   rememberQuota(e);waitForSave();
  }
 }
 const flush=()=>{if(phase==='racing'&&!saving&&!loading)checkpoint(frame)};
 win.addEventListener('pagehide',flush);
 const visibility=()=>{if(doc.hidden)flush();if(doc.hidden&&phase==='racing'&&!paused)togglePause();releaseAll();};doc.addEventListener('visibilitychange',visibility);
 // Paired races stop on the second measured pass. Let the last board
 // light up before the slip covers it. Never pause a live shutdown run.
 let boardTimer=null;
 function finishView(f){
  if(boardTimer!==null||scoreSaved)return;
  if(street||mode!=='driver'||f.phase!=='results'||f.result.cancelled||!canSeeFinishBoards(f)){
   showResult(f);return;
  }
  releaseAll();worker?.terminate();worker=null;paused=false;
  controls.hidden=true;instruments.hidden=true;dismiss();
  renderOfflineRace(canvas,atlas,f,player.transmission,venue,instruments);
  boardTimer=win.setTimeout(()=>{
   boardTimer=null;
   if(!closed&&frame===f)showResult(f);
  },2000);
 }
 function togglePause(){
  if(phase!=='racing'||!worker||saving)return;
  paused=!paused;showFailures(frame,paused);releaseAll();accum=0;worker.postMessage({type:'pause',paused});
  if(paused)win.MMCDriveAudio?.drive(null);
  updateAdders(frame?.lanes?.find(l=>l.laneId===frame.myLane));
  if(paused)modal('Paused',box=>{const a=make(doc,'div','offline-actions');box.append(a);button(a,'Resume',togglePause);button(a,'Abandon run',()=>{worker?.postMessage({type:'abort'});dismiss();});});
  else dismiss();
 }
 function storeRecord(f){
  // Device-local personal history only. Do not create or update any
  // Firestore profile, official leaderboard or economy data.
  const slip=f.result.slips.find(s=>s.laneId===f.myLane);if(!slip||!slip.finished)return;
  const row={etS:slip.etS,rtS:slip.rtS,trapMph:slip.trapMph,valid:f.phase==='results'&&!slip.dq&&!slip.crashed,mode};
  try{const k='mmc-offline-times:'+accountKey+':'+player.plate+':'+f.track.id,old=JSON.parse(win.localStorage.getItem(k)??'{}');win.localStorage.setItem(k,JSON.stringify({latest:row,best:row.valid&&(!old.best||row.etS<old.best.etS)?row:old.best??null}));}catch{}
 }
 function showResult(f){
  if(scoreSaved)return;scoreSaved=true;releaseAll();
  if(!street&&!licenceTest&&f.phase==='results')storeRecord(f);
  const mine=f.result.slips.find(x=>x.laneId===f.myLane);
  if(mine?.kickOut&&!street&&!licenceTest)onSafetyDQ?.(mine);
  clearQueue();setPhase('results');paused=false;
  if(practice){
   worker?.terminate();worker=null;
   const outcome=f.phase!=='results'||f.result.cancelled?'Run abandoned':f.result.winnerLaneId===f.myLane?'Win':'Loss';
   modal('Free practice · '+outcome,box=>{
    box.append(make(doc,'p','offline-notice','No cash, REP or wear saved.'));
    button(box,'Return to Macca’s',returnToParking);button(box,menuLabel,()=>close(mapDestination));
   },returnToParking);return;
  }
  if(licenceTest){
   const passed=licencePassed(f);
   if(passed)licenceTest.onPassed?.();
   modal(passed?'Practical test passed':'Practice again',box=>{
    box.append(make(doc,'p',passed?'offline-win':'offline-loss',passed?(licenceTest.alreadyLicensed?'Clean quarter-mile and safe stop. Your existing licence stays valid.':'Clean quarter-mile and safe stop. Return to VicRoads to claim your licence.'):'Finish a clean quarter-mile after green, then brake to a complete stop before the sand trap.'));
    if(!passed&&mine?.fouls?.length)box.append(make(doc,'p','offline-notice',mine.fouls.map(x=>x.reason==='breakage'?breakageLabel(f):x.reason.replaceAll('-',' ')).join(', ')));
    if(!passed&&f.reason)box.append(make(doc,'p','offline-notice',f.reason));
    box.append(make(doc,'p','offline-notice','No money, records or damage were saved.'));
    const a=make(doc,'div','offline-actions');box.append(a);
    if(!passed)button(a,'Retry test',()=>void start());button(a,'Return to VicRoads',()=>close('map'));
   });return;
  }
  pendingRep=classify(f,selected?.id);
  if(cashDays){void confirmCashResult(f);return;}
  if(maccas){void confirmMaccasResult(f.phase==='results'&&!f.result.cancelled&&f.result.winnerLaneId===f.myLane);return;}
  if(pendingRep&&saveRep){void confirmStrip(f,crypto.randomUUID());return;}
  renderStrip(f);
 }
 function showRep(box,receipt){
  const q=receipt?.rep;
  if(!q)return;
  ratings[q.opponent]=q.rivalAfter;
  rivals.delete(q.opponent);
  const delta=q.after-q.before;
  box.append(make(doc,'p',delta<0?'offline-loss':'offline-win',
   'REP '+(delta>0?'+':'')+delta+' · Total '+q.after+(q.penalty?' (−'+q.penalty+' driving)':'')+' · '+selected.name+' '+q.rivalAfter+' REP'));
 }
 async function confirmStrip(f,id){
  if(loading||closed)return;
  loading=settlementPending=true;
  modal('Saving REP',()=>{});
  try{
   const receipt=await saveRep(id,pendingRep);
   if(localCareer&&!receipt?.rep)throw Error('Waiting for a local REP receipt. Retry this result.');
   settlementPending=false;pendingRep=null;
   renderStrip(f,receipt);
  }catch(e){
   modal('Result not confirmed',box=>{box.append(make(doc,'p','',e.message));button(box,'Retry result',()=>void confirmStrip(f,id));},null);
  }finally{loading=false;}
 }
 function breakageLabel(f){
  if(!f?.result?.slips?.find(s=>s.laneId===f.myLane)?.fouls?.some(v=>v.reason==='breakage'))return '';
  if(f.condition?.coupler===0&&f.condition?.gearbox===0)return automatic?'Gearbox and converter failure':'Gearbox and clutch failure';
  if(f.condition?.coupler===0)return automatic?'Torque converter failure':'Clutch failure';
  if(f.condition?.gearbox===0)return 'Gearbox failure';
  const failed=f.lanes?.find(l=>l.laneId===f.myLane)?.stressFailure;
  if(['fault_emptyTank','fault_flatBattery'].includes(failed))return partNames[failed];
  if(partNames[failed])return partNames[failed]+' failure';
  return f.lanes?.find(l=>l.laneId===f.myLane)?.engineRunning===false?'Engine failure':'Mechanical failure';
 }
 function renderStrip(f,receipt){
  const mine=f.result.slips.find(x=>x.laneId===f.myLane);
  const summary=mode==='driver'?stripResultLine(f):null;
  const title=f.phase==='aborted'?f.reason??'Run abandoned':summary??(f.result.cancelled?'Staging cancelled':'Practice results');
  modal(title,box=>{
   if(summary&&f.phase==='results')box.children[0].className='offline-result-line';
   if(f.phase==='results'&&!f.result.cancelled){
    const table=make(doc,'table','offline-slip'),header=make(doc,'tr');for(const v of ['Driver','RT','ET','MPH'])header.append(make(doc,'th','',v));table.append(header);
    for(const s of f.result.slips){const tr=make(doc,'tr',s.dq?'offline-loss':s.laneId===f.result.winnerLaneId?'offline-win':'');for(const v of [s.driverName+(s.dq?' · DQ':''),values(s.rtS),values(s.etS),values(s.trapMph,2)])tr.append(make(doc,'td','',v));table.append(tr);}
    box.append(table);if(mine?.fouls.length)box.append(make(doc,'p','offline-loss',mine.fouls.map(x=>x.reason==='breakage'?breakageLabel(f):x.reason.replaceAll('-',' ')).join(', ')));
   }
   if(receipt?.rep)showRep(box,receipt);else box.append(make(doc,'p','offline-notice',localCareer?'No reward for this run. Wear counts.':'Offline result only. No official reward or public record.'));
   const a=make(doc,'div','offline-actions');box.append(a);
   if(selected)rivals.delete(selected.id);
   if(!mine?.kickOut)button(a,mode==='guest'?'Race again':'Rematch',()=>void start());
   button(a,mode==='guest'?localCareer?menuLabel:'Continue':'Return to lobby',()=>{if(mode==='guest'||mine?.kickOut)close(mapDestination);else{worker?.terminate();worker=null;frame=null;setPhase('lobby');dismiss();selected=null;renderRoster();}});
   if(mode!=='guest')button(a,menuLabel,()=>close(mapDestination));
   else if(!localCareer)button(a,'Return to garage',()=>close('garage'));
  });
  if(summary)appendLine(make(doc,'p','offline-result-line',summary));
 }
 async function confirmMaccasResult(won){
  if(closed||loading||practice||!entryPaid)return;
  loading=true;settlementPending=true;pendingResult=won;setPhase('results');
  modal('Confirming result',box=>box.append(make(doc,'p','','Saving race result…')));
  try{
   const receipt=await maccasWallet.result(eventId,won,pendingRep);
   checkReceipt(receipt,true);
   if(closed)return;settlementPending=false;pendingResult=null;entryPaid=false;
   modal(won?'WIN':'LOSS',box=>{
    box.children[0].className=won?'offline-win':'offline-loss';
    showRep(box,receipt);pendingRep=null;
    if(breakageLabel(frame))box.append(make(doc,'p','offline-loss',breakageLabel(frame)));
    box.append(make(doc,'p',won?'offline-win':'offline-loss',won?'+'+cashLabel(receipt.payout)+' won':selected.legacy?'−$10 stake':'$0 lost'));
    refreshParking(true);
    box.append(make(doc,'p','','Cash $'+receipt.profile.cash.toLocaleString('en-AU')));
    const a=make(doc,'div','offline-actions');box.append(a);button(a,'Return to Macca’s',returnToParking);button(a,menuLabel,()=>close(mapDestination));
   },returnToParking);
  }catch(e){
   if(!closed)modal('Result not confirmed',box=>{
    const retry=()=>void confirmMaccasResult(won);
    if(rememberQuota(e))quotaNotice(box,'Retry result',retry);
    else{box.append(make(doc,'p','',e.message));button(box,'Retry result',retry);}
   },null);
  }finally{loading=false;}
 }
 async function confirmCashResult(f){
  if(closed||loading)return;
  loading=settlementPending=true;const round=tournament.round,won=f.phase==='results'&&!f.result.cancelled&&f.result.winnerLaneId===f.myLane;pendingResult=won;
  modal('Confirming result',box=>box.append(make(doc,'p','','Saving Cash Days result…')));
  try{
   const receipt=await cashDaysWallet.result(eventId,round,won,pendingRep);
   checkReceipt(receipt,true);
   if(closed)return;
   settlementPending=false;tournament=settleCashDays(tournament,won);pendingResult=null;
   const champion=tournament.status==='champion';
   modal(won?'WIN':'LOSS',box=>{
    box.children[0].className=won?'offline-win':'offline-loss';
    showRep(box,receipt);pendingRep=null;
    if(breakageLabel(f))box.append(make(doc,'p','offline-loss',breakageLabel(f)));
    const incident=f.result.slips?.find(l=>l.laneId!==f.myLane)?.fouls?.find(v=>['breakage','red-light','centerline'].includes(v.reason));
    if(incident)box.append(make(doc,'p','',selected.name+(incident.reason==='breakage'?' broke down mid-pass.':incident.reason==='centerline'?' crossed the centre line.':' jumped the start.')));
    if(champion)box.append(make(doc,'p','offline-win','Cash Days champion — '+dollars(receipt.payout)+' won.'));
    else if(won)box.append(make(doc,'p','','Advance to the '+CASH_DAYS_ROUNDS[tournament.round].toLowerCase()+'.'));
    else box.append(make(doc,'p','offline-loss','Eliminated — $0 payout.'));
    const a=make(doc,'div','offline-actions');box.append(a);
    if(tournament.status==='active'){
     const next=cashDaysOpponent(tournament);
     box.insertBefore(make(doc,'p','','Next up · '+next.name+repLabel(next)),a);
    }
    if(tournament.status==='active')button(a,'Next: '+CASH_DAYS_ROUNDS[tournament.round],()=>{selected=cashDaysOpponent(tournament);info.textContent=tierAt(tournament.tier).name+' · '+dollars(tournament.pot??tierAt(tournament.tier).pot)+' · '+CASH_DAYS_ROUNDS[tournament.round];void start();});
    else button(a,'New tournament',()=>{tournament=createCashDays(player.driverName,Math.random,tournament.tier,undefined,ratings);eventId=null;entryPaid=false;entryDialog();});
    button(a,menuLabel,()=>close(mapDestination));
   });
  }catch(e){
   if(!closed)modal('Result not confirmed',box=>{
    box.append(make(doc,'p','',e.message));
    box.append(make(doc,'p','offline-notice','Retry to confirm the same heat without double charging or paying.'));button(box,'Retry result',()=>void confirmCashResult(f));
   });
  }finally{loading=false;}
 }
 function resumedEntry(){
  if(cashDays){
   info.textContent=tierAt(tournament.tier).name+' · '+dollars(tournament.pot??tierAt(tournament.tier).pot)+' · '+CASH_DAYS_ROUNDS[tournament.round];
   modal('Cash Days — entry paid',box=>{
    box.append(make(doc,'p','','Continue your '+CASH_DAYS_ROUNDS[tournament.round].toLowerCase()+'. Your entry fee has already been paid.'));
    button(box,'Continue '+CASH_DAYS_ROUNDS[tournament.round],()=>void start());button(box,menuLabel,()=>close(mapDestination));
   });
  }else if(maccas){
   modal('Macca’s — challenge saved',box=>{box.append(make(doc,'p','',selected.legacy?'Your $10 stake is already paid. Continue your challenge.':'Free entry · Win '+cashLabel(bookedPrize)));button(box,'Continue race',()=>void start());button(box,'Forfeit and return',()=>void confirmMaccasResult(false));});
  }
 }
 function entryDialog(){
  const tier=tierAt(tournament.tier);
  selected=cashDaysOpponent(tournament);info.textContent=tier.name+' · '+dollars(tier.pot)+' pot';
  modal('Cash Days',box=>{
   const choices=make(doc,'div','cd-tiers');box.append(choices);
   for(const t of TIERS){
    const pick=button(choices,t.name,()=>{
     if(loading||entryPaid||!available(t,ratings)||t.index===tier.index)return;
     tournament=createCashDays(player.driverName,Math.random,t.index,undefined,ratings);eventId=null;entryDialog();
    });
    pick.disabled=!available(t,ratings);pick.setAttribute('aria-pressed',String(!pick.disabled&&t.index===tier.index));
    const count=qualified(t).length;
    const reason=count<7?count+'/7 qualified'+(t.index===3?' under 6 s':''):'Not enough eligible drivers';
    pick.append(make(doc,'small','',t.label+' · '+dollars(t.fee)+(pick.disabled?' · '+reason:'')));
   }
   if(!selected||!available(tier,ratings)){
    info.textContent='No races available';
    box.append(make(doc,'p','offline-notice','No races available. No cage required.'));
    button(box,menuLabel,()=>close(mapDestination));return;
   }
   const quote=stakes(tier.index);
   Object.assign(tournament,quote);
   box.append(make(doc,'p','','8 drivers · Winner takes '+dollars(quote.pot)+' · No cage required'));
   const note=make(doc,'p','offline-notice','Quarter-final vs '+selected.name+repLabel(selected)+' · Launch on the flashlight. Leaving forfeits entry.');
   box.append(note);
   const a=make(doc,'div','offline-actions');box.append(a);
   const enter=button(a,'Enter '+dollars(quote.fee),()=>{if(!enter.disabled)void start()});
   const balance=cashDaysWallet.balance?.();
   try{stakes(tier.index,quote.fee,balance)}
   catch(e){
    enter.disabled=true;
    note.textContent=Number.isFinite(balance)&&balance<quote.fee?dollars(quote.fee-balance)+' more needed to enter.':e.message;
   }
   button(a,menuLabel,()=>close(mapDestination));
  },()=>close(mapDestination));
 }
 function raceError(message){
  if(maccas&&frame&&entryPaid){scoreSaved=true;releaseAll();void confirmMaccasResult(false);return;}
  clearQueue();setPhase('lobby');
  modal('Race unavailable',box=>{box.append(make(doc,'p','',message));if(street||licenceTest)button(box,licenceTest?'Retry test':practice?'Retry practice':'Retry race',()=>void start(practice));button(box,'Back',maccas?(entryPaid?()=>void confirmMaccasResult(false):returnToParking):cashDays||licenceTest?()=>close(mapDestination):dismiss);});
 }
 async function start(free=false){
  if(closed||loading||settlementPending||phase==='racing'||(mode==='driver'&&!selected))return;
  if(free&&!canPractice())return;
  if(!free&&coolingDown()){showEntryLimit();return;}
  practice=free;
  win.MMCDriveAudio?.prepare();
  if(mode==='driver'&&!street&&!queued){queued={opponent:selected,laneChoice,state:'queued'};}
  loading=true;renderRoster();modal('Preparing race',box=>box.append(make(doc,'p','','Loading car and inspection…')));
  const token=++request;
  let checking=maccas&&!practice&&!!readService;
  try{
   // Refresh wear before every round and rematch.
   const latest=practice?practiceService:readService?await readService():player.service;
   checking=false;
   if(closed||token!==request)return;
   if(maccas&&!practice)practiceService=latest;
   if(cashDays&&!entryPaid){
    if(!available(tierAt(tournament.tier),ratings)||!selected)throw Error('No races available');
    eventId??=cashDaysWallet.makeId();
    const {createOfflineRace}=await import('./offline-race-v1.18.0.mjs');
    createOfflineRace({player:{...player,service:latest},opponentId:selected.id,laneChoice,mode,venue,rival:rivalFor()});
    if(closed||token!==request)return;
    checkReceipt(await cashDaysWallet.enter(eventId,tournament.tier,tournament.fee));
    if(closed||token!==request)return;
    entryPaid=true;
   }
   if(maccas&&!entryPaid&&!practice){
    eventId??=maccasWallet.makeId();
    // Validate the exact race configuration before debiting the account.
    const {createOfflineRace}=await import('./offline-race-v1.18.0.mjs');
    createOfflineRace({player:{...player,service:latest},opponentId:selected.id,laneChoice,mode,venue,rival:rivalFor()});
    checking=true;
    checkReceipt(await maccasWallet.enter(eventId,selected.id,bookedPrize));
    checking=false;
    if(closed||token!==request)return;
    entryPaid=true;parkInfo();
   }
   if(maccas&&!practice)practiceService=null; // New wear requires another inspection.
   worker?.terminate();worker=new Worker(new URL('./offline-race-worker-v1.18.0.mjs',import.meta.url),{type:'module'});
   pendingRep=null;lastSave=lastReverse=0;frame=null;manualAuto=false;busy=true;paused=false;scoreSaved=false;accum=0;lastTime=0;releaseAll();
   // Race receipts retain catalogue ids. Keep this choice out of the physics worker.
   const hidden=hiddenKit(player.modelId,player.plate);
   const conceal=hidden&&player.upgrades?.some(p=>(p.catalogId??p.id)===hidden);
   worker.onmessage=({data})=>{
    if(closed||token!==request||boardTimer!==null||scoreSaved||!worker)return;
    busy=false;
    if(data.type==='error'){worker.terminate();worker=null;if(frame?.condition&&saveCondition&&!practice)void settleWear(frame,data.message);else raceError(data.message);return;}
    if(data.type==='frame'){
     frame=data.frame;
     if(conceal){
      const own=frame.lanes.find(l=>l.laneId===frame.myLane);
      if(own?.appearance)own.appearance.hideInduction=true;
     }
     reflectRange();showFailures(frame,paused);
     win.MMCDriveAudio?.drive(paused?null:frame);
     if(frame.condition&&saveCondition&&!licenceTest&&!practice){
      const reverse=frame.lanes.find(l=>l.laneId===frame.myLane)?.hardReverseWear??0;
      if(frame.phase!=='racing'){void settleWear(frame);return}
      if(reverse>lastReverse||frame.clockS-lastSave>=5||frame.paused)checkpoint(frame);
      lastReverse=reverse;
     }
     if(frame.phase!=='racing')finishView(frame);
    }
   };
   worker.onerror=()=>{
    if(closed||token!==request||scoreSaved||!worker)return;
    busy=false;worker.terminate();worker=null;
    if(frame?.condition&&saveCondition&&!practice)void settleWear(frame,'Run interrupted.');
    else raceError('The local race worker could not start.');
   };
   await win.MMCDriveAudio?.silent();if(closed||token!==request)return;
   if(queued)queued.state='active';setPhase('racing');dismiss();
   worker.postMessage({type:'start',config:{player:{...player,paint:savedFinish(player.modelId,player.plate),tint:savedTint(player.modelId,player.plate),service:latest},opponentId:mode==='guest'?null:selected.id,rival:rivalFor(),laneChoice,coinBit:laneChoice==='coin'&&Math.random()>=.5?1:0,randomUnit:Math.random(),mode,venue,licenceTraining:!!licenceTest}});
  }catch(e){
   if(closed||token!==request)return;
   clearQueue();setPhase('lobby');
   if(checking&&rememberQuota(e)){showEntryLimit();return;}
   if(practice){raceError(e.message);return;}
   modal('Unable to start race',box=>{box.append(make(doc,'p','',e.message));if(street||licenceTest)button(box,licenceTest?'Retry test':'Retry entry / race',()=>void start());button(box,'Back',maccas?(entryPaid?()=>void confirmMaccasResult(false):returnToParking):cashDays||licenceTest?()=>close(mapDestination):dismiss);});
  }
  finally{loading=false;renderRoster();}
 }
 function tick(now){
  if(closed)return;
  if(lastTime>0&&phase==='racing'&&!paused)accum=Math.min(.25,accum+(now-lastTime)/1000);
  lastTime=now;
  if(phase==='racing'&&boardTimer===null){
   if(licenceTest){const [title,copy]=licenceCoach(frame,player.transmission);if(coachTitle.textContent!==title)coachTitle.textContent=title;if(coachCopy.textContent!==copy)coachCopy.textContent=copy;}
   const sample=win.MMCInput?.getState?.();sampleArrows(sample?.controller);showBindings(sample);
   const pad=sample?.race??{},p=!!pad.pause;if(p&&!pauseEdge)togglePause();pauseEdge=p;
   const modeDown=Number(sample?.controller?.buttons?.[10])>.5;
   if(modeDown&&!modeEdge)toggleAutoMode();
   modeEdge=modeDown;
   if((!automatic||manualAuto)&&!paused){
    const change=Number(!!pad.upshift)-Number(!!pad.downshift);
    if(change&&change!==padEdge)queueRange(change>0?'upshift':'downshift',pad);
    if(quickShift&&pad.clutch)queueRange('clutchPedal',pad);
    padEdge=change;
   }
   // Capture the Y/bump edge even while the last worker step is busy.
   const mine=frame?.lanes?.find(l=>l.laneId===frame.myLane);
   // Reserve the staged launch window for the launch control.
   const preparingLaunch=mine?.gear===1&&!launchButton.hidden&&mine.atStage;
   if(!paused&&pad.bump&&!directionHeld&&mine?.canToggleDirection&&!preparingLaunch)
    queueRange(currentRange()==='selectReverse'?'selectForward':'selectReverse');
   directionHeld=!!pad.bump;
   if(worker&&!busy&&!paused&&accum>=.016){const elapsedS=Math.min(.05,accum);accum-=elapsedS;busy=true;const input=getControl();reflectDriveControls(buttons,input);worker.postMessage({type:'step',controls:input,elapsedS});}
   qte.hidden=!frame?.lanes?.find(l=>l.laneId===frame.myLane)?.qte;pauseButton.textContent=paused?'Resume':'Pause';
  }
  if(frame&&phase!=='lobby')renderOfflineRace(canvas,atlas,frame,player.transmission,venue,instruments);
  raf=win.requestAnimationFrame(tick);
 }
 function close(destination){
  if(!closed&&!loading&&!settlementPending&&retryTimer!==null)win.clearTimeout(retryTimer);
  if(closed||loading||settlementPending)return;win.removeEventListener('pagehide',flush);closed=true;win.MMCDriveAudio?.phase(false);request++;if(boardTimer!==null)win.clearTimeout(boardTimer);if(dispatchTimer!==null)win.clearTimeout(dispatchTimer);worker?.terminate();win.cancelAnimationFrame(raf);win.removeEventListener('keydown',keydown,true);win.removeEventListener('keyup',keyup,true);win.removeEventListener('blur',releaseAll);win.removeEventListener('resize',resizeLobby);layoutObserver?.disconnect();doc.removeEventListener('visibilitychange',visibility);resetOverlays();root.remove();onExit?.(destination);
 }
 exit.addEventListener('click',()=>{if(phase==='racing')togglePause();else if(maccas&&entryPaid&&phase==='lobby')void confirmMaccasResult(false);else close(mapDestination);});
 setPhase('lobby');raf=win.requestAnimationFrame(tick);
 if(entryPaid&&pendingResult!==null){setPhase('results');if(maccas)void confirmMaccasResult(pendingResult);else void confirmCashResult({phase:'results',myLane:'left',result:{cancelled:false,winnerLaneId:pendingResult?'left':'right'}});}else if(entryPaid){resumedEntry();}else if(licenceTest){modal('Licence practical test',box=>{box.append(make(doc,'p','','Complete a clean solo quarter-mile and stop safely. Follow the instructor at the top of the screen.'));box.append(controlsHelp);box.append(make(doc,'p','offline-notice','Free retries. Training car only — your own car and balance stay untouched.'));const a=make(doc,'div','offline-actions');box.append(a);button(a,'Start test',()=>void start());button(a,'Return to VicRoads',()=>close('map'));});}else if(cashDays){entryDialog();}else if(mode==='guest'){modal('Solo practice',box=>{box.append(make(doc,'p','',player.transmission==='manual'?'Tap F for first. Tap R for reverse. Forcing it causes wear. Controller Y toggles direction.':'Lift off and tap R to reverse or D to go forward. Controller Y toggles direction.'));box.append(make(doc,'p','offline-notice','Wear and damage save. No rewards. '+OFFLINE_CALIBRATION_NOTICE));const a=make(doc,'div','offline-actions');box.append(a);button(a,'Start',()=>void start());button(a,localCareer?menuLabel:'Back to map',()=>close(mapDestination));});}
 return {close,
  outside(){
   // Only dismiss settled menus. Never abandon a pass or forfeit an entry.
   if(closed||loading||settlementPending||phase==='racing'||entryPaid&&(!cashDays||tournament.status==='active'))return;
   if(dialogBack)dialogBack();
   else if(phase==='lobby'&&(mode==='guest'||licenceTest)||phase==='results')close(mapDestination);
  },
  isRaceActive:()=>phase==='racing',
  isUpdateBusy:()=>loading||(!street&&settlementPending),
  getUpdateResume(){
   if(phase==='racing'||loading)throw Error('Race or transaction is active');
   const base={venue,licenceTest:!!licenceTest,modelId:player.modelId,transmission:player.transmission,...(localCareer?{localCareer:true,plate:player.plate}:{})};
   if(entryPaid&&(cashDays&&tournament.status==='active'||maccas&&selected)){
    return {...base,paid:true,eventId,laneChoice,...(cashDays?{tournament}:{opponentId:selected.id,rival:rivalFor()}),pendingWin:pendingResult,pendingRep,bookedPrize};
   }
   return base;
  },
  back(){if(phase==='racing')togglePause();else if(dialogBack)dialogBack();else if(!overlay.hidden&&loading||settlementPending)return;else if(maccas&&entryPaid&&phase==='lobby')void confirmMaccasResult(false);else close(mapDestination);}};
}
