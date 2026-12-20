import {salvage,inUse} from './restoration-v1.16.23.mjs';
import {task} from './field-tasks-v1.16.15.mjs';
import {illustrate} from './part-guide-v1.16.2.mjs';
import {foundPercent,wearLabel} from './wear-v1.16.11.mjs';
import {STOCK,SALE_PRICE,canSwap,engineDrive,BLOCK_NOTICE} from './engine-store-v1.16.23.mjs';
import {MOTORS,PART_LABELS,COMPONENTS,count,complete,discoveries} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {classics} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {recover} from './fleet-v1.16.23.mjs';
const $=id=>document.getElementById(id);
const motorName=id=>STOCK[id]??MOTORS[id]?.name??'Original engine';

// Read the prior search first. After completing the tray, persist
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
 const pile=$('scrap-pile'),hoist=$('hoist-car');
 const saves=devicePile(account);
 const searchIssue=e=>e?.code==='search-replaced'?'replaced':e?.code==='account-changed'?'account':'storage';
 let pendingDialog=false;
 const stand=$('engine-stand'),dialog=$('engine-dialog'),close=$('eng-close'),body=$('eng-body'),notice=$('eng-notice');
 let playing=false,awarding=false,fitting=false,data=null,selected=null,loadToken=0,lastFind=null;
 let unlocked=false,checking=false;
 // The player discovers the car only when the find is saved.
 let progress={},owned=[];
 const unfinished=()=>classics.filter(c=>(progress[c.id]??0)<recover.length&&!owned.some(v=>v.modelId===c.id));
 window.addEventListener('mmc-fleet',({detail})=>{
  progress=detail.progress;owned=detail.cars;
  hoist.disabled=!unfinished().length;
 });
 function eligibleProjects(){
  const cars=unfinished();
  if(window.MMCGarage.canStoreCars(owned.length))return cars;
  // Keep rolling for parts while there is room on any unfinished project.
  // Never lose a final engine or grant a car without a parking space.
  const partial=cars.filter(c=>(progress[c.id]??0)+1<recover.length);
  if(cars.length&&!partial.length)window.MMCGarage.requestGarageSpace(owned.length);
  return partial;
 }
 function reveal(d){
  if(!d)return;
  unlocked=true;
  stand.hidden=!garage();
 }
 async function syncStand(){
  stand.hidden=!garage()||!unlocked;
  if(unlocked||checking||!garage())return;
  checking=true;
  try{reveal(await account.engineProject())}
  catch{} // Retry when the garage reloads.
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
  pendingDialog=false;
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
 function cancel(){
  if(playing)$('field-task')?.close();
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
  const title=first?'First engine part':ready?'Engine complete':'Part unlocked';
  const message=first?'Your engine stand is ready in the home garage.':
   !ready?'':!fits(id)?'Build complete. This engine won’t fit a FWD car.':
   d.swapBlock?BLOCK_NOTICE:motorName(id)+' is ready to swap at your engine stand.';
  showReceipt(title,message,true);
  $('find-status').textContent=key==='block'?'Saved to garage · Blocks at performance shops':'Saved to garage · Stock spare at Ripco';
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
  if(awarding||playing||selling||document.hidden||!window.MMC_ACCOUNT_UID)return;
  try{saved??=(await saves.load()).saved}catch{return}
  if(!saved||awarding||playing||selling||document.hidden)return;
  awarding=true;
  try{await confirm(saved)}
  catch(e){noticeFor(searchIssue(e),true)}
  finally{awarding=false}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void resume()});
 if(window.MMC_ACCOUNT_UID)void resume();
 async function recoverPart(id,name,step){
  awarding=true;
  try{
   const r=await account.fleet({action:'recover',id,step});
   const item=$('find-item');item.querySelectorAll('.part-copy,.part-kg').forEach(n=>n.remove());
   delete item.dataset.illustration;item.style.removeProperty('--part-image');
   $('find-engine').textContent=name;
   $('find-part').textContent=r.find;
   $('find-count').textContent=r.progress[id]+' / '+recover.length+' recovered';
   $('find-bars').replaceChildren(...recover.map((_,i)=>{
    const bar=document.createElement('i');if(i<r.progress[id])bar.className='filled';return bar;
   }));
   showReceipt(r.added?'Restoration complete':'Hoist find',r.added?
    r.added.plate+' · Ready to drive. Select it with the garage keys.':'',true);
  }catch(e){
   showReceipt('Hoist paused',e.message,false);
   $('find-status').textContent='Progress unchanged';
  }finally{awarding=false}
 }
 async function search(target){
  if(playing||awarding||selling||!available()||target.disabled)return;
  const uid=window.MMC_ACCOUNT_UID;
  playing=true;
  let stored=false;
  try{
   if(target===hoist){
    if(!eligibleProjects().length||!await task('hoist')||!available()||uid!==window.MMC_ACCOUNT_UID)return;
    const projects=eligibleProjects();
    if(!projects.length)return;
    const {id,name}=projects[Math.floor(Math.random()*projects.length)];
    const step=progress[id]??0;
    if(step+1===recover.length&&!window.MMCGarage.requestGarageSpace(owned.length))return;
    await recoverPart(id,name,step);
    return;
   }
   const lookup=await saves.load();
   if(!available())return;
   if(lookup.saved){stored=true;await confirm(lookup.saved);return}
   const request=await saves.prepare(lookup);
   if(!available()||!await task('pile')||!available()||uid!==window.MMC_ACCOUNT_UID)return;
   awarding=true;
   await saves.save(request);stored=true;
   await confirm(request);
  }catch(e){noticeFor(searchIssue(e),stored)}
  finally{playing=false;awarding=false}
 }
 for(const target of [pile,hoist]){
  target.onclick=()=>void search(target);
  target.addEventListener('contextmenu',e=>e.preventDefault());
 }
 const el=(parent,tag,text,cls)=>{
  const node=document.createElement(tag);if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  parent.append(node);return node;
 };
 function button(parent,text,fn,cls){
  const b=el(parent,'button',text,cls);b.type='button';b.addEventListener('click',fn);return b;
 }
 async function fit(id,remove=false){
  if(fitting||!garage()||!fits(id)||!dialog.open||data.swapBlock||remove===!!data.emptyBay)return;
  const uid=window.MMC_ACCOUNT_UID,token=loadToken,previous=data.installed;
  fitting=true;close.disabled=true;body.inert=true;notice.textContent='';
  try{
   if(!await task(remove?'remove':'install',{caption:motorName(id)+' · '+data.plate})||!dialog.open||token!==loadToken||
      !garage()||uid!==window.MMC_ACCOUNT_UID)return;
   notice.textContent=remove?'Removing…':'Fitting…';
   data=await account.engineProject(remove?'remove':'fit',id,previous);
   selected=id==='stock'?selected:id;
   render();notice.textContent=motorName(id)+(remove?' removed. Bay empty.':' fitted.');
  }catch(error){
   notice.textContent=error?.message||'Check the car and reopen the stand.';
  }finally{
   fitting=false;close.disabled=false;body.inert=false;
   if(dialog.open)(body.querySelector('.engine-gold')??close).focus({preventScroll:true});
  }
 }
 const money=n=>'$'+n.toLocaleString('en-AU');
 async function rebuild(method='stand',part){
  if(fitting||!dialog.open||!garage())return;
  const id=selected,token=loadToken,uid=window.MMC_ACCOUNT_UID,q=data.quote;
  const valid=()=>token===loadToken&&uid===window.MMC_ACCOUNT_UID&&dialog.open&&garage();
  fitting=true;close.disabled=true;body.inert=true;
  try{
   if(part){
    if(!await task('restore',{caption:motorName(id)+' · '+part.name+' · '+money(part.cost),repair:true,parts:[part]})||!valid())return;
   }
   const request=q&&{plate:data.plate,revision:q.revision,price:q.price,...part};
   const result=await account.engineProject(method,id,request);
   if(!valid())return;
   onTrade(result);
   if(method==='sellEngine'){
    data=result;lastFind=null;unlocked=true;stand.hidden=false;
    dialog.close();
    showReceipt(motorName(id)+' sold',money(q.price)+' received · '+money(q.spent)+' spent · '+money(q.price-q.spent)+' profit',true);
    $('find-status').textContent='Engine sold';$('find-bars').hidden=true;$('find-info').hidden=true;
    return;
   }
   data=part?await account.engineProject('stand',id):result;
   if(valid())bench();
  }catch(e){notice.textContent=e.message||'Reopen the stand.'}
  finally{fitting=false;close.disabled=false;body.inert=false;
   if(dialog.open)body.querySelector('.restore-list button:enabled,.restore-sell')?.focus()}
 }
 function bench(confirm=false){
  const {rows,spent,remaining,price,ready}=data.quote;
  const missing=rows.filter(r=>r.missing).length;
  body.replaceChildren();notice.textContent='';
  const top=el(body,'div',undefined,'engine-current');
  el(top,'strong',motorName(selected)+' · '+rows.filter(r=>r.health===1e8).length+' / '+rows.length+' restored');
  button(top,'Back',()=>confirm?bench():render());
  const stats=el(body,'div',undefined,'restore-stats');
  el(stats,'span','Spent '+money(spent));el(stats,'span','To repair '+money(remaining));
  if(!missing){
   el(stats,'span','Offer '+money(price));
   el(stats,'strong',(ready?'Profit ':'Expected profit ')+money(price-spent-remaining),'restore-profit');
  }else el(stats,'span',missing+' missing · Search the pile');
  if(confirm){
   el(body,'div','Sell this restored engine? Its 11 parts will leave the stand. Tote spares stay yours.');
   button(el(body,'div',undefined,'engine-actions'),'Confirm sale · '+money(price),()=>rebuild('sellEngine'),'engine-gold restore-sell');
   return;
  }
  const list=el(body,'div',undefined,'restore-list');
  for(const r of rows){
   const b=button(list,r.name,()=>rebuild('restore',r));
   b.dataset.slot=r.slot;b.dataset.ready=String(r.health===1e8);
   b.disabled=!r.cost||r.cost>data.cash;
   if(!r.missing)b.style.setProperty('--health',r.health/1e6+'%');
   el(b,'small',r.missing?'Missing':!r.cost?'100% · Restored':Math.floor(r.health/1e6)+'% · '+(r.cost>data.cash?'Need ':'Repair ')+money(r.cost));
  }
  if(ready)button(el(body,'div',undefined,'engine-actions'),'Sell · '+money(price),()=>bench(true),'engine-gold restore-sell');
 }
 function render(){
  body.replaceChildren();notice.textContent='';
  const {installed,parts,plate,swapBlock}=data,ids=discoveries(parts);

  if(!ids.includes(selected))selected=ids[0];
  const current=el(body,'div',undefined,'engine-current');
  el(current,'small',plate+' · '+carName());
  el(current,'strong',data.emptyBay?'Engine bay empty':'Fitted · '+motorName(installed));
  function actions(footer){
   if(swapBlock){el(footer,'span',BLOCK_NOTICE);return}
   if(data.emptyBay)button(footer,'Refit original',()=>fit('stock'));
   else button(footer,'Remove engine',()=>fit(installed,true),'engine-gold');
  }
  if(!ids.length){
   el(body,'div','Find or buy a complete engine, or fit a compatible block with matching internals.','engine-spec');
   actions(el(body,'div',undefined,'engine-actions'));return;
  }
  const parked=id=>Object.values(data.parked??{}).some(p=>(p.swapBlock?.previous??p.installed)===id);
  const tabs=el(body,'div',undefined,'engine-tabs');
  for(const id of ids){
   const n=count(parts,id);
   const tab=button(tabs,motorName(id),()=>{
    selected=id;render();body.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   });
   tab.dataset.motor=id;
   tab.setAttribute('aria-pressed',String(selected===id));
   el(tab,'span',!swapBlock&&id===installed?'Fitted':n<COMPONENTS.length?n+' / '+COMPONENTS.length:
    parked(id)?'In use':!fits(id)?'Incompatible':swapBlock?'Complete':'Ready');
  }
  const motor=MOTORS[selected],row=el(body,'div',undefined,'engine-spec');
  el(row,'strong',engineDrive[selected]+' · '+motor.layout+' · '+motor.powerKW+' kW · '+motor.torqueNm+' Nm');
  const missing=COMPONENTS.filter(key=>!parts.includes(selected+'/'+key));
  if(missing.length)el(body,'div','Missing · '+missing.map(key=>PART_LABELS[key]).join(', '),'engine-missing');
  const footer=el(body,'div',undefined,'engine-actions');
  if(salvage(selected)&&!inUse(data,selected))button(footer,'Restore / Sell',()=>rebuild(),'restore-open');
  actions(footer);
  if(data.emptyBay){
   if(!fits(selected))el(footer,'span','Requires RWD or AWD');
   else if(parked(selected))el(footer,'span','Fitted in another car');
   else if(complete(parts,selected))button(footer,'Fit',()=>fit(selected),'engine-gold');
  }
 }
 async function open(){
  if(!unlocked||!garage()||dialog.open)return;
  const token=++loadToken;
  body.replaceChildren();notice.textContent='Checking your parts…';dialog.showModal();close.focus();
  try{
   const d=await account.engineProject();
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
 return {cancel,syncStand,sellSpare:p=>spareReceipt(p.part,p.revision,p.quantity,true,p.condition),isBusy:()=>selling||playing||awarding||fitting||receipt.open||dialog.open};
}
