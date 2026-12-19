import {JOBS,MIN_JOB_MS,replayJob,performJobAction,requiredSteps} from './mechanic-jobs-v1.10.0.mjs';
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
export function mountMechanicWorkshop({root,account,uid,onBack,onProfile,storage=window.sessionStorage,clock=()=>Date.now()}){
 const storeKey='mmc-mechanic-order:'+uid;
 let job=null,state=null,actions=[],busy=false,ready=false,visible=false,error='',confirmCancel=false,timer=null;
 const body=root.querySelector('.mech-console'),message=root.querySelector('.mech-message'),back=root.querySelector('#mechanic-back');
 const setMessage=()=>{message.textContent=error||state?.feedback||'';message.classList.toggle('error',!!error);};
 function persist(){try{if(job?.status==='active')storage.setItem(storeKey,JSON.stringify({id:job.id,actions}));else storage.removeItem(storeKey);}catch{}}
 function receive(result){
  if(result.profile)onProfile(result.profile);
  job=result.job;actions=[];state=null;confirmCancel=false;
  if(job?.status==='active'){
   try{const saved=JSON.parse(storage.getItem(storeKey)||'null');if(saved?.id===job.id&&Array.isArray(saved.actions)&&saved.actions.length<=300)actions=saved.actions;}catch{}
   try{state=replayJob(job.id,job.kind,actions);}catch{actions=[];state=replayJob(job.id,job.kind);}
  }
  persist();
 }
 function updateClock(){
  if(!visible||!state?.done||job?.status!=='active')return;
  const ms=Math.max(0,MIN_JOB_MS-(clock()-job.startedAt));
  const claim=root.querySelector('[data-mech-action="claim"]'),wait=root.querySelector('.mech-clock');
  if(claim)claim.disabled=busy||ms>0;
  if(wait)wait.textContent=ms>0?'Finalising work order · '+Math.ceil(ms/1000)+'s':'Ready to collect';
 }
 function render(focus=false){
  const oldAction=document.activeElement?.dataset.mechAction;
  root.dataset.working=String(!!state);root.setAttribute('aria-busy',String(busy));
  back.disabled=busy;
  if(!ready){body.innerHTML=`<div class="mech-intro"><h2>Workshop dispatch</h2><p>${busy?'Checking your work order…':'Could not reach the workshop. Check your connection and try again.'}</p>${button('reload','Retry connection','mech-primary',busy)}</div>`;}
  else if(!state){
   const paid=job?.status==='paid'? `<div class="mech-receipt"><span>Last job paid</span><strong>+${currency(JOBS[job.kind].pay)}</strong></div>`:'';
   body.innerHTML=`<div class="mech-intro"><h2>Available work</h2><p>Pick a customer job. Get paid when it passes inspection.</p></div>${paid}<div class="mech-jobs">${Object.entries(JOBS).map(([kind,j])=>button('start-'+kind,`${icon(kind)}<span class="mech-job-copy"><strong>${j.name}</strong><small>${j.bay} · ${j.duration}</small></span><b>${currency(j.pay)}</b>`,'mech-job',busy)).join('')}</div><p class="mech-footer-note">No entry fee · Repeatable work · No racing required</p>`;
  }else{
   const j=JOBS[state.kind],[steps,total]=requiredSteps(state);
   body.innerHTML=`<div class="mech-work-heading"><div><small>${j.bay} · Active work order</small><h2>${j.name}</h2></div><strong>${currency(j.pay)}</strong></div><p class="mech-description">${j.description}</p><div class="mech-progress" aria-label="Job progress"><i style="width:${100*steps/total}%"></i></div><div class="mech-task">${task(state)}</div><div class="mech-work-footer">${confirmCancel?`<span>Abandon this job? No payment.</span>${button('cancel-confirm','Abandon','mech-danger',busy)}${button('cancel-no','Keep working','',busy)}`:state.done?`<span class="mech-clock" role="status"></span>${button('claim','Collect '+currency(j.pay),'mech-primary',true)}`:`${button('cancel','Abandon job','mech-secondary',busy)}<span>Progress ${steps}/${total}</span>`}</div>`;
   if(busy)body.querySelectorAll('button').forEach(b=>b.disabled=true);
  }
  setMessage();updateClock();
  // A slow work-order read may finish in the middle of a search.
  // Leave focus on the held control until the player lets go.
  if(focus&&!root.querySelector('#scrap-pile[data-searching]')){
   const target=[...body.querySelectorAll('button')].find(b=>!b.disabled&&b.dataset.mechAction===oldAction)||body.querySelector('button:not([disabled])')||back;
   target.focus({preventScroll:true});
  }
 }
 async function run(action){
  if(busy)return;busy=true;error='';render();
  try{receive(await action());ready=true;}
  catch(e){error=String(e?.message||'Workshop connection failed. Try again.').slice(0,180);}
  finally{busy=false;if(visible)render(true);}
 }
 function open(){visible=true;ready=false;root.hidden=false;render();clearInterval(timer);timer=setInterval(updateClock,200);void run(()=>account.loadMechanic());}
 function close(){if(busy)return false;visible=false;root.hidden=true;clearInterval(timer);timer=null;return true;}
 root.addEventListener('click',event=>{
  const b=event.target.closest('[data-mech-action]');if(!b||b.disabled||busy||!visible)return;
  const a=b.dataset.mechAction;
  if(a==='reload'){void run(()=>account.loadMechanic());return;}
  if(a.startsWith('start-')&&!state){const kind=a.slice(6);if(!Object.hasOwn(JOBS,kind))return;const id=globalThis.crypto.randomUUID().replace(/-/g,'');void run(()=>account.startMechanic(id,kind));return;}
  if(!state)return;
  if(a==='cancel'){confirmCancel=true;render(true);return;}
  if(a==='cancel-no'){confirmCancel=false;render(true);return;}
  if(a==='cancel-confirm'){void run(()=>account.finishMechanic(job.id,false));return;}
  if(a==='claim'&&state.done&&clock()-job.startedAt>=MIN_JOB_MS){void run(()=>account.finishMechanic(job.id,true));return;}
  if(state.done||actions.length>=300)return;
  const next=performJobAction(state,a);if(next===state)return;
  if(actions.length>=299){error='Too many adjustments. Abandon the job and start a new one.';render();return;}
  state=next;actions.push(a);persist();error='';render(true);
 });
 back.addEventListener('click',()=>{if(!busy)onBack();});
 return {open,close,isBusy:()=>busy};
}
