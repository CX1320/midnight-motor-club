import {createPileSaves,searchIssue} from './pile-saves-v1.13.11.mjs';
import {engineKg,kgText} from '../graphics-overhaul/physics/part-mass-v1.13.7.mjs';
import {illustrate} from './part-guide-v1.13.10.mjs';
import {foundPercent,wearLabel} from './wear-v1.13.7.mjs';
import {STOCK,SALE_PRICE,canSwap,engineDrive} from './engine-store-v1.13.11.mjs';
import {MOTORS,PART_LABELS,COMPONENTS,HOLD_MS,count,complete,discoveries} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
const $=id=>document.getElementById(id);
const motorName=id=>STOCK[id]??MOTORS[id]?.name??'Original engine';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function mountEngineStand({account,garage,carName,mechanic,onTrade,modelId}){
 const fits=id=>canSwap(modelId(),id);
 const pile=$('scrap-pile'),hoist=$('hoist-car'),result=$('scrap-result');
 const feedback=mountRummage(pile,result),saves=createPileSaves(account);
 let abandoned='',retryTimer,pendingDialog=false;
 const stand=$('engine-stand'),dialog=$('engine-dialog'),close=$('eng-close'),body=$('eng-body'),notice=$('eng-notice');
 let hold=null,awarding=false,fitting=false,data=null,selected=null,loadToken=0,lastFind=null;
 let unlocked=false,checking=false;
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
 window.addEventListener('online',syncStand);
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
  $('find-status').textContent=saved?'Saved to garage':'Connection issue';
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
  if(hold?.request)abandoned=hold.request.id;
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
  const message=first?'Your engine stand is ready in the home garage.':ready?(fits(id)?motorName(id)+' is ready to swap at your engine stand.':'Build complete. This engine won’t fit a FWD car.'):'';
  showReceipt(title,message,true);
  $('find-status').textContent=key==='block'?'Saved to garage · Blocks at C&S':'Saved to garage · Stock spare at Ripco';
 }
 function schedule(ms){
  clearTimeout(retryTimer);
  retryTimer=setTimeout(()=>void resume(),ms);
 }
 function noticeFor(issue,stored=false){
  if(!stored&&['network','quota'].includes(issue))issue='unverified';
  if(issue==='quota'||issue==='network')schedule(issue==='quota'?90000:30000);
  if(!mechanic()||document.hidden||(!available()&&!(receipt.open&&pendingDialog)))return;
  const messages={
   blocked:['Search blocked','The server refused this search. Reopen the game and check your account.','Permission denied'],
   replaced:['Search changed','Another search is active or has replaced this one. Check your engine stand.','Check your garage'],
   storage:['Device save unavailable','Check browser storage permissions and free space before searching.','Storage issue'],
   account:['Check your account','Sign in with the same driver and reopen the mechanic shop.','Account changed'],
   unverified:['Car unavailable','Reconnect to verify your car before searching. No search was saved.','Check registration'],
   quota:['Search pending','MMC reached its server limit. Your hold is saved. We’ll retry later.','Waiting for server'],
   network:['Search pending','Your hold is saved. Reconnect or tap the pile to retry.','Waiting for server'],
   waiting:['Waiting for server','Your hold is saved. The server needs 30 seconds to verify it.','Search pending']
  };
  const [title,note,status]=messages[issue];
  showReceipt(title,note,false);
  pendingDialog=stored;
  $('find-status').textContent=status;
 }
 async function confirm(r,issue){
  if(!issue&&!r.due){
   try{
    await saves.begin(r,()=>true,abandoned);
    await saves.save(r);
   }catch(e){issue=searchIssue(e)}
  }
  if(issue){
   if(issue==='replaced')await saves.save(r,true);
   noticeFor(issue,issue!=='replaced');return;
  }
  const remaining=r.due-Date.now();
  if(remaining>5000){
   schedule(remaining+100);noticeFor('waiting',true);return;
  }
  if(remaining>0)await wait(Math.ceil(remaining));
  let d;
  try{d=await saves.claim(r)}
  catch(e){
   const failure=searchIssue(e);
   if(failure==='replaced')await saves.save(r,true);
   noticeFor(failure,failure!=='replaced');return;
  }
  await saves.save(r,true);
  clearTimeout(retryTimer);reveal(d);
  if(mechanic()&&!document.hidden&&(available()||pendingDialog&&receipt.open))reward(d);
 }
 async function resume(){
  if(awarding||hold||selling||document.hidden||!window.MMC_ACCOUNT_UID)return;
  let r;
  try{r=(await saves.load()).saved}catch{return}
  if(!r||awarding||hold||selling)return;
  awarding=true;
  try{await confirm(r)}
  catch(e){noticeFor(searchIssue(e),true)}
  finally{awarding=false}
 }
 window.addEventListener('online',resume);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void resume()});
 if(window.MMC_ACCOUNT_UID)void resume();
 async function connect(h){
  try{
   const {uid,plate,saved}=await h.lookup;
   if(hold!==h&&!h.finished)return;
   if(saved){h.existing=saved;return}
   const r=h.request={uid,plate,id:crypto.randomUUID(),created:h.created};
   await saves.begin(r,()=>hold===h||h.finished,abandoned);
   h.connected=true;
  }catch(e){
   h.issue=searchIssue(e);
   if(hold===h&&(!h.request||!['network','quota'].includes(h.issue))){
    reset();noticeFor(h.issue);
   }
  }
 }
 async function collect(h){
  h.finished=true;reset();
  // No junk models are published yet. This never starts a salvage transaction.
  if(h.target===hoist){
   showReceipt('Nothing found','',false);
   receipt.dataset.empty='true';delete receipt.dataset.saved;
   $('find-mark').textContent='–';$('find-status').textContent='Search complete';
   return;
  }
  awarding=true;feedback.saving();
  try{
   if(!h.request)await h.ack;
   if(h.existing)return await confirm(h.existing);
   if(!h.request){noticeFor(h.issue??'account');return}
   // Persist before waiting for a delayed acknowledgement. A retry can
   // confirm the same search even after closing and reopening the game.
   await saves.save(h.request);
   await h.ack;
   await confirm(h.request,h.issue);
  }catch(e){noticeFor(searchIssue(e))}
  finally{awarding=false;feedback.clear()}
 }
 function tick(){
  if(!hold)return;
  if(!available()){cancel();return}
  const elapsed=performance.now()-hold.start;
  if(hold.target===pile&&elapsed>=400&&!hold.ack)hold.ack=connect(hold);
  if(elapsed>=HOLD_MS){void collect(hold);return}
  if(elapsed>=250)feedback.update(elapsed,!hold.connected&&elapsed>1800);
 }
 function start(source,target){
  if(hold||awarding||!available()||target.disabled)return;
  const h={source,target,start:performance.now(),created:Date.now(),connected:target===hoist};
  feedback.clear();feedback.anchor(target);hold=h;target.dataset.searching='true';
  if(target===pile){
   h.lookup=saves.load();
   h.lookup.then(({saved})=>{
    if(!saved||awarding||hold&&hold!==h)return;
    if(hold===h){reset();feedback.clear()}
    void resume();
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
  }catch{
   notice.textContent='Couldn’t verify the swap. Reopen the stand to check your car.';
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
  const {installed,parts,plate}=data,ids=discoveries(parts);
  const summary=el(body,'div',undefined,'engine-current'),car=el(summary,'div');
  el(car,'small',plate+' · '+carName());
  el(car,'strong','Fitted · '+motorName(installed)+' · '+kgText(engineKg(modelId(),installed)));
  if(installed!=='stock')button(summary,'Refit original',()=>confirmSwap('stock'));
  if(!ids.length){unlocked=false;stand.hidden=true;dialog.close();return}
  if(!ids.includes(selected))selected=ids[0];
  const tabs=el(body,'div',undefined,'engine-tabs');
  for(const id of ids){
   const n=count(parts,id);
   const tab=button(tabs,motorName(id),()=>{selected=id;render();body.querySelector('[aria-pressed=true]').focus({preventScroll:true})});
   tab.setAttribute('aria-pressed',String(selected===id));
   el(tab,'span',id===installed?'Fitted':complete(parts,id)?(fits(id)?'Ready':'Complete'):n+' / '+COMPONENTS.length);
  }
  const motor=MOTORS[selected],n=count(parts,selected);
  const row=el(body,'div',undefined,'engine-spec');
  el(row,'strong',engineDrive[selected]+' · '+motor.layout+' · '+motor.powerKW+' kW · '+motor.torqueNm+' Nm · '+kgText(engineKg(modelId(),selected)));
  el(row,'span',n+' of '+COMPONENTS.length+' found');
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
  const footer=el(body,'div',undefined,'engine-actions');
  if(selected===installed)el(footer,'strong','Installed in '+plate);
  else if(!fits(selected))el(footer,'strong','Requires RWD or AWD · Your car is FWD');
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
   notice.textContent='Couldn’t load the stand. Check your connection and reopen it.';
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
 function update(elapsed,connecting){
  const seconds=Math.ceil((HOLD_MS-elapsed)/1000);
  if(seconds!==lastSecond){time.textContent=seconds+'s';lastSecond=seconds}
  show(connecting?'connecting':'searching',connecting?'Connecting…':prop===pile?'Rummaging…':'Searching…');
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
