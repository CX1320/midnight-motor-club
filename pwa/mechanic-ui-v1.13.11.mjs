import {JOBS,MIN_JOB_MS,validJobId,replayJob,performJobAction,requiredSteps} from './mechanic-jobs-v1.10.0.mjs';
const currency=n=>'$'+n.toLocaleString('en-AU');
const icons={torque:'wheel',oil:'oil',tyres:'tyre',electrical:'electric'};
const button=(action,label,cls='',disabled=false)=>`<button type="button" data-mech-action="${action}" class="${cls}" ${disabled?'disabled':''}>${label}</button>`;
const adjust=(value,unit,verify='Check')=>`<div class="mech-adjust"><div class="mech-reading"><strong>${value}</strong><span>${unit}</span></div><div class="mech-adjust-buttons">${button('minus','−','mech-step')}${button('plus','+','mech-step')}${button('verify',verify,'mech-primary')}</div></div>`;
const icon=type=>`<span aria-hidden="true" class="mech-icon mech-icon-${icons[type]}"><i></i></span>`;
const gauge=(value,max)=>`<div class="mech-gauge" aria-hidden="true"><i style="--fill:${Math.min(100,100*value/max)}%"></i></div>`;
function task(s){
 const spec=s.spec;
 if(s.done)return `<div class="mech-passed"><span aria-hidden="true">✓</span><h3>Quality check passed</h3><p>All work completed. Clock out to collect ${currency(JOBS[s.kind].pay)}.</p></div>`;
 if(s.kind==='torque'){
  if(s.step===0)return `<div class="mech-task-heading"><strong>Digital torque wrench</strong><span>Target <b>${spec.target} Nm</b></span></div><div class="mech-tool"><i></i><span></span></div>${adjust(s.value,'Nm','Set tool')}`;
  return `<div class="mech-task-heading"><strong>Torque fasteners</strong><span>${s.checked.length}/5 checked</span></div><div class="mech-wheel"><div class="mech-hub"></div>${Array.from({length:5},(_,i)=>{const done=s.checked.includes(i),next=spec.order[s.checked.length]===i;return button('bolt-'+i,done?'✓':String(spec.order.indexOf(i)+1),'mech-bolt bolt-'+i+(done?' checked':next?' next':''),done)}).join('')}</div><p class="mech-hint">Tighten the fasteners in the indicated numbered star pattern.</p>`;
 }
 if(s.kind==='oil'){
  if(s.step===0)return `<div class="mech-task-heading"><strong>Replacement filter</strong><span>Service card <b>${spec.filter}</b></span></div><div class="mech-three">${['AF-17','AF-24','AF-31'].map(f=>button('filter-'+f,`<span class="mech-filter"></span><strong>${f}</strong>`,'mech-part')).join('')}</div>`;
  if(s.step===1)return `<div class="mech-task-heading"><strong>Metered oil fill</strong><span>Target <b>${(spec.target/4).toFixed(2)} L</b></span></div><div class="mech-oil-gauge">${gauge(s.value,24)}<div class="mech-oil-tick" style="--target:${100*spec.target/24}%"><span>TARGET</span></div></div>${adjust((s.value/4).toFixed(2),'L','Check level')}`;
  return `<div class="mech-passed small"><span>✓</span><h3>Correct filter &amp; oil level</h3><p>Record final service inspection.</p>${button('verify','Complete inspection','mech-primary')}</div>`;
 }
 if(s.kind==='tyres'){
  const wheels=['Front left','Front right','Rear left','Rear right'];
  return `<div class="mech-task-heading"><strong>Tyre pressure monitor</strong><span>Target <b>${spec.target} PSI</b></span></div><div class="mech-tyres">${wheels.map((w,i)=>`<div class="mech-tyre ${s.step===i?'active':''} ${s.checked.includes(i)?'checked':''}"><span>${w}</span><strong>${s.checked.includes(i)?'✓':i===s.step?s.value:'—'}</strong></div>`).join('')}</div>${adjust(s.value,'PSI','Verify tyre')}`;
 }
 if(s.step===0)return `<div class="mech-task-heading"><strong>Continuity tester</strong><span>${s.checked.length}/3 circuits tested</span></div><div class="mech-circuits">${spec.circuits.map((c,i)=>`<div class="mech-circuit"><div><strong>${c}</strong><small>${s.checked.includes(i)?i===spec.fault?'OPEN · 0':'CONTINUITY · OK':'Not tested'}</small></div>${button('test-'+i,'Test','',s.checked.includes(i))}${button('circuit-'+i,'Fault','',s.checked.length<3)}</div>`).join('')}</div>`;
 if(s.step===1)return `<div class="mech-task-heading"><strong>Replacement fuse</strong><span>${spec.circuits[spec.fault]} <b>${spec.ratings[spec.fault]} A</b></span></div><div class="mech-three">${[10,15,20].map(a=>button('fuse-'+a,`<span class="mech-fuse fuse-${a}"></span><strong>${a} A</strong>`,'mech-part')).join('')}</div>`;
 return `<div class="mech-passed small"><span>✓</span><h3>Replacement fitted</h3><p>Run the final continuity check.</p>${button('verify','Test circuit','mech-primary')}</div>`;
}
function workshopFailure(e){
 const code=String(e?.code??'').split('/').pop(),reason=String(e?.message??'');
 if(e?.name==='QuotaExceededError'||code==='22'||/storage (?:is )?(?:full|blocked|unavailable)/i.test(reason))
  return 'Device storage full or blocked. Make space without clearing MMC data, then retry.';
 if(code==='resource-exhausted'||/quota exceeded|resource.exhausted/i.test(reason))
  return 'Server quota reached. Retry after the limit resets.';
 if(code==='unauthenticated'||code==='user-token-expired'||/account (?:changed|unavailable)|sign.in|session expired/i.test(reason))
  return 'Session changed. Sign in again with the same account.';
 if(code==='permission-denied'||/insufficient permissions|permission denied/i.test(reason))
  return 'Workshop access denied. Sign in again. If it persists, contact the game owner.';
 if(/minimum work|too early/i.test(reason))return 'The work timer is still running. Wait a moment and retry.';
 if(/cash limit/i.test(reason))return 'Cash limit reached. Make room in your balance before collecting.';
 if(/order (?:changed|already closed)|invalid work order/i.test(reason))
  return 'Work order changed. Reopen the workshop to check its status.';
 if(/unavailable|deadline-exceeded|network-request-failed/.test(code)||/connection|network|offline|timed out/i.test(reason))
  return 'Check your connection and retry.';
 return reason.slice(0,140)||'Workshop unavailable. Retry this order.';
}
function deviceStores(){
 const stores=[];
 for(const name of ['localStorage','sessionStorage'])try{stores.push(window[name]);}catch{}
 return stores;
}
export function mountMechanicWorkshop({root,account,uid,onBack,onProfile,storage,clock=()=>Date.now()}){
 const storeKey='mmc-mechanic-order:'+uid;
 // Recover pre-update session progress, and keep completed actions across
 // restarts. This is only a puzzle log. The account owns all cash and orders.
 const stores=storage?[storage]:deviceStores();
 let job=null,state=null,actions=[],busy=false,ready=false,visible=false,error='',confirmCancel=false,timer=null;
 let pending=false,local=false,claimPending=false,startAttempt=null,progressSaved=true;
 const body=root.querySelector('.mech-console'),message=root.querySelector('.mech-message'),back=root.querySelector('#mechanic-back');
 function setMessage(){
  const warning=state&&!progressSaved?'Progress is only in this window. Keep it open.':'';
  message.textContent=[error||state?.feedback||'',warning].filter(Boolean).join(' ');
  message.classList.toggle('error',!!error||!!warning);
 }
 function persist(){
  progressSaved=false;
  for(const s of stores)try{
   if(job?.status==='active')s.setItem(storeKey,JSON.stringify({id:job.id,kind:job.kind,actions,claimPending}));
   else s.removeItem(storeKey);
   progressSaved=true;
  }catch{}
 }
 function savedProgress(id){
  let found=null;
  for(const s of stores)try{
   const row=JSON.parse(s.getItem(storeKey)||'null');
   if(row?.id!==id||!Array.isArray(row.actions)||row.actions.length>300)continue;
   if(!found||row.actions.length>found.actions.length)found=row;
  }catch{}
  return found;
 }
 function receive(result,operation){
  const incoming=result?.job;
  if(!result||incoming===undefined||incoming!==null&&(!validJobId(incoming.id)||!Object.hasOwn(JOBS,incoming.kind)||
   !['active','paid','cancelled'].includes(incoming.status)||incoming.status==='active'&&!Number.isFinite(incoming.startedAt)))
   throw Error('Invalid work order');
  if(operation==='start'&&!incoming)throw Error('No work order received. Retry the same job.');
  if(operation==='claim'||operation==='cancel'){
   const expected=operation==='claim'?'paid':'cancelled';
   if(incoming?.id!==job.id||incoming.kind!==job.kind||incoming.status!==expected||
      !Number.isSafeInteger(result.profile?.cash)||result.profile.cash<0||
      (incoming.pay!=null&&incoming.pay!==JOBS[job.kind].pay))
    throw Error('Receipt missing. Retry this order.');
  }
  if(result.profile)onProfile(result.profile,result);
  const same=incoming&&job?.id===incoming.id;
  if(operation==='load'&&claimPending&&(!same||incoming.status==='cancelled'))
   error='Previous payment unconfirmed. Check your balance and order before starting another job.';
  const saved=incoming?.status==='active'?(same&&state?{actions,claimPending}:savedProgress(incoming.id)):null;
  job=incoming;actions=[];state=null;confirmCancel=false;startAttempt=null;claimPending=false;
  local=result.local===true;pending=result.pending===true;
  if(job?.status==='active'){
   actions=saved?.actions??[];
   state=replayJob(job.id,job.kind,actions);
   claimPending=state.done&&saved?.claimPending===true;
   if(claimPending)error='Payment unconfirmed. Retry this work order.';
  }
  persist();
 }
 function updateClock(){
  if(!visible||!state?.done||job?.status!=='active')return;
  const ms=Math.max(0,MIN_JOB_MS-(clock()-job.startedAt));
  const claim=root.querySelector('[data-mech-action="claim"]'),wait=root.querySelector('.mech-clock');
  if(claim)claim.disabled=busy||ms>0;
  if(wait){
   wait.textContent=busy?'Saving payment…':ms>0?'Finalising work order · '+Math.ceil(ms/1000)+'s':claimPending?'Payment unconfirmed':'Ready to collect';
   if(claim&&!claim.disabled&&document.activeElement===wait)claim.focus({preventScroll:true});
  }
 }
 function render(focus=false){
  const oldAction=document.activeElement?.dataset.mechAction;
  root.dataset.working=String(!!state);root.setAttribute('aria-busy',String(busy));
  back.disabled=busy;
  const status=pending?'Sync pending':local?'On device':'';
  if(!ready){
   body.innerHTML=`<div class="mech-intro"><h2>Workshop dispatch</h2><p>${busy?'Checking your work order…':'Your order could not be loaded.'}</p>${button('reload','Retry connection','mech-primary',busy)}</div>`;
  }else if(!state){
   const paid=job?.status==='paid';
   const receipt=paid?`<div class="mech-receipt" role="status"><span>${pending?'Paid on device · Sync pending':local?'Paid on device':'Last job paid'}</span><strong>+${currency(JOBS[job.kind].pay)}</strong></div>`:'';
   const title=!paid&&status?'Available work · '+status:'Available work';
   body.innerHTML=`<div class="mech-intro"><h2>${title}</h2><p>Pick a customer job. Get paid when it passes inspection.</p></div>${receipt}<div class="mech-jobs">${Object.entries(JOBS).map(([kind,j])=>button('start-'+kind,`${icon(kind)}<span class="mech-job-copy"><strong>${j.name}</strong><small>${j.bay} · ${j.duration}</small></span><b>${currency(j.pay)}</b>`,'mech-job',busy)).join('')}</div><p class="mech-footer-note">No entry fee · Repeatable work · No racing required</p>`;
  }else{
   const j=JOBS[state.kind],[steps,total]=requiredSteps(state);
   const label=local?'Device order':'Active work order';
   const footer=confirmCancel?`<span>Abandon this job? No payment.</span>${button('cancel-confirm','Abandon','mech-danger',busy)}${button('cancel-no','Keep working','',busy)}`:
    state.done?`<span class="mech-clock" role="status" tabindex="-1"></span>${button('claim',(claimPending?'Retry payment ':'Collect ')+currency(j.pay),'mech-primary',true)}`:
    `${button('cancel','Abandon job','mech-secondary',busy)}<span>Progress ${steps}/${total}</span>`;
   body.innerHTML=`<div class="mech-work-heading"><div><small>${j.bay} · ${label}${pending?' · Sync pending':''}</small><h2>${j.name}</h2></div><strong>${currency(j.pay)}</strong></div><p class="mech-description">${j.description}</p><div class="mech-progress" aria-label="Job progress"><i style="width:${100*steps/total}%"></i></div><div class="mech-task">${task(state)}</div><div class="mech-work-footer">${footer}</div>`;
   if(busy)body.querySelectorAll('button').forEach(b=>b.disabled=true);
  }
  setMessage();updateClock();
  if(focus&&!root.querySelector('[data-searching]')){
   const target=(confirmCancel&&body.querySelector('[data-mech-action="cancel-no"]'))||
    [...body.querySelectorAll('button')].find(b=>!b.disabled&&b.dataset.mechAction===oldAction)||
    body.querySelector('.mech-bolt.next')||body.querySelector('button:not([disabled])')||body.querySelector('.mech-clock')||back;
   target.focus({preventScroll:true});
  }
 }
 async function run(operation,action){
  if(busy)return;
  busy=true;error='';render();
  try{receive(await action(),operation);ready=true;}
  catch(e){error=(operation==='claim'?'Payment unconfirmed. ':'')+workshopFailure(e);}
  finally{busy=false;if(visible)render(true);}
 }
 function open(){
  if(busy)return;
  visible=true;ready=false;root.hidden=false;clearInterval(timer);timer=setInterval(updateClock,200);
  void run('load',()=>account.loadMechanic());
 }
 function close(){if(busy)return false;visible=false;root.hidden=true;clearInterval(timer);timer=null;return true;}
 root.addEventListener('click',event=>{
  const b=event.target.closest('[data-mech-action]');if(!b||b.disabled||busy||!visible)return;
  const a=b.dataset.mechAction;
  if(a==='reload'){void run('load',()=>account.loadMechanic());return;}
  if(!ready)return;
  if(a.startsWith('start-')&&!state){
   const kind=a.slice(6);if(!Object.hasOwn(JOBS,kind))return;
   if(startAttempt?.kind!==kind)startAttempt={kind,id:globalThis.crypto.randomUUID().replace(/-/g,'')};
   void run('start',()=>account.startMechanic(startAttempt.id,kind));return;
  }
  if(!state)return;
  if(a==='cancel'){confirmCancel=true;render(true);return;}
  if(a==='cancel-no'){confirmCancel=false;render(true);return;}
  if(a==='cancel-confirm'&&confirmCancel){void run('cancel',()=>account.finishMechanic(job.id,false));return;}
  if(a==='claim'&&state.done&&clock()-job.startedAt>=MIN_JOB_MS){
   claimPending=true;persist();
   void run('claim',()=>account.finishMechanic(job.id,true,[...actions]));return;
  }
  if(state.done||actions.length>=300)return;
  const next=performJobAction(state,a);if(next===state)return;
  if(actions.length>=299){error='Too many adjustments. Abandon the job and start a new one.';render();return;}
  state=next;actions.push(a);persist();error='';render(true);
 });
 // The shared input layer routes Escape, controller B and the red bars here.
 back.addEventListener('click',()=>{
  if(busy||!visible)return;
  if(confirmCancel){confirmCancel=false;render(true);return;}
  onBack();
 });
 function synced(){
  if(!pending||busy)return;
  pending=false;
  if(!state)local=false;
  if(visible&&!state)render();
 }
 return {open,close,synced,isBusy:()=>busy};
}
