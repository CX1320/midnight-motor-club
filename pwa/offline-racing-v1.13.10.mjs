// This entry point deliberately has no account or online SDK dependency.
import {openDeviceLedger} from './device-ledger-v1.13.10.mjs';
import {createLocalRacing,claimRaceSession} from './local-racing-v1.13.10.mjs';
import {drawStockWheel,drawInterceptor,interceptorView} from '../graphics-overhaul/physics/interceptor-v1.10.6.mjs';

const $=id=>document.getElementById(id);
const menu=$('race-menu'),host=$('game'),venues=$('venues'),notice=$('notice');
const cars={
 '01':{name:'Holden VX Commodore',file:'car01_vx_commodore_executive.png',wheels:[[283,164,76,118],[463,155,52,88]]},
 '02':{name:'Toyota KE70 Corolla',file:'car02_ke70_corolla.png',wheels:[[294,177,77,107],[457,160,51,86]]},
 '03':{name:'Hyundai Excel X3',file:'03-front-v1.11.5.webp'}
};
// Match the original car park poses and floor contacts. Composite each
// model once, then reuse that canvas across all five bays and the menu.
async function prepareCar(id){
 const car=cars[id];
 if(car.sprite)return car.sprite;
 const image=new Image();
 image.src=new URL('../graphics-overhaul/assets/starter-cars/'+car.file,import.meta.url).href;
 await image.decode();
 const cv=document.createElement('canvas');cv.width=1100;cv.height=620;
 const ctx=cv.getContext('2d');ctx.scale(2,2);ctx.imageSmoothingQuality='high';
 if(car.wheels){
  ctx.drawImage(image,640,0,550,310,0,0,550,310);
  for(const [x,y,w,h] of car.wheels){
   const rx=w*.345,ry=h*.485;
   ctx.fillStyle='#14151a';
   for(let dx=0;dx<=w*.31;dx+=1){
    ctx.beginPath();ctx.ellipse(x+rx+dx,y+h*.47+dx*.16,rx,ry,0,0,2*Math.PI);ctx.fill();
   }
   drawStockWheel(ctx,x+w-rx,y+h*.515,rx,ry);
  }
 }else{
  ctx.save();ctx.scale(550/1681,550/1681);ctx.translate(0,3);
  for(const [sx,w,h,x,y] of [[900,228,372,900,551],[1430,193,329,1430,500],[1180,215,87,95,819]])
   ctx.drawImage(image,sx,950,w,h,x,y,w,h);
  for(const [x,y,rx,ry] of [[1056,743,51,115],[1558,666,38,100]])
   drawInterceptor(ctx,interceptorView(rx/ry),x,y,rx,ry);
  ctx.drawImage(image,0,0,1681,935,0,0,1681,935);ctx.restore();
 }
 ctx.globalCompositeOperation='source-atop';
 const lit=ctx.createLinearGradient(470,10,45,310);
 lit.addColorStop(0,'#ffb4533d');lit.addColorStop(.48,'#ffcd8b0f');lit.addColorStop(1,'#0c142833');
 ctx.fillStyle=lit;ctx.fillRect(0,0,550,310);
 ctx.globalCompositeOperation='destination-over';
 ctx.translate(280,car.wheels?275:288);ctx.scale(270,22);
 const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
 shadow.addColorStop(0,'#07090bff');shadow.addColorStop(.65,'#07090bce');shadow.addColorStop(1,'#07090b00');
 ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);
 return car.sprite=cv;
}
function drawDriverCarPreview(canvas,id){
 const sprite=cars[id]?.sprite;
 if(!sprite)return false;
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(sprite,0,0,canvas.width,canvas.height);return true;
}

