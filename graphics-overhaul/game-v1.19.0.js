'use strict';
const VERSION='1.19.0',A='graphics-overhaul/assets/',L=A+'locations/',H=L+'town-map/icons/home/';
const cars=[];
const $=id=>document.getElementById(id),game=$('game'),bg=$('bg'),car=$('car'),canvas=car.querySelector('canvas'),home=$('home'),homeImage=home.querySelector('img'),keys=$('keys'),sky=$('sky-exit'),collectionBack=$('collection-back'),collectionSelect=$('collection-select'),shelves=$('shelves');let state=null,scene='choose',busy=false,selected=null,buttonTimer=0,highlighted=null,vehicleRegistration=null,registrationState='loading',transmissionCar=null,transmissionChoice=null,serviceSelection='vehicle',oilServiceMessage='',componentServiceMessage='',componentChoice=null,plugGapDraft=null,plugHeatDraft=null,plugGapMessage='',timingDraft=null,timingMessage='',tuneServiceMessage='';
let fleet=[],showroom,vehicleArt;
window.addEventListener('mmc-fleet',({detail})=>{
 fleet=detail.cars;
 state=detail.profile;vehicleRegistration=detail.active;registrationState='ready';hud();
});
const STARTER_GARAGE='mum-and-dads-garage';
const GARAGE_CAPACITIES=Object.freeze({[STARTER_GARAGE]:2});
function garageStorageStatus(ownedCount,garageId=STARTER_GARAGE){
 const capacity=GARAGE_CAPACITIES[garageId];
 if(!Object.hasOwn(GARAGE_CAPACITIES,garageId)||!Number.isSafeInteger(ownedCount)||ownedCount<0)throw Error('Invalid garage storage');
 return Object.freeze({garageId,capacity,occupied:ownedCount,available:Math.max(0,capacity-ownedCount),full:ownedCount>=capacity});
}
function canStoreCars(ownedCount,incoming=1,garageId=STARTER_GARAGE){
 if(!Number.isSafeInteger(incoming)||incoming<1)throw Error('Invalid incoming car count');
 const storage=garageStorageStatus(ownedCount,garageId);
 return incoming<=storage.available;
}
// Queries are silent. Every actual attempt goes through this guard.
function requestGarageSpace(ownedCount,incoming=1,garageId=STARTER_GARAGE){
 if(canStoreCars(ownedCount,incoming,garageId))return true;
 const storage=garageStorageStatus(ownedCount,garageId);
 if(storage.full&&garageId===STARTER_GARAGE&&storage.capacity===2){
  const phone=$('mum-phone');
  $('mum-time').textContent=new Date().toLocaleTimeString('en-AU',{hour:'2-digit',minute:'2-digit',hour12:false});
  if(!phone.open)phone.showModal();
  $('phone-close').focus({preventScroll:true});
 }
 return false;
}
function requireGarageSpace(ownedCount,incoming=1,garageId=STARTER_GARAGE){
 if(!requestGarageSpace(ownedCount,incoming,garageId))throw Error('Garage full — no free parking space.');
}
$('phone-close').addEventListener('click',()=>$('mum-phone').close());
function ownedStarterCount(){return fleet.length||(state?.id?1:0);}
window.MMCGarage=Object.freeze({
 getStatus:()=>garageStorageStatus(ownedStarterCount()),
 canStoreCars,requestGarageSpace,requireGarageSpace
});
function loadImage(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Missing artwork: '+url));im.src=url;});}

let hardwareArt;
const packedChutes=new Map(),garageBuilds=new Map();
async function refreshGaragePacks(){
 const current=selected;
 if(!current||!window.MMCAccount.garageChutes)return;
 try{
  const {plate,id,count,work,fitted,engineId,damage}=await window.MMCAccount.garageChutes();
  if(selected!==current||id!==current.id||scene!=='garage')return;
  packedChutes.set(plate,count);
  garageBuilds.set(plate,{...vehicleArt.visibleBuild(id,{plate,work,fitted,engineId}),damage});
  if(!busy)drawGarage(canvas,current,0,0,count);
 }catch(error){console.warn('Rear equipment unavailable',error.message)}
}
function draw(target,c,angle=0,omega=0){
 vehicleArt.profile(target,c,garageBuilds.get(plateLabel(c)),angle,omega,vehicleArt.savedFinish(c.id,plateLabel(c)),vehicleArt.savedTint(c.id,plateLabel(c)));
}
function drawFrontPreview(cv,c){
 const label=plateLabel(c);
 vehicleArt.preview(cv,{id:c.id,finish:vehicleArt.savedFinish(c.id,label),tint:vehicleArt.savedTint(c.id,label),appearance:garageBuilds.get(label),plate:/^[A-Z]{3}-[0-9]{3}$/.test(label)?label:''});
}
function drawDriverCarPreview(cv,modelId,location,plate,appearance){
 const c=cars.find(car=>car.id===modelId);
 if(!c)return false;
 vehicleArt.preview(cv,{atNight:location==="maccas",id:c.id,plate,appearance,finish:vehicleArt.savedFinish(c.id,plate),tint:vehicleArt.savedTint(c.id,plate)});
 return true;
}
/* Garage-only composition. Use a single tyre-contact plane across car sizes,
   with the approved closer placement and lighting/reflection layers. */
const GARAGE={parkX:52,offscreenX:-50,width:86,ground:91.3,canvasHeight:390};
function garageLayout(c){
 const ground=Math.max(...c.axles.map(([,y])=>y+c.diameter/2));
 const width=GARAGE.width*c.scale;
 return {ground,width,top:GARAGE.ground-ground*width*1.5/635};
}
function garageCanvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv;}
function shadeEllipse(ctx,x,y,rx,ry,rgb,alpha){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,'rgba('+rgb+','+alpha+')');
 g.addColorStop(.48,'rgba('+rgb+','+alpha*.7+')');
 g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function garageEffects(c){
 if(c.garageEffects)return c.garageEffects;
 const {ground}=garageLayout(c), shadow=garageCanvas(635,GARAGE.canvasHeight), sc=shadow.getContext('2d');
 shadeEllipse(sc,317.5,ground-13,635*.5,40,'25,18,22',.64);
 shadeEllipse(sc,317.5,ground-17,635*.435,26,'20,16,18',.88);
 for(const [x,y] of c.axles){
  const bottom=y+c.diameter/2;
  shadeEllipse(sc,x,bottom+.3,41,9.8,'20,16,17',.90);
  shadeEllipse(sc,x,bottom+.8,15,3.1,'13,10,12',.86);
 }
 const lit=garageCanvas(635,310),lc=lit.getContext('2d'),reflection=garageCanvas(635,90),rc=reflection.getContext('2d');
 const light=lc.createLinearGradient(0,20,0,300);
 light.addColorStop(0,'rgba(255,211,163,0.12)');light.addColorStop(.32,"#fff9df44");light.addColorStop(.40,'rgba(255,207,162,0.045)');
 light.addColorStop(.62,'rgba(55,40,50,0.025)');light.addColorStop(1,'rgba(37,26,28,0.19)');
 const fade=rc.createLinearGradient(0,0,0,56);
 fade.addColorStop(0,'rgba(0,0,0,0.70)');fade.addColorStop(.35,'rgba(0,0,0,0.32)');fade.addColorStop(1,'rgba(0,0,0,0)');
 return c.garageEffects={ground,shadow,lit,lc,reflection,rc,light,fade};
}
function drawGarage(target,c,angle=0,omega=0,count=packedChutes.get(plateLabel(c))??0){
 const {ground,shadow,lit,lc,reflection,rc,light,fade}=garageEffects(c);
 const gear=garageBuilds.get(plateLabel(c));
 if(gear)vehicleArt.profile(lit,c,gear,angle,omega,vehicleArt.savedFinish(c.id,plateLabel(c)),vehicleArt.savedTint(c.id,plateLabel(c)));else draw(lit,c,angle,omega);
 const mount=count||gear?.bars?(c.packAnchor??=hardwareArt.garageMount(c)):null;
 const dx=mount?Math.max(0,(gear?.bars?111:32)-mount.x):0,scale=1-dx/635;
 if(mount){
  // Transform shadow, wheels and reflection together about the contact line.
  const shell=garageCanvas(635,310);shell.getContext('2d').drawImage(lit,0,0);
  lc.clearRect(0,0,635,310);lc.save();lc.translate(dx,ground);lc.scale(scale,scale);lc.translate(0,-ground);
  lc.drawImage(shell,0,0);
  const anchor=vehicleArt.packPosition(c,gear,mount);
  if(gear?.bars)vehicleArt.sideBars(lc,anchor.x,ground,c.diameter,dx/scale,anchor.y);
  hardwareArt.drawGaragePacks(lc,anchor,count);lc.restore();
 }
 lc.save();lc.globalCompositeOperation='source-atop';lc.fillStyle=light;lc.fillRect(0,0,635,310);lc.restore();
 rc.clearRect(0,0,635,90);rc.save();rc.scale(1,-.31);rc.translate(0,-ground);rc.drawImage(lit,0,0);rc.restore();
 rc.save();rc.globalCompositeOperation='destination-in';rc.fillStyle=fade;rc.fillRect(0,0,635,90);rc.restore();
 const ctx=target.getContext('2d');ctx.clearRect(0,0,635,GARAGE.canvasHeight);
 ctx.save();ctx.globalAlpha=.4;if('filter' in ctx)ctx.filter='blur(1.8px)';ctx.drawImage(reflection,0,ground);ctx.restore();
 ctx.save();ctx.translate(dx,ground);ctx.scale(scale,scale);ctx.translate(0,-ground);
 ctx.drawImage(shadow,0,0);ctx.restore();ctx.drawImage(lit,0,0);
}
function parkGarage(c){
 const layout=garageLayout(c);
 car.style.setProperty('--car-width',layout.width+'%');car.style.top=layout.top+'%';car.style.left=GARAGE.parkX+'%';drawGarage(canvas,c);
}
/* Living garage: the actual wall clock and ambient layers sit behind the car.
   Keep the established road plane, paint/wheel sprites and all game rules. */
let garageClockTimer=null;
function paintGarageClock(now=new Date()){
 const clock=$('garage-clock-face');if($('garage-life').hidden||document.hidden)return;
 const ctx=clock.getContext('2d'),w=clock.width,r=w/2;
 ctx.clearRect(0,0,w,w);ctx.save();ctx.translate(r,r);
 const sec=now.getSeconds(),mins=now.getMinutes()+sec/60,hours=(now.getHours()%12)+mins/60;
 function hand(turn,length,width,color,tail=0){
  ctx.save();ctx.rotate(turn*Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=width*r;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,tail*r);ctx.lineTo(0,-length*r);ctx.stroke();ctx.restore();
 }
 hand(hours/12,.48,.083,'#292321');hand(mins/60,.70,.056,'#292321');hand(sec/60,.78,.022,'#9c3a2a',.17);
 ctx.fillStyle='#332b27';ctx.beginPath();ctx.arc(0,0,r*.055,0,Math.PI*2);ctx.fill();ctx.restore();
}
function syncGarageLife(){
 const visible=scene==='garage'||scene==='collection'||game.dataset.workshopOverlay==='garage';
 $('garage-life').hidden=!visible;paintGarageClock();
 if(visible&&garageClockTimer===null)garageClockTimer=setInterval(paintGarageClock,1000);
 else if(!visible&&garageClockTimer!==null){clearInterval(garageClockTimer);garageClockTimer=null;}
}
let engineUI=null,engineCatalog;
function renderGarageHub(){
 const visible=scene==='garage'&&!!state&&!!selected&&licenceLicensed;
 $('garage-hub').hidden=!visible;
 engineUI?.syncStand();
 if(!visible)return;
 if(!busy)void refreshGaragePacks();
 $('garage-active-name').textContent=selected.name;
 $('garage-active-meta').textContent=(state.transmission==='manual'?'Manual':'Automatic')+' · '+ownedStarterCount()+'/'+GARAGE_CAPACITIES[STARTER_GARAGE]+' garage spaces';
 for(const id of ['garage-cars-action','garage-service-action','garage-town-action'])$(id).disabled=busy||!!buttonTimer;
}
function onGarageHubAction(id,hotspot){
 $(id).addEventListener('click',()=>{if(scene==='garage'&&state&&licenceLicensed&&!busy&&!buttonTimer)$(hotspot).click();});
}
onGarageHubAction('garage-cars-action','keys');onGarageHubAction('garage-service-action','car-service');onGarageHubAction('garage-town-action','sky-exit');
document.addEventListener('visibilitychange',()=>{if(!document.hidden)paintGarageClock();});
function validTransmission(value){return value==='automatic'||value==='manual';}
function validSave(s){return s&&cars.some(c=>c.id===s.id)&&Number.isFinite(s.cash)&&Number.isFinite(s.rep)&&(!Object.hasOwn(s,'transmission')||validTransmission(s.transmission));}
function read(){const profile=window.MMCAccount.getProfile();if(profile===null)return null;if(!validSave(profile))throw Error('Invalid saved account profile');return profile;}
function status(s=''){$('message').textContent=s;}
// Account actions commit to the local garage before returning a balance.
function hud(profile=state){
  $('money').textContent=profile?'$'+profile.cash.toLocaleString('en-AU'):'$ —';$('rep').textContent=profile?'REP '+profile.rep:'REP —';$('version').textContent='V'+VERSION;}
