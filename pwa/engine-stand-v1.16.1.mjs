import {engineKg,kgText} from '../graphics-overhaul/physics/part-mass-v1.16.1.mjs';
import {illustrate} from './part-guide-v1.16.1.mjs';
import {foundPercent,wearLabel} from './wear-v1.16.1.mjs';
import {STOCK,SALE_PRICE,canSwap,engineDrive,BLOCK_NOTICE} from './engine-store-v1.16.1.mjs';
import {MOTORS,PART_LABELS,COMPONENTS,HOLD_MS,count,complete,discoveries} from '../graphics-overhaul/physics/engine-projects-v1.16.1.mjs';
import {classics} from '../graphics-overhaul/physics/showroom-v1.16.1.mjs';
import {recover} from './fleet-v1.16.1.mjs';
const $=id=>document.getElementById(id);
const motorName=id=>STOCK[id]??MOTORS[id]?.name??'Original engine';

// Read the prior search during the hold. After the full hold, persist
// the replacement ID in the same device save before either transaction.
// Retrying after a reload calls the same idempotent begin and claim.
function devicePile(account){
 let store;
 const fail=code=>Object.assign(Error(code),{code});
 function check(r,d){
  if(!r.uid||!r.plate||window.MMC_ACCOUNT_UID!==r.uid||(d&&d.plate!==r.plate))throw fail('account-changed');
 }
 async function target(r){
  store??=import('./device-store-v1.14.0.mjs').then(m=>m.openTestStore()).catch(e=>{store=null;throw e});
  const {sdk,db,uid}=await store;
  check(r);
  if(uid!==r.uid)throw fail('account-changed');
  return {sdk,db,ref:sdk.doc(db,'localHolds',uid,'vehicles',r.plate)};
 }
 async function load(){
  const uid=window.MMC_ACCOUNT_UID,{plate}=await account.ensureStarterVehicle();
  const {sdk,db,ref}=await target({uid,plate});
  const saved=await sdk.runTransaction(db,async tx=>(await tx.get(ref)).data());
  check({uid,plate},saved);
  if(saved&&(saved.uid!==uid||!saved.id||typeof saved.previous!=='string'))throw fail('storage');
  return {uid,plate,saved};
 }
 async function prepare(r){
  check(r);
  const d=await account.engineProject('load');
  check(r,d);
  return {...r,id:crypto.randomUUID(),previous:d.search??''};
 }
 async function save(r,remove=false){
  const {sdk,db,ref}=await target(r);
  await sdk.runTransaction(db,async tx=>{
   const current=(await tx.get(ref)).data();
   check(r,current);
   if(remove){
    if(current?.id===r.id)tx.delete(ref);
    return;
   }
   if(current&&current.id!==r.id)throw fail('search-replaced');
   tx.set(ref,{uid:r.uid,plate:r.plate,id:r.id,previous:r.previous});
  });
 }
 async function claim(r){
  check(r,await account.ensureStarterVehicle());
  const started=await account.engineProject('begin',r.id,r.previous);
  check(r,started);
  const d=await account.engineProject('claim',r.id);
  check(r,d);
  if(d?.search!==r.id||d.claimed!==true||!d.parts?.length)throw fail('storage');
  return d;
 }
 return {load,prepare,save,claim};
}
export function mountEngineStand({account,garage,carName,mechanic,onTrade,modelId}){
 const fits=id=>canSwap(modelId(),id);
 const pile=$('scrap-pile'),hoist=$('hoist-car'),result=$('scrap-result');
 const feedback=mountRummage(pile,result),saves=devicePile(account);
 const searchIssue=e=>e?.code==='search-replaced'?'replaced':e?.code==='account-changed'?'account':'storage';
 let pendingDialog=false;
 const stand=$('engine-stand'),dialog=$('engine-dialog'),close=$('eng-close'),body=$('eng-body'),notice=$('eng-notice');
 let hold=null,awarding=false,fitting=false,data=null,selected=null,loadToken=0,lastFind=null;
 let unlocked=false,checking=false;
 let targetIndex=0,progress={},owned=[];
 const selector=$('hoist-model');
 function refreshHoist(){
  const c=classics[targetIndex],n=progress[c.id]??0;
  const done=owned.some(v=>v.modelId===c.id);
  selector.textContent=['LJ XU-1','HK GTS 327','XY GT-HO'][targetIndex]+'  ·  '+(done?'Owned':n+'/'+recover.length)+'  ›';
  selector.title='Change project · '+c.name;
  hoist.textContent=done?'In My Cars':'Hold 30s to search';
  hoist.disabled=done;
  hoist.setAttribute('aria-label',c.name+' · '+hoist.textContent);
 }
 selector.onclick=()=>{if(!hold&&!awarding){targetIndex=(targetIndex+1)%classics.length;refreshHoist()}};
 window.addEventListener('mmc-fleet',({detail})=>{progress=detail.progress;owned=detail.cars;refreshHoist()});
 refreshHoist();
 function reveal(d){
  if(!d?.parts?.length)return;
  unlocked=true;
  stand.hidden=!garage();
 }
 async function syncStand(){
  stand.hidden=!garage()||!unlocked;
  if(unlocked||checking||!garage())return;
  checking=true;
  try{reveal(await account.engineProject())}
  catch{} // Keep the prop hidden until a saved discovery is confirmed.
  finally{checking=false}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void syncStand()});
 const receipt=$('find-dialog'),ok=$('find-ok');
 const sell=$('find-sell');
 let offer=null,selling=false;
 ok.addEventListener('click',()=>{if(!selling)receipt.close()});
 receipt.addEventListener('cancel',e=>{if(selling)e.preventDefault()});
 sell.addEventListener('click',async()=>{
  if(!offer||selling||!receipt.open)return;
  const {part,revision}=offer;
  selling=true;sell.disabled=ok.disabled=true;
  $('find-note').textContent='Selling…';
  try{
   const updated=await account.engineProject('sell',part,revision);
   onTrade(updated);
   $('find-count').textContent=(updated.spares[part]||0)+' in Engine tote';
   showReceipt('Part sold','+$'+SALE_PRICE+' · Balance $'+updated.cash.toLocaleString('en-AU'),true);
   $('find-status').textContent='Sale complete';$('find-bars').hidden=true;
  }catch{
   showReceipt('Sale unconfirmed','Check your balance and Engine tote before trying again.',false);
   try{await account.engineProject();onTrade()}catch{}
  }finally{selling=false;sell.disabled=ok.disabled=false;ok.focus({preventScroll:true})}
 });
 function spareReceipt(part,revision,quantity,fromTote,condition){
  const [id,key]=part.split('/');
  $('find-engine').textContent=motorName(id);
  illustrate($('find-item'),{componentType:key},{modelId:modelId(),engine:id});
  $('find-part').textContent=PART_LABELS[key]+' · '+wearLabel(condition);
  $('find-count').textContent=quantity+' in Engine tote';
  showReceipt(fromTote?'Sell one spare?':'Duplicate found','Your engine build stays intact.',true);
  $('find-status').textContent=fromTote?'Engine tote':'Saved to Engine tote';
  $('find-bars').hidden=true;
  offer={part,revision};
  ok.textContent=fromTote?'Cancel':'Keep in tote';
  sell.textContent='Sell for $'+SALE_PRICE;
  sell.hidden=false;
 }
 // Holding Enter over the original target must not auto-accept the receipt.
 receipt.addEventListener('keydown',event=>{
  if(event.repeat&&(event.key==='Enter'||event.key===' '))event.preventDefault();
 });
 function showReceipt(title,message,saved){
  pendingDialog=false;feedback.clear();
  offer=null;sell.hidden=true;ok.textContent='Got it';$('find-bars').hidden=false;
  delete receipt.dataset.empty;receipt.dataset.saved=String(saved);
  $('find-mark').textContent=saved?'✓':'!';
  $('find-status').textContent=saved?'Saved to garage':'Device save issue';
  $('find-heading').textContent=title;
  $('find-note').textContent=message;
  $('find-info').hidden=!saved;
  if(!receipt.open)receipt.showModal();
  ok.focus({preventScroll:true});
 }
 const available=()=>mechanic()&&!document.hidden&&!document.querySelector('dialog[open]')&&!window.MMCMenu?.isOpen()&&$('mechanic').dataset.working!=='true';
 function reset(){
  if(hold){clearInterval(hold.timer);delete hold.target.dataset.searching}
  hold=null;
 }
 function cancel(){
  const interrupted=hold&&performance.now()-hold.start>=600;
  reset();
  if(interrupted&&!$('mechanic').hidden&&available())feedback.interrupted();
  else if(!awarding)feedback.clear();
 }
 function reward(d){
  if(d.duplicate){
   lastFind=d.duplicate.split('/')[0];reveal(d);
   spareReceipt(d.duplicate,d.spareRevision,d.spares[d.duplicate],false,foundPercent(d.plate,d.duplicate,d.spares[d.duplicate]));
   return;
  }
  const [id,key]=d.parts.at(-1).split('/');
  lastFind=id;reveal(d);
  const n=count(d.parts,id),total=COMPONENTS.length,ready=n===total;
  $('find-engine').textContent=motorName(id);
  illustrate($('find-item'),{componentType:key},{modelId:modelId(),engine:id});
  $('find-part').textContent=PART_LABELS[key]+' · '+wearLabel(foundPercent(d.plate,d.parts.at(-1)));
  $('find-count').textContent=n+' / '+total+' parts collected';
  $('find-bars').replaceChildren(...COMPONENTS.map((_,i)=>{
   const bar=document.createElement('i');
   if(i<n)bar.className='filled';
   return bar;
  }));
  const first=d.parts.length===1;
  const title=first?'Engine stand unlocked':ready?'Engine complete':'Part unlocked';
  const message=first?'Your engine stand is ready in the home garage.':
   !ready?'':!fits(id)?'Build complete. This engine won’t fit a FWD car.':
   d.swapBlock?BLOCK_NOTICE:motorName(id)+' is ready to swap at your engine stand.';
  showReceipt(title,message,true);
  $('find-status').textContent=key==='block'?'Saved to garage · Blocks at C&S':'Saved to garage · Stock spare at Ripco';
 }
 function noticeFor(issue,stored=false){
  if(!mechanic()||document.hidden||(!available()&&!(receipt.open&&pendingDialog)))return;
  const messages={
   replaced:['Search changed','Another search is active or has replaced this one. Check your engine stand.','Check your garage'],
   account:['Car changed','Reopen the mechanic shop with the same driver and car.','Check your garage'],
   storage:stored?['Search pending','Check device storage and tap the pile to retry this search.','Saved on device']:
    ['Device save unavailable','Check browser storage permissions and free space before searching.','Storage issue']
  };
  const [title,note,status]=messages[issue];
  showReceipt(title,note,false);
  pendingDialog=stored;
  $('find-status').textContent=status;
 }
 async function confirm(r){
  let d;
  try{d=await saves.claim(r)}
  catch(e){
   const failure=searchIssue(e);
   if(failure==='replaced')await saves.save(r,true);
   noticeFor(failure,failure!=='replaced');return;
  }
  await saves.save(r,true);
  reveal(d);
  if(mechanic()&&!document.hidden&&(available()||pendingDialog&&receipt.open))reward(d);
 }
 async function resume(saved){
  if(awarding||hold||selling||document.hidden||!window.MMC_ACCOUNT_UID)return;
  try{saved??=(await saves.load()).saved}catch{return}
  if(!saved||awarding||hold||selling||document.hidden)return;
  awarding=true;
  try{await confirm(saved)}
  catch(e){noticeFor(searchIssue(e),true)}
  finally{awarding=false}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void resume()});
 if(window.MMC_ACCOUNT_UID)void resume();
 async function prepare(h){
  try{
   const {uid,plate,saved}=await h.lookup;
   if(hold!==h&&!h.finished)return;
   if(saved){h.existing=saved;return}
   h.request=await saves.prepare({uid,plate});
  }catch(e){
   h.issue=searchIssue(e);
   if(hold===h){reset();noticeFor(h.issue)}
  }
 }
 async function collect(h){
  h.finished=true;reset();
  if(h.target===hoist){
   const item=$('find-item');item.querySelectorAll('.part-copy,.part-kg').forEach(n=>n.remove());
   delete item.dataset.illustration;item.style.removeProperty('--part-image');
   awarding=true;feedback.saving();
   try{
    const {id,name}=classics[targetIndex],step=progress[id]??0;
    if(step+1===recover.length&&!window.MMCGarage.requestGarageSpace(owned.length))return;
    const r=await account.fleet({action:'recover',id,step});
    $('find-engine').textContent=name;
    $('find-part').textContent=r.find;
    $('find-count').textContent=r.progress[id]+' / '+recover.length+' recovered';
    $('find-bars').replaceChildren(...recover.map((_,i)=>{
     const bar=document.createElement('i');if(i<r.progress[id])bar.className='filled';return bar;
    }));
    showReceipt(r.added?'Restoration complete':'Hoist find',r.added?
     r.added.plate+' · Ready to drive. Select it with the garage keys.':'Next up · '+recover[step+1],true);
   }catch(e){
    showReceipt('Hoist paused',e.message,false);
    $('find-status').textContent='Progress unchanged';
   }finally{awarding=false;feedback.clear()}
   return;
  }
  awarding=true;feedback.saving();
  let stored=false;
  try{
   await h.ready;
   if(h.issue){noticeFor(h.issue);return}
   if(!h.existing)await saves.save(h.request);
   stored=true;
   await confirm(h.existing??h.request);
  }catch(e){noticeFor(searchIssue(e),stored)}
  finally{awarding=false;feedback.clear()}
 }
 function tick(){
  if(!hold)return;
  if(!available()){cancel();return}
  const elapsed=performance.now()-hold.start;
  if(hold.target===pile&&elapsed>=400&&!hold.ready)hold.ready=prepare(hold);
  if(elapsed>=HOLD_MS){void collect(hold);return}
  if(elapsed>=250)feedback.update(elapsed);
 }
 function start(source,target){
  if(hold||awarding||!available()||target.disabled)return;
  const h={source,target,start:performance.now()};
  feedback.clear();feedback.anchor(target);hold=h;target.dataset.searching='true';
  if(target===pile){
   h.lookup=saves.load();
   h.lookup.then(({saved})=>{
    if(!saved||awarding||hold&&hold!==h)return;
    if(hold===h){reset();feedback.clear()}
    void resume(saved);
   }).catch(()=>{});
  }
  h.timer=setInterval(tick,50);tick();
 }
 function release(source,target){
  if(hold?.source!==source||hold.target!==target)return;
  tick();if(hold)cancel();
 }
 for(const target of [pile,hoist]){
  target.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||hold||awarding)return;
   e.preventDefault();target.focus({preventScroll:true});
   try{target.setPointerCapture(e.pointerId)}catch{return}
   start(e.pointerId,target);
  });
  target.addEventListener('pointerup',e=>release(e.pointerId,target));
  for(const event of ['lostpointercapture','pointercancel'])target.addEventListener(event,e=>{
   if(hold?.target===target&&hold.source===e.pointerId)cancel();
  });
  target.addEventListener('contextmenu',e=>e.preventDefault());
  target.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)start(e.key,target)}
  });
  target.addEventListener('keyup',e=>release(e.key,target));
  target.addEventListener('mmc-hold-start',()=>start('pad',target));
  target.addEventListener('mmc-hold-end',()=>release('pad',target));
  target.addEventListener('blur',()=>{if(hold?.target===target&&typeof hold.source!=='number')cancel()});
 }
 window.addEventListener('blur',cancel);
 window.addEventListener('pagehide',cancel);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});

 const el=(parent,tag,text,cls)=>{
  const node=document.createElement(tag);if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  parent.append(node);return node;
 };
 function button(parent,text,fn,cls){
  const b=el(parent,'button',text,cls);b.type='button';b.addEventListener('click',fn);return b;
 }
 async function fit(id){
  if(fitting||!garage()||!fits(id))return;
  fitting=true;close.disabled=true;notice.textContent='Fitting '+motorName(id)+'…';
  body.inert=true;
  try{
   data={...await account.engineProject('fit',id,data.installed),health:data.health};
   selected=id==='stock'?selected:id;
   render();notice.textContent=motorName(id)+' fitted to '+data.plate+'.';
  }catch(error){
   notice.textContent=error?.message===BLOCK_NOTICE?BLOCK_NOTICE:'Couldn’t verify the swap. Reopen the stand to check your car.';
  }finally{fitting=false;close.disabled=false;body.inert=false;close.focus({preventScroll:true})}
 }
 function confirmSwap(id){
  notice.textContent='';body.replaceChildren();
  const panel=el(body,'div',undefined,'engine-confirm');
  el(panel,'small',carName()+' · '+data.plate);
  el(panel,'h3','Fit '+motorName(id)+'?');
  const delta=engineKg(modelId(),id)-engineKg(modelId(),data.installed);
  el(panel,'p','Engine weight · '+kgText(engineKg(modelId(),id))+' ('+(delta>0?'+':'')+kgText(delta)+')');
  el(panel,'p','The '+motorName(data.installed)+' stays in your garage. You can swap back for free. Your gearbox, upgrades and service condition carry over.');
  const actions=el(panel,'div',undefined,'engine-actions');
  button(actions,'Back',()=>{render();close.focus()}).focus();
  button(actions,'Confirm swap',()=>fit(id),'engine-gold');
 }
 function render(){
  body.replaceChildren();notice.textContent='';
  const {installed,parts,plate,swapBlock}=data,ids=discoveries(parts);
  const summary=el(body,'div',undefined,'engine-current'),car=el(summary,'div');
  el(car,'small',plate+' · '+carName());
  el(car,'strong','Fitted · '+motorName(installed)+' · '+kgText(engineKg(modelId(),installed)));
  if(swapBlock)el(car,'span',BLOCK_NOTICE);
  else if(installed!=='stock')button(summary,'Refit original',()=>confirmSwap('stock'));
  if(!ids.length){unlocked=false;stand.hidden=true;dialog.close();return}
  if(!ids.includes(selected))selected=ids[0];
  const tabs=el(body,'div',undefined,'engine-tabs');
  for(const id of ids){
   const n=count(parts,id);
   const tab=button(tabs,motorName(id),()=>{selected=id;render();body.querySelector('[aria-pressed=true]').focus({preventScroll:true})});
   tab.setAttribute('aria-pressed',String(selected===id));
   const status=!swapBlock&&id===installed?'Fitted':
    n<COMPONENTS.length?n+' / '+COMPONENTS.length:
    !swapBlock&&fits(id)?'Ready':'Complete';
   el(tab,'span',status);
  }
  const motor=MOTORS[selected],n=count(parts,selected);
  const row=el(body,'div',undefined,'engine-spec');
  el(row,'strong',engineDrive[selected]+' · '+motor.layout+' · '+motor.powerKW+' kW · '+motor.torqueNm+' Nm · '+kgText(engineKg(modelId(),selected)));
  el(row,'span',selected.startsWith('oem')?'Factory assembly':n+' of '+COMPONENTS.length+' found');
  const list=el(body,'ul',undefined,'engine-list');
  for(const key of COMPONENTS){
   const found=parts.includes(selected+'/'+key);
   const item=el(list,'li',undefined,found?'collected':'missing');
   el(item,'b',found?'✓':'○').setAttribute('aria-hidden','true');
   const part=selected+'/'+key;
   const value=data.health?.[part]??foundPercent(plate,part)*1e6;
   const label=PART_LABELS[key]+(found?' · '+wearLabel(value/1e6):'');
   el(item,'span',label);illustrate(item,{componentType:key},{modelId:modelId(),engine:selected});
  }
  if(swapBlock)return;
  const footer=el(body,'div',undefined,'engine-actions');
  if(selected===installed)el(footer,'strong','Installed in '+plate);
  else if(!fits(selected))el(footer,'strong','Requires RWD or AWD · Your car is FWD');
  else if(Object.values(data.parked??{}).some(p=>(p.swapBlock?.previous??p.installed)===selected))el(footer,'span','Fitted in another car');
  else if(complete(parts,selected))button(footer,'Swap into '+plate,()=>confirmSwap(selected),'engine-gold');
 }
 async function open(){
  if(!unlocked||!garage()||dialog.open)return;
  const token=++loadToken;
  body.replaceChildren();notice.textContent='Checking your parts…';dialog.showModal();close.focus();
  try{
   const d=await account.engineProject();
   if(account.loadWear)d.health=(await account.loadWear()).health;
   if(token!==loadToken||!dialog.open)return;
   data=d;selected=lastFind??(d.installed!=='stock'?d.installed:null);
   render();
  }catch{
   if(token!==loadToken||!dialog.open)return;
   notice.textContent='Couldn’t load the stand. Check device storage and reopen it.';
  }
 }
 stand.addEventListener('click',open);
 close.addEventListener('click',()=>{if(!fitting)dialog.close()});
 dialog.addEventListener('cancel',e=>{if(fitting)e.preventDefault()});
 dialog.addEventListener('close',()=>{loadToken++;if(garage())stand.focus({preventScroll:true})});
 return {cancel,syncStand,sellSpare:p=>spareReceipt(p.part,p.revision,p.quantity,true,p.condition),isBusy:()=>selling||!!hold||awarding||fitting||receipt.open||dialog.open};
}