let ledger,track,releaseSession,busy=false,snapshot=null,lastVenue='maccas';
window.MMCOfflineTrack={back:()=>track?.back()};
function scene(name){
 window.MMCMenu.setScene(name);
 host.dataset.scene=name==='race-menu'?name:'offline-track';
 $('universal-back').hidden=name!=='offline-lobby';
}
function hud(profile){
 $('money').textContent=profile?'$'+profile.cash.toLocaleString('en-AU'):'$ —';
 $('rep').textContent=profile?'REP '+profile.rep:'REP —';
}
function connection(){
 const online=navigator.onLine;
 $('account-status').textContent=online?'Connection available. Return online from the race menu to sync.':'Offline racing';
 $('save-note').textContent=snapshot
  ? 'Progress, wear and damage save here. '+(online?'Connection available. ':'')+'Return online to sync.'
  : 'Sign in online to prepare your car for offline racing.';
}
window.addEventListener('online',connection);
window.addEventListener('offline',connection);
function check(state){
 if(!state)throw Error('No car is saved for offline racing on this device.');
 if(state.locked===true)throw Error('This save is locked. Sign back in to race with your car.');
 if(state.syncing&&!(Date.now()>state.syncUntil))throw Error('Your save is syncing. Check again shortly.');
 if(!cars[state.profile?.id]||!state.player||state.player.plate!==state.plate)throw Error('Refresh your offline car by signing in online.');
}
async function showMenu(message=''){
 const release=releaseSession;releaseSession=null;await release?.();
 track=null;scene('race-menu');menu.hidden=false;menu.inert=false;busy=true;
 snapshot=null;venues.hidden=true;$('car-card').hidden=true;$('retry').hidden=true;hud(null);
 notice.textContent='Checking this device for your car…';
 try{
  ledger??=await openDeviceLedger();
  const state=await ledger.read();check(state);
  const {profile,player,plate,snapshotId}=state;
  snapshot=snapshotId;hud(profile);
  $('car-plate').textContent=plate;
  $('car-name').textContent=cars[profile.id].name;
  $('car-details').textContent=(profile.transmission==='automatic'?'Automatic':'Manual')+' · Tyres '+Math.floor(player.conditions.tyres*100+1e-10)+'%';
  const preview=$('preview');preview.hidden=true;
  $('car-card').hidden=false;venues.hidden=false;
  prepareCar(profile.id).then(()=>{
   if(!menu.hidden&&snapshot===snapshotId)preview.hidden=!drawDriverCarPreview(preview,profile.id);
  }).catch(()=>{preview.hidden=true});
  notice.textContent=message;
  venues.querySelector('[data-venue="'+lastVenue+'"]').focus({preventScroll:true});
 }catch(e){
  notice.textContent=e.message;$('retry').hidden=false;
 }finally{busy=false;connection()}
}
async function launch(choice){
 if(busy||track||!snapshot||!['solo','maccas','cash-days'].includes(choice))return;
 lastVenue=choice;busy=true;menu.inert=true;notice.textContent='Loading the track…';
 try{
  releaseSession=await claimRaceSession();
  const solo=choice==='solo',venue=solo?'strip':choice;
  const [{openOfflineTrack}]=await Promise.all([
   import('../graphics-overhaul/physics/offline-track-ui-v1.13.10.mjs'),
   choice==='maccas'?Promise.all(Object.keys(cars).map(prepareCar)):null
  ]);
  const state=await ledger.read();check(state);
  if(state.snapshotId!==snapshot)throw Error('The saved car changed. Choose a venue again.');
  const racing=createLocalRacing(ledger,state);
  const player=structuredClone(racing.current().player);
  if(solo)player.driverName='Guest';
  const wallet=store=>({...store,
   enter:async(...args)=>{const result=await store.enter(...args);hud(result.profile);return result},
   result:async(...args)=>{const result=await store.result(...args);hud(result.profile);return result}
  });
  track=await openOfflineTrack(host,{
   player,localCareer:true,venue,mode:solo?'guest':'driver',accountKey:state.uid,
   drawDriverCarPreview,ratings:{...state.profile.repRivals},
   maccasWallet:wallet(racing.maccasWallet),cashDaysWallet:wallet(racing.cashDaysWallet),
   saveRep:racing.saveRep,saveCondition:racing.saveCondition,
   readService:async()=>{
    const service=await racing.readService(),current=racing.current().player;
    player.conditions={...current.conditions};
    player.tyreCondition=Math.floor(current.conditions.tyres*100+1e-10);
    player.upgrades=current.upgrades.map(({catalogId,condition})=>({catalogId,condition}));
    player.work=current.work;
    if(solo&&player.tyreCondition<50)throw Error('Tyres are over 50% worn. Return online to replace them.');
    return service;
   },
   onPhase:scene,onExit:()=>void showMenu()
  });
  menu.hidden=true;
 }catch(error){
  host.querySelector('.mmc-offline-track')?.remove();
  await showMenu(error instanceof TypeError||error.name==='EncodingError'
   ?'Race files unavailable. Return online to refresh the offline download.':error.message);
 }finally{busy=false}
}
venues.addEventListener('click',e=>void launch(e.target.closest('button')?.dataset.venue));
$('retry').addEventListener('click',()=>{if(!busy)void showMenu()});
window.addEventListener('pageshow',e=>{if(e.persisted&&!track&&!busy)void showMenu()});
const requested=new URLSearchParams(location.search).get('venue');
await showMenu();
if(requested)await launch(requested);