function ownedCars(){
 return state?(fleet.length?fleet.map(v=>cars.find(c=>c.id===v.modelId)):cars.filter(c=>c.id===state.id)):[];
}
function makeCarCard(c,label,action){
 const b=document.createElement('button');b.type='button';b.className='choice';
 b.dataset.car=c.id;b.setAttribute('aria-label',label+' '+c.name);
 const cv=document.createElement('canvas');cv.width=635;cv.height=310;drawFrontPreview(cv,c);
 const name=document.createElement('span');name.textContent=c.name;b.append(cv,name);b.onclick=action;return b;
}
function renderTransmissionLabel(id,c){
 const node=$(id),value=state&&c&&state.id===c.id?state.transmission:fleet.find(v=>v.modelId===c?.id)?.transmission;
 node.hidden=!validTransmission(value);
 node.textContent=validTransmission(value)?value==='automatic'?'Automatic':'Manual':'';
}
function plateLabel(c){
 if(vehicleRegistration&&c&&vehicleRegistration.modelId===c.id)return vehicleRegistration.plate;
 const parked=fleet.find(v=>v.modelId===c?.id);if(parked)return parked.plate;
 return registrationState==='error'?'Unregistered':'Registering…';
}
function makePlateLabel(c){
 const plate=document.createElement('span');plate.className='vehicle-plate';
 const tag=document.createElement('small');tag.textContent='MMC';
 const value=document.createElement('strong');value.dataset.plateModel=c.id;value.textContent=plateLabel(c);plate.append(tag,value);return plate;
}
function refreshColours(){
 const menu=$('factory-finish');
 if(!highlighted||!vehicleArt)return;
 const id=highlighted.id,plate=plateLabel(highlighted),value=vehicleArt.savedFinish(id,plate);
 const list=vehicleArt.finishes(id);
 menu.replaceChildren(...list.map(({name})=>new Option(name,name)));
 menu.value=value||list[0].name;
 menu.disabled=!/^[A-Z]{3}-[0-9]{3}$/.test(plate);
 $('finish-chip').style.background=list.find(f=>f.name===menu.value).hex;
}
$('factory-finish').onchange=()=>{
 const id=highlighted.id,plate=plateLabel(highlighted);
 if(!vehicleArt.saveFinish(id,plate,$('factory-finish').value))status('Could not save paint on this device.');
 refreshColours();drawFrontPreview($('selected-preview'),highlighted);
 const thumb=$('owned-cars').querySelector('[data-car="'+id+'"] canvas');
 if(thumb)drawFrontPreview(thumb,highlighted);
};
function updatePlateLabels(){
 refreshColours();
 for(const node of $('collection').querySelectorAll('[data-plate-model]')){
  node.textContent=plateLabel(cars.find(c=>c.id===node.dataset.plateModel));
 }
 $('preview-plate-value').textContent=plateLabel(highlighted);
 $('plate-retry').hidden=registrationState!=='error';
}
async function refreshPlate(){
 if(!state||scene!=='collection')return;
 if(vehicleRegistration?.modelId===state.id){updatePlateLabels();return;}
 const modelId=state.id;registrationState='loading';updatePlateLabels();
 try{
  const vehicle=await window.MMCAccount.ensureStarterVehicle();
  if(state?.id!==modelId||vehicle.modelId!==modelId||!(/^[A-Z]{3}-[0-9]{3}$/).test(vehicle.plate))throw Error('Invalid registration');
  vehicleRegistration=vehicle;registrationState='ready';
 }catch(error){registrationState='error';console.warn('Plate unavailable:',error?.message);}
 if(scene==='collection'&&state?.id===modelId)updatePlateLabels();
}
function highlightOwnedCar(c){
 if(scene!=='collection'||busy||!ownedCars().includes(c))return;
 highlighted=c;
 $('collection-sell').disabled=fleet.length<2;
 for(const b of $('owned-cars').querySelectorAll('button[data-car]'))b.setAttribute('aria-pressed',String(b.dataset.car===c.id));
 $('preview-name').textContent=c.name;renderTransmissionLabel('preview-transmission',c);drawFrontPreview($('selected-preview'),c);collectionSelect.disabled=false;
 updatePlateLabels();
}
$('collection-repair').onclick=async()=>{
 if(scene!=='collection'||busy||!highlighted)return;
 const plate=plateLabel(highlighted),name=highlighted.name;
 busy=true;
 try{
  const {openWorkshop}=await import('../pwa/car-clipboard-v1.16.15.mjs');
  if(scene==='collection')await openWorkshop(window.MMCAccount,plate,name);
 }catch(e){status(e.message)}
 finally{garageBuilds.delete(plate);busy=false;if(scene==='collection')void refreshCollectionPreviews($('owned-cars'))}
};
$('collection-sell').onclick=async()=>{
 const car=highlighted,plate=plateLabel(car),wasActive=car?.id===state?.id;
 if(scene!=='collection'||busy||!car||!ownedCars().includes(car)||$('collection-sell').disabled)return;
 const dialog=$('sale-dialog'),note=$('sale-note'),confirm=$('sale-confirm'),cancel=$('sale-cancel');
 const cash=n=>'$'+n.toLocaleString('en-AU');
 confirm.hidden=$('sale-values').hidden=true;
 confirm.disabled=cancel.disabled=false;
 cancel.onclick=()=>{if(!busy)dialog.close()};
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 $('sale-car').textContent=car.name+' · '+plate;
 note.textContent='Checking fitted parts…';dialog.showModal();
 const token=dialog.review=Symbol();
 try{
  const booking=readUpdateRace();
  const forfeits=booking?.paid&&(booking.plate?booking.plate===plate:booking.modelId===car.id);
  const {quote}=await window.MMCAccount.fleet({action:'quoteSale',plate});
  if(!dialog.open||dialog.review!==token)return;
  $('sale-base-label').textContent=quote.found?(quote.base?'Restored car':'Found car'):'Car · 70%';
  confirm.textContent=quote.total===0?'Remove for $0':'Confirm sale';
  for(const key of ['base','parts','total'])$('sale-'+key).textContent=cash(quote[key]);
  note.textContent=(forfeits?'Selling forfeits your paid race entry. ':'')+
   (quote.found&&!quote.base?'Unfinished find. Only fitted upgrades pay out. Selling resets hoist progress.':
    'The car goes with its fitted engine and upgrades. This sale is final.');
  confirm.hidden=$('sale-values').hidden=false;
  confirm.onclick=async()=>{
   if(busy||!dialog.open||dialog.review!==token)return;
   busy=confirm.disabled=cancel.disabled=true;
   try{
    const result=await window.MMCAccount.fleet({action:'sell',plate,signature:quote.signature});
    if(forfeits&&readUpdateRace()?.eventId===booking.eventId)try{sessionStorage.removeItem(UPDATE_RACE_KEY)}catch{}
    garageBuilds.delete(plate);
    selected=cars.find(c=>c.id===result.active.modelId);
    if(wasActive)resetTrackVisit();
    busy=false;dialog.close();renderCollection();collectionSelect.focus();
    status(plate+(result.quote.total?' sold for '+cash(result.quote.total):' removed for $0'));
   }catch(error){note.textContent=error.message;confirm.hidden=true}
   finally{busy=cancel.disabled=false}
  };
 }catch(error){if(dialog.review===token)note.textContent=error.message}
};
async function selectOwnedCar(c){
 if(scene!=='collection'||busy||!ownedCars().includes(c))return;
 if(c.id===state.id){selected=c;show('garage');return}
 busy=true;collectionSelect.disabled=true;
 try{
  await window.MMCAccount.fleet({action:'select',plate:fleet.find(v=>v.modelId===c.id).plate});
  selected=c;resetTrackVisit();status('');busy=false;show('garage');
 }catch(e){status(e.message);collectionSelect.disabled=false}
 finally{busy=false}
}
async function refreshCollectionPreviews(list){
 if(!window.MMCAccount.garagePreviews)return;
 const first=list.firstElementChild;
 try{
  const previews=await window.MMCAccount.garagePreviews();
  if(scene!=='collection'||first!==list.firstElementChild)return;
  for(const {plate,modelId,work,fitted,engineId,damage} of previews){
   const c=cars.find(v=>v.id===modelId);
   if(!c||plateLabel(c)!==plate)continue;
   garageBuilds.set(plate,{...vehicleArt.visibleBuild(modelId,{plate,work,fitted,engineId}),damage});
   const thumb=list.querySelector('button[data-car="'+modelId+'"] canvas');
   if(thumb)drawFrontPreview(thumb,c);
   if(highlighted===c)drawFrontPreview($('selected-preview'),c);
  }
 }catch(error){console.warn('Garage preview unavailable',error.message)}
}
function renderCollection(){
 const owned=ownedCars(),storage=garageStorageStatus(owned.length),list=$('owned-cars');
 list.replaceChildren();
 for(const c of owned){
  const b=document.createElement('button');b.type='button';b.className='owned-card';b.dataset.car=c.id;
  b.setAttribute('aria-label','Preview '+c.name);b.setAttribute('aria-pressed','false');
  const cv=document.createElement('canvas');cv.width=635;cv.height=310;drawFrontPreview(cv,c);
  b.append(cv,makePlateLabel(c));b.onclick=()=>highlightOwnedCar(c);list.append(b);
 }
 for(let i=0;i<storage.available;i++){
  const empty=document.createElement('div');empty.className='empty-slot';empty.textContent='Empty space';list.append(empty);
 }
 $('garage-slots').textContent=storage.occupied+' / '+storage.capacity+' spaces';
 highlighted=null;collectionSelect.disabled=true;
 if(owned.length)highlightOwnedCar(owned.includes(selected)?selected:owned[0]);
 if(owned.length)void refreshCollectionPreviews(list);
}
// Shared hierarchical parts browser: categories -> types -> owned instances.
// No catalogue entries are granted to the player by opening the shelves.
const PART_TYPES=Object.freeze({
 'Consumables':['Fluid','Oil filters','Air filters','Fuel filters','Spark plugs','Head gaskets','Other service items'],
 'Engine':['Complete engines','Blocks','Crankshafts','Pistons','Oil lines','Connecting rods','Bearings','Cylinder heads','Camshafts','Valve springs','Valvetrain','Radiators','Cooling systems','Gaskets'],
 'Intake & boost':['Air filters','Intake manifolds','Throttle bodies','Turbochargers','Superchargers','Belt drives','Gear drives','Pulleys','Intercoolers','Boost control','Nitrous kits','Nitrous bottles','Nitrous jets','Nitrous nozzles','Nitrous solenoids'],
 'Fuel & ignition':['Fuel pumps','Injectors','Fuel rails','Regulators','Carburettors','Fuel tanks','ECUs','Ignition coils','Spark plugs','Wiring','Gauges','Sensors'],
 'Exhaust & cooling':['Headers','Manifolds','Dump pipes','Downpipes','Catalytic converters','Mufflers','Piping','Radiators','Fans','Oil coolers','Water pumps','Hoses'],
 'Drivetrain':['Clutches','Gearboxes','Torque converters','Differentials','Axles','Driveshafts','Flywheels'],
 'Suspension & brakes':['Springs','Dampers','Coilovers','Sway bars','Bushes','Steering','Rotors','Calipers','Front brakes','Rear brakes','Pads','Brake lines','Master cylinders'],
 'Wheels & tyres':['Wheels','Tyres','Street tyres','Small Tyre','Big Tyre','Drag tyres','Other tyres'],
 'Body & safety':['Body panels','Body kits','Seats','Interior trim','Accessories','Roll cages','Harnesses','Parachutes','Fire systems','Other']
});
const PART_CATEGORY_ALIASES=Object.freeze({
 'Fuel system':'Fuel & ignition','Ignition & electronics':'Fuel & ignition',
 'Exhaust':'Exhaust & cooling','Cooling':'Exhaust & cooling',
 'Suspension & steering':'Suspension & brakes','Brakes':'Suspension & brakes',
 'Body & interior':'Body & safety','Safety':'Body & safety','Nitrous':'Intake & boost',
 'Fluids & other':'Consumables'
});
// All nine physical positions are permanently assigned. Only a tote with
// actual stock is rendered or available to click.
// Seat each row on the upper three shelf boards, above the tallest rear quarter.
const TOTE_SLOTS=Object.freeze(Array.from({length:9},(_,i)=>({id:i+1,x:73.8+(i%3)*7.45,y:28+Math.floor(i/3)*11.55})));
const ACTIVE_TOTES=Object.freeze([
 {slot:1,category:'Consumables',label:'SERVICE'},
 {slot:2,category:'Engine',label:'ENGINE'},
 {slot:3,category:'Intake & boost',label:'BOOST'},
 {slot:4,category:'Fuel & ignition',label:'FUEL/ELEC'},
 {slot:5,category:'Exhaust & cooling',label:'EXH/COOL'},
 {slot:6,category:'Drivetrain',label:'DRIVELINE'},
 {slot:7,category:'Suspension & brakes',label:'CHASSIS'},
 {slot:8,category:'Wheels & tyres',label:'WHEELS'},
 {slot:9,category:'Body & safety',label:'BODY'}
].map(Object.freeze));
const FLUID_TYPES=new Set(['Fluid','Fluids','Oil','Oils','Engine oil','Coolant','Brake fluid','Gear oil','Transmission fluid','Power steering fluid']);
const DADS_OLD_OIL=Object.freeze({
 id:'garage-entitlement:dad-oil',name:"Dad's old oil",category:'Consumables',type:'Fluid',fluidKind:'Engine oil',
 volumeLitres:5,condition:0,unlimited:true,price:0,canSell:false,canTrade:false,
 source:'garage-entitlement',notes:'Dad lets you use his old oil for free.'
});
function stockedTotes(items){
 const categories=new Set(items.map(p=>p.category));
 return ACTIVE_TOTES.filter(t=>categories.has(t.category));
}
let requestedPartCategory='';
function openShelf(category){
 if(!licenceLicensed||scene!=='garage'||busy||!state||buttonTimer||!stockedTotes(ownedSpareParts()).some(t=>t.category===category))return;
 requestedPartCategory=category;show('parts');
}
function renderGarageTotes(){
 const layer=$('tote-slots');layer.replaceChildren();if(!licenceLicensed)return;
 for(const tote of stockedTotes(ownedSpareParts())){
  const slot=TOTE_SLOTS.find(s=>s.id===tote.slot);if(!slot)continue;
  const button=document.createElement('button');button.type='button';button.className='shelf-tote';
  button.style.left=slot.x+'%';button.style.top=slot.y+'%';button.dataset.category=tote.category;
  button.setAttribute('aria-label','Open '+tote.category+' tote');button.title=tote.category;
  const label=document.createElement('span');label.textContent=tote.label;button.append(label);
  button.onclick=()=>openShelf(tote.category);layer.append(button);
 }
}
function indexOwnedParts(records){
 const result=[],ids=new Set();
 for(const record of Array.isArray(records)?records:[]){
  if(!record||typeof record.id!=='string'||!record.id||ids.has(record.id)||typeof record.name!=='string'||!record.name.trim()||(typeof record.quantity==='number'&&(!Number.isFinite(record.quantity)||record.quantity<=0)))continue;
  const alias=Object.hasOwn(PART_CATEGORY_ALIASES,record.category)?PART_CATEGORY_ALIASES[record.category]:record.category;
  const category=Object.hasOwn(PART_TYPES,alias)?alias:'Body & safety';
  const candidate=record.category==='Nitrous'&&typeof record.type==='string'?'Nitrous '+record.type.toLowerCase():record.type;
  const isFluid=category==='Consumables'&&FLUID_TYPES.has(candidate);
  const type=isFluid?'Fluid':PART_TYPES[category].includes(candidate)?candidate:category==='Consumables'?'Other service items':'Other';
  ids.add(record.id);result.push({...record,category,type,...(isFluid&&!record.fluidKind&&!['Fluid','Fluids'].includes(candidate)?{fluidKind:candidate}:{})});
 }
 return result.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
function filterOwnedParts(items,category,type){
 return items.filter(p=>(!category||p.category===category)&&(!type||p.type===type));
}
function getPartTypes(items,category){
 const present=new Set(items.filter(p=>p.category===category).map(p=>p.type));
 return [...(PART_TYPES[category]||[]).filter(type=>present.delete(type)),...Array.from(present).sort()];
}
// The garage entitlement is derived from each verified existing or newly
// created profile, independently of purchased stock. It cannot be depleted,
// duplicated or traded; a future service action must respect unlimited=true.
function ownedSpareParts(){
 if(!state)return [];
 const records=window.MMCAccount.getOwnedSpareParts?.();
 return indexOwnedParts([DADS_OLD_OIL,...(Array.isArray(records)?records:[])]);
}
let toteExpanded=null;
let partsStock=[],partCategory='',partType='',partSelection=null;
function partRow(label,count,pressed,action,part=null,product=null){
 const row=document.createElement('button');row.type='button';row.className='parts-row';row.setAttribute('aria-pressed',String(pressed));
 const name=document.createElement('span');
 if(product?.line&&label.includes(' · ')){
  const split=label.indexOf(' · ');
  const spec=document.createElement('small');
  spec.textContent=label.slice(split+3);
  name.textContent=label.slice(0,split);
  name.append(spec);row.classList.add('named-product');
  row.setAttribute('aria-label',label+(count===null?'':' · '+count));
 }else name.textContent=label;
 row.append(name);
 if(count!==null){const n=document.createElement('span');n.className='parts-count';n.textContent=String(count);row.append(n);}
 if(part)engineCatalog.illustrate(row,part);
 row.onclick=action;return row;
}
function renderPartDetails(){
 const part=partsStock.find(p=>p.id===partSelection);
 $('parts-details').hidden=!part;
 const info=[];
 if(part){
  if(Number.isFinite(part.volumeLitres))info.push(part.volumeLitres+' L');
  if(Number.isFinite(part.condition))info.push(part.type==='Fluid'?Math.round(part.condition)+'% quality':engineCatalog.wearLabel(part.health!=null?part.health/1e6:part.condition));
  if(part.bottle||part.slot==='nitrous')info.push(Math.round((part.bottleRemaining??1)*100)+'% bottle');
  if(part.source==='upgradeStock')info.push(selected?.name+' · '+(part.transmission??(part.family==='converter'?'automatic':part.family==='clutch'?'manual':state.transmission)));
  if(part.blockMotor)info.push('Swaps engines. Fit nine matching parts before running.');
  if(typeof part.compatibility==='string'&&part.compatibility)info.push(part.compatibility);
  if(part.notes&&part.source==='engineSpare'&&part.quantity>1)info.push('Least wear in stack');
 }
 $('part-info').textContent=part?info.join(' · ')||part.category+' / '+part.type:'';
 const removable=['original','upgradeStock','takeoff'].includes(part?.source)||part?.source==='serviceStock'&&part.stockId?.startsWith('returned-');
 $('part-sell').hidden=part?.source!=='engineSpare'&&!removable;
 if(removable)$('part-sell').textContent=part.condition===0?'Scrap':'Sell · $'+engineCatalog.SALE_PRICE;
 if(part?.source==='engineSpare')$('part-sell').textContent='Sell one · $'+engineCatalog.SALE_PRICE;
 $('part-fit').textContent=part?.kitLead?'View kit':'Install';
 const canInstall=part&&(part.kitLead||['engineSpare','upgradeStock','takeoff','original'].includes(part.source)||['plug','filter','headgasket'].includes(part.kind));
 $('part-fit').hidden=!canInstall;$('part-fit').disabled=busy||!canInstall||part.condition===0;
 $('part-sell').disabled=busy;
}
function storedCount(items){
 return items.reduce((n,p)=>n+(Number.isInteger(p.quantity)?p.quantity:1),0);
}
function refreshAfterTrade(result){
 if(result){state={...state,cash:result.cash};hud()}
 if(scene!=='parts')return;
 partsStock=filterOwnedParts(ownedSpareParts(),partCategory,'');
 if(!partsStock.length){show('garage');return}
 renderTote('part-items');
}
$('part-sell').addEventListener('click',()=>{
 const part=partsStock.find(p=>p.id===partSelection);
 if(busy||scene!=='parts'||!part||$('part-sell').hidden)return;
 if(part.source==='engineSpare')engineUI.sellSpare(part);else void openExchange('dispose',part);
});
async function fitFromTote(){
 const part=partsStock.find(p=>p.id===partSelection);
 if(busy||scene!=='parts'||!part||$('part-fit').hidden||$('part-fit').disabled)return;
 if(part.kitLead)return manageKit(part,true);
 busy=true;$('part-fit').disabled=true;$('part-fit-status').textContent='Fitting…';
 try{
  const fitted=window.MMCAccount.installTotePart?await window.MMCAccount.installTotePart(part):await window.MMCAccount.fitPerformanceItem(part.id);
  partSelection=null;refreshAfterTrade();
  if(scene==='parts')$('part-fit-status').textContent=part.requiredMotor&&fitted?.swapStatus?
   fitted.swapStatus+(part.blockMotor?' · Fit nine matching parts.':' fitted.'):fitted?.pairedBrake?
   part.name+' and '+fitted.pairedBrake+' installed. Old kit returned to tote.':part.name+' installed.';
 }
 catch(e){$('part-fit-status').textContent=e.message;}
 finally{busy=false;if(scene==='parts')renderPartDetails();}
}
async function openFittedParts(){
 if(busy||scene!=='service'||serviceOrigin!=='garage')return;
 const dialog=$('fitted-parts-dialog');dialog.showModal();await renderFittedParts();
}
async function renderFittedParts(){
 const list=$('fitted-parts-list');list.replaceChildren();$('fitted-parts-status').textContent='Loading…';busy=true;
 try{const fitted=await window.MMCAccount.loadFittedUpgrades();$('fitted-parts-status').textContent=fitted.length?'':'No performance parts fitted.';
 for(const part of fitted){const row=partRow(part.name+' · '+engineCatalog.wearLabel(part.health!=null?part.health/1e6:part.condition), 'Remove',false,async()=>{
  if(busy)return;busy=true;
  try{await window.MMCAccount.fitPerformanceItem(part.id,true);await renderFittedParts();}
  catch(e){$('fitted-parts-status').textContent=e.message;}finally{busy=false;}
 },part);list.append(row);}
 }catch(e){$('fitted-parts-status').textContent=e.message;}finally{busy=false;}
}
function renderTote(focusId){
 const types=getPartTypes(partsStock,partCategory);
 if(!types.includes(partType))partType=types[0]||'';
 const shown=filterOwnedParts(partsStock,partCategory,partType);
 if(!shown.some(p=>p.id===partSelection))partSelection=shown[0]?.id??null;
 const left=$('part-types'),right=$('part-items');
 $('parts-total').textContent=storedCount(partsStock)+' stored';
 $('part-items-title').textContent=partType||'Owned parts';
 left.replaceChildren();right.replaceChildren();
 for(const type of types)left.append(partRow(type,storedCount(filterOwnedParts(partsStock,partCategory,type)),partType===type,()=>{
  if(busy)return;
  partType=type;partSelection=null;toteExpanded=null;$('part-fit-status').textContent='';
  renderTote('part-types');
 }));
 for(const part of shown){
  const amount=Number.isInteger(part.quantity)?part.quantity:null;
  const count=Number.isFinite(part.volumeLitres)?part.volumeLitres+' L'+(amount?' × '+amount:''):amount;
  const select=expand=>{
   if(busy)return;
   toteExpanded=expand&&toteExpanded!==part.id?part.id:null;
   partSelection=part.id;$('part-fit-status').textContent='';
   renderTote('part-items');
  };
  const expanded=toteExpanded===part.id&&partSelection===part.id;
  const row=partRow(part.name,count,part.id===partSelection,()=>select(true),expanded?part:null,part);
  row.setAttribute('aria-expanded',String(expanded));row.pageSelect=()=>select(false);
  right.append(row);
 }
 renderPartDetails();
 layoutShopColumn(left);layoutShopColumn(right);
 if(focusId)focusList(focusId,focusId==='part-types'?right:null);
}
function openParts(){
 const inventory=ownedSpareParts(),visible=stockedTotes(inventory);
 const tote=requestedPartCategory?visible.find(t=>t.category===requestedPartCategory):visible[0];
 requestedPartCategory='';
 if(!tote){show('garage');return;}
 partCategory=tote.category;toteExpanded=null;partType='';partSelection=null;
 partsStock=filterOwnedParts(inventory,partCategory,'');
 $('part-fit-status').textContent='';
 $('parts-title').textContent=partCategory;
 renderTote('part-types');
}

// Shops use the selected vehicle and account inventory.
// Service packs are grouped together by unlocked engine layout. All
// purchase prices and balances are revalidated by the Firestore transaction.
let shopItems=[],shopExpanded=null,shopType='',shopSelected='',shopReady=false,shopMessage='';
let serviceOrigin='garage',shopOrigin='map',performanceShop='';
let worksPlate='';
const isRaceworks=()=>performanceShop==='raceworks'&&shopOrigin==='map';
const isRipco=()=>!performanceShop&&shopOrigin==='map';
const performanceShops={raceworks:'Cut & Shut Raceworks',rookline:'Rookline Performance',vanta:'Vanta Torque Supply',overpass:'Overpass Speedworks'};
const shopVenue=()=>shopOrigin==='service'?'pits':'town';
const formatMoney=v=>'$'+v.toLocaleString('en-AU');
function renderShopDetails(){
 const item=shopItems.find(p=>p.id===shopSelected);
 $('shop-buy').textContent=item?(item.refill?'Refill ':shopVenue()==='pits'?'Replace ':'Buy ')+formatMoney(item.price):'Buy';
 $('shop-buy').disabled=busy||!shopReady||!item||!state||state.cash<item.price;
 if(item?.bottleId)$('shop-buy').textContent='Fit bottle';
 if(item?.crate){
  $('shop-buy').disabled||=item.owned;
  $('shop-buy').textContent=item.owned?'Owned':'Buy '+formatMoney(item.price);
 }
 if(item?.pieceKey){
  $('shop-buy').textContent=item.kitLead?'View kit':item.owned?'Owned':'Buy '+formatMoney(item.price);
  $('shop-buy').disabled=busy||!shopReady||!item.kitLead&&(item.owned||state.cash<item.price);
 }
 if(item?.source==='raceworks'&&!item.retail){
  $('shop-buy').textContent=item.installed?'Fitted':(item.renewBlock?'Replace ':['ecu','tubs'].includes(item.slot)?'Fit ':'Build ')+formatMoney(item.price);
  if(item?.installed){$('shop-buy').disabled=true;if(item.inTote)$('shop-buy').textContent='In tote';}
  if(item.controller&&!item.installed)$('shop-buy').textContent=item.price?'Fit '+formatMoney(item.price):'Apply free';
  if(item.toggle&&item.price===0)$('shop-buy').textContent=item.level?'Switch on':'Switch off';
  if(item?.editor){
   $('shop-buy').textContent=item.editor==='stall'?'Set stall':item.editor==='delay'?'Set delay':'Set ratios';
   $('shop-buy').disabled=busy||!shopReady;
  }
 }
 const install=$('shop-install');
 const eligible=!!item&&shopVenue()==='town'&&!item.owned&&!item.pieceKey&&!item.bottleId&&!item.refill&&
  (item.source==='engineSpare'||item.kind==='plug'||item.kind==='headgasket'||item.retail);
 install.hidden=!eligible;
 const total=eligible?item.price+Math.ceil(item.price/10):0;
 install.textContent='Buy & Install '+formatMoney(total);
 install.title='Includes 10% fitting · '+formatMoney(total-(eligible?item.price:0));
 install.disabled=!eligible||busy||!shopReady||!state||state.cash<total;
 $('shop-back').disabled=busy;
 $('shop-dyno').hidden=!isRaceworks();
 $('shop-dyno').disabled=busy||!shopReady;
 $('shop-status').textContent=shopMessage||(item?.kitLead?'Select View kit for the full parts list.':
  item?.owned?'Already owned.':item&&state.cash<item.price?'Not enough cash.':item?.group==='Nitrous'?sprayStatus:eligible?'Buy & Install includes 10% labour.':item?.slot==='swap'?'Conversion resets custom ratios and stall.':'');
}
// New retail spares are separate from engine stand discoveries.
let shopGroup='',sprayStatus='';
// C&S mixes fitted work orders and retail parts. Only change the shop
// placement. The original IDs, tote types, prices and checkout paths stay intact.
const completeEngines='Complete engines';
const worksShelves=new Map([
 ['autoRatios','Gearboxes'],['manualRatios','Gearboxes'],
 ['diffRatio','Differentials'],['stallRpm','Torque converters']
]);
const nitrousTypes=new Map([
 ['Nitrous bottles','Bottles'],['Nitrous refills','Refills'],
 ['Nitrous solenoids','Solenoids'],['Nitrous nozzles','Nozzles']
]);
function raceworksPart(item){
 if(item.modular)return {...item,type:'Bottles',description:item.bottleId?item.description:item.description.replace('Fit via Intake & boost.','Fit here or keep in your tote.')};
 if(item.physics?.stall)return {...item,group:'Gearbox & diff',name:item.name+' · '+Math.round((selected.id==='01'?2100:2400)*item.physics.stall)+' RPM'};
 if(item.adderKind==='nitrous')return {...item,group:'Nitrous',type:nitrousTypes.get(item.type)??item.type};
 if(item.group==='Transmission')return {...item,group:'Gearbox & diff'};
 if(item.slot==='cylinder-head')return {...item,type:'Head assemblies'};
 if(item.slot==='engine-cooling')return {...item,type:'Water pumps'};
 return item;
}
function raceworksStock(jobs,supply){
 const gates=jobs.filter(p=>p.toggle&&p.level===0);
 const required=['jet','solenoid','nozzle'].filter(slot=>!jobs.some(p=>p.slot===slot&&p.installed));
 if(!gates.length)required.push('wiring');
 const dry=jobs.some(p=>p.slot==='solenoid'&&p.level==='Dry'&&p.installed);
 const carby=jobs.some(p=>p.slot?.startsWith('fuel-')&&p.level==='EFI');
 sprayStatus=dry&&carby?'Dry requires EFI. Fit Wet or convert to EFI.':
  required.length?'Still needed · '+required.join(', ')+'. Fit a bottle under Bottles.':
  'With a fitted bottle · '+gates.map(p=>p.name.split(' · ')[0]).join(' + ');
 const orders=[],castings=[];
 for(const item of jobs){
  if(item.slot.endsWith('-block'))castings.push({...item,group:'Short block',type:'Blocks'});
  else if(item.slot.endsWith('-head'))castings.push({...item,group:'Cylinder head',type:'Head assemblies'});
  else if(worksShelves.has(item.slot))orders.push({...item,group:'Gearbox & diff',type:worksShelves.get(item.slot)});
  else orders.push(item);
 }
 return [...orders,...supply.map(raceworksPart),...castings];
}
function groupShopStock(){
 const groups=new Map();
 // Keep core categories in a stable order across swaps and kit refreshes.
 if(isRaceworks())for(const name of ['Safety','Chassis','Ignition','Fuel system','Gearbox & diff',completeEngines,'Short block','Cylinder head','Nitrous']){
  groups.set(name,new Map());
 }
 for(const item of shopItems){
  const group=shopVenue()==='pits'?'Replacements':item.group??({
   intake:'Intake & exhaust',exhaust:'Intake & exhaust',cam:'Cylinder head',
   clutch:'Transmission',converter:'Transmission',diff:'Transmission',tyres:'Wheels & tyres',pads:'Brakes'
  })[item.family]??item.category??'Other';
  const type=shopVenue()==='pits'?'Failed fitted parts':item.type;
  if(!groups.has(group))groups.set(group,new Map());
  const types=groups.get(group);
  if(!types.has(type))types.set(type,[]);
  types.get(type).push(item);
 }
 for(const [name,types] of groups)if(!types.size)groups.delete(name);
 if(!groups.has(shopGroup))shopGroup=groups.keys().next().value||'';
 return {groups:new Map([...groups].map(([group,types])=>[group,[...types.keys()]])),byType:groups.get(shopGroup)??new Map()};
}
// Size pages from the space left after the title and fixed purchase area.
// The selected row remains visible when the screen rotates.
function layoutShopColumn(list){
 const rows=Array.from(list.children),nav=list.parentElement.querySelector('.shop-pages');
 const h=list.clientHeight;
 if(!h||!rows.length){nav.hidden=true;return;}
 const named=rows.some(row=>row.classList.contains('named-product'));
 const pitch=named?Math.max(48,Math.min(64,Math.floor(h/4))):
  Math.min(40,Math.max(22,Math.floor(h/Math.min(13,Math.max(9,rows.length)))));
 const active=Math.max(0,rows.findIndex(r=>r.getAttribute('aria-pressed')==='true'));
 const height=Math.max(1,Math.min(pitch,h));
 list.style.setProperty('--row-height',height+'px');
 const detail=rows[active].hasAttribute?.('data-illustration')?rows[active]:null;
 if(detail)detail.hidden=false;
 const extra=detail?Math.max(0,Math.ceil(detail.getBoundingClientRect().height)-height):0;
 const limit=Math.max(1,Math.floor((h-extra)/height));
 const pages=Math.ceil(rows.length/limit),page=Math.floor(active/limit);
 const first=page*limit;
 rows.forEach((row,i)=>row.hidden=i<first||i>=first+limit);
 nav.hidden=pages===1;
 if(!nav.hidden){
  const [prev,label,next]=nav.children;
  label.textContent=(page+1)+'/'+pages;
  prev.disabled=page===0;next.disabled=page===pages-1;
  const turn=index=>{
   const row=rows[index];if(busy||!row)return;
   if(row.pageSelect)row.pageSelect();else row.click();
  };
  prev.onclick=()=>turn(first-1);
  next.onclick=()=>turn(first+limit);
 }
}
const shopListIds=['shop-groups','shop-types','shop-items'];
if(typeof ResizeObserver!=='undefined'){
 const resizeShop=new ResizeObserver(entries=>{
  for(const e of entries)if(!e.target.closest('[hidden]'))layoutShopColumn(e.target);
 });
 for(const id of [...shopListIds,'part-types','part-items'])resizeShop.observe($(id));
}
function renderShopList(focusId){
 const {groups,byType}=groupShopStock();
 const [categories,types,items]=shopListIds.map($);
 for(const list of [categories,types,items])list.replaceChildren();
 const names=groups.get(shopGroup)||[];
 if(!names.includes(shopType))shopType=names.find(t=>byType.has(t))||names[0]||'';
 const stock=byType.get(shopType)||[];
 if(isRaceworks()&&['Small Tyre','Big Tyre'].includes(shopType))stock.sort((a,b)=>a.dragUse.localeCompare(b.dragUse)||a.diameterIn-b.diameterIn||a.widthMm-b.widthMm);
 if(!stock.some(p=>p.id===shopSelected))shopSelected=stock[0]?.id||'';
 $('shop-type-heading').textContent=isRaceworks()?(shopGroup===completeEngines?'Make':'Part type'):shopGroup||'Part type';
 $('shop-item-heading').textContent=isRaceworks()?'Parts & work':shopType==='Headers'?'Exhaust systems':shopType||'Parts';
 const choose=(level,value,expand=true)=>{
  if(busy||!shopReady)return;

  if(level===0){shopGroup=value;shopType='';}
  if(level===1)shopType=value;
  shopExpanded=level===2&&expand&&shopExpanded!==value?value:null;
  shopSelected=level===2?value:'';
  shopMessage='';renderShopList(shopListIds[level]);
 };
 for(const group of groups.keys())categories.append(partRow(group,null,group===shopGroup,()=>choose(0,group)));
 for(const name of names){
  const count=byType.get(name)?.length||0;
  const row=partRow(name==="Headers"?"Exhaust systems":name,null,name===shopType,()=>choose(1,name));
  if(!count)row.classList.add('no-stock');
  types.append(row);
 }
 for(const item of stock){
  const expanded=shopExpanded===item.id&&shopSelected===item.id;
  const row=partRow(item.name,item.owned&&item.crate?'Owned':item.inTote?'In tote':item.installed?'Fitted':formatMoney(item.price),item.id===shopSelected,()=>choose(2,item.id),expanded?item:null,item);
  row.setAttribute('aria-expanded',String(expanded));row.pageSelect=()=>choose(2,item.id,false);
  items.append(row);
 }
 if(shopReady&&!stock.length){
  const empty=document.createElement('p');empty.className='shop-empty';
  empty.textContent=shopVenue()==='pits'?'No parts need replacing.':'No compatible stock available.';
  items.append(empty);
 }
 renderShopDetails();
 for(const list of [categories,types,items])layoutShopColumn(list);
 if(focusId)focusList(focusId,focusId==='shop-groups'?types:focusId==='shop-types'?items:null);
}
function focusList(focusId,next){
  $(focusId).querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  if(next&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
   next.animate?.([{opacity:.45,transform:'translateX(-6px)'},{opacity:1,transform:'translateX(0)'}],{duration:130});
}
async function loadShop(){
 if(scene!=='shop'||busy||!state||!selected)return;
 worksPlate='';
 shopItems=[];shopExpanded=null;shopType='';shopSelected='';shopReady=false;shopMessage='Loading shop…';shopGroup='';busy=true;
 drawFrontPreview($('shop-preview'),selected);
 $('shop').classList.toggle('raceworks',isRaceworks());
 $('shop-title').classList.toggle('ripco',shopVenue()==='town'&&!performanceShop);
 $('shop-systems').hidden=!performanceShop||shopVenue()==='pits';
 $('shop-title').textContent=shopVenue()==='pits'?'Pit replacements':performanceShops[performanceShop]||'Ripco';
 $('shop-back').setAttribute('aria-label',shopVenue()==='pits'?'Return to pits':'Return to town map');
 $('shop-car').textContent=shopVenue()==='pits'?'Failed fitted parts only · 10% surcharge':performanceShop?selected.name+' · '+state.transmission:selected.name+' · Discount parts';renderShopList();
 try{
  if(isRaceworks()){
   const result=await window.MMCAccount.raceworks();
   if(!validSave(result.profile)||result.profile.id!==selected.id)throw Error('Vehicle changed');
   state=result.profile;hud();worksPlate=result.plate;
   $('shop-car').textContent=selected.name+' · '+worksPlate+' · '+state.transmission;
   const supply=await window.MMCAccount.loadPerformanceShop('raceworks');
   if(supply.swapStatus)$('shop-car').textContent=worksPlate+' · '+supply.swapStatus;
   shopItems=raceworksStock(result.items,supply.items);shopReady=true;
   shopMessage=supply.swapStatus?.includes('588')?'588 parts · Vanta bottom end, Overpass pistons and seals, Rookline top end.':'Prices include credit for prior work.';
   return;
  }
  const result=isRipco()?await window.MMCAccount.loadShop('town'):
   await window.MMCAccount.loadPerformanceShop(shopVenue()==='pits'?'pits':performanceShop);
  const project=isRipco()?result.project:null;
  if(!validSave(result.profile)||result.profile.id!==selected.id||!Array.isArray(result.items))throw Error('Invalid shop data');
  state=result.profile;hud();shopItems=project?[...result.items,...engineCatalog.offers(project,selected.id)]:result.items;
  if(performanceShop&&shopVenue()==='town')worksPlate=result.plate||plateLabel(selected);
  if(result.swapStatus)$('shop-car').textContent=plateLabel(selected)+' · '+result.swapStatus;
  shopReady=true;
  shopMessage=shopVenue()==='pits'?(shopItems.length?'':'No failed performance parts to replace.'):
   isRipco()?'Own an engine to unlock its range, or find a part to unlock that spare.':result.guide||'';
  if(isRipco()&&project){
   shopItems.push(...(await window.MMCAccount.loadPerformanceShop('ripco')).items);
   const layout=engineCatalog.engineFamily(selected.id,project.installed);
   shopGroup=engineCatalog.STOCK[layout]+' parts';
   $('shop-car').textContent=selected.name+' · '+(project.emptyBay?'Engine bay empty':engineCatalog.STOCK[layout]+' fitted');
  }
 }catch(error){shopReady=false;shopMessage='Shop unavailable. Return and reopen to retry.';console.warn('Shop load deferred:',error?.message);}
 finally{busy=false;if(scene==='shop')renderShopList();}
}
async function manageKit(item,garage=false){
 if(busy||!item?.kitId)return;
 busy=true;
 const plate=plateLabel(selected);
 const action=async(method,key,id=item.kitId)=>{
  if(plateLabel(selected)!==plate)throw Error('Vehicle changed.');
  const result=await window.MMCAccount.kitAction(item.shopId,id,method,key);
  if(!validSave(result.profile)||result.profile.id!==selected.id)throw Error('Vehicle changed.');
  state=result.profile;hud();
  return result;
 };
 try{
  let message;
  if(item.kitLead){
   const {openKit}=await import('../pwa/kit-dialog-v1.16.23.mjs');
   const done=await openKit({item:{name:item.kitName,plate},read:()=>action('kit'),
    buy:key=>action('buyPiece',key),install:()=>action('installKit')});
   message=done?.installed?item.kitName+' fitted.':'';
  }else{
   await action('buyPiece',item.pieceKey);
   message=item.name+' added to '+item.category+'.';
   const {offerShelfKit}=await import('../pwa/kit-dialog-v1.16.23.mjs');
   const chosen=await offerShelfKit(shopItems,item.pieceKey,id=>action('kit',null,id),plate);
   if(chosen){
    await action('installKit',null,chosen.id);
    message=chosen.label+' fitted.';
   }
  }
  if(garage){
   refreshAfterTrade();
   if(scene==='parts')$('part-fit-status').textContent=message;
  }else{
   const result=await window.MMCAccount.loadPerformanceShop(performanceShop);
   const refreshed=result.items.filter(p=>p.pieceKey||p.refill);
   shopItems=[...shopItems.filter(p=>!p.pieceKey&&!p.refill),...(isRaceworks()?refreshed.map(raceworksPart):refreshed)];
   shopMessage=message;
  }
 }catch(error){
  if(garage)$('part-fit-status').textContent=error.message;
  else shopMessage=error.message;
 }finally{
  busy=false;
  if(scene==='shop')renderShopList();
  if(scene==='parts')renderPartDetails();
 }
}
async function shopBottle(stockId,fromTote=false){
 const {offerBottle,nitrousReady}=await import('../pwa/kit-dialog-v1.16.23.mjs');
 const complete=nitrousReady(shopItems.filter(p=>!p.retail));
 try{
  const fitted=await offerBottle(window.MMCAccount,worksPlate,stockId,complete&&!fromTote);
  if(fitted)shopMessage=fitted.name+' fitted to '+worksPlate+'.'+(complete?'':' '+sprayStatus.split(' Fit a bottle')[0]);
  else if(fromTote)shopMessage='Bottle kept in tote.';
 }catch{shopMessage='Check your fitted bottle and tote.'}
 // Refresh loose bottles and the fitted bottle’s quote together after a swap.
 const {items}=await window.MMCAccount.loadPerformanceShop('raceworks');
 const dynamic=p=>p.bottleId||p.refill;
 shopItems=[...shopItems.filter(p=>!dynamic(p)),...items.filter(dynamic).map(raceworksPart)];
}
async function installShopItem(){
 const item=shopItems.find(p=>p.id===shopSelected);
 if(scene!=='shop'||busy||!shopReady||!item||$('shop-install').hidden||$('shop-install').disabled)return;
 const shop=performanceShop||'ripco',total=item.price+Math.ceil(item.price/10);
 busy=true;shopMessage='Fitting…';renderShopDetails();
 let paid=false;
 try{
  state=await window.MMCAccount.buyAndInstall(item,shop);paid=true;hud();
  await window.MMCAccount.inspectWear();
  if(item.kind)await window.MMCAccount.loadServiceComponents();
  const supply=await window.MMCAccount.loadPerformanceShop(shop);
  if(isRaceworks()){
   const jobs=await window.MMCAccount.raceworks();
   shopItems=raceworksStock(jobs.items,supply.items);
   $('shop-car').textContent=supply.swapStatus?worksPlate+' · '+supply.swapStatus:selected.name+' · '+worksPlate+' · '+state.transmission;
  }else if(isRipco()){
   const base=await window.MMCAccount.loadShop('town');
   shopItems=[...base.items,...engineCatalog.offers(base.project,selected.id),...supply.items];
  }else{
   shopItems=supply.items;
   if(supply.swapStatus)$('shop-car').textContent=plateLabel(selected)+' · '+supply.swapStatus;
  }
  shopMessage=item.name+' fitted · '+formatMoney(total)+' incl. 10% labour';
 }catch(e){
  if(paid)shopReady=false;
  shopMessage=paid?'Fitted and paid. Reopen to refresh stock.':(e.message||'Unable to fit.')+' No charge.';
 }finally{busy=false;if(scene==='shop')renderShopList()}
}
async function buyShopItem(){
 const item=shopItems.find(p=>p.id===shopSelected);
 if(scene!=='shop'||busy||!shopReady||!item||!state||(!item.editor&&!item.kitLead&&state.cash<item.price))return;
 if(item.pieceKey)return manageKit(item);
 if(item.bottleId&&isRaceworks()){
  busy=true;renderShopDetails();
  try{await shopBottle(item.bottleId,true)}
  catch{shopMessage='Reopen the shop to refresh your bottles.'}
  finally{busy=false;if(scene==='shop')renderShopList()}
  return;
 }
 if(item.crate&&item.owned)return;
 const fabrication=item.source==='raceworks'&&!item.retail;
 let ratios;
 if(fabrication){
  if(item.installed||!worksPlate)return;
  if(item.editor){
   busy=true;renderShopDetails();
   try{
    const {editRatios}=await import('../pwa/ratio-editor-v1.16.7.mjs');
    ratios=await editRatios(item,worksPlate,state.cash);
   }catch{shopMessage=(item.editor==='stall'?'Stall':'Ratio')+' editor unavailable. Please reopen the shop.'}
   finally{busy=false;renderShopDetails()}
   if(!ratios||scene!=='shop'||item.id!==shopSelected)return;
  }
 }
 let fitted=false;
 busy=true;shopMessage=fabrication?'Building…':'Purchasing…';renderShopDetails();
 try{
  if(fabrication){
   const {nitrousReady}=await import('../pwa/kit-dialog-v1.16.23.mjs');
   const hadKit=nitrousReady(shopItems.filter(p=>!p.retail));
   const result=await window.MMCAccount.raceworks({...item,plate:worksPlate,ratios},performanceShop);
   if(result.plate!==worksPlate||!validSave(result.profile)||result.profile.id!==selected.id)throw Error('Vehicle changed');
   state=result.profile;hud();fitted=true;
   const supply=await window.MMCAccount.loadPerformanceShop(performanceShop);
   shopItems=isRaceworks()?raceworksStock(result.items,supply.items):supply.items;
   $('shop-car').textContent=supply.swapStatus?worksPlate+' · '+supply.swapStatus:selected.name+' · '+worksPlate+' · '+state.transmission;
   shopMessage=item.toggle?item.name.split(' · ')[0]+(item.level?' switched on.':' switched off.'):item.editor==='delay'?'Delay set to '+(ratios[0]/100).toFixed(2)+' s after launch.':item.slot==='swap'?worksPlate+' converted to '+state.transmission+'.'+(result.returned?' Previous part returned to tote.':''):item.name+' fitted to '+worksPlate+'.';
   if(isRaceworks()&&!hadKit&&nitrousReady(result.items)){
    await shopBottle();
   }
   return;
  }
  if(item.crate){
   const updated=await window.MMCAccount.engineProject('crate',item.crate,item.price);
   state={...state,cash:updated.cash};hud();item.owned=true;
   shopMessage=item.name+' delivered to the engine stand.';return;
  }
  if(item.source==='engineSpare'&&isRipco()){
   const updated=await window.MMCAccount.engineProject('buy',item.part,item.revision);
   refreshAfterTrade(updated);
   shopItems=[...shopItems.filter(p=>p.source!=='engineSpare'),...engineCatalog.offers(updated,selected.id)];
   shopMessage=item.name+' added to your Engine tote.';
   return;
  }
  const result=item.kind==='plug'&&item.retail?await window.MMCAccount.purchaseShopItem(item.id,performanceShop,item.price):
   shopVenue()==='pits'||performanceShop||item.retail?await window.MMCAccount.purchasePerformanceItem(item,shopVenue()==='pits'?'pits':performanceShop||'ripco'):
   await window.MMCAccount.purchaseShopItem(item.id,'town',item.price);
  if(!validSave(result.profile)||result.profile.id!==selected.id)throw Error('Invalid purchase response');
  state=result.profile;hud();shopMessage=shopVenue()==='pits'?item.name+' replaced.':item.name+' added to your totes.';
  if(item.modular&&isRaceworks()&&result.instanceId){
   const {items}=await window.MMCAccount.loadPerformanceShop('raceworks');
   shopItems=[...shopItems.filter(p=>!p.bottleId),...items.filter(p=>p.bottleId).map(raceworksPart)];
  }
  if(item.refill){
   shopItems=shopItems.filter(p=>!p.refill);shopSelected='';shopType='Bottles';shopExpanded=null;
   shopMessage='Bottle filled to '+item.capacity+' lb. Paid '+formatMoney(item.price)+'.';
  }
  if(shopVenue()==='pits'){shopItems=shopItems.filter(p=>p.id!==item.id);shopSelected='';if(!shopItems.length)shopMessage+=' No more failed fitted parts.';}
 }catch(error){
  shopReady=false;
  shopMessage=fitted?'Work fitted and paid. Reopen to refresh stock.':(error.message||'Purchase interrupted.')+' Reopen to check cash and stock.';
  console.warn('Purchase deferred:',error?.message);
 }finally{busy=false;if(scene==='shop')renderShopList();}
}
function recordedVehicleFaults(c){
 const registration=vehicleRegistration?.modelId===c.id?vehicleRegistration:null;
 const records=registration?window.MMCAccount.getVehicleDiagnostics?.(registration.plate):null;
 if(!Array.isArray(records))return null;
 return records.filter(f=>f&&typeof f.name==='string'&&f.name.trim()).map(f=>({...f,name:f.name,description:typeof f.description==='string'?f.description:'',severity:typeof f.severity==='string'?f.severity:''}));
}
// Inspection data is per registered vehicle, not derived from spare-parts stock.
// Unknown is distinct from a measured zero level or a missing component.
function normalizeInspection(raw){
 const percent=v=>typeof v==='number'&&Number.isFinite(v)?Math.min(100,Math.max(0,v)):null;
 const oil=percent(raw?.oilPercent),oilCondition=percent(raw?.oilCondition),coolant=percent(raw?.coolantPercent);
 const filter=raw?.filter,condition=percent(filter?.condition);
 const filterState=filter?.installed===false?'missing':filter?.installed!==true||condition===null?'unknown':condition<=20?'replace':condition<75?'dirty':'clean';
 const plug=raw?.sparkPlug;
 const plugColors={normal:'#b6a48b','carbon-fouled':'#292729','oil-fouled':'#171715',overheated:'#eee8d8',worn:'#9d9181','ash-fouled':'#c4a67c'};
 const validPlug=typeof plug?.appearance==='string'&&Object.hasOwn(plugColors,plug.appearance);
 const plugState=plug?.installed===false?'missing':plug?.installed===true&&validPlug?plug.appearance:'unknown';
 return {oil,oilCondition,oilFailure:raw?.oilFailure,engineBlown:raw?.engineBlown,coolant,coolantQuality:percent(raw?.coolantQuality??100),filterState,condition,plugState,plugColor:plugColors[plugState]||null};
}
function recordedVehicleInspection(c){
 const registration=vehicleRegistration?.modelId===c.id?vehicleRegistration:null;
 if(!registration||!(/^[A-Z]{3}-[0-9]{3}$/).test(registration.plate))return normalizeInspection(null);
 return normalizeInspection(window.MMCAccount.getVehicleInspection?.(registration.plate));
}
// Oil quantity and quality are separate measurements. A visibly darker oil
// can be full, and a small amount of clean oil can still be golden.
function oilShade(condition){
 if(condition===null)return ['#92979b','#50555a']; // level known; quality not inspected
 const stops=[
  {at:0,light:[28,27,25],dark:[4,4,4]},
  {at:25,light:[67,43,26],dark:[22,13,9]},
  {at:50,light:[137,78,30],dark:[70,34,13]},
  {at:75,light:[206,145,45],dark:[142,72,14]},
  {at:100,light:[255,213,105],dark:[181,108,25]}
 ];
 const high=stops.findIndex(s=>condition<=s.at);
 if(high===0)return ['rgb('+stops[0].light.join(',')+')','rgb('+stops[0].dark.join(',')+')'];
 const a=stops[high-1],b=stops[high],t=(condition-a.at)/(b.at-a.at);
 return ['light','dark'].map(key=>'rgb('+a[key].map((v,i)=>Math.round(v+(b[key][i]-v)*t)).join(',')+')');
}
function renderServiceInspection(c){
 const inspection=recordedVehicleInspection(c);
 function setState(id,state,label){
  const el=$(id);el.dataset.state=state;el.setAttribute('aria-label',label);$(id+'-title').textContent=label;
 }
 function fluid(id,name,level,bottom,range,detail=''){
  const height=level===null?0:range*level/100;
  const fill=$(id+'-fill');fill.setAttribute('y',bottom-height);fill.setAttribute('height',height);
  setState(id,level===null?'unknown':level===0?'empty':'filled',name+': '+(level===null?'not inspected':level===0?'empty':Math.round(level)+'%'+detail));
 }
 const oilCondition=inspection.oilCondition;
 const [oilLight,oilDark]=oilShade(oilCondition);
 $('inspection-oil-light').setAttribute('stop-color',oilLight);
 $('inspection-oil-dark').setAttribute('stop-color',oilDark);
 fluid('inspection-oil','Engine oil',inspection.oil,55,41,oilCondition===null?', condition not inspected':', condition '+Math.round(oilCondition)+'%');
 const quality=inspection.coolantQuality??100;
 const coolantShade=(brown,green)=>'rgb('+brown.map((v,i)=>Math.round(v+(green[i]-v)*quality/100)).join(',')+')';
 const gradient=$('inspection-coolant-gradient');
 gradient.firstElementChild.setAttribute('stop-color',coolantShade([162,97,47],[137,231,94]));
 gradient.lastElementChild.setAttribute('stop-color',coolantShade([76,39,18],[48,140,40]));
 fluid('inspection-coolant','Radiator coolant',inspection.coolant,54,40,', condition '+quality+'%');
 const filterLabels={unknown:'not inspected',missing:'not fitted',clean:'clean',dirty:'dirty',replace:'needs replacement'};
 setState('inspection-filter',inspection.filterState,'Panel air filter: '+filterLabels[inspection.filterState]);
 const fittedCondition=inspection.filterState!=='missing'&&inspection.filterState!=='unknown';
 const shade=fittedCondition?inspection.condition:100;
 const dirt=1-shade/100;
 const lerp=(dirty,clean)=>Math.round(dirty+(clean-dirty)*shade/100);
 $('inspection-filter-media').setAttribute('fill','rgb('+[lerp(64,243),lerp(43,230),lerp(27,199)].join(',')+')');
 // Dirt is continuous, not just a clean/dirty toggle. A clogged element's
 // media is almost blocked and its pleat pattern is partially obscured.
 $('inspection-filter-grime').setAttribute('opacity',fittedCondition?Math.pow(dirt,.85):0);
 $('inspection-filter-pleats').setAttribute('opacity',fittedCondition?1-.8*dirt:0);
 const plugLabel=inspection.plugState==='unknown'?'not inspected':inspection.plugState==='missing'?'not fitted':inspection.plugState.replaceAll('-',' ');
 setState('inspection-plug',inspection.plugState,'Spark plug: '+plugLabel);
 $('inspection-plug-tip').setAttribute('fill',inspection.plugColor||'#b6a48b');
}
const SERVICE_INSPECTION_TARGETS=Object.freeze({vehicle:'Vehicle',oil:'Engine oil',coolant:'Radiator coolant',filter:'Air filter',plug:'Spark plug'});
function serviceReadout(target,inspection){
 const amount=(value,what)=>value===null?what+' level not inspected.':value===0?'No '+what.toLowerCase()+' present.':what+' level '+Math.round(value)+'% — '+(value===100?'full.':value<25?'very low.':'below full.');
 if(target==='oil'){
  const condition=inspection.oilCondition;
  const lines=[amount(inspection.oil,'Engine oil')];
  if(inspection.engineBlown)lines.push('Engine failure · Repair failed engine parts.');
  if(inspection.oilFailure&&inspection.oil!==0)lines.push('Contaminated after engine failure · Drain and refill.');
  else if(inspection.oil!==0)lines.push(condition===null?'Oil condition not inspected.':condition>=75?'Oil condition '+Math.round(condition)+'% — clean.':condition>20?'Oil condition '+Math.round(condition)+'% — used and darkening.':'Oil condition '+Math.round(condition)+'% — heavily degraded.');
  return {lines,actions:['Drain','Fill']};
 }
 if(target==='coolant'){
  const lines=[amount(inspection.coolant,'Coolant')],q=inspection.coolantQuality;
  if(inspection.coolant>0&&q!=null)lines.push('Condition '+q+'% · '+(q>=75?'Green and clear':q>=40?'Discoloured · reduced cooling':'Brown · drain and refill'));
  return {lines,actions:['Drain','Fill']};
 }
 if(target==='filter'){
  const descriptions={unknown:'Air filter fitment or condition not inspected.',missing:'No air filter fitted. Dust can damage the engine, turbo or blower.',clean:'Filter is clean. No visible blockage.',dirty:'Dirt is building up between the pleats.',replace:'Filter is heavily clogged. Replacement due.'};
  const status=inspection.filterState;
  return {lines:[descriptions[status]],actions:status==='missing'?['Fit filter']:['Replace','Remove']};
 }
 if(target==='plug'){
  const descriptions={unknown:'Spark plug condition not inspected.',missing:'No spark plug fitted.',normal:'Firing tip looks normal, with no visible fouling.','carbon-fouled':'Dry black carbon deposits on the firing tip.','oil-fouled':'Wet, oily deposits on the firing tip.',overheated:'Pale, blistered firing tip shows signs of excess heat.',worn:'Electrode is worn, leaving a larger firing gap.','ash-fouled':'Light crusty deposits on the firing tip.'};
  return {lines:[descriptions[inspection.plugState]],actions:inspection.plugState==='missing'?['Fit plug']:['Clean & refit','Replace']};
 }
 return {lines:[],actions:['Tune']};
}
// Inventory availability is independent of implementation availability.
// Service operations must recheck actual stock, quantities and fitment at
// the transaction boundary when the mechanical actions are implemented.
function servicePartFits(part,c,fluid=false){
 if(!c||!part)return false;
 if(part.layout)return part.quantity>0&&part.layout===engineCatalog.engineFamily(c.id,window.MMCAccount.getFittedMotor());
 if(Object.hasOwn(part,'quantity')&&(!Number.isFinite(part.quantity)||part.quantity<=0))return false;
 if(fluid&&Object.hasOwn(part,'volumeLitres')&&(!Number.isFinite(part.volumeLitres)||part.volumeLitres<=0))return false;
 const models=Object.hasOwn(part,'compatibleModelIds'),model=Object.hasOwn(part,'modelId');
 if(models&&(!Array.isArray(part.compatibleModelIds)||!part.compatibleModelIds.includes(c.id)))return false;
 if(model&&part.modelId!==c.id)return false;
 if(models||model)return true;
 if(part.universal===true||part.id===DADS_OLD_OIL.id)return true;
 // Fluids match their actual fluid kind; model-specific solid parts must
 // have confirmed fitment or an explicit universal designation.
 return fluid&&part.universal!==false;
}
function serviceStockStatus(c,target,label,items){
 let match=null,fluid=false;
 if(['oil','coolant'].includes(target)&&label==='Drain')return 'not-required';
 if(target==='oil'&&label==='Fill'){
  fluid=true;match=p=>p.category==='Consumables'&&p.type==='Fluid'&&p.fluidKind==='Engine oil';
 }else if(target==='coolant'&&label==='Fill'){
  fluid=true;match=p=>p.category==='Consumables'&&p.type==='Fluid'&&p.fluidKind==='Coolant';
 }else if(target==='filter'&&(label==='Replace'||label==='Fit filter')){
  match=p=>['Consumables','Intake & boost'].includes(p.category)&&p.type==='Air filters';
 }else if(target==='plug'&&(label==='Replace'||label==='Fit plug')){
  match=p=>['Consumables','Fuel & ignition'].includes(p.category)&&p.type==='Spark plugs';
 }else if(target==='vehicle'&&label==='Repair')return 'unknown'; // no repair bill of materials yet
 else if((target==='vehicle'&&label==='Tune')||(target==='filter'&&label==='Remove')||(target==='plug'&&label==='Clean & refit'))return 'not-required';
 else return 'unknown';
 return items.some(p=>match(p)&&servicePartFits(p,c,fluid))?'available':'missing';
}
function serviceActionGate(stock,mechanicsReady){
 if(stock==='missing')return {disabled:true,reason:'No compatible stock in totes.'};
 if(stock==='unknown')return {disabled:true,reason:'Parts requirements not diagnosed yet.'};
 if(stock!=='available'&&stock!=='not-required')return {disabled:true,reason:'Stock availability unknown.'};
 if(!mechanicsReady)return {disabled:true,reason:stock==='available'?'Stock available; servicing not active yet.':'Service actions not active yet.'};
 return {disabled:false,reason:''};
}
function oilChoices(c){
 return ownedSpareParts().filter(p=>p.category==='Consumables'&&p.type==='Fluid'&&p.fluidKind==='Engine oil'&&servicePartFits(p,c,true)&&
  (p.id===DADS_OLD_OIL.id||(p.source==='oilStock'&&Number.isInteger(p.quantity)&&p.quantity>0&&Number.isInteger(p.condition)&&p.condition>=0&&p.condition<=100)))
  .sort((a,b)=>a.id===DADS_OLD_OIL.id?-1:b.id===DADS_OLD_OIL.id?1:a.name.localeCompare(b.name));
}
function oilReady(c){
 return !!window.MMCAccount.isOilServiceReady?.()&&recordedVehicleInspection(c).oil!==null;
}
function componentReady(c,target){
 const d=recordedVehicleInspection(c);
 return !!window.MMCAccount.isComponentServiceReady?.()&&(target==='coolant'?d.coolant!==null:target==='filter'?d.filterState!=='unknown':target==='plug'?d.plugState!=='unknown':false);
}
function componentChoices(c,target){
 return ownedSpareParts().filter(p=>p.source==='serviceStock'&&p.kind===target&&p.quantity>0&&servicePartFits(p,c,target==='coolant'));
}
function componentAllowed(target,label,d){
 if(target==='coolant')return label==='Drain'?d.coolant>0:d.coolant===0;
 if(target==='filter')return label==='Remove'?['clean','dirty','replace'].includes(d.filterState):d.filterState!=='unknown';
 if(target==='plug')return label==='Clean & refit'? !['unknown','missing'].includes(d.plugState):d.plugState!=='unknown';
 return false;
}
function tuneReady(c){
 return !!(c&&vehicleRegistration?.modelId===c.id&&registrationState==='ready'&&(/^[A-Z]{3}-[0-9]{3}$/).test(vehicleRegistration.plate)&&typeof window.MMCAccount.loadTiming==='function'&&typeof window.MMCAccount.saveTiming==='function');
}
function renderServiceActions(actions,c,target){
 const panel=$('service-actions');panel.replaceChildren();
 const inventory=ownedSpareParts(),stockStates=[],details=recordedVehicleInspection(c);
 const level=details.oil,isComponent=['coolant','filter','plug'].includes(target);
 const ready=target==='oil'?oilReady(c):isComponent&&componentReady(c,target);
 for(const label of actions){
  let stock=serviceStockStatus(c,target,label,inventory);
  if(isComponent&&ready&&stock==='available'&&!componentChoices(c,target).length)stock='missing';
  const canAct=!busy&&(target==='vehicle'?label==='Tune'&&tuneReady(c):ready&&(target==='oil'?((label==='Drain'&&level>0)||(label==='Fill'&&level===0)):componentAllowed(target,label,details)));
  const gate=serviceActionGate(stock,canAct);
  if(ready&&!busy&&gate.disabled&&stock!=='missing'){
   if(target==='oil')gate.reason=label==='Drain'?'Engine oil is already empty.':'Drain the oil before filling.';
   if(target==='coolant')gate.reason=label==='Drain'?'Coolant is already empty.':'Drain coolant before filling.';
   if(target==='plug'&&label==='Clean & refit')gate.reason='No fitted spark plugs to service.';
  }
  stockStates.push(stock);
  const button=document.createElement('button');button.type='button';button.disabled=gate.disabled;button.textContent=label;
  button.dataset.stock=stock;button.title=gate.reason;button.setAttribute('aria-label',label+(gate.reason?' — '+gate.reason:''));
  if(!gate.disabled)button.onclick=()=>target==='vehicle'?void openTiming(c):target==='oil'?void runOilFlow(label==='Drain'?'drain':'fill'):void runComponentFlow(target,label);
  panel.append(button);
 }
 if(target==='oil'){
  $('service-actions-status').textContent=oilServiceMessage||(ready?(level===0?'Ready to fill.':'Drain before filling.'):'Oil service state not loaded yet.');
 }else if(target==='vehicle'&&tuneReady(c)){$('service-actions-status').textContent=tuneServiceMessage||'Basic ignition timing available.';
 }else if(isComponent&&ready){
  $('service-actions-status').textContent=componentServiceMessage||(target==='coolant'&&details.coolant>0?'Drain before filling.':stockStates.includes('missing')?'No compatible stock in totes.':target==='plug'?'Clean or adjust spark gap.':'Select a service action.');
 }else $('service-actions-status').textContent=stockStates.includes('missing')?'No compatible stock in totes.':stockStates.includes('unknown')?'Repair parts not diagnosed yet.':stockStates.includes('available')?'Stock available; servicing not active yet.':'Service actions not active yet.';
}
function openComponentChoice(c,target,label,choices){
 if(scene!=='service'||busy||selected!==c||serviceSelection!==target)return;
 componentChoice={target,label};
 $('oil-choice-title').textContent=target==='coolant'?'Choose coolant':target==='filter'?'Choose air filter':'Choose spark plug set';
 const list=$('oil-choice-list');list.replaceChildren();
 for(const part of choices){
  const button=document.createElement('button');button.type='button';
  const name=document.createElement('span');name.textContent=part.name;
  const info=document.createElement('small');info.textContent=part.quantity+' in stock'+(target==='filter'?' · '+engineCatalog.wearLabel(part.condition):target==='plug'?' · '+part.appearance.replaceAll('-',' '):'');
  button.append(name,info);engineCatalog.illustrate(button,part);button.onclick=()=>void runComponentFlow(target,label,part.stockId);list.append(button);
 }
 if(list.children.length){$('oil-choice-dialog').showModal();list.children[0].focus({preventScroll:true});}
}
// Show the real parked car behind the custom adjustment dialog. Service state,
// selected vehicle, fitted parts and all account writes remain in the service UI.
async function mountServiceTools(dialog){
 const {instrument}=await import('../pwa/instruments-v1.16.6.mjs');
 if(!dialog.open)return;
 const timing=dialog.id==='timing-dialog';
 for(const [id,kind,title,format] of timing?[['timing-input','timing','Ignition timing',v=>v+'°']]:
  [['plug-gap-input','gap','Spark plug gap',v=>(v/100).toFixed(2)+' mm'],['plug-heat-input','heatRange','Plug heat range',v=>v+' / 9']]){
  const field=$(id),bank=field.closest('.mmc-tuning-bank');
  if(!bank)continue;
  const tool=instrument(kind,title,{min:+field.min,max:+field.max,step:+field.step||1,format,
   read:()=>+field.value,disabled:()=>field.disabled,write:n=>{field.value=n;field.dispatchEvent(new Event('input'))}});
  field.task?.remove();field.task=tool;bank.prepend(tool);
 }
}
function layoutWorkshopOverlay(dialog){
 if(!dialog?.open)return;
 const r=game.getBoundingClientRect?.();
 if(!r?.width||!r.height)return;
 for(const [key,value] of Object.entries({'--tune-x':r.left+r.width/2,'--tune-y':r.top+r.height/2,'--tune-w':Math.min(r.width*.91,700),'--tune-h':r.height*.94}))dialog.style.setProperty(key,value+'px');
}
function setWorkshopBackdrop(active,dialog){
 if(!active){
  if(!game.dataset.workshopOverlay)return;
  delete game.dataset.workshopOverlay;
  if(scene==='service'){bg.hidden=true;car.hidden=true;}
  syncGarageLife();return;
 }
 if(scene!=='service'||!selected||!dialog?.open)return;
 if(serviceOrigin==='garage'){
  bg.src=L+'mum-and-dads-garage/panorama-v1.10.7.webp';parkGarage(selected);
  bg.hidden=false;car.hidden=false;game.dataset.workshopOverlay='garage';
 }else game.dataset.workshopOverlay='pits';
 syncGarageLife();layoutWorkshopOverlay(dialog);
}
function paintWorkshopRange(input){
 const min=Number(input.min),max=Number(input.max),value=Number(input.value);
 if(!Number.isFinite(min)||!Number.isFinite(max)||!Number.isFinite(value)||max<=min)return;
 const percent=n=>Math.max(0,Math.min(100,(n-min)/(max-min)*100));
 const level=percent(value),start=min<0&&max>0?percent(0):0;
 input.style.setProperty('--range-start',Math.min(start,level)+'%');
 input.style.setProperty('--range-end',Math.max(start,level)+'%');
}
function resizeWorkshopOverlay(){
 for(const id of ['timing-dialog','plug-service-dialog'])layoutWorkshopOverlay($(id));
}
window.addEventListener?.('resize',resizeWorkshopOverlay);
document.addEventListener?.('fullscreenchange',resizeWorkshopOverlay);
const TIMING_MIN=-40,TIMING_MAX=40;
let timingLimit=20;
const validTiming=offset=>Number.isInteger(offset)&&offset>=TIMING_MIN&&offset<=TIMING_MAX;
const timingLabel=offset=>offset===0?'Stock (0°)':offset>0?'+'+offset+'° advance':Math.abs(offset)+'° retard';
function renderTiming(){
 const ready=validTiming(timingDraft)&&tuneReady(selected)&&!busy;
 const legacy=ready&&Math.abs(timingDraft)>timingLimit;
 const range=$('timing-input'),scale=$('timing-dialog').querySelector('.mmc-timing-scale');
 range.min=-timingLimit;range.max=timingLimit;
 scale.firstElementChild.textContent='−'+timingLimit+'° Retard';
 scale.lastElementChild.textContent='+'+timingLimit+'° Advance';
 $('timing-display').textContent=validTiming(timingDraft)?timingLabel(timingDraft):'—';
 $('timing-input').value=String(validTiming(timingDraft)?timingDraft:0);paintWorkshopRange($('timing-input'));
 range.disabled=!ready;$('timing-minus').disabled=!ready||timingDraft<=-timingLimit;$('timing-plus').disabled=!ready||timingDraft>=timingLimit;
 $('timing-reset').disabled=!ready||timingDraft===0;$('timing-save').disabled=!ready||legacy;$('timing-close').disabled=busy;
 range.task?.sync();
 $('timing-status').textContent=timingMessage||(legacy?'Saved timing stays active. New settings beyond ±20° need a C&S ECU.':
  timingLimit===20?'Stock range ±20°. Fit an ECU at C&S › Ignition › ECUs for ±40°.':'Race ECU fitted · ±40°');
}
async function openTiming(c){
 const dialog=$('timing-dialog');
 if(scene!=='service'||serviceSelection!=='vehicle'||selected!==c||busy||dialog.open||$('oil-choice-dialog').open||$('plug-service-dialog').open||!tuneReady(c)||!ownedCars().includes(c))return;
 timingDraft=null;timingMessage='Loading ignition timing…';busy=true;renderTiming();dialog.showModal();setWorkshopBackdrop(true,dialog);
 try{
  const [offset,work]=await Promise.all([window.MMCAccount.loadTiming(),window.MMCAccount.loadRaceBuild(vehicleRegistration.plate)]);
  if(!validTiming(offset))throw Error('Invalid timing');
  timingLimit=work.ecu===1?TIMING_MAX:20;
  timingDraft=offset;timingMessage='';
 }catch(error){timingMessage='Timing unavailable. Reopen to retry.';console.warn('Timing unavailable:',error?.message);}
 finally{busy=false;if(dialog.open&&selected===c){renderTiming();void mountServiceTools(dialog);$('timing-input').disabled?$('timing-close').focus({preventScroll:true}):$('timing-input').focus({preventScroll:true});}}
}
function setTimingDraft(value){
 if(busy||!$('timing-dialog').open||!validTiming(timingDraft))return;
 const next=Number(value);if(!validTiming(next))return;
 timingDraft=Math.max(-timingLimit,Math.min(timingLimit,next));timingMessage='';renderTiming();
}
function closeTiming(){if(!busy&&$('timing-dialog').open){setWorkshopBackdrop(false);$('timing-dialog').close();}}
async function applyTiming(){
 const c=selected,dialog=$('timing-dialog');
 if(!dialog.open||busy||scene!=='service'||serviceSelection!=='vehicle'||!tuneReady(c)||!validTiming(timingDraft)||Math.abs(timingDraft)>timingLimit)return;
 busy=true;timingMessage='Saving ignition timing…';renderTiming();
 try{
  await window.MMCAccount.saveTiming(timingDraft);
  tuneServiceMessage='Ignition timing: '+timingLabel(timingDraft)+'.';
  setWorkshopBackdrop(false);dialog.close();
 }catch(error){timingMessage='Could not save timing. Retry.';console.warn('Timing save deferred:',error?.message);}
 finally{busy=false;if(scene==='service'&&selected===c){renderServiceDiagnosis(c);if(dialog.open)renderTiming();}}
}
const PLUG_GAP_MIN=40,PLUG_GAP_MAX=150,PLUG_GAP_STEP=5;
const validPlugGap=gap=>Number.isInteger(gap)&&gap>=PLUG_GAP_MIN&&gap<=PLUG_GAP_MAX&&gap%PLUG_GAP_STEP===0;
const validPlugHeat=heat=>Number.isInteger(heat)&&heat>=1&&heat<=9;
const plugHeatLabel=heat=>heat===1?'Coldest':heat===9?'Hottest':heat===5?'Standard':heat<5?'Cold '+heat+'/9':'Hot '+heat+'/9';
const cleanablePlug=state=>['carbon-fouled','oil-fouled','ash-fouled'].includes(state);
function renderPlugWorkshop(){
 const c=selected,details=recordedVehicleInspection(c),fitted=componentReady(c,'plug')&&componentAllowed('plug','Clean & refit',details),ready=validPlugGap(plugGapDraft)&&validPlugHeat(plugHeatDraft)&&fitted&&!busy;
 $('plug-service-condition').textContent=serviceReadout('plug',details).lines[0];
 $('plug-gap-display').textContent=validPlugGap(plugGapDraft)?(plugGapDraft/100).toFixed(2)+' mm':'—';
 $('plug-gap-input').value=String(validPlugGap(plugGapDraft)?plugGapDraft:100);
 $('plug-heat-display').textContent=validPlugHeat(plugHeatDraft)?plugHeatLabel(plugHeatDraft):'—';
 $('plug-heat-input').value=String(validPlugHeat(plugHeatDraft)?plugHeatDraft:5);paintWorkshopRange($('plug-gap-input'));paintWorkshopRange($('plug-heat-input'));
 $('plug-heat-input').disabled=!ready;
 $('plug-gap-input').disabled=!ready;$('plug-gap-minus').disabled=!ready||plugGapDraft===PLUG_GAP_MIN;$('plug-gap-plus').disabled=!ready||plugGapDraft===PLUG_GAP_MAX;
 $('plug-service-clean').disabled=busy||!fitted||!cleanablePlug(details.plugState);
 $('plug-service-refit').disabled=!ready;$('plug-service-close').disabled=busy;
 $('plug-gap-input').task?.sync();$('plug-heat-input').task?.sync();
 $('plug-service-status').textContent=plugGapMessage||(!fitted?'No fitted spark plugs to service.':details.plugState==='normal'?'Plugs are clean.':cleanablePlug(details.plugState)?'Clean the fouling before refitting.':'Damaged or worn plugs need replacement.');
}
async function openPlugWorkshop(c){
 const dialog=$('plug-service-dialog');
 if($('timing-dialog').open||scene!=='service'||serviceSelection!=='plug'||selected!==c||busy||dialog.open||$('oil-choice-dialog').open||!componentReady(c,'plug')||!componentAllowed('plug','Clean & refit',recordedVehicleInspection(c)))return;
 plugGapDraft=null;plugHeatDraft=null;plugGapMessage='Loading spark plug settings…';busy=true;
 renderPlugWorkshop();dialog.showModal();setWorkshopBackdrop(true,dialog);
 try{
  const tune=await window.MMCAccount.loadPlugSettings();
  if(!validPlugGap(tune.gap)||!validPlugHeat(tune.heatRange))throw Error('Invalid plug settings');
  plugGapDraft=tune.gap;plugHeatDraft=tune.heatRange;plugGapMessage='';
 }catch(error){plugGapMessage='Plug settings unavailable. Reopen to retry.';console.warn('Spark plug settings unavailable:',error?.message);}
 finally{busy=false;if(dialog.open&&selected===c){renderPlugWorkshop();void mountServiceTools(dialog);$('plug-gap-input').disabled?$('plug-service-close').focus({preventScroll:true}):$('plug-gap-input').focus({preventScroll:true});}}
}
function setPlugGapDraft(value){
 if(busy||!$('plug-service-dialog').open||!validPlugGap(plugGapDraft))return;
 const gap=Number(value);
 if(!validPlugGap(gap))return;
 plugGapDraft=gap;plugGapMessage='';renderPlugWorkshop();
}
function setPlugHeatDraft(value){
 if(busy||!$('plug-service-dialog').open||!validPlugHeat(plugHeatDraft))return;
 const heat=Number(value);
 if(!validPlugHeat(heat))return;
 plugHeatDraft=heat;plugGapMessage='';renderPlugWorkshop();
}
function closePlugWorkshop(){
 if(busy)return;
 const dialog=$('plug-service-dialog');if(dialog.open){setWorkshopBackdrop(false);dialog.close();}
}
async function cleanWorkshopPlug(){
 const c=selected,dialog=$('plug-service-dialog');
 if(!dialog.open||busy||scene!=='service'||serviceSelection!=='plug'||!componentReady(c,'plug')||!cleanablePlug(recordedVehicleInspection(c).plugState))return;
 busy=true;plugGapMessage='Cleaning spark plugs…';renderPlugWorkshop();
 try{await window.MMCAccount.performComponentService('plug','clean');plugGapMessage='Spark plugs cleaned.';}
 catch(error){plugGapMessage='Cleaning failed. Check the fitted plugs and retry.';try{await window.MMCAccount.loadServiceComponents();}catch{}console.warn('Plug cleaning deferred:',error?.message);}
 finally{busy=false;if(scene==='service'&&selected===c){renderServiceDiagnosis(c);renderServiceInspection(c);if(dialog.open)renderPlugWorkshop();}}
}
async function refitWorkshopPlug(){
 const c=selected,dialog=$('plug-service-dialog');
 if(!dialog.open||busy||scene!=='service'||serviceSelection!=='plug'||!componentReady(c,'plug')||!componentAllowed('plug','Clean & refit',recordedVehicleInspection(c))||!validPlugGap(plugGapDraft)||!validPlugHeat(plugHeatDraft))return;
 busy=true;plugGapMessage='Saving spark plug settings…';renderPlugWorkshop();
 try{
  await window.MMCAccount.savePlugSettings(plugGapDraft,plugHeatDraft);
  componentServiceMessage='Spark plugs refitted at '+(plugGapDraft/100).toFixed(2)+' mm · '+plugHeatLabel(plugHeatDraft)+'.';
  setWorkshopBackdrop(false);dialog.close();
 }catch(error){plugGapMessage='Could not save plug settings. Retry.';console.warn('Spark plug settings save deferred:',error?.message);}
 finally{busy=false;if(scene==='service'&&selected===c){renderServiceDiagnosis(c);renderServiceInspection(c);if(dialog.open)renderPlugWorkshop();}}
}
async function runComponentFlow(target,label,stockId=''){
 const c=selected,dialog=$('oil-choice-dialog');
 if(target==='plug'&&label==='Clean & refit'){await openPlugWorkshop(c);return;}
 if($('timing-dialog').open||$('plug-service-dialog').open||scene!=='service'||serviceSelection!==target||!c||!ownedCars().includes(c)||busy||!componentReady(c,target)||!componentAllowed(target,label,recordedVehicleInspection(c)))return;
 const choicesRequired=['Fill','Fit filter','Fit plug','Replace'].includes(label);
 const action=label==='Drain'?'drain':label==='Remove'?'remove':target==='coolant'?'fill':'fit';
 if(stockId&&(!dialog.open||componentChoice?.target!==target||componentChoice?.label!==label||!componentChoices(c,target).some(p=>p.stockId===stockId)))return;
 if(!stockId&&dialog.open)return;
 if(choicesRequired&&!stockId&&!componentChoices(c,target).length)return;
 if(dialog.open){busy=true;dialog.close();componentChoice=null;}
 busy=true;let choices=null;componentServiceMessage=choicesRequired&&!stockId?'Checking stock…':'Servicing…';renderServiceDiagnosis(c);
 try{
  if(choicesRequired&&!stockId){
   await window.MMCAccount.loadServiceComponents();
   if(!componentAllowed(target,label,recordedVehicleInspection(c)))throw Error('Service state changed');
   choices=componentChoices(c,target);componentServiceMessage=choices.length?'Select a stocked part.':'No compatible stock in totes.';
  }else{
   await window.MMCAccount.performComponentService(target,action,stockId);
   componentServiceMessage=label==='Drain'?'Coolant drained.':label==='Remove'?'Air filter returned to tote.':target==='coolant'?'Coolant filled.':target==='filter'?'Air filter fitted.':'Spark plug set fitted.';
  }
 }catch(error){
  componentServiceMessage='Service failed. Check the stock in your totes and retry.';
  try{await window.MMCAccount.loadServiceComponents();}catch{}
  console.warn('Service deferred:',error?.message);
 }finally{
  busy=false;
  if(scene==='service'&&selected===c){renderServiceDiagnosis(c);renderServiceInspection(c);if(choices?.length)openComponentChoice(c,target,label,choices);}
 }
}
function openOilChoice(c,choices){
 if(scene!=='service'||serviceSelection!=='oil'||busy||selected!==c||recordedVehicleInspection(c).oil!==0)return;
 componentChoice=null;$('oil-choice-title').textContent='Choose engine oil';
 const list=$('oil-choice-list');list.replaceChildren();
 for(const oil of choices){
  const button=document.createElement('button');button.type='button';
  const name=document.createElement('span');name.textContent=oil.name;
  const info=document.createElement('small');info.textContent=(Number.isFinite(oil.volumeLitres)?oil.volumeLitres+' L · ':'')+(oil.id===DADS_OLD_OIL.id?'Free · dirty oil':oil.quantity+' bottle'+(oil.quantity===1?'':'s')+' · condition '+oil.condition+'%');
  button.append(name,info);engineCatalog.illustrate(button,oil);button.onclick=()=>void runOilFlow('choose',oil.id);list.append(button);
 }
 if(list.children.length){$('oil-choice-dialog').showModal();list.children[0].focus({preventScroll:true});}
}
function closeOilChoice(){
 if(busy)return;
 const dialog=$('oil-choice-dialog');if(dialog.open)dialog.close();
}
async function runOilFlow(kind,stockId=''){
 const c=selected,dialog=$('oil-choice-dialog');
 if($('timing-dialog').open||$('plug-service-dialog').open||scene!=='service'||serviceSelection!=='oil'||!c||!ownedCars().includes(c)||busy||!oilReady(c)||!['drain','fill','choose'].includes(kind))return;
 if(kind==='choose'&&(!dialog.open||!oilChoices(c).some(p=>p.id===stockId)))return;
 if(kind!=='choose'&&dialog.open)return;
 const initialLevel=recordedVehicleInspection(c).oil;
 if(kind==='drain'?initialLevel===0:initialLevel!==0)return;
 if(dialog.open)dialog.close();
 busy=true;let choices=null;
 oilServiceMessage=kind==='drain'?'Draining oil…':kind==='fill'?'Checking oil stock…':'Filling engine oil…';renderServiceDiagnosis(c);
 try{
  if(kind==='fill'){
   await window.MMCAccount.loadOilService();
   if(recordedVehicleInspection(c).oil!==0)throw Error('Drain oil before filling');
   const oils=oilChoices(c);
   if(oils.some(p=>p.id!==DADS_OLD_OIL.id)){choices=oils;oilServiceMessage='Select an oil bottle.';}
   else{stockId=DADS_OLD_OIL.id;await window.MMCAccount.performOilService('fill',stockId);oilServiceMessage="Filled with Dad's old oil.";}
  }else{
   await window.MMCAccount.performOilService(kind==='drain'?'drain':'fill',stockId);
   oilServiceMessage=kind==='drain'?'Oil drained.':stockId===DADS_OLD_OIL.id?"Filled with Dad's old oil.":'Oil filled.';
  }
 }catch(error){
  oilServiceMessage='Oil service failed. Check oil stock and retry.';
  try{await window.MMCAccount.loadOilService();}catch{}
  console.warn('Oil service deferred:',error?.message);
 }finally{
  busy=false;
  if(scene==='service'&&selected===c){
   renderServiceDiagnosis(c);renderServiceInspection(c);
   if(choices)openOilChoice(c,choices);
  }
 }
}
let repairMessage='',repairKey=null,serviceQuote=null;
const exchange=$('exchange'),confirmExchange=$('exchange-go'),exitExchange=$('exchange-close');
let exchangeToken=0;
exitExchange.onclick=()=>{if(!busy)exchange.close()};
exchange.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
exchange.addEventListener('close',()=>{
 // A queued close event can arrive after a rapid reopen.
 if(!exchange.open){exchangeToken++;confirmExchange.onclick=null}
});
async function showDyno(history,plate,resume=null){
 const dialog=$('dyno'),account=window.MMCAccount,car=selected;
 if(busy||dialog.open||!plate||!car||!state)return;
 if(history?!$('clipboard').open:scene!=='shop'||!isRaceworks()||!shopReady)return;
 const session=Symbol();
 dialog.session=session;
 dialog.dataset.history=String(history);
 dialog.dataset.pending='false';
 dialog.updateSnapshot=()=>({plate,history});
 $('dyno-car').textContent=car.name+' · '+plate;
 $('dyno-status').textContent='';
 for(const id of ['paper','tabs','run','tune'])$('dyno-'+id).hidden=true;
 $('dyno-intro').hidden=false;$('dyno-intro').textContent='Loading…';
 $('dyno-leave').disabled=false;
 $('dyno-leave').onclick=()=>dialog.close();
 dialog.showModal();
 try{
  const {mountDyno}=await import('../pwa/dyno-ui-v1.16.23.mjs');
  if(!dialog.open||dialog.session!==session)return;
  await mountDyno({dialog,plate,history,cash:state.cash,account,resume,updating:()=>updateReady,
   onProfile:(profile,jobs)=>{
    state=profile;hud();
    if(jobs&&scene==='shop'&&isRaceworks()){
     shopItems=raceworksStock(jobs,shopItems.filter(p=>p.source!=='raceworks'));
     renderShopList();
    }else renderShopDetails();
   }});
 }catch(error){
  if(dialog.open&&dialog.session===session)$('dyno-intro').textContent='Dyno unavailable. Close and reopen to retry.';
 }
}
$('shop-dyno').onclick=()=>showDyno(false,worksPlate);
$('clipboard-dyno').onclick=()=>showDyno(true,$('clipboard-dyno').dataset.plate);
async function openClipboard(){
 if(scene!=='garage'||!licenceLicensed||busy||$('clipboard').open)return;
 const dialog=$('clipboard'),car=selected,token=Symbol();
 dialog.session=token;
 $('clipboard-car').textContent=car.name;
 $('clipboard-dyno').disabled=true;
 $('clipboard-list').textContent='Checking fitted parts…';
 $('clipboard-close').onclick=()=>dialog.close();
 dialog.showModal();
 try{
  const account=window.MMCAccount;
  const ui=await import('../pwa/clipboard-v1.16.23.mjs');
  const current=()=>dialog.open&&dialog.session===token&&scene==='garage'&&selected===car;
  let fitting=false;
  async function refresh(){
   const [quote,service,oil]=await Promise.all([account.replacementQuote(false),account.loadServiceComponents(),account.loadOilService()]);
   const ctx=quote.context;
   if(!current())return;
   if(ctx.modelId!==car.id)throw Error('Car changed');
   ui.renderClipboard(dialog,car.name,ctx,{...service,...oil},quote.rows,async(offer,row,detail)=>{
    if(fitting||busy||!current()||!row.isConnected)return;
    fitting=true;row.disabled=true;
    $('clipboard-dyno').disabled=true;detail.textContent='Fitting…';
    try{
     const receipt=await account.replaceParts(quote,offer.key);
     if(!current())return;
     state=receipt.profile;hud();
     await refresh();
    }catch(error){
     if(current()){
      row.disabled=false;detail.textContent='Check totes · retry';
      row.title=error.message;
      try{await refresh()}catch{}
      if(current())$('clipboard-car').textContent=error.message;
     }
    }finally{fitting=false}
   });
   $('clipboard-dyno').dataset.plate=ctx.plate;
   $('clipboard-dyno').disabled=false;
  }
  await refresh();
 }catch(error){
  if(dialog.open&&dialog.session===token)$('clipboard-list').textContent='Couldn’t load installed parts. Close and reopen to retry.';
 }
}
$('garage-clipboard').onclick=openClipboard;
$('garage-nitrous').onclick=async()=>{
 const dialog=$('nitrous-refill'),car=selected,uid=window.MMC_ACCOUNT_UID;
 const current=()=>scene==='garage'&&licenceLicensed&&car===selected&&uid===window.MMC_ACCOUNT_UID;
 if(!current()||!car||!state||busy||dialog.open||dialog.pending)return;
 try{
  const {openRefill}=await import('../pwa/refill-v1.16.11.mjs');
  if(current()&&!busy&&!dialog.open&&!dialog.pending)await openRefill(dialog,{account:window.MMCAccount,car,current,onProfile:profile=>{state=profile;hud()}});
 }catch{status('Refill stand unavailable. Try again.')}
};
$('garage-toolbox').onclick=()=>{if(scene==='garage'&&licenceLicensed)void openExchange('garage')};
$('mechanic-fix').onclick=()=>{if(scene==='mechanic'&&!mechanicUI?.isBusy())void openExchange('paid')};
async function openExchange(mode,part){
 if(busy||exchange.open)return;
 const dispose=mode==='dispose',one=mode==='one',scrap=dispose&&part.condition===0;
 const garage=mode==='garage'||one&&serviceOrigin==='garage',paid=mode==='paid'||garage;
 exchange.dataset.mode=garage?'garage':mode;
 const token=++exchangeToken,note=$('exchange-note'),list=$('exchange-list'),cost=$('exchange-cost');
 const title=$('exchange-title'),select=$('exchange-select'),choices=[];
 select.hidden=true;select.onclick=null;
 title.textContent=dispose?scrap?'Scrap part':'Sell part':garage?(one?'Repair part':'Garage repairs'):paid?'Fix all':'Replace part';
 note.textContent='Checking your parts…';list.replaceChildren();cost.textContent='';confirmExchange.hidden=true;
 exchange.showModal();exitExchange.focus();
 const add=(item,detail)=>{
  const row=document.createElement(paid?'label':'div'),name=document.createElement('strong'),line=document.createElement('small');
  const copy=paid?document.createElement('span'):row;
  if(paid){
   const input=document.createElement('input');
   input.type='checkbox';input.checked=one||item.health===0&&!item.missing;input.id='exchange-choice-'+choices.length;
   input.setAttribute('aria-label',item.name);row.htmlFor=input.id;row.className='repair-choice';
   choices.push({input,item});row.append(input,copy);
  }
  name.textContent=item.name;line.textContent=detail;copy.append(name);if(dispose)engineCatalog.illustrate(copy,item);copy.append(line);list.append(row);
 };
 try{
  const quote=dispose?null:await window.MMCAccount.replacementQuote(garage?'garage':paid);
  if(token!==exchangeToken||!exchange.open)return;
  let order=quote;
  const rows=quote?.rows.filter(r=>!one||r.key===part.key)??[],count=rows.filter(r=>r.item||paid).length;
  if(dispose){
   add(part,engineCatalog.wearLabel(part.health!=null?part.health/1e6:part.condition));
   note.textContent=scrap?'This failed part will move to your scrap stockpile. You won’t get cash now.':'Remove this part from your tote and credit your balance?';
   confirmExchange.textContent=scrap?'Scrap':'Sell · $'+engineCatalog.SALE_PRICE;
   cost.textContent=scrap?'No payout':'One part';
  }else{
   for(const r of rows){
    const action=r.item?r.item.name+' · '+engineCatalog.wearLabel(r.next/1e6):r.reason;
    add(r,paid?r.severity.replace('wear','damage')+' · '+formatMoney(r.base):r.severity+' → '+action);
   }
   if(!rows.length)note.textContent=garage&&quote.context?.rows.some(r=>r.missing)?'Fit matching parts first.':paid&&quote.context?.rows.some(r=>r.slot==='block')?'Engine blocks are only sold at C&S. Fit owned spares from the garage.':'No worn parts to replace.';
   else if(!paid){
    note.textContent='Uses the least-worn compatible spare in your totes. Removed parts go back in.';
    cost.textContent=count+' of '+rows.length+' ready · Free';
    confirmExchange.textContent=one?'Replace':'Replace '+count;
   }
  }
  confirmExchange.hidden=!dispose&&!count;
  confirmExchange.disabled=confirmExchange.hidden;
  if(paid&&count){
   const failedEngine=choices.filter(({item:r})=>r.health===0&&!r.missing&&r.key.startsWith(r.engine+'/')&&!['radiator','engine-cooling'].includes(r.slot));
   let engineOnly;
   if(!one&&failedEngine.length){
    engineOnly=document.createElement('button');engineOnly.id='exchange-engine';engineOnly.type='button';
    engineOnly.textContent='Failed engine parts only · '+formatMoney(failedEngine.reduce((sum,c)=>sum+c.item.total,0));
    engineOnly.onclick=()=>{
     if(busy)return;
     for(const choice of choices)choice.input.checked=failedEngine.includes(choice);
     updateOrder();
    };
    list.prepend(engineOnly);
   }
   function updateOrder(){
    const chosen=choices.filter(c=>c.input.checked).map(c=>c.item);
    const base=chosen.reduce((sum,r)=>sum+r.base,0);
    // Labour is rounded per item, exactly as in each workshop debit.
    const total=chosen.reduce((sum,r)=>sum+r.total,0);
    order={...quote,rows:chosen,total};
    engineOnly?.setAttribute('aria-pressed',String(chosen.length===failedEngine.length&&failedEngine.every(c=>c.input.checked)));
    select.textContent=chosen.length?'Clear all':'Select all';
    note.textContent=!chosen.length?'Select parts to repair.':total>quote.profile.cash?'Not enough cash · '+formatMoney(quote.profile.cash)+' available':
     !one&&chosen.every(r=>r.health===0)?'Failed parts selected · Tick any extras':garage?'Priced by damage · No labour charge':chosen.length+' of '+count+' selected';
    cost.textContent=garage?chosen.length+' / '+count+' selected':'Parts '+formatMoney(base)+' + '+quote.labour+'% labour '+formatMoney(total-base);
    confirmExchange.textContent=(garage?'Repair · ':'Pay ')+formatMoney(total);
    confirmExchange.disabled=!chosen.length||total>quote.profile.cash;
   }
   select.hidden=one;
   for(const {input} of choices)input.onchange=updateOrder;
   select.onclick=()=>{
    const checked=!order.rows.length;
    for(const {input} of choices)input.checked=checked;
    updateOrder();
   };
   updateOrder();
  }
  confirmExchange.onclick=async()=>{
   if(busy||token!==exchangeToken||!exchange.open||confirmExchange.disabled||confirmExchange.hidden)return;
   busy=true;exitExchange.disabled=confirmExchange.disabled=true;select.hidden=true;
   for(const {input} of choices)input.disabled=true;
   if(garage){
    let completed=false;
    try{
     const {garageTasks}=await import('../pwa/field-tasks-v1.16.15.mjs');
     completed=await garageTasks(order.rows);
    }catch(e){note.textContent=e.message}
    if(!completed||!exchange.open||token!==exchangeToken){
     busy=false;exitExchange.disabled=confirmExchange.disabled=false;
     if(exchange.open&&token===exchangeToken){
      for(const {input} of choices)input.disabled=false;
      select.hidden=one;confirmExchange.focus();
     }
     return;
    }
   }
   note.textContent=dispose?'Updating tote…':paid?'Repairing parts…':'Replacing parts…';
   try{
    const result=dispose?await window.MMCAccount.disposePart(part):await window.MMCAccount.replaceParts(order,one?part.key:null);
    state=dispose?result:result.profile;hud();
    if(dispose){partSelection=null;refreshAfterTrade();if(!scrap){exchange.close();return}}
    title.textContent=dispose?'Scrapped':paid?'Repairs complete':'Parts replaced';
    note.textContent=dispose?'Moved to your scrap stockpile.':paid?'Worn parts repaired · Failed parts replaced':result.completed+' replaced. Removed parts are in your totes.';
    cost.textContent=result.spent?formatMoney(result.spent)+' paid':'';
    list.replaceChildren();
   }catch(e){
    note.textContent=e.message;cost.textContent='';
    try{state=window.MMCAccount.getProfile();hud()}catch{}
   }finally{
    busy=false;confirmExchange.hidden=true;exitExchange.disabled=false;exitExchange.focus();
    if(scene==='service'){serviceQuote=null;void refreshServiceRegistration(selected)}
    if(scene==='garage')renderGarageTotes();
    if(scene==='parts')renderPartDetails();
    if(scrap||mode==='garage')void stockpile();
   }
  };
  if(scrap||mode==='garage')void stockpile();
 }catch(e){if(token===exchangeToken&&exchange.open)note.textContent=e.message}
 async function stockpile(){
  try{
   const pile=await window.MMCAccount.scrapSummary();
   if(token!==exchangeToken||!exchange.open)return;
   const tag=$('stockpile-total')??document.createElement('small');tag.id='stockpile-total';
   tag.textContent='Scrap stockpile · '+pile.count+' parts · '+engineCatalog.kgText(pile.kg);cost.append(tag);
  }catch{}
 }
}
function renderServiceDiagnosis(c){
 const list=$('service-faults'),priorScroll=repairKey?list.scrollTop:0;list.replaceChildren();list.scrollTop=0;
 $('service-target-name').textContent=SERVICE_INSPECTION_TARGETS[serviceSelection];
 for(const key of Object.keys(SERVICE_INSPECTION_TARGETS))$('inspect-'+key).setAttribute('aria-pressed',String(key===serviceSelection));
 if(serviceSelection!=='vehicle'){
  const details=serviceReadout(serviceSelection,recordedVehicleInspection(c));
  const guide=document.createElement('div');engineCatalog.illustrate(guide,{kind:serviceSelection});list.append(guide);
  for(const line of details.lines){const p=document.createElement('p');p.className='service-readout';p.textContent=line;list.append(p);}
  $('service-diagnosis-status').textContent='';
  renderServiceActions(details.actions,c,serviceSelection);
  return;
 }
 const faults=serviceQuote?.rows??recordedVehicleFaults(c);
 if(!faults?.length){
  const message=document.createElement('p');message.className='service-empty';
  message.textContent=faults===null?'Checking saved condition…':'No wear recorded.';list.append(message);
 }else for(const fault of faults){
  const row=document.createElement('div');row.className='service-fault';
  const name=document.createElement('strong');name.textContent=fault.name;row.append(name);
  if(fault.item||fault.garage){
   const fix=document.createElement('button');fix.className='wear-fix';fix.type='button';fix.disabled=busy;
   fix.textContent=fault.garage?'Repair':'Replace';fix.onclick=()=>void openExchange('one',fault);row.prepend(fix);
  }else if(fault.reason){
   const mark=document.createElement('span');mark.className='spare-missing';
   mark.textContent=fault.reason==='Not in totes'?'×':fault.reason;
   if(mark.textContent==='×'){mark.classList.add('missing-x');mark.setAttribute('aria-label',fault.reason);mark.title=fault.reason}
   row.prepend(mark);
  }
  if(fault.severity){const severity=document.createElement('small');severity.textContent=fault.severity;row.append(severity);}
  if(fault.garage)row.lastElementChild.textContent+=' · '+formatMoney(fault.total);
  list.append(row);
 }
 $('service-diagnosis-status').textContent=repairMessage||(faults?.some(row=>row.missing&&row.slot!=='filter'&&row.slot!=='plug')?'Fit matching internals':faults?.length?'Wear · highest first':'');
 if(faults?.some(f=>f.reason==='Not in totes'&&!f.item)){
  const key=document.createElement('span');key.className='spare-key';key.textContent='Not in totes';$('service-diagnosis-status').append(key);
 }
 renderServiceActions(['Tune'],c,'vehicle');
 list.scrollTop=priorScroll;
}
function selectServiceTarget(target){
 if(scene!=='service'||busy||!selected||!ownedCars().includes(selected)||!Object.hasOwn(SERVICE_INSPECTION_TARGETS,target))return;
 if(serviceSelection!==target){componentServiceMessage='';tuneServiceMessage='';}
 repairKey=null;repairMessage='';serviceSelection=target;renderServiceDiagnosis(selected);renderServiceInspection(selected);
}
async function refreshServiceRegistration(c){
 if(scene!=='service'||selected!==c)return;
 $('service-plate-value').textContent=plateLabel(c);
 if(vehicleRegistration?.modelId!==c.id){
  try{
   const v=await window.MMCAccount.ensureStarterVehicle();
   if(scene!=='service'||selected!==c||v.modelId!==c.id||!(/^[A-Z]{3}-[0-9]{3}$/).test(v.plate))return;
   vehicleRegistration=v;registrationState='ready';
  }catch(error){
   if(scene!=='service'||selected!==c)return;
   registrationState='error';console.warn('Service registration unavailable:',error?.message);
  }
 }
 if(scene==='service'&&selected===c&&typeof window.MMCAccount.loadOilService==='function'){
  try{await window.MMCAccount.loadOilService();}
  catch(error){if(scene==='service'&&selected===c)oilServiceMessage='Oil service unavailable; reopen to retry.';console.warn('Oil state unavailable:',error?.message);}
 }
 if(scene==='service'&&selected===c&&typeof window.MMCAccount.loadServiceComponents==='function'){
  try{
   if(window.MMCAccount.replacementQuote){
    const result=await window.MMCAccount.replacementQuote(serviceOrigin==='garage'?'garage':false);
    if(serviceOrigin==='garage'){
     const missing=result.context?.rows.filter(r=>r.missing&&!result.rows.some(x=>x.key===r.key))??[];
     result.rows.push(...missing);
    }
    if(scene==='service'&&selected===c)serviceQuote=result;
   }else await Promise.all([window.MMCAccount.loadServiceComponents(),window.MMCAccount.inspectWear?.()??window.MMCAccount.engineProject()]);
  }
  catch(error){if(scene==='service'&&selected===c)repairMessage=componentServiceMessage='Service unavailable. Reopen to retry.';console.warn('Component state unavailable:',error?.message);}
 }
 if(scene==='service'&&selected===c){$('service-plate-value').textContent=plateLabel(c);renderServiceDiagnosis(c);renderServiceInspection(c);}
}
function renderService(){
 const c=selected;if(!c||!ownedCars().includes(c))return;
 $('service-title').textContent=serviceOrigin==='track-map'?'Pits — Service & tuning':'Service & repairs';
 $('service-back').setAttribute('aria-label',serviceOrigin==='track-map'?'Return to racetrack map':'Close service and repairs');
 $('pit-parts').hidden=serviceOrigin!=='track-map';$('fitted-parts').hidden=serviceOrigin!=='garage';
 serviceQuote=null;repairKey=null;repairMessage='';serviceSelection='vehicle';oilServiceMessage='';componentServiceMessage='';componentChoice=null;tuneServiceMessage='';
 $('service-car-name').textContent=c.name;renderTransmissionLabel('service-transmission',c);drawFrontPreview($('service-car-preview'),c);
 renderServiceDiagnosis(c);renderServiceInspection(c);
 const oil=ownedSpareParts().find(p=>p.id===DADS_OLD_OIL.id);
 $('service-supplies').hidden=!oil;
 $('service-oil-label').textContent=oil?oil.name+' · '+oil.volumeLitres+' L':'';
 $('service-back').focus({preventScroll:true});void refreshServiceRegistration(c);
}
function beginTransmission(c){
 if(busy||!cars.includes(c)||(state&&(state.id!==c.id||state.transmission)))return;
 transmissionCar=c;transmissionChoice=null;
 show('transmission');status('');
 $('transmission-car-name').textContent=c.name;
 drawFrontPreview($('transmission-preview'),c);
 $('transmission-back').hidden=!!state;
 updateTransmissionControls();
 $('transmission-auto').focus({preventScroll:true});
}
function updateTransmissionControls(){
 for(const [id,value] of [['transmission-auto','automatic'],['transmission-manual','manual']]){
  $(id).setAttribute('aria-pressed',String(transmissionChoice===value));$(id).disabled=busy;
 }
 $('transmission-confirm').disabled=busy||!validTransmission(transmissionChoice);
 $('transmission-back').disabled=busy||!!state;
}
function chooseTransmission(value){
 if(scene!=='transmission'||busy||!validTransmission(value))return;
 transmissionChoice=value;updateTransmissionControls();status('');
}
function cancelTransmission(){
 if(scene!=='transmission'||busy||state)return;
 transmissionCar=null;transmissionChoice=null;show('choose');status('');
}
const inspectionItems=['cage','parachutes','tyres'];
const inspectionLabels={cage:'Roll cage',parachutes:'Parachute',tyres:'Tyre condition'};
function newTrackCheck(){return {mode:'driver',data:null,results:null,rowStates:{},signed:null,loading:false,pending:false,message:'',connection:'',recheckNotice:'',rulesChecked:false};}
let trackCheck=newTrackCheck();
function updateTrackBadge(){
 const signed=!!trackCheck.signed;
 $('track-scrutineering').dataset.cleared=String(signed);
 $('track-scrutineering').setAttribute('aria-label',signed?'Scrutineering — checked in':'Scrutineering');
 $('track-staging').dataset.cleared=String(signed);
 $('track-staging').setAttribute('aria-label',signed?'Staging — enter racing':'Staging — sign in at Scrutineering first');
 $('track-checkin-card').dataset.cleared=String(signed);
 $('track-checkin-status').textContent=signed?(trackCheck.signed.mode==='guest'?'GUEST SIGNED IN':'DRIVER SIGNED IN'):'SIGN-IN REQUIRED';
 $('track-checkin-copy').textContent=signed?'Inspection passed. Ready to race.':trackCheck.recheckNotice?'Re-check required before racing.':'Every track visit needs a check-in.';
 $('track-next-action').textContent=signed?'Go to Staging →':'Sign in at Scrutineering →';
 $('track-staging').title=signed?'Go to staging':'Sign in first — opens Scrutineering';

}
function resetTrackVisit(){
 trackCheck=newTrackCheck();
 if($('track-rules-dialog').open)$('track-rules-dialog').close();
 updateTrackBadge();
}
function canSignTrack(){const t=trackCheck;return !!(licenceLicensed&&t.data&&!t.loading&&!t.pending&&!t.signed&&(t.mode==='guest'||t.data.rulesAccepted===true&&t.data.driver?.name===licenceDriver?.name));}
function renderTrackCheck(){
 const t=trackCheck,guest=t.mode==='guest',frozen=t.loading||t.pending||!!t.signed;
 $('scrut-vehicle').textContent=t.data?((cars.find(c=>c.id===t.data.vehicle.modelId)?.name||'Your car')+' · '+t.data.vehicle.plate):'Checking vehicle registration…';
 $('scrut-driver').setAttribute('aria-pressed',String(!guest));$('scrut-guest').setAttribute('aria-pressed',String(guest));
 $('scrut-driver').disabled=frozen;$('scrut-guest').disabled=frozen;
 $('scrut-mode-info').textContent=guest?'Solo practice · wear and damage save. No rewards. Tyres must pass inspection.':'Race NPC opponents · wear and damage save, even on abandoned runs.';
 const accepted=t.data?.rulesAccepted===true;
 $('scrut-rules-accept-row').hidden=guest;
 $('scrut-rules-accept').checked=accepted;
 $('scrut-rules-accept').disabled=true;
 $('scrut-rules-open').disabled=t.pending;
 $('scrut-rules-label').textContent=accepted?'Licence verified · '+(t.data?.driver?.name??''):'Licence verification required at VIC Roads';
 const flag=t.data?.safety.flag;
 $('scrut-restriction').hidden=!flag;
 $('scrut-restriction').textContent=flag?'Official racing restricted: fit equipment rated for '+(flag.etHundredths/100).toFixed(2)+' sec / '+flag.trapMph+' mph. Guest passes still allowed.':'';
 $('scrut-connection').hidden=guest||!t.connection;$('scrut-connection').textContent=t.connection;
 for(const key of inspectionItems){
  const row=t.rowStates[key]||'waiting',result=t.results?.[key],out=$('scrut-result-'+key);
  $('scrut-row-'+key).dataset.state=row;
  $('scrut-detail-'+key).textContent=row==='waiting'?'Awaiting inspection':row==='checking'?'Scrutineer inspecting…':result?.detail||'';
  out.textContent=row==='waiting'?'—':row==='checking'?'CHECKING…':row.toUpperCase();
  out.dataset.result=row==='waiting'?'':row;
 }
 $('scrut-status').textContent=t.message||t.recheckNotice||(t.loading?'Loading inspection…':t.signed?'Sign-in complete. Go to Staging to race.':t.data?(!guest&&!accepted?'Visit VIC Roads to verify your licence.':'Select Driver or Guest, then press Sign in to start inspection.'):'Vehicle data unavailable.');
 $('scrut-signature').textContent=t.signed?t.signed.signature:'';
 $('scrut-sign').textContent=t.pending?'Inspecting…':guest?'Sign in as Guest':'Sign in & inspect';
 $('scrut-sign').disabled=!canSignTrack();$('scrut-sign').hidden=!!t.signed;
 $('scrut-change').hidden=!t.signed;$('scrut-retry').hidden=!!t.data||t.loading||t.pending;
 $('scrut-stage').hidden=!t.signed;$('scrut-stage').disabled=t.pending||t.loading||!t.signed;
 $('scrut-pits').hidden=t.pending||t.loading||!!t.signed||!inspectionItems.some(key=>t.rowStates[key]==='fail');
 $('scrut-pits').disabled=$('scrut-pits').hidden;

 $('scrutineering-back').disabled=t.pending;
 updateTrackBadge();
}
function validateTrackData(data){
 if(!data||data.vehicle?.modelId!==state?.id||data.vehicle.plate!==data.safety?.plate||!/^[A-Z]{3}-[0-9]{3}$/.test(data.vehicle.plate))throw Error('Vehicle registration could not be verified');
 return data;
}
async function loadScrutineering(){
 const t=trackCheck;
 if(t.loading||t.pending||t.signed){renderTrackCheck();return;}
 t.loading=true;t.message='';t.data=null;t.results=null;t.rowStates={};t.connection='';renderTrackCheck();
 try{const data=validateTrackData(await window.MMCAccount.loadTrackInspection());if(trackCheck===t)t.data=data;}
 catch(e){if(trackCheck===t)t.message=e.message?.startsWith('Missing ')?e.message:'Unable to verify inspection. Reopen the garage and retry.';}
 finally{if(trackCheck===t){t.loading=false;renderTrackCheck();}}
}
function chooseTrackMode(mode){
 if(scene!=='scrutineering'||trackCheck.loading||trackCheck.pending||trackCheck.signed)return;
 if(trackCheck.mode!==mode){trackCheck.mode=mode;trackCheck.results=null;trackCheck.rowStates={};trackCheck.message='';trackCheck.connection='';renderTrackCheck();}
}
const inspectionPause=()=>new Promise(resolve=>setTimeout(resolve,480));
async function signTrack(){
 const t=trackCheck;
 if(!licenceLicensed||scene!=='scrutineering'||!canSignTrack())return;
 t.pending=true;t.message='Scrutineer checking vehicle registration…';t.rowStates={};t.results=null;
 t.connection=t.mode==='driver'?'Checking driver profile…':'';renderTrackCheck();
 try{
  // Use the latest authoritative safety snapshot; there are no handwritten
  // estimates or player-controlled ticks. Changed conditions are actually
  // inspected, not silently cleared or based on the previous cached data.
  const fresh=validateTrackData(await window.MMCAccount.loadTrackInspection());if(trackCheck!==t)return;
  t.data=fresh;
  if(t.mode==='driver'&&(t.data.rulesAccepted!==true||!t.data.driver||t.data.driver.name!==licenceDriver?.name))throw Error('Licence identity could not be verified. Visit VIC Roads.');
  const signature=t.mode==='guest'?'Guest':t.data.driver.name;
  const checkIn={mode:t.mode,signature,plate:t.data.vehicle.plate,declared:null,inspection:'automatic',...(t.mode==='driver'?{rulesVersion:window.MMCAccount.trackRulesVersion}:{}),inspectedSafety:{...t.data.safety,flag:t.data.safety.flag?{...t.data.safety.flag}:null}};
  if(t.mode==='driver')t.connection='Driver profile verified · NPC racing available.';
  t.results=window.MMCAccount.inspectTrackVehicleAutomatic(t.mode,t.data.safety);
  for(const key of inspectionItems){
   if(trackCheck!==t)return;
   t.rowStates[key]='checking';t.message='Scrutineer checking '+inspectionLabels[key].toLowerCase()+'…';renderTrackCheck();
   await inspectionPause();if(trackCheck!==t)return;
   const result=t.results[key];t.rowStates[key]=result.exempt?'exempt':result.pass?'pass':'fail';renderTrackCheck();
  }
  if(t.mode==='driver'&&t.data.rulesAccepted!==true)throw Error('Accept the current rules before passing scrutineering.');
  if(!inspectionItems.every(key=>t.results[key].pass)){
   t.message='Inspection failed — visit the Pits, repair the failed items, then sign in again. Guest practice still requires safe tyres.';
   if(t.mode==='driver')t.connection='Driver check-in incomplete.';
   return;
  }
  t.signed=checkIn;t.recheckNotice='';
  t.message=t.mode==='guest'?'PASS — signed in as Guest. Go to Staging for solo practice.':'PASS — driver signed in. Go to Staging to race NPC drivers.';
 }catch(e){
  if(trackCheck===t){t.message=e.message?.startsWith('Missing ')?e.message:t.mode==='driver'&&t.data?.rulesAccepted!==true?'Rules acceptance could not be verified. Please retry.':'Check-in could not be completed. Please retry.';if(t.mode==='driver')t.connection='Driver check-in incomplete.';}
 }finally{
  if(trackCheck===t){t.pending=false;renderTrackCheck();}
 }
}
// Check-in is valid for this visit only. Device results remain local.
window.MMCTrack={
 getCheckIn(){const t=trackCheck.signed;return t?{...t,inspectedSafety:{...t.inspectedSafety,flag:t.inspectedSafety.flag?{...t.inspectedSafety.flag}:null}}:null;},
 applySafetyDQ({plate,dq,kickOut}={}){
  if(trackCheck.signed?.mode!=='driver'||trackCheck.signed.plate!==plate||dq!==true||kickOut!==true)return false;
  resetTrackVisit();trackCheck.recheckNotice='Safety DQ — race lost. Repair the car and check in again.';
  if(scene==='scrutineering')renderTrackCheck();return true;
 },
 isMultiplayerReady(){return false;},
 isBusy(){return trackCheck.pending||trackCheck.loading;}
};

/* Mandatory VicRoads onboarding. The device version-2 rules/driver acknowledgement
   is the licence; the pass itself is evaluated by the real local race worker. */
let licenceLicensed=false,licenceVerified=false,licenceLoading=false,licenceDriver=null,licenceError='',licenceIssueBusy=false,practicalPassed=false;
const LICENCE_INTRO_KEY='mmc-licence-onboarding-v2:'+window.MMC_ACCOUNT_UID;
function markLicenceIntro(){try{localStorage.setItem(LICENCE_INTRO_KEY,'seen');}catch{}}
function needsLicenceReminder(){try{return localStorage.getItem(LICENCE_INTRO_KEY)!=='seen';}catch{return true;}}
function remindExistingPlayer(){
 if(!state||!licenceVerified||licenceLicensed||!needsLicenceReminder()||scene!=='garage')return false;
 if(!$('licence-reminder').open)$('licence-reminder').showModal();
 return true;
}
function acknowledgeLicenceReminder(){
 markLicenceIntro();$('licence-reminder').close();openLicenceCentre();
}
const LICENCE_PASS_KEY='mmc-licence-pass-v2:'+window.MMC_ACCOUNT_UID;
try{practicalPassed=sessionStorage.getItem(LICENCE_PASS_KEY)==='passed';}catch{}
const licenceDestinations=['smash-map','dealer-map','budget-shop-map','yard-map','racetrack-map','cash-days-map','maccas-map','mechanic-map',...Object.keys(performanceShops).map(id=>'shop-map-'+id)];
function applyLicenceGate(){
 const locked=!!state&&!licenceLicensed;
 game.dataset.licence=locked?'locked':'issued';
 for(const id of licenceDestinations){
  const b=$(id);b.disabled=locked;b.classList.toggle('licence-locked',locked);
 }
 $('licence-garage-guide').hidden=scene!=='garage'||!locked;
 if(scene==='garage'){
  keys.disabled=locked||busy;$('car-service').disabled=locked||busy;
  $('tote-slots').hidden=locked;
  sky.setAttribute('aria-label',locked?'Walk directly to VIC Roads':'Drive to town map');
 }
 renderGarageHub();
 $('vic-roads-map').hidden=scene!=='map';
 $('licence-garage-copy').textContent=licenceError?'Licence verification unavailable. Visit VIC Roads to retry.':'You need a licence before you can drive your car. Your test is free.';
}
async function refreshLicence(){
 if(!state||licenceLoading)return;
 licenceLoading=true;licenceError='';renderLicenceCentre();
 try{
  const result=await window.MMCAccount.loadLicence();
  licenceLicensed=result.licensed===true;licenceDriver=result.driver??null;licenceVerified=true;
 }catch(e){if(licenceLicensed&&licenceVerified)licenceError='Licence verified earlier this session. Device save unavailable.';else{licenceVerified=false;licenceLicensed=false;licenceError='Could not verify your licence. Reopen the garage and retry.';}}
 finally{licenceLoading=false;applyLicenceGate();renderLicenceCentre();}
}
function renderLicenceCentre(){
 const d=$('licence-dialog');if(!d?.open)return;
 const passed=practicalPassed&&!licenceLicensed,ready=licenceVerified&&!licenceLoading&&!licenceIssueBusy;
 $('licence-intro').hidden=licenceLicensed||passed;
 $('licence-issue').hidden=!passed;
 $('licence-earned').hidden=!licenceLicensed;
 $('licence-retry').hidden=licenceVerified||licenceLoading||licenceIssueBusy;
 $('licence-start').disabled=!ready;$('licence-practice').disabled=!ready;
 $('licence-close').disabled=licenceIssueBusy;
 $('licence-status').textContent=licenceLoading?'Checking your licence…':licenceIssueBusy?'Issuing your licence…':licenceError;
 const name=$('licence-driver-name');
 if(licenceDriver){name.value=licenceDriver.name;name.readOnly=true;}else name.readOnly=false;
 name.disabled=licenceIssueBusy;$('licence-accept').disabled=licenceIssueBusy;
 let valid=!!licenceDriver;try{if(!valid)valid=!!window.MMCAccount.cleanDriverName(name.value);}catch{}
 $('licence-claim').disabled=!ready||!passed||!valid||!$('licence-accept').checked;
 $('licence-holder').textContent=licenceDriver?'Licensed driver: '+licenceDriver.name:'Licensed driver';
}
function openLicenceCentre(refresh=true){
 if(!['garage','map','vic-roads'].includes(scene)||!state||busy||$('licence-dialog').open)return;
 if(scene!=='vic-roads')show('vic-roads');
 markLicenceIntro();
 const list=$('licence-rules');list.replaceChildren();
 for(const rule of window.MMCAccount.trackRules){const li=document.createElement('li');li.textContent=rule;list.append(li);}
 $('licence-driver-name').value=licenceDriver?.name??'';$('licence-accept').checked=false;
 $('licence-dialog').showModal();renderLicenceCentre();$('licence-close').focus({preventScroll:true});
 if(refresh!==false)void refreshLicence();
}
async function claimLicence(){
 if(scene!=='vic-roads'||!$('licence-dialog').open||licenceLicensed||!practicalPassed||!licenceVerified||licenceLoading||licenceIssueBusy||!$('licence-accept').checked)return;
 let name;try{name=licenceDriver?.name??window.MMCAccount.cleanDriverName($('licence-driver-name').value).name;}catch(e){licenceError=e.message;renderLicenceCentre();return;}
 licenceIssueBusy=true;licenceError='';renderLicenceCentre();
 try{
  const result=await window.MMCAccount.issueLicence(name);
  if(result.licensed!==true||!result.driver)throw Error('Unable to confirm the licence');
  licenceLicensed=true;licenceVerified=true;licenceDriver=result.driver;practicalPassed=false;
  try{sessionStorage.removeItem(LICENCE_PASS_KEY);}catch{}
  applyLicenceGate();
 }catch(e){licenceError=e.message==='That driver name is already taken.'?e.message:'Could not save your licence. Retry without repeating the practical test.';}
 finally{licenceIssueBusy=false;renderLicenceCentre();}
}
function returnToLicenceCentre(){
 offlineTrackUI=null;show('vic-roads');openLicenceCentre();
}
async function enterLicenceTest(){
 if(scene!=='vic-roads'||!state||!selected||busy||licenceIssueBusy||licenceLoading||!licenceVerified||$('licence-dialog').open===false)return;
 busy=true;$('licence-dialog').close();closeWalkthrough();
 try{
  const [{trainingPlayer},{openOfflineTrack}]=await Promise.all([import('./physics/licence-lesson-v1.16.3.mjs'),import('./physics/offline-track-ui-v1.16.25.mjs')]);
  if(scene!=='vic-roads')throw Error('Licence centre changed');
  const player=trainingPlayer(selected.id,state.transmission,licenceDriver?.name??'Learner');
  scene='offline-track';$('vista-map').hidden=$('club-open').hidden=true;syncGarageLife();game.dataset.scene='offline-track';$('track-map-layer').hidden=true;bg.hidden=true;car.hidden=true;
  for(const id of ['home','vic-roads-map',...licenceDestinations])$(id).hidden=true;
  $('licence-garage-guide').hidden=true;game.style.setProperty('--aspect','1.65');onUpdateSceneChanged();
  offlineTrackUI=await openOfflineTrack(game,{player,mode:'guest',venue:'strip',accountKey:window.MMC_ACCOUNT_UID,
    licenceTest:{alreadyLicensed:licenceLicensed,onPassed(){if(!licenceLicensed){practicalPassed=true;try{sessionStorage.setItem(LICENCE_PASS_KEY,'passed');}catch{}}}},
    onPhase:phase=>{window.MMCMenu.setScene(phase);onUpdateSceneChanged();},
    onExit:returnToLicenceCentre
  });
 }catch(e){show('vic-roads');licenceError='Training unavailable. '+(e.message??'Retry.');}
 finally{busy=false;if(scene==='vic-roads')openLicenceCentre(false);}
}
// Replayable, device-local walkthrough prompts. The licence itself lives on the
// account, not in these preferences. No purchases/actions are made by a guide.
const WALKTHROUGHS={
 garage:[['keys','Your garage','Click the hanging keys to choose your owned car.'],['car-service','Service & repairs','Click the car to diagnose oil, coolant, air filter and spark plugs. Keep the car healthy before racing.'],['tote-slots','Spare parts','Your shelves contain purchased parts and consumables. Open a tote to view or fit compatible parts.'],['sky-exit','Go to town','Click the sky to open the town map. Visit Auto Parts for supplies or the Racetrack.']],
 shop:[['shop-groups','Browse categories','Tap a category, then choose a part type to see the matching stock.'],['shop-items','Check the part','Select a part to see its price and fitment. Only buy what your car needs.'],['shop-buy','Buy parts','Purchased spares go into your garage inventory. You do not need to buy anything to finish this guide.']],
 service:[['inspect-oil','Inspect oil','Tap the oil icon to inspect lubrication. Low or worn oil affects the engine.'],['inspect-coolant','Inspect coolant','Coolant helps keep the engine from overheating.'],['inspect-filter','Inspect air filter','A dirty or missing filter affects engine airflow.'],['inspect-plug','Inspect spark plugs','Fouled or worn plugs affect ignition; service them before racing.'],['inspect-vehicle','Tune and diagnose','Select the vehicle to view diagnosis and access available tuning.']]
};
let guideScene=null,guideIndex=0,guideTarget=null;
const guideKey=name=>'mmc-walkthrough-v1:'+window.MMC_ACCOUNT_UID+':'+name;
const guideSeen=name=>{try{return localStorage.getItem(guideKey(name))==='seen';}catch{return false;}};
function closeWalkthrough(mark=false){
 if(mark&&guideScene)try{localStorage.setItem(guideKey(guideScene),'seen');}catch{}
 guideTarget?.classList.remove('mmc-guide-target');guideTarget=null;guideScene=null;guideIndex=0;$('mmc-walkthrough').hidden=true;
}
function renderWalkthrough(){
 if(!guideScene||guideScene!==scene||!licenceLicensed){closeWalkthrough();return;}
 const steps=WALKTHROUGHS[guideScene],step=steps?.[guideIndex];if(!step){closeWalkthrough(true);return;}
 guideTarget?.classList.remove('mmc-guide-target');guideTarget=$(step[0]);guideTarget?.classList.add('mmc-guide-target');
 $('walkthrough-title').textContent=step[1];$('walkthrough-copy').textContent=step[2];$('walkthrough-next').textContent=guideIndex===steps.length-1?'Done':'Next';$('mmc-walkthrough').hidden=false;
}
function startWalkthrough(){
 if(scene==='shop'&&isRaceworks())return;
 closeWalkthrough();if(scene==='track-map'){maybeTrackGuide();return;}if(!licenceLicensed||!WALKTHROUGHS[scene]||guideSeen(scene))return;
 guideScene=scene;guideIndex=0;renderWalkthrough();
}
function replayWalkthroughs(){for(const name of Object.keys(WALKTHROUGHS))try{localStorage.removeItem(guideKey(name));}catch{}try{localStorage.removeItem(TRACK_GUIDE_KEY);}catch{}}

// Track day guide. This only routes to the real existing check-in and staging
// actions; neither acknowledging the guide nor clicking Staging signs a driver in.
const TRACK_GUIDE_KEY='mmc-track-day-guide-v1:'+window.MMC_ACCOUNT_UID;
function trackGuideSeen(){try{return localStorage.getItem(TRACK_GUIDE_KEY)==='seen';}catch{return false;}}
function openTrackGuide(){
 if(!licenceLicensed||scene!=='track-map'||busy||$('track-guide-dialog').open||$('racetrack-dialog').open)return;
 $('track-guide-start').textContent=trackCheck.signed?'Go to Staging':'Go to Scrutineering';
 $('track-guide-dialog').showModal();$('track-guide-start').focus({preventScroll:true});
}
function maybeTrackGuide(){if(!trackGuideSeen())openTrackGuide();}
function closeTrackGuide(){
 if(!$('track-guide-dialog').open)return;
 try{localStorage.setItem(TRACK_GUIDE_KEY,'seen');}catch{}
 $('track-guide-dialog').close();
}
function nextTrackAction(){
 if(!licenceLicensed||scene!=='track-map'||busy||!state||buttonTimer)return;
 if($('track-guide-dialog').open)closeTrackGuide();
 if($('racetrack-dialog').open)return;
 if(trackCheck.signed){openVenue('staging');return;}
 show('scrutineering');
}
$('track-guide-help').addEventListener('click',openTrackGuide);
$('track-guide-start').addEventListener('click',nextTrackAction);
$('track-guide-close').addEventListener('click',closeTrackGuide);
$('track-guide-dialog').addEventListener('cancel',event=>{event.preventDefault();closeTrackGuide();});
$('track-next-action').addEventListener('click',nextTrackAction);

$('licence-go-map').addEventListener('click',()=>{if(scene==='garage'&&!busy&&state)openLicenceCentre();});
$('licence-reminder-ok').addEventListener('click',acknowledgeLicenceReminder);
$('licence-reminder').addEventListener('cancel',event=>event.preventDefault());
$('vic-roads-map').addEventListener('click',openLicenceCentre);
function leaveLicenceCentre(){if(licenceIssueBusy)return;$('licence-dialog').close();show(licenceLicensed?'map':'garage');}
$('licence-close').addEventListener('click',leaveLicenceCentre);
$('licence-dialog').addEventListener('cancel',event=>{event.preventDefault();leaveLicenceCentre();});
$('licence-retry').addEventListener('click',()=>void refreshLicence());
$('licence-driver-name').addEventListener('input',renderLicenceCentre);
$('licence-accept').addEventListener('change',renderLicenceCentre);
$('licence-claim').addEventListener('click',()=>void claimLicence());
$('licence-start').addEventListener('click',()=>void enterLicenceTest());
$('licence-practice').addEventListener('click',()=>void enterLicenceTest());
$('licence-replay-guide').addEventListener('click',()=>{if(licenceLicensed){replayWalkthroughs();$('licence-dialog').close();show('garage');}});
$('licence-return-home').addEventListener('click',()=>{if(licenceLicensed){$('licence-dialog').close();show('garage');}});
$('walkthrough-next').addEventListener('click',()=>{guideIndex++;renderWalkthrough();});
$('walkthrough-dismiss').addEventListener('click',()=>closeWalkthrough(true));

let mechanicUI=null;
async function enterMechanicShop(){
 if(!licenceLicensed||!state||busy||scene!=='map')return;
 busy=true;
 try{
  if(!mechanicUI){
   const {mountMechanicWorkshop}=await import('../pwa/mechanic-ui-v1.14.0.mjs');
   mechanicUI=mountMechanicWorkshop({root:$('mechanic'),account:window.MMCAccount,uid:window.MMC_ACCOUNT_UID,
    onBack:()=>show('map'),onProfile:profile=>{
     if(!validSave(profile))throw Error('Invalid workshop profile');
     state=profile;hud();
    }});
  }
 }catch(e){status('Workshop unavailable. Refresh and try again.');console.warn(e);}
 finally{busy=false;}
 if(mechanicUI&&scene==='map')show('mechanic');
}
$('club-open').onclick=()=>openVenue('club');
$('vista-map').onclick=()=>openVenue('Touge');
$('track-pad').onclick=()=>openVenue('Burnout');
async function openVenue(event){
 if(busy||!selected||!licenceLicensed||$('club').open)return;
 const origin=scene==='offline-track'?'offline-lobby':scene;
 if(origin==='offline-lobby'&&(offlineTrackUI?.isRaceActive()||offlineTrackUI?.isUpdateBusy()||offlineTrackUI?.getUpdateResume()?.paid))return;
 const dialog=$('club');
 dialog.textContent='Opening the club…';
 dialog.showModal();
 try{
  const {openClub}=await import('../pwa/club-v1.19.0.mjs');
  if(dialog.open)openClub({dialog,event,origin,stage:category=>enterOfflineTrack('strip',null,category),loanPose:lane=>vehicleArt.racePose(cars.find(c=>c.id==='01'),'close',lane),pose:lane=>vehicleArt.racePose(selected,'close',lane),paint:vehicleArt.savedFinish(selected.id,plateLabel(selected)),uid:window.MMC_ACCOUNT_UID,model:selected.id,name:selected.name,plate:plateLabel(selected),draw:cv=>drawFrontPreview(cv,selected),fleet,inspect:()=>window.MMCAccount.inspectWear({fittedOnly:true})});
 }catch(e){dialog.close();console.error(e)}
};
function show(name){
 let shopLoad;
 if($('dyno').open&&name!==scene){
  if(busy||$('dyno').dataset.pending==='true')return;
  if($('dyno-controls').open){if($('dyno-cancel').disabled)return;$('dyno-controls').close()}
  $('dyno').close();
 }
 if($('yard').open&&name!==scene){if(busy)return;$('yard').close()}
 if($('nitrous-refill').open&&name!==scene)$('nitrous-refill').close();
 if($('smash-shop').open&&name!==scene)$('smash-shop').close();
 if($('dealership').open&&name!==scene){if(busy)return;$('dealership').close()}
 $('smash-map').hidden=$('dealer-map').hidden=name!=='map';
 $('vista-map').hidden=$('club-open').hidden=$('yard-map').hidden=name!=='map';
 if(exchange.open&&name!==scene){
  if(busy)return;
  exchange.close();
 }
 if(scene==='mechanic'&&name!=='mechanic'){
  if(!mechanicUI.close())return;
  engineUI?.cancel();
 }
 if(state&&!licenceLicensed&&!['choose','transmission','garage','map','vic-roads'].includes(name))name='garage';
 closeWalkthrough();
 const wasCollection=scene==='collection',wasParts=scene==='parts',wasService=scene==='service',wasShop=scene==='shop',wasTrackMap=scene==='track-map',wasScrutineering=scene==='scrutineering';
 const wasPits=wasService&&serviceOrigin==='track-map',wasPitShop=wasShop&&shopOrigin==='service'&&serviceOrigin==='track-map';
 const inTrackBefore=wasTrackMap||wasScrutineering||wasPits||wasPitShop||scene==='offline-track';
 const inTrackAfter=name==='track-map'||name==='scrutineering'||name==='service'&&serviceOrigin==='track-map'||name==='shop'&&shopOrigin==='service'&&serviceOrigin==='track-map';
 if(inTrackBefore!==inTrackAfter)resetTrackVisit();
 if(!inTrackAfter){serviceOrigin='garage';shopOrigin='map';}
 scene=name;delete game.dataset.workshopOverlay;game.dataset.scene=name;game.dataset.serviceOrigin=serviceOrigin;window.MMCMenu.setScene(name);onUpdateSceneChanged();
 const inGarage=name==='garage'||name==='collection';
 game.style.setProperty('--aspect',name==='map'||name==='track-map'?'1.333333':'1.5');
 $('choose').hidden=name!=='choose';$('transmission').hidden=name!=='transmission';$('collection').hidden=name!=='collection';$('parts').hidden=name!=='parts';$('service').hidden=name!=='service';$('shop').hidden=name!=='shop';$('scrutineering').hidden=name!=='scrutineering';$('budget-shop-map').hidden=name!=='map';for(const id of Object.keys(performanceShops))$('shop-map-'+id).hidden=name!=='map';$('racetrack-map').hidden=name!=='map';$('cash-days-map').hidden=name!=='map';$('maccas-map').hidden=name!=='map';$('mechanic-map').hidden=name!=='map';$('mechanic').hidden=name!=='mechanic';$('track-map-layer').hidden=name!=='track-map';$('car-service').hidden=name!=='garage';$('car-service').disabled=name!=='garage'||busy;
 bg.hidden=!inGarage&&name!=='map'&&name!=='track-map';car.hidden=!inGarage;home.hidden=name!=='map';
 keys.hidden=!inGarage;keys.disabled=name==='collection'||busy;sky.hidden=name!=='garage';shelves.hidden=true;shelves.disabled=true;$('tote-slots').hidden=name!=='garage';
 $('garage-nitrous').hidden=$('garage-toolbox').hidden=$('garage-clipboard').hidden=name!=='garage'||!licenceLicensed;
 if(name!=='garage'&&$('clipboard').open)$('clipboard').close();
 $('options-toggle').disabled=['collection','parts','service','shop'].includes(name);
 if(inGarage){bg.src=L+'mum-and-dads-garage/panorama-v1.10.7.webp';parkGarage(selected);status('');}
 if(name==='garage'&&licenceLicensed)renderGarageTotes();
 if(name==='map'){bg.src=L+'town-map/town-map.png';homeImage.src=H+'home-idle.png';home.dataset.down='false';status('');}
 if(name==='track-map'){bg.src=L+'racetrack/map-panorama-v1.10.7.webp';status('');updateTrackBadge();$('track-next-action').focus({preventScroll:true});}
 if(name==='collection'){
  renderCollection();status('');void refreshPlate();
  const first=$('owned-cars').querySelector('button[aria-pressed="true"]');(first||collectionBack).focus({preventScroll:true});
 }else if(name==='parts'){status('');openParts();}
 else if(name==='service'){status('');renderService();}
 else if(name==='shop'){status('');shopLoad=loadShop();$('shop-back').focus({preventScroll:true});}
 else if(name==='mechanic'){status('');mechanicUI.open();}
 else if(name==='scrutineering'){status('');void loadScrutineering();$('scrutineering-back').focus({preventScroll:true});}
 else if(wasTrackMap&&name==='map')$('racetrack-map').focus({preventScroll:true});
 else if(wasShop&&name==='map')$(performanceShop?'shop-map-'+performanceShop:'budget-shop-map').focus({preventScroll:true});
 else if(wasCollection&&name==='garage')keys.focus({preventScroll:true});
 else if(wasService&&name==='garage')$('car-service').focus({preventScroll:true});
 else if(wasParts&&name==='garage'){const tote=Array.from($('tote-slots').children).find(b=>b.dataset.category===partCategory);(tote||keys).focus({preventScroll:true});}
 hud();applyLicenceGate();syncGarageLife();startWalkthrough();
 return shopLoad;
}
async function pick(c,transmission){
 if(busy||scene!=='transmission'||c!==transmissionCar||!validTransmission(transmission)||transmission!==transmissionChoice||!cars.includes(c)||state?.transmission||(state&&state.id!==c.id))return;
 busy=true;updateTransmissionControls();
 status('Saving your transmission…');
 try{
  let saved;
  if(state)saved=await window.MMCAccount.assignStarterTransmission(state.id,transmission);
  else{requireGarageSpace(ownedStarterCount());const created=await window.MMCAccount.createProfile({id:c.id,cash:500,rep:0,transmission});saved=created;markLicenceIntro();}
  if(!validSave(saved))throw Error('Invalid saved account profile');
  state=saved;selected=cars.find(car=>car.id===state.id);
  // A previous game version in another tab may have created a legacy profile first.
  if(!state.transmission){busy=false;beginTransmission(selected);return;}
  transmissionCar=null;transmissionChoice=null;await refreshLicence();show('garage');
 }
 catch(e){status('Could not save to this device. Check free space and browser storage.');console.warn('Starter transmission save deferred:',e);}
 finally{busy=false;updateTransmissionControls();if(scene==='garage'){applyLicenceGate();remindExistingPlayer();}}
}
function drive(from,to,done){
 const overhang=Math.max(0,($('scene-frame').clientWidth/game.clientWidth-1)*50);
 if(from===GARAGE.offscreenX)from-=overhang;
 if(to===GARAGE.offscreenX)to-=overhang;
 busy=true;renderGarageHub();keys.disabled=true;sky.disabled=true;shelves.disabled=true;home.disabled=true;$('car-service').disabled=true;car.style.left=from+'%';drawGarage(canvas,selected);const radiansPerPercent=635/garageLayout(selected).width/(selected.diameter/2);const start=performance.now();function frame(now){let t=Math.min(1,(now-start)/700);let x=from+(to-from)*t;car.style.left=x+'%';drawGarage(canvas,selected,(x-from)*radiansPerPercent,t<1?(to-from)*radiansPerPercent/.7:0);if(t<1)requestAnimationFrame(frame);else{busy=false;keys.disabled=false;sky.disabled=false;shelves.disabled=true;home.disabled=false;$('car-service').disabled=scene!=='garage';renderGarageHub();done();}}requestAnimationFrame(frame);}
$('transmission-auto').addEventListener('click',()=>chooseTransmission('automatic'));
$('transmission-manual').addEventListener('click',()=>chooseTransmission('manual'));
$('transmission-confirm').addEventListener('click',()=>{void pick(transmissionCar,transmissionChoice);});
$('transmission-back').addEventListener('click',cancelTransmission);
keys.addEventListener('click',()=>{if(!licenceLicensed||scene!=='garage'||busy||!state||buttonTimer)return;show('collection');});
sky.addEventListener('click',()=>{if(scene!=='garage'||busy||!state||buttonTimer)return;if(!licenceLicensed){openLicenceCentre();return;}drive(GARAGE.parkX,GARAGE.offscreenX,()=>show('map'));});
shelves.addEventListener('click',()=>{});
$('car-service').addEventListener('click',()=>{if(licenceLicensed&&scene==='garage'&&!busy&&state&&selected&&!buttonTimer){serviceOrigin='garage';show('service');}});
$('timing-close').addEventListener('click',closeTiming);
$('timing-dialog').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
$('timing-dialog').addEventListener('close',()=>{setWorkshopBackdrop(false);timingDraft=null;timingMessage='';if(scene==='service'&&serviceSelection==='vehicle'&&!busy)renderServiceDiagnosis(selected);});
$('timing-input').addEventListener('input',()=>setTimingDraft($('timing-input').value));
$('timing-minus').addEventListener('click',()=>setTimingDraft(timingDraft-1));
$('timing-plus').addEventListener('click',()=>setTimingDraft(timingDraft+1));
$('timing-reset').addEventListener('click',()=>setTimingDraft(0));
$('timing-save').addEventListener('click',()=>void applyTiming());
$('plug-service-close').addEventListener('click',closePlugWorkshop);
$('plug-service-dialog').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
$('plug-service-dialog').addEventListener('close',()=>{setWorkshopBackdrop(false);plugGapDraft=null;plugHeatDraft=null;plugGapMessage='';if(scene==='service'&&serviceSelection==='plug'&&!busy)renderServiceDiagnosis(selected);});
$('plug-gap-input').addEventListener('input',()=>setPlugGapDraft($('plug-gap-input').value));
$('plug-heat-input').addEventListener('input',()=>setPlugHeatDraft($('plug-heat-input').value));
$('plug-gap-minus').addEventListener('click',()=>setPlugGapDraft(plugGapDraft-PLUG_GAP_STEP));
$('plug-gap-plus').addEventListener('click',()=>setPlugGapDraft(plugGapDraft+PLUG_GAP_STEP));
$('plug-service-clean').addEventListener('click',()=>void cleanWorkshopPlug());
$('plug-service-refit').addEventListener('click',()=>void refitWorkshopPlug());
$('oil-choice-close').addEventListener('click',closeOilChoice);
$('oil-choice-dialog').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
$('oil-choice-dialog').addEventListener('close',()=>{if(!busy&&scene==='service'){if(serviceSelection==='oil'&&oilServiceMessage==='Select an oil bottle.')oilServiceMessage='';if(componentChoice){componentChoice=null;componentServiceMessage='';}renderServiceDiagnosis(selected);}});
for(const key of Object.keys(SERVICE_INSPECTION_TARGETS))$('inspect-'+key).addEventListener('click',()=>selectServiceTarget(key));
async function showVehicleSystems(shop=''){
 if(busy||!selected||document.querySelector('#vehicle-systems'))return;
 const {openSystems}=await import('../pwa/systems-ui-v1.16.23.mjs');
 await openSystems({shop,onChange:profile=>{state=profile;hud()}});
}
$('service-systems').onclick=()=>showVehicleSystems();
$('shop-systems').onclick=()=>showVehicleSystems(performanceShop);
$('service-back').addEventListener('click',()=>{if(scene==='service'&&!busy&&state)show(serviceOrigin==='track-map'?'track-map':'garage');});
$('pit-parts').addEventListener('click',()=>{if(scene==='service'&&serviceOrigin==='track-map'&&!busy&&state){performanceShop='';shopOrigin='service';show('shop');}});
$('smash-map').onclick=async()=>{
 if(!licenceLicensed||scene!=='map'||busy||!state||buttonTimer||!selected)return;
 busy=true;
 try{
  const c=selected,plate=plateLabel(c),uid=window.MMC_ACCOUNT_UID;
  const [{openBooth},build,reflection]=await Promise.all([import('../pwa/smash-v1.16.25.mjs'),
   window.MMCAccount.garageChutes(),loadImage(L+'smash-repairs/booth-v1.16.3.webp')]);
  const current=()=>scene==='map'&&selected===c&&plate===plateLabel(c)&&window.MMC_ACCOUNT_UID===uid;
  if(current()&&build.plate===plate&&build.id===c.id){
   const appearance=vehicleArt.visibleBuild(c.id,build);
   garageBuilds.set(plate,appearance);
   openBooth($('smash-shop'),{vehicleArt,c,plate,appearance,current,reflection});
  }else status('Car changed. Reopen Smash Repairs.');
 }catch(e){status(e.message)}
 finally{busy=false}
};
$('dealer-map').onclick=async()=>{
 if(!licenceLicensed||scene!=='map'||busy||!state||buttonTimer)return;
 busy=true;
 try{
  const {mountDealer}=await import('../pwa/dealer-v1.16.23.mjs');
  showroom??=mountDealer({account:window.MMCAccount,saving:flag=>{busy=flag},render:(cv,id)=>vehicleArt.preview(cv,{id,plate:'MMC '+id})});
  await showroom.open();
 }catch(e){status(e.message)}
 finally{busy=false}
};
let yardUI;
$('yard-map').onclick=async()=>{
 if(!licenceLicensed||scene!=='map'||busy||!state||buttonTimer)return;
 busy=true;
 try{
  if(!yardUI){
   const {mountYard}=await import('../pwa/yard-v1.16.11.mjs');
   yardUI=mountYard(window.MMCAccount,profile=>{state=profile;hud()},saving=>{busy=saving});
  }
  if(scene==='map')yardUI.open();
 }catch{status('Scrapyard unavailable. Try again.')}
 finally{busy=false}
};
$('budget-shop-map').addEventListener('click',()=>{if(licenceLicensed&&scene==='map'&&!busy&&state&&!buttonTimer){performanceShop='';shopOrigin='map';show('shop');}});
async function enterShop(id){
 if(!licenceLicensed||scene!=='map'||busy||!state||buttonTimer)return;
 if(performanceShops[id]){
  try{await window.MMCAccount.checkShop(id)}
  catch(e){if(scene==='map')status(e.message);return}
  if(scene!=='map'||busy||!licenceLicensed)return;
 }
 performanceShop=id;shopOrigin='map';show('shop');
}
for(const [id,level] of Object.entries({vanta:25,overpass:50,rookline:75,raceworks:100})){
 const node=$('shop-map-'+id);
 node.title=performanceShops[id]+' · '+level+' REP or '+level+' SC';
 node.setAttribute('aria-label',node.title);
}
for(const id of Object.keys(performanceShops))$('shop-map-'+id).addEventListener('click',()=>enterShop(id));
$('part-fit').addEventListener('click',()=>void fitFromTote());
$('fitted-parts').addEventListener('click',()=>void openFittedParts());
$('fitted-parts-close').addEventListener('click',()=>{if(!busy)$('fitted-parts-dialog').close();});
window.addEventListener('mmc-upgrade-stock',()=>{if(scene==='garage')renderGarageTotes();});
$('shop-back').addEventListener('click',()=>{if(scene==='shop'&&!busy)show(shopOrigin==='service'?'service':'map');});
$('racetrack-map').addEventListener('click',()=>{
 if(licenceLicensed&&scene==='map'&&!busy&&state&&!buttonTimer)show('track-map');
});
const trackDestinations={
 staging:{title:'Staging',message:'Check in before racing.'},
 timing:{title:'Timing Booth',message:'Public records will open with multiplayer. Offline NPC and guest times do not count.'}
};
$('track-pits').addEventListener('click',()=>{
 if(scene==='track-map'&&!busy&&state&&selected&&!buttonTimer&&!$('racetrack-dialog').open){serviceOrigin='track-map';show('service');}
});
let selectedTrackDestination=null,offlineTrackUI=null;
async function enterOfflineTrack(venue='strip',updateResume=null,category='quarter'){
 if(!licenceLicensed)return;
 // Keep a paid update handoff until its original venue is successfully reopened.
 const pending=readUpdateRace();
 if(!updateResume&&pending?.paid){
  if(pending.venue!==venue){show('map');$('racetrack-title').textContent='Paid race entry waiting';$('racetrack-status').textContent='Return to '+(pending.venue==='cash-days'?'Cash Days':'Macca’s')+' to continue your existing entry first.';$('racetrack-dialog').showModal();return;}
  updateResume=pending;
 }
 const cashDays=venue==='cash-days',maccas=venue==='maccas',street=cashDays||maccas,origin=street?'map':'track-map';
 let admission=street?null:window.MMCTrack.getCheckIn();if((!street&&!admission)||!selected||busy||scene!==origin)return;
 busy=true;
 try{
  const {openOfflineTrack}=category==='quarter'?await import('./physics/offline-track-ui-v1.16.25.mjs'):await import('./physics/offline-track-ui-v1.18.0.mjs');
  let initial;
  if(street){const data=validateTrackData(await window.MMCAccount.loadTrackInspection({street:true}));initial=data.inspection;admission={mode:'driver',plate:data.vehicle.plate,signature:data.driver?.name??'You',inspectedSafety:data.safety};}
  const player={category,modelId:selected.id,transmission:state.transmission,plate:admission.plate,driverName:admission.mode==='guest'?'Guest':admission.signature,tyreCondition:admission.inspectedSafety.tyreCondition,cage:admission.inspectedSafety.cage,admission};
  if(!validTransmission(player.transmission))throw Error('Select a transmission first.');
  if(!street)await window.MMCAccount.checkRoadworthy(admission.plate);
  const [service,info,ratings]=await Promise.all([window.MMCAccount.loadOfflineRaceService(),initial??window.MMCAccount.inspectWear({fittedOnly:true}),
   admission.mode==='driver'?initial?.ratings??window.MMCAccount.loadOfflineRep?.():{}]);
  const {raceUpgrades}=await import('../pwa/nitrous-fit-v1.16.20.mjs');
  const {fitted:upgrades,project,work}=info;
  let pass=null;
  if(project.emptyBay)throw Error('Fit an engine before racing.');
  player.controllers=info.controllers;player.work=work;player.parachutes=admission.inspectedSafety.parachutes;
  if(project.plate!==player.plate)throw Error('Engine belongs to another vehicle.');
  player.engineId=engineCatalog.effectiveEngine(player.modelId,project.installed);
  player.upgrades=raceUpgrades(upgrades);
  if(scene!==origin||!street&&window.MMCTrack.getCheckIn()?.plate!==admission.plate)throw Error('Track visit changed.');
  player.service=service;
  player.conditions=info.conditions;
  player.practiceReady=maccas&&info.transmission===player.transmission&&!info.rows.some(row=>row.health===0);
  if(admission.mode==='driver'){const latest=window.MMCAccount.getProfile();if(validSave(latest)&&latest.id===state.id){state=latest;hud();}}
  displayRace();
  function displayRace(){
  scene='offline-track';$('vista-map').hidden=$('club-open').hidden=true;syncGarageLife();closeWalkthrough();game.dataset.scene='offline-track';$('track-map-layer').hidden=true;bg.hidden=true;$('vic-roads-map').hidden=true;$('licence-garage-guide').hidden=true; if(street){for(const id of ['home','budget-shop-map','yard-map','racetrack-map','cash-days-map','maccas-map','mechanic-map',...Object.keys(performanceShops).map(id=>'shop-map-'+id)])$(id).hidden=true;}
  game.style.setProperty('--aspect','1.65');onUpdateSceneChanged();
  }
  offlineTrackUI=await openOfflineTrack(game,{player,mode:admission.mode,venue,updateResume,accountKey:window.MMC_ACCOUNT_UID,
   onPhase:phase=>{window.MMCMenu.setScene(phase);onUpdateSceneChanged();},
   readService:async()=>{
    pass=await window.MMCAccount.inspectWear({fittedOnly:true});
    player.practiceReady=false;
    if(pass.plate!==player.plate||pass.engine!==player.engineId||pass.transmission!==player.transmission)throw Error('Build changed. Reopen the track.');
    player.conditions=pass.conditions;
    player.tyreCondition=Math.floor(pass.conditions.tyres*100+1e-10);
    player.upgrades=raceUpgrades(pass.fitted);
    if(pass.project.emptyBay)throw Error('Fit an engine before racing.');
    player.controllers=pass.controllers;player.work=pass.work;
    const failed=pass.rows.find(row=>row.health===0);
    if(failed?.missing)throw Error('Missing '+failed.name+'. Fit matching parts before racing.');
    if(failed)throw Error(failed.name+' has failed. Replace it before racing.');
    player.practiceReady=maccas;
    if(!street&&player.tyreCondition<50)throw Error('Tyres over 50% wear. Return to the pits.');
    player.service=await window.MMCAccount.loadOfflineRaceService();
    pass.service=player.service;
    pass.runId=crypto.randomUUID();
    return player.service;
   },
   saveCondition:(report,seconds)=>window.MMCAccount.saveWear(pass,report,seconds),drawDriverCarPreview,
   ratings,saveRep:async(id,report)=>{const r=await window.MMCAccount.settleOfflineRep(id,report);state=r.profile;hud();return r;},
   maccasWallet:maccas?{
    makeId:()=>crypto.randomUUID(),
    balance:()=>state.cash,
    enter:async(id,opponent,price)=>{const r=await window.MMCAccount.enterMaccas(id,opponent,price);state=r.profile;hud();return r;},
    result:async(id,won,report)=>{const r=await window.MMCAccount.settleMaccas(id,won,report);state=r.profile;hud();return r;}
   }:null,
   cashDaysWallet:cashDays?{
    makeId:()=>crypto.randomUUID(),
    balance:()=>state.cash,
    enter:async(id,tier,amount)=>{const r=await window.MMCAccount.enterCashDays(id,tier,amount);state=r.profile;hud();return r;},
    result:async(id,round,won,report)=>{const r=await window.MMCAccount.settleCashDays(id,round,won,report);state=r.profile;hud();return r;}
   }:null,
   onSafetyDQ:slip=>window.MMCTrack.applySafetyDQ({plate:admission.plate,dq:slip.dq,kickOut:slip.kickOut}),
   onExit:dest=>{offlineTrackUI=null;show(dest==='garage'?'garage':street?'map':'track-map');}
  });
  if(maccas){
   const top=game.querySelector('.mmc-offline-track .offline-header');
   if(top){
    const practice=document.createElement('button');practice.textContent='Burnout practice';practice.className='pad-practice';practice.type='button';
    practice.onclick=()=>openVenue('Practice');top.insertBefore(practice,top.lastElementChild);
   }
  }
  clearHandoff();
  function clearHandoff(){
   if(updateResume&&readUpdateRace()?.eventId===updateResume.eventId)try{sessionStorage.removeItem(UPDATE_RACE_KEY);}catch{}
  }
 }catch(e){console.warn('Offline track unavailable',e);if(scene==='offline-track')show(origin);$('racetrack-title').textContent='Race unavailable';$('racetrack-status').textContent=e.message;$('racetrack-dialog').showModal();}
 finally{busy=false;}
}
$('mechanic-map').addEventListener('click',()=>void enterMechanicShop());
$('maccas-map').addEventListener('click',()=>{if(licenceLicensed&&scene==='map'&&!busy&&state&&!buttonTimer)void enterOfflineTrack('maccas');});
$('cash-days-map').addEventListener('click',()=>{if(licenceLicensed&&scene==='map'&&!busy&&state&&!buttonTimer)void enterOfflineTrack('cash-days');});
window.MMCOfflineTrack={back:()=>offlineTrackUI?.back(),outside:()=>offlineTrackUI?.outside()};
for(const [key,destination] of Object.entries(trackDestinations)){
 $('track-'+key).addEventListener('click',()=>{
  if(scene!=='track-map'||busy||!state||buttonTimer||$('racetrack-dialog').open)return;
  if(key==='staging'){nextTrackAction();return;}
  selectedTrackDestination=key;
  $('racetrack-title').textContent=destination.title;
  $('racetrack-status').textContent=destination.message;
  $('racetrack-dialog').showModal();$('racetrack-close').focus({preventScroll:true});
 });
}
$('track-scrutineering').addEventListener('click',()=>{
 if(scene==='track-map'&&!busy&&state&&!buttonTimer&&!$('racetrack-dialog').open)show('scrutineering');
});
$('scrutineering-back').addEventListener('click',()=>{
 if(scene==='scrutineering'&&!busy&&!trackCheck.pending&&state)show('track-map');
});
$('scrut-driver').addEventListener('click',()=>chooseTrackMode('driver'));
$('scrut-guest').addEventListener('click',()=>chooseTrackMode('guest'));
$('scrut-retry').addEventListener('click',()=>void loadScrutineering());
$('scrut-change').addEventListener('click',()=>{if(scene==='scrutineering'&&trackCheck.signed&&!trackCheck.pending){resetTrackVisit();void loadScrutineering();}});
$('scrut-sign').addEventListener('click',()=>void signTrack());
$('scrut-stage').addEventListener('click',()=>{
 if(scene!=='scrutineering'||!licenceLicensed||!trackCheck.signed||trackCheck.pending||busy)return;
 show('track-map');nextTrackAction();
});
$('scrut-pits').addEventListener('click',()=>{
 if(scene!=='scrutineering'||busy||trackCheck.loading||trackCheck.pending||trackCheck.signed||!inspectionItems.some(key=>trackCheck.rowStates[key]==='fail'))return;
 serviceOrigin='track-map';show('service');
});

$('scrut-rules-open').addEventListener('click',()=>{
 if(scene!=='scrutineering'||trackCheck.pending)return;
 $('track-rules-version').textContent='Rules version '+window.MMCAccount.trackRulesVersion;
 $('track-rules-text').textContent=window.MMCAccount.trackRules.map(rule=>'• '+rule).join('\n\n');
 $('track-rules-dialog').showModal();$('track-rules-close').focus({preventScroll:true});
});
$('track-rules-close').addEventListener('click',()=>$('track-rules-dialog').close());
$('track-exit').addEventListener('click',()=>{
 if(scene==='track-map'&&!busy&&!buttonTimer&&!$('racetrack-dialog').open)show('map');
});
$('racetrack-close').addEventListener('click',()=>{if($('racetrack-dialog').open)$('racetrack-dialog').close();});
$('racetrack-dialog').addEventListener('close',()=>{if(scene==='track-map'&&selectedTrackDestination)$('track-'+selectedTrackDestination).focus({preventScroll:true});selectedTrackDestination=null;});
$('shop-install').addEventListener('click',()=>void installShopItem());
$('shop-buy').addEventListener('click',()=>void buyShopItem());
$('parts-back').addEventListener('click',()=>{if(scene==='parts'&&!busy&&state)show('garage');});
collectionBack.addEventListener('click',()=>{if(scene==='collection'&&!busy&&state)show('garage');});
collectionSelect.addEventListener('click',()=>selectOwnedCar(highlighted));
$('plate-retry').addEventListener('click',()=>{void refreshPlate();});
function press(on){if(scene!=='map'||busy)return;home.dataset.down=String(on);homeImage.src=H+(on?'home-pressed.png':'home-idle.png');}
home.addEventListener('pointerdown',()=>press(true));home.addEventListener('pointercancel',()=>press(false));home.addEventListener('pointerleave',()=>{if(!buttonTimer)press(false)});home.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!busy)homeImage.src=H+'home-hover.png';});home.addEventListener('pointerup',()=>{if(!buttonTimer)press(false)});home.addEventListener('click',()=>{if(scene!=='map'||busy||buttonTimer)return;press(true);buttonTimer=setTimeout(()=>{buttonTimer=0;press(false);show('garage');if(licenceLicensed)drive(GARAGE.offscreenX,GARAGE.parkX,()=>status(''));},140);});
async function init(){try{
 const {allCars:roster}=await import('./physics/showroom-v1.16.3.mjs');
 hardwareArt=await import('./physics/race-hardware-v1.16.23.mjs');
 vehicleArt=await import('./physics/vehicle-art-v1.16.25.mjs');
 await Promise.all([vehicleArt.loadBodies(roster,loadImage),vehicleArt.loadReflections(loadImage)]);
 cars.push(...roster.map(c=>vehicleArt.garageCar(c)));
 state=read();
 engineCatalog=await import('../pwa/engine-store-v1.16.12.mjs');
 const {mountEngineStand}=await import('../pwa/engine-stand-v1.16.23.mjs');
 engineUI=mountEngineStand({account:window.MMCAccount,modelId:()=>selected.id,onTrade:refreshAfterTrade,garage:()=>scene==='garage'&&licenceLicensed&&!busy&&!buttonTimer,carName:()=>selected.name,mechanic:()=>scene==='mechanic'&&licenceLicensed&&!busy});
 await Promise.all([loadImage(L+'town-map/town-map.png'),...['idle','hover','pressed'].map(n=>loadImage(H+'home-'+n+'.png')),vehicleArt.loadPreviews(loadImage)]);if(!state)for(const c of cars.filter(c=>c.starter))$('choices').append(makeCarCard(c,'Choose',()=>beginTransmission(c)));if(state){if(state.transmission&&window.MMCAccount.fleet)await window.MMCAccount.fleet();selected=cars.find(c=>c.id===state.id);await refreshLicence();if(state.transmission)show('garage');else beginTransmission(selected)}else{show('choose');status('')}}catch(e){status(e.message+' — refresh to retry.');console.error(e)}}