// The idle prop has no prompt. Keep the readout above the player's hand,
// independent of the workshop scroll area and the direction of the screen.
function mountRummage(pile,card){
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const line=document.createElement('span'),time=document.createElement('b'),meter=document.createElement('i'),fill=document.createElement('i');
 card.hidden=true;document.body.append(card);
 line.className='dig-title';time.className='dig-time';meter.className='dig-track';
 time.setAttribute('aria-hidden','true');meter.setAttribute('aria-hidden','true');
 meter.append(fill);card.replaceChildren(line,time,meter);
 const fx=document.createElement('span');
 fx.className='dig-fx';fx.setAttribute('aria-hidden','true');
 let prop=pile;
 function anchor(target){prop=target;prop.append(fx)}
 anchor(pile);
 let endTimer,nextClink=0,lastSecond=-1,turn=0;
 function position(){
  if(card.hidden)return;
  const b=prop.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
  const x=Math.max(8,Math.min(innerWidth-w-8,b.left+(b.width-w)/2));
  const y=Math.min(innerHeight-h-8,Math.max(8,b.top-h-14));
  card.style.left=x+'px';card.style.top=y+'px';
 }
 window.addEventListener('resize',position);
 $('mechanic').addEventListener('scroll',position,{passive:true});
 function show(state,title){
  if(card.hidden||card.dataset.phase!==state){
   card.dataset.phase=state;card.hidden=false;line.textContent=title;position();
  }
 }
 function scatter(){
  window.MMCAudioSettings?.rummage?.();
  if(reduced.matches||!fx.animate)return;
  const side=++turn%2?1:-1;
  // Loose steel nuts and dust follow short arcs back into the heap.
  for(let i=0;i<7;i++){
   const piece=document.createElement('i');
   piece.className=i===0?'dig-nut':i===1?'dig-washer':'dig-grit';
   const x0=40+Math.random()*20,y0=37+Math.random()*17;
   const dx=(i%2?side:-side)*(17+Math.random()*22);
   const height=19+Math.random()*20;
   fx.append(piece);
   const frames=Array.from({length:17},(_,j)=>{
    const t=j/16;
    return {left:(x0+dx*t)+'%',top:(y0-4*height*t*(1-t)+9*t)+'%',opacity:Math.min(1,t*8,(1-t)*5),
     transform:'translate(-50%,-50%) rotate('+(side*480*t)+'deg) rotateY('+(540*t)+'deg)'};
   });
   const motion=piece.animate(frames,{duration:480+Math.random()*260,delay:i*19,fill:'both'});
   motion.onfinish=()=>piece.remove();
  }
 }
 function clear(){
  clearTimeout(endTimer);card.hidden=true;lastSecond=-1;nextClink=0;
  fx.replaceChildren();time.textContent='';line.textContent='';fill.style.transform='scaleX(0)';
 }
 function update(elapsed){
  const seconds=Math.ceil((HOLD_MS-elapsed)/1000);
  if(seconds!==lastSecond){time.textContent=seconds+'s';lastSecond=seconds}
  show('searching',prop===pile?'Rummaging…':'Searching…');
  fill.style.transform='scaleX('+Math.min(1,elapsed/HOLD_MS)+')';
  if(elapsed>=nextClink){nextClink=elapsed+820+Math.random()*490;scatter()}
 }
 function saving(){
  fx.replaceChildren();time.textContent='✓';fill.style.transform='scaleX(1)';
  show('saving','Saving…');
 }
 function interrupted(){
  clear();show('stopped','Search stopped');
  endTimer=setTimeout(clear,1400);
 }
 return {anchor,clear,update,saving,interrupted};
}
