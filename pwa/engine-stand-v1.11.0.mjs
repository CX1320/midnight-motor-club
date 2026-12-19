import {MOTORS,ALL,PART_LABELS,COMPONENTS,HOLD_MS,count,complete,discoveries} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
const $=id=>document.getElementById(id);
const motorName=id=>MOTORS[id]?.name??'Original engine';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function mountEngineStand({account,garage,carName,mechanic}){
 const pile=$('scrap-pile'),result=$('scrap-result');
 const stand=$('engine-stand'),dialog=$('engine-dialog'),close=$('eng-close'),body=$('eng-body'),notice=$('eng-notice');
 let hold=null,awarding=false,fitting=false,data=null,selected=null,loadToken=0,lastFind=null;
 let noticeTimer,unlocked=false,checking=false;
 function reveal(d){
  if(!d?.parts?.length)return;
  unlocked=true;
  stand.hidden=!garage();
  if(d.parts.length===ALL.length)pile.disabled=true;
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
 function say(msg){
  clearTimeout(noticeTimer);
  result.textContent=msg;
  noticeTimer=setTimeout(()=>{result.textContent=''},5500);
 }
 const available=()=>mechanic()&&!document.hidden&&!document.querySelector('dialog[open]')&&!window.MMCMenu?.isOpen()&&$('mechanic').dataset.working!=='true';
 function reset(){
  if(hold)clearInterval(hold.timer);
  hold=null;delete pile.dataset.searching;
 }
 function cancel(){
  if(!hold)return;
  reset();
 }
 function reward(d){
  const [id,key]=d.parts.at(-1).split('/');
  lastFind=id;reveal(d);
  say('Found · '+motorName(id)+' · '+PART_LABELS[key]);
 }
 async function collect(h){
  reset();awarding=true;
  try{
   // Let go at 30 seconds, even on a slow link. Start the claim only after
   // the server has had the full interval since acknowledging the start.
   const ack=await h.ack;
   if(!ack)throw Error('Search did not start.');
   await wait(Math.max(0,HOLD_MS-(performance.now()-ack.time)));
   const d=await account.engineProject('claim',h.id);
   reset();reward(d);
  }catch{reset();say('Couldn’t verify the save. Check your connection.')}
  finally{awarding=false}
 }
 function tick(){
  if(!hold)return;
  if(!available()){cancel();return}
  const elapsed=performance.now()-hold.start;
  if(elapsed>=HOLD_MS){void collect(hold);return}
 }
 function start(source){
  if(hold||awarding||!available()||pile.disabled)return;
  const h={source,start:performance.now(),id:crypto.randomUUID()};
  hold=h;pile.dataset.searching='true';
  h.ack=account.engineProject('begin',h.id).then(()=>({time:performance.now()})).catch(error=>{
   if(hold===h){
    reset();
    if(error.message==='All builds complete.')pile.disabled=true;
   }
   return null;
  });
  h.timer=setInterval(tick,50);tick();
 }
 function release(source){
  if(hold?.source!==source)return;
  tick();if(hold)cancel();
 }
 pile.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||hold||awarding)return;
  e.preventDefault();pile.focus({preventScroll:true});pile.setPointerCapture(e.pointerId);start(e.pointerId);
 });
 pile.addEventListener('pointerup',e=>release(e.pointerId));
 for(const evt of ['lostpointercapture','pointercancel'])pile.addEventListener(evt,e=>{if(hold?.source===e.pointerId)cancel()});
 pile.addEventListener('contextmenu',e=>e.preventDefault());
 pile.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)start(e.key)}
 });
 pile.addEventListener('keyup',e=>release(e.key));
 pile.addEventListener('mmc-hold-start',()=>start('pad'));
 pile.addEventListener('mmc-hold-end',()=>release('pad'));
 pile.addEventListener('blur',cancel);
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
  if(fitting||!garage())return;
  fitting=true;close.disabled=true;notice.textContent='Fitting '+motorName(id)+'…';
  body.inert=true;
  try{
   data=await account.engineProject('fit',id,data.installed);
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
  el(car,'strong','Fitted · '+motorName(installed));
  if(installed!=='stock')button(summary,'Refit original',()=>confirmSwap('stock'));
  if(!ids.length){unlocked=false;stand.hidden=true;dialog.close();return}
  if(!ids.includes(selected))selected=ids[0];
  const tabs=el(body,'div',undefined,'engine-tabs');
  for(const id of ids){
   const n=count(parts,id);
   const tab=button(tabs,motorName(id),()=>{selected=id;render();body.querySelector('[aria-pressed=true]').focus({preventScroll:true})});
   tab.setAttribute('aria-pressed',String(selected===id));
   el(tab,'span',id===installed?'Fitted':complete(parts,id)?'Ready':n+' / '+COMPONENTS.length);
  }
  const motor=MOTORS[selected],n=count(parts,selected);
  const row=el(body,'div',undefined,'engine-spec');
  el(row,'strong',motor.layout+' · '+motor.powerKW+' kW · '+motor.torqueNm+' Nm');
  el(row,'span',n+' of '+COMPONENTS.length+' found');
  const list=el(body,'ul',undefined,'engine-list');
  for(const key of COMPONENTS){
   const found=parts.includes(selected+'/'+key);
   const item=el(list,'li',undefined,found?'collected':'missing');
   el(item,'b',found?'✓':'○').setAttribute('aria-hidden','true');
   el(item,'span',PART_LABELS[key]);item.setAttribute('aria-label',PART_LABELS[key]+(found?' found':' missing'));
  }
  const footer=el(body,'div',undefined,'engine-actions');
  if(selected===installed)el(footer,'strong','Installed in '+plate);
  else if(complete(parts,selected))button(footer,'Swap into '+plate,()=>confirmSwap(selected),'engine-gold');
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
   notice.textContent='Couldn’t load the stand. Check your connection and reopen it.';
  }
 }
 stand.addEventListener('click',open);
 close.addEventListener('click',()=>{if(!fitting)dialog.close()});
 dialog.addEventListener('cancel',e=>{if(fitting)e.preventDefault()});
 dialog.addEventListener('close',()=>{loadToken++;if(garage())stand.focus({preventScroll:true})});
 return {cancel,syncStand,isBusy:()=>!!hold||awarding||fitting||dialog.open};
}