/* Auto-update: lightweight manifest polling in every screen. A running or
   paused race is protected; menus, settings, lobbies and settled rewards are
   eligible. Transactions finishing in the background are allowed to complete. */
const UPDATE_POLL_MS=5000, UPDATE_SCENE_KEY='mmc-update-return-scene:'+window.MMC_ACCOUNT_UID,UPDATE_TOTE_KEY='mmc-update-return-tote:'+window.MMC_ACCOUNT_UID,UPDATE_RACE_KEY='mmc-update-race:'+window.MMC_ACCOUNT_UID;
let lastUpdateCheck=-Infinity,checkingUpdate=false,updateReady=false,checkingController=null,updateStarted=false;
function readUpdateRace(){try{return JSON.parse(sessionStorage.getItem(UPDATE_RACE_KEY)||'null');}catch{return null;}}
function isNewerVersion(candidate,current){const pattern=/^\d+\.\d+\.\d+$/;if(!pattern.test(candidate)||!pattern.test(current))return false;const a=candidate.split('.').map(Number),b=current.split('.').map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;}
function activeRace(){return $('club').open||scene==='race'||scene==='racing'||(scene==='offline-track'&&($('mmc-shell').dataset.scene==='race'||offlineTrackUI?.isRaceActive?.()));}
function onUpdateSceneChanged(){
 if(activeRace()){checkingController?.abort();return;}
 if(updateStarted){lastUpdateCheck=-Infinity;queueMicrotask(checkForUpdate);}
}
function canPoll(){return !document.hidden&&navigator.onLine!==false&&!activeRace();}
// The clipboard, graph and tuning sliders are safe to reload. Only
// outstanding payments and tune writes need to finish first.
function dynoSaving(){
 return $('dyno').dataset.pending==='true'||$('dyno-controls').dataset.pending==='true';
}
function safeToUpdate(){return canPoll()&&!dynoSaving()&&!$('yard').open&&!$('nitrous-refill').open&&!$('smash-shop').open&&!$('dealership').open&&!$('exchange').open&&!$('mum-phone').open&&!busy&&!licenceLoading&&!licenceIssueBusy&&!window.MMCTrack?.isBusy?.()&&!offlineTrackUI?.isUpdateBusy?.()&&!mechanicUI?.isBusy()&&!engineUI?.isBusy();}
function makeUpdateUrl(version){const url=new URL('index.html',location.href);url.searchParams.set('device','1');url.searchParams.set('v',version);url.searchParams.set('_reload',String(Date.now()));return url;}
async function saveForUpdate(){
 try{
  const race=scene==='offline-track'?offlineTrackUI?.getUpdateResume?.():null;
  if(race)sessionStorage.setItem(UPDATE_RACE_KEY,JSON.stringify(race));else if(!readUpdateRace()?.paid)sessionStorage.removeItem(UPDATE_RACE_KEY);
  const destination=scene==='offline-track'?(race?.venue==='strip'&&!race?.licenceTest?'track-map':race?.licenceTest?'vic-roads':'map'):serviceOrigin==='track-map'&&['service','shop'].includes(scene)?'track-map':scene;
  sessionStorage.setItem(UPDATE_SCENE_KEY,destination);
  const dyno=$('dyno');
  const view=dyno.open?dyno.updateSnapshot?.():$('clipboard').open?{clipboard:true}:null;
  if(view)sessionStorage.setItem(UPDATE_SCENE_KEY+':dyno',JSON.stringify(view));
  else sessionStorage.removeItem(UPDATE_SCENE_KEY+':dyno');
  if(scene==='parts')sessionStorage.setItem(UPDATE_TOTE_KEY,partCategory);
  if(destination==='shop')sessionStorage.setItem(UPDATE_SCENE_KEY+':shop',performanceShop);
 }catch{return false;}
 return true;
}
async function checkForUpdate(){
 if(checkingUpdate||updateReady||!canPoll()||performance.now()-lastUpdateCheck<UPDATE_POLL_MS)return;
 checkingUpdate=true;lastUpdateCheck=performance.now();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 checkingController=controller;
 try{
  const manifest=new URL('release.json',location.href);manifest.searchParams.set('_update',String(Date.now()));
  const result=await fetch(manifest,{cache:'no-store',signal:controller.signal});
  if(!result.ok)return;
  const {version}=await result.json();
  if(typeof version!=='string'||!isNewerVersion(version,VERSION)||!safeToUpdate())return;
  const url=new URL('index.html',location.href);url.searchParams.set('_update',String(Date.now()));
  const response=await fetch(url,{cache:'no-store',signal:controller.signal});
  if(!response.ok||!safeToUpdate())return;
  const doc=new DOMParser().parseFromString(await response.text(),'text/html');
  if(doc.title!=='Midnight Motor Club V'+version)return;
  const expected='graphics-overhaul/game-v'+version+'.js';
  const script=Array.from(doc.querySelectorAll('script[src]')).find(s=>s.getAttribute('src')===expected);
  let entry=null;try{entry=JSON.parse(doc.getElementById('game-entry')?.textContent||'null')}catch{}
  if(!script&&entry!==expected)return;
  const assetResponse=await fetch(new URL(expected,url),{cache:'no-store',signal:controller.signal});
  if(!assetResponse.ok||!(await assetResponse.text()).includes("VERSION='"+version+"'"))return;
  if(!safeToUpdate()||!await saveForUpdate())return;
  updateReady=true;
  location.replace(makeUpdateUrl(version).href);
 }catch(e){if(e.name!=='AbortError')console.debug('Update check deferred:',e);}
 finally{clearTimeout(timeout);checkingUpdate=false;checkingController=null;}
}
function startAutoUpdate(){
 updateStarted=true;setInterval(checkForUpdate,UPDATE_POLL_MS);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)checkingController?.abort();else{lastUpdateCheck=-Infinity;checkForUpdate();}});
 window.addEventListener('online',()=>{lastUpdateCheck=-Infinity;checkForUpdate();});
 checkForUpdate();
}
async function restoreUpdateScene(){
 try{
  const previous=sessionStorage.getItem(UPDATE_SCENE_KEY),race=readUpdateRace(),tote=sessionStorage.getItem(UPDATE_TOTE_KEY);
  const dynoKey=UPDATE_SCENE_KEY+':dyno';
  let view;
  try{view=JSON.parse(sessionStorage.getItem(dynoKey)||'null');}catch{}
  for(const key of [UPDATE_SCENE_KEY,UPDATE_TOTE_KEY,dynoKey])sessionStorage.removeItem(key);
  if(!race?.paid)sessionStorage.removeItem(UPDATE_RACE_KEY);
  if(!state||!validTransmission(state.transmission))return;
  if(!licenceLicensed){
   if(remindExistingPlayer())return;
   if(previous==='vic-roads'||race?.licenceTest)openLicenceCentre();
   return;
  }
  if(previous==='vic-roads'||race?.licenceTest){openLicenceCentre();return;}
  if(previous==='mechanic'){show('map');await enterMechanicShop();return;}
  if(previous==='parts')requestedPartCategory=tote||'';
  if(previous==='shop'){
   const savedShop=sessionStorage.getItem(UPDATE_SCENE_KEY+':shop');
   sessionStorage.removeItem(UPDATE_SCENE_KEY+':shop');
   performanceShop=Object.hasOwn(performanceShops,savedShop)?savedShop:'';
   if(performanceShop){
    try{await window.MMCAccount.checkShop(performanceShop)}
    catch(e){show('map');status(e.message);return}
   }
  }
  if(['map','collection','parts','service','shop','track-map','scrutineering'].includes(previous))await show(previous);
  if(view&&previous==='shop'&&isRaceworks()&&view.plate===worksPlate){
   await showDyno(false,worksPlate,view);
  }else if(view&&previous==='garage'&&(view.history||view.clipboard)){
   await openClipboard();
   const button=$('clipboard-dyno');
   if(view.history&&!button.disabled&&view.plate===button.dataset.plate)await showDyno(true,view.plate,view);
  }
  if(race&&['cash-days','maccas'].includes(race.venue)){show('map');await enterOfflineTrack(race.venue,race);}
 }catch(e){console.warn('Update scene could not be restored:',e);}
}
// Leave only between transactions. Timed work can be resumed in this garage.
window.MMCAccount.canSwitchGarage=()=>!activeRace()&&scene!=='offline-track'&&!busy&&!buttonTimer&&
 !licenceLoading&&!licenceIssueBusy&&!dynoSaving()&&!mechanicUI?.isBusy()&&!engineUI?.isBusy()&&
 !window.MMCTrack?.isBusy?.()&&!document.querySelector('dialog[open]');
init().then(async()=>{await restoreUpdateScene();startAutoUpdate();});
