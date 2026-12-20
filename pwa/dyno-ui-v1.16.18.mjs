import {timingRange} from '../graphics-overhaul/physics/ignition-range-v1.16.7.mjs';
import {stockOpening} from '../graphics-overhaul/physics/secondaries-v1.16.6.mjs';
import {wheelHP,peak} from '../graphics-overhaul/physics/dyno-v1.16.18.mjs';
import {MOTORS} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.3.mjs';
import {task} from './field-tasks-v1.16.11.mjs';
import {instrument,wireTask} from './instruments-v1.16.6.mjs';
import {DYNO_FEE} from './dyno-store-v1.16.18.mjs';

// Saved samples store combined driven-hub torque and both speeds. Express
// the same delivered power at engine RPM for a comparable torque curve.
// The measured speed ratio includes converter slip and all fitted gearing.
export const wheelTorqueNm=({nm,hub,rpm})=>nm*hub/rpm;

const hpInk='#b82f1e',tqInk='#075a9b';
const fixed=n=>n.toFixed(1);
const nice=n=>{
 const scale=10**Math.floor(Math.log10(n));
 return [1,1.2,1.4,1.6,1.8,2,2.5,3,3.5,4,4.5,5,6,7,8,9,10].find(k=>k*scale>=n)*scale;
};
const stamp=value=>{
 const date=value?.toDate?.()??value;
 return date instanceof Date?date.toLocaleString('en-AU',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
};
function svg(parent,type,attrs,label){
 const el=document.createElementNS('http://www.w3.org/2000/svg',type);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 if(label!==undefined)el.textContent=label;
 parent.append(el);return el;
}
function drawChart(chart,readout,points,torque,unit,animate){
 chart.replaceChildren();
 const w=chart.clientWidth,h=chart.clientHeight;
 if(!w||!h)return;
 const font=w<470?11:w<800?12:14;
 const l=font*2.4,r=w-font*3.2,t=font,b=h-font*2;
 const root=svg(chart,'svg',{width:'100%',height:'100%',viewBox:'0 0 '+w+' '+h,'font-size':font});
 const min=Math.floor(points[0].rpm/500)*500,max=Math.ceil(points.at(-1).rpm/500)*500;
 const hpMax=nice(wheelHP(peak(points,wheelHP))*1.04),tqMax=nice(torque(peak(points,torque))*1.04);
 const x=p=>l+(r-l)*(p-min)/(max-min),y=v=>b-(b-t)*v;
 const line=(x1,y1,x2,y2,stroke)=>svg(root,'line',{x1,y1,x2,y2,stroke});
 const label=(x,y,value,fill,anchor)=>svg(root,'text',{x,y,fill,'text-anchor':anchor},value);
 const steps=h<200?4:5;
 for(let i=0;i<=steps;i++){
  const yy=y(i/steps);
  line(l,yy,r,yy,'#b7c4ca');
  if(i)line(l,y((i-.5)/steps),r,y((i-.5)/steps),'#dfe5e6');
  label(l-5,yy+4,Math.round(hpMax*i/steps),hpInk,'end');
  label(r+5,yy+4,Math.round(tqMax*i/steps),tqInk,'start');
 }
 const stride=Math.ceil((max-min)*font*4/((r-l)*500))*500;
 for(let i=min;i<=max;i+=250){
  line(x(i),t,x(i),b,i%1000?'#dae0e3':'#b7c4ca');
  if(i%stride===0)label(x(i),b+font+4,i,'#394e58','middle');
 }
 for(const [value,limit,ink] of [[wheelHP,hpMax,hpInk],[torque,tqMax,tqInk]]){
  const curve=svg(root,'path',{d:points.map((p,i)=>(i?'L':'M')+x(p.rpm)+','+y(value(p)/limit)).join(' '),
   fill:'none',stroke:ink,'stroke-width':w>600?3:2.5,'stroke-linejoin':'round'});
  const at=peak(points,value);
  svg(root,'circle',{cx:x(at.rpm),cy:y(value(at)/limit),r:4.5,fill:ink,stroke:'white','stroke-width':1.6});
  if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const len=curve.getTotalLength();
   curve.animate([{strokeDasharray:String(len),strokeDashoffset:String(len)},{strokeDasharray:String(len),strokeDashoffset:'0'}],{duration:950,easing:'ease-out'});
  }
 }
 const pointer=line(0,t,0,b,'#53626b');pointer.setAttribute('stroke-dasharray','4 3');
 let index=points.indexOf(peak(points,wheelHP));
 function inspect(i){
  index=Math.min(points.length-1,Math.max(0,i));
  const p=points[index];
  pointer.setAttribute('x1',x(p.rpm));pointer.setAttribute('x2',x(p.rpm));
  readout.textContent=p.rpm+' rpm · '+fixed(wheelHP(p))+' WHP · '+fixed(torque(p))+' '+unit+' · '+Math.round(p.hub)+' hub rpm';
 }
 chart.onpointerdown=chart.onpointermove=e=>{
  const rpm=min+(e.clientX-chart.getBoundingClientRect().left-l)/(r-l)*(max-min);
  inspect(points.indexOf(peak(points,p=>-Math.abs(p.rpm-rpm))));
 };
 chart.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();inspect(index+(e.key==='ArrowRight'?1:-1));
 };
 inspect(index);
}

// Re-use the live work orders so having a dyno session never grants a
// missing part, changes the gear count or bypasses the quoted price.
export function tuneOrders(items){
 const fixed=items.some(i=>i.preset&&i.installed);
 return items.filter(i=>{
  if(i.toggle)return i.prior!=null;
  if(i.editor==='delay')return true;
  if(!i.editor||!Array.isArray(i.prior))return false;
  if(i.slot==='autoRatios'&&fixed)return false;
  return ['stall','diff'].includes(i.editor)||i.prior.length===i.editor;
 });
}
async function tuneCar(account,plate,status,updating,restored=null,equipment,initialTab="ignition"){
 const controls=document.getElementById('dyno-controls'),get=k=>controls.querySelector('#dyno-'+k);
 const sliders=get('sliders'),save=get('save'),cancel=get('cancel'),reset=get('reset'),note=get('tune-note');
 const token=Symbol();controls.session=token;
 controls.draft=restored;
 const {ecu,engineId,modelId,fuel,plugs,byEngine}=equipment,limit=timingRange(ecu);
 const signed=n=>(n>0?'+':'')+n+'%';
 const fields=[['timing','Ignition timing',-limit,limit,1,0,v=>(v>0?'+':'')+v+'°']];
 if(plugs)fields.push(['gap','Spark plug gap',40,150,5,100,v=>(v/100).toFixed(2)+' mm'],
  ['heatRange','Plug heat range',1,9,1,5,v=>v+' / 9']);
 if(fuel==='Carby')fields.push(['mixture','Low-speed mixture',-10,10,1,0,signed],['mainJet','Main jet',-10,10,1,0,signed],
  ['secondaryJet','Secondary jets',-10,10,1,0,signed],['secondaryOpen','Opening point',30,90,5,stockOpening,v=>v+'%']);
 const group=get('equipment'),tabs=get('categories'),hardware=get('hardware'),empty=get('empty');
 const buttons=[...tabs.children],chosen=new Map();
 const fieldGroup=key=>['mixture','mainJet','secondaryJet','secondaryOpen'].includes(key)?'fuel':'ignition';
 const orderGroup=item=>item.toggle||item.editor==='delay'?'extras':'body';
 const title={body:'Driveline',extras:equipment.button?.limit?'Race button & nitrous':'Nitrous',fuel:'Electronic fuel injection'};
 const hint={
  ignition:'Timing ±'+limit+'° · '+(plugs?'Plug heat 1 cold – 9 hot':'Fit spark plugs for plug adjustments.'),
  fuel:fuel==='Carby'?'Opening point sets when the secondaries start to open (% throttle).':'',
  body:'Confirm each driveline change separately.',
  extras:'All connected triggers must be active for nitrous to fire.'
 };
 const unavailable={
  fuel:'This engine uses EFI. Mixture and main jet adjustments require a carby.',
  body:'Fit a custom gearbox, adjustable converter or adjustable diff to tune the driveline.',
  extras:'Fit nitrous wiring to set the triggers or launch delay.'
 };
 let active='ignition',saving=false;
 controls.dataset.tuneTab='ignition';
 tabs.inert=true;hardware.hidden=true;
 for(const b of buttons){
  b.setAttribute('aria-selected',String(b.dataset.category===active));
  b.tabIndex=b.dataset.category===active?0:-1;
  b.onclick=null;
 }
 get('category').setAttribute('aria-labelledby',buttons[0].id);
 group.replaceChildren();sliders.replaceChildren();
 save.hidden=reset.hidden=sliders.hidden=false;
 get('controls-title').textContent=(MOTORS[engineId]?.name??STARTER_SPECS[modelId].engine.code)+' · '+fuel+' / '+plate;
 function renderOrders(){
  group.replaceChildren();
  const cfg=controls.draft?.raceButton;
  if(active==='extras'&&cfg){
   const add=(slot,label,fn,disabled=false)=>{
    const b=document.createElement('button');b.type='button';b.dataset.slot=slot;
    b.textContent=label;b.disabled=disabled;
    b.onclick=()=>{if(!saving){fn();renderOrders();group.querySelector('[data-slot="'+slot+'"]')?.focus()}};
    group.append(b);
   };
   add('race-button',cfg.mode==='boost'?'Button · Scramble':'Button · Nitrous',()=>{
    cfg.mode=cfg.mode==='boost'?'nitrous':'boost';
   },!equipment.button.both);
   if(cfg.mode==='boost'){
    add('psi-down','− 1 psi',()=>cfg.psi--,cfg.psi<=1);
    add('psi-up','+ 1 psi',()=>cfg.psi++,cfg.psi>=equipment.button.limit);
   }
   hint.extras=cfg.mode==='boost'?'Scramble +'+cfg.psi+' psi · Max +'+equipment.button.limit+' psi · Hold Shift / RB':'Nitrous · Hold Shift / RB with all selected triggers.';
   note.textContent=hint.extras;
  }
  for(const item of equipment.orders.filter(item=>orderGroup(item)===active)){
   const b=document.createElement('button');
   b.type='button';b.dataset.slot=item.slot;
   b.textContent=item.toggle?item.name:item.editor==='stall'?'Stall · '+item.prior[0]+' rpm':
    item.editor==='delay'?item.name:item.editor==='diff'?'Diff · '+(item.prior[0]/100).toFixed(2):item.editor+'-speed ratios';
   b.onclick=async()=>{
    if(saving||updating())return;
    controls.dataset.pending='true';saving=true;group.inert=true;cancel.disabled=save.disabled=reset.disabled=true;
    try{
     let ratios;
     if(item.toggle&&!await wireTask(item))return;
     if(item.editor){
      const {editRatios}=await import('./ratio-editor-v1.16.7.mjs');
      ratios=await editRatios(item,plate,equipment.cash);
      if(!ratios||!controls.open||controls.session!==token)return;
     }
     const result=await account.raceworks({...item,plate,ratios});
     if(result.plate!==plate)throw Error('Selected car changed.');
     equipment.apply(result);
     renderOrders();note.textContent=item.toggle?'Wiring saved.':'Setting saved.';
    }catch(e){note.textContent=e.message}
    finally{
     controls.dataset.pending='false';saving=false;group.inert=false;
     cancel.disabled=false;save.disabled=reset.disabled=false;
     group.querySelector('[data-slot="'+item.slot+'"]')?.focus({preventScroll:true});
    }
   };
   group.append(b);
  }
 }

 controls.oncancel=e=>{if(saving)e.preventDefault()};
 cancel.disabled=false;save.disabled=reset.disabled=true;
 cancel.onclick=()=>{if(!saving)controls.close()};
 note.textContent='Loading tune…';controls.showModal();

 try{
  const [timing,settings]=await Promise.all([account.loadTiming(),plugs?account.loadPlugSettings():{}]);
  if(!controls.open||controls.session!==token)return;
  const draft={...settings,timing,engineId,modelId,fuel,plugs},updates=[];
  const bench=document.createElement('section'),tasks=document.createElement('nav');
  sliders.append(tasks,bench);
  const resume=restored?.engineId===engineId&&restored?.fuel===fuel?restored:null;
  if(equipment.button?.limit){
   const {mode,psi}=resume?.raceButton??equipment.button;
   draft.raceButton={mode,psi};
  }
  for(const [key,title,min,max,step,stock,format] of fields){
   const initial=resume?.[key]??draft[key]??byEngine[engineId]?.[key]??stock;
   draft[key]=Number.isInteger(initial)&&(initial-min)%step===0?Math.max(min,Math.min(max,initial)):stock;
   const row=document.createElement('div'),pick=document.createElement('button');
   const minus=document.createElement('button'),plus=document.createElement('button'),val=document.createElement('output');
   row.dataset.category=fieldGroup(key);
   pick.id='dyno-'+key;pick.textContent=title;pick.append(val);
   const choose=()=>{
    chosen.set(fieldGroup(key),pick);
    bench.replaceChildren(tool);
    for(const other of tasks.children)other.classList.toggle('chosen',other===row);
   };
   pick.onclick=choose;
   for(const [b,direction] of [[minus,-1],[plus,1]]){
    b.type='button';b.textContent=direction===1?'+':'−';
    b.setAttribute('aria-label',(direction===1?'Increase ':'Decrease ')+title);
    b.onclick=()=>{choose();draft[key]+=direction*step;update()};
   }
   const tool=instrument(key,title,{min,max,step,format,read:()=>draft[key],write:n=>{draft[key]=n;update()}});
   function update(){
    pick.value=draft[key];val.textContent=format(draft[key]);tool.sync();
    minus.disabled=draft[key]<=min;plus.disabled=draft[key]>=max;
   }
   updates.push(()=>{if(fieldGroup(key)===active){draft[key]=stock;update()}});
   update();row.append(pick,minus,plus);tasks.append(row);
   if(!chosen.has(fieldGroup(key)))chosen.set(fieldGroup(key),pick);
  }
  controls.draft=draft;
  function selectTab(tab){
   if(saving)return;
   active=controls.dataset.tuneTab=tab.dataset.category;
   for(const b of buttons){
    b.setAttribute('aria-selected',String(b===tab));b.tabIndex=b===tab?0:-1;
   }
   get('category').setAttribute('aria-labelledby',tab.id);
   const pick=chosen.get(active);
   sliders.hidden=!pick;hardware.hidden=!!pick;
   reset.hidden=!pick;
   reset.textContent=active==='fuel'?'Stock fuel':'Stock ignition';
   for(const row of tasks.children)row.hidden=row.dataset.category!==active;
   if(pick){
    group.replaceChildren();pick.click();
   }else{
    get('group-title').textContent=title[active];
    renderOrders();
    empty.hidden=!!group.childElementCount;
    empty.textContent=empty.hidden?'':unavailable[active];
   }
   note.textContent=pick||group.childElementCount?hint[active]:'';
   get('category').scrollTop=0;
  }
  for(const tab of buttons)tab.onclick=()=>selectTab(tab);
  tabs.onkeydown=e=>{
   const i=buttons.indexOf(e.target),n=buttons.length;
   if(i<0||saving)return;
   const target={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
   if(!Number.isInteger(target))return;
   e.preventDefault();buttons[target].focus();selectTab(buttons[target]);
  };
  tabs.inert=false;save.disabled=reset.disabled=false;
  const start=buttons.find(b=>b.dataset.category===initialTab)??buttons[0];
  selectTab(start);start.focus({preventScroll:true});
  reset.onclick=()=>{if(!saving)updates.forEach(fn=>fn())};
  save.onclick=async()=>{
   if(saving||updating())return;
   controls.dataset.pending='true';
   saving=true;save.disabled=reset.disabled=cancel.disabled=true;sliders.inert=true;
   group.inert=true;note.textContent='Saving tune…';
   try{
    await account.saveDynoTune(plate,draft);
    if(draft.raceButton)Object.assign(equipment.button,draft.raceButton);
    if(fuel==='Carby')byEngine[engineId]={mixture:draft.mixture,mainJet:draft.mainJet,secondaryJet:draft.secondaryJet,secondaryOpen:draft.secondaryOpen};
    status.textContent='Tune saved. Run the dyno to measure.';
    controls.close();
   }catch(error){note.textContent=error.message||'Tune not confirmed. Reopen tuning.'}
   finally{group.inert=false;controls.dataset.pending='false';saving=false;save.disabled=reset.disabled=cancel.disabled=false;sliders.inert=false}
  };
 }catch{if(controls.session===token)note.textContent='Couldn’t read settings. Close and retry.'}
}

export async function mountDyno({dialog,plate,history,cash,account,onProfile,resume=null,updating=()=>false}){
 const get=name=>dialog.querySelector('#dyno-'+name);
 const session=dialog.session,current=()=>dialog.open&&dialog.session===session;
 const status=get('status'),leave=get('leave'),run=get('run'),tune=get('tune'),intro=get('intro'),paper=get('paper'),tabs=get('tabs'),chart=get('chart'),unitButton=get('unit');
 const controls=document.getElementById('dyno-controls');
 let sheet=null,imperial=resume?.imperial===true,pending=false,id=resume?.retry??null;
 dialog.updateSnapshot=()=>({plate,history,imperial,run:sheet?.id,retry:id,
  tuning:controls.open,tuneTab:controls.open?controls.dataset.tuneTab:null,draft:controls.open?controls.draft:null});
 const paint=(animate=false)=>{
  if(!sheet||!current())return;
  const {points,number,modelId,engine,axle,gear,ratio,finalDrive,at,timing,slip}=sheet;
  const torque=p=>wheelTorqueNm(p)*(imperial?.737562149277:1),unit=imperial?'lb-ft':'Nm';
  const hp=peak(points,wheelHP),tq=peak(points,torque);
  intro.hidden=true;paper.hidden=false;
  get('meta').textContent=['#'+String(number).padStart(3,'0'),stamp(at),sheet.crankHp?fixed(sheet.crankHp)+' crank HP':'',MOTORS[engine]?.name??STARTER_SPECS[modelId].engine.code,
   axle==='front'?'FWD':'RWD',sheet.transmission==='automatic'?'Auto':'Manual','Gear '+gear+' × '+ratio.toFixed(2),'Diff '+finalDrive.toFixed(2),
   'Timing '+(timing>0?'+':'')+timing+'°','Gap '+(sheet.gap/100).toFixed(2)+' mm','Heat '+sheet.heatRange,sheet.fuel==='Carby'?'Carby · Low '+sheet.mixture+'% · Main '+sheet.mainJet+'% · Secondary '+(sheet.secondaryJet??0)+'% @ '+(sheet.secondaryOpen??stockOpening)+'% throttle':sheet.fuel,slip?'Clutch slip · partial run':''].filter(Boolean).join('   ·   ');
  get('hp').textContent=fixed(wheelHP(hp))+' WHP';
  get('tq').textContent=fixed(torque(tq))+' '+unit;
  get('tq').title='Wheel torque calculated from wheel power at engine rpm. Includes drivetrain losses.';
  for(const [name,p] of [['hp',hp],['tq',tq]]){
   const text=document.createElement('small');text.textContent=' @ '+p.rpm+' rpm';get(name).append(text);
  }
  unitButton.textContent=imperial?'Nm':'lb-ft';unitButton.setAttribute('aria-label','Switch torque to '+unitButton.textContent);
  chart.setAttribute('aria-label','Wheel horsepower and gear-corrected wheel torque at engine RPM. '+get('hp').textContent+', '+get('tq').textContent);
  drawChart(chart,get('readout'),points,torque,unit,animate);
 };
 const observer=new ResizeObserver(()=>paint());
 dialog.addEventListener('close',()=>{observer.disconnect();chart.replaceChildren();chart.onpointerdown=chart.onpointermove=chart.onkeydown=null;},{once:true});
 dialog.oncancel=e=>{if(pending)e.preventDefault()};
 unitButton.onclick=()=>{imperial=!imperial;paint()};
 leave.textContent=history?'Back to parts':'Leave';
 if(history){
  const runs=await account.dyno(plate);
  if(!current())return;
  if(!runs.length){intro.textContent='No sheets yet. Run this car on the dyno at Cut & Shut Raceworks.';return;}
  tabs.replaceChildren();tabs.hidden=false;
  let requested;
  for(const row of runs){
   const b=document.createElement('button');b.type='button';b.textContent='Run '+row.number;
   b.onclick=()=>{
    sheet=row;for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab===b));
    paint();
   };
   tabs.append(b);if(row.id===resume?.run)requested=b;
  }
  (requested??tabs.firstChild).click();observer.observe(chart);
  status.textContent='Last three runs · '+plate;
  return;
 }
 // Read the current car's work order on every visit, including restored sessions.
 // An unavailable ECU record must not prevent a measurement or a history read.
 const equipment={orders:[],ecu:false,cash,apply(result){
  cash=equipment.cash=result.profile.cash;equipment.orders=tuneOrders(result.items);
  onProfile(result.profile,result.items);lock(false);
  status.textContent='Cash $'+cash.toLocaleString('en-AU');
 }};
 let lockReason='';
 try{
  Object.assign(equipment,await account.dynoOptions(plate));
  const {work}=equipment;
  if(['autoRatios','manualRatios','stallRpm','diffRatio','timer','wot','button'].some(k=>work[k]!=null)){
   const result=await account.raceworks();
   if(result.plate!==plate)throw Error('Car changed');
   equipment.orders=tuneOrders(result.items);
  }

 }catch{lockReason='Setup check failed. Reopen the dyno to tune.'}
 if(!current())return;
 intro.textContent='Measure wheel horsepower and torque at engine RPM. Each run saves a sheet to the garage clipboard. '+(lockReason||'Tune ignition, plugs and fitted equipment without a run. Gear and diff changes show prices before confirmation.');
 tune.hidden=false;tune.title=lockReason;
 tune.textContent=lockReason?'Tune locked':'Tune';
 run.hidden=false;run.textContent='Run dyno · $'+DYNO_FEE;
 const lock=value=>{
  pending=value;dialog.dataset.pending=String(value);
  leave.disabled=value;tune.disabled=value||!!lockReason;
  run.disabled=value||cash<DYNO_FEE;
 };
 lock(false);
 status.textContent=cash<DYNO_FEE?'You need $'+DYNO_FEE+' for a run.':'Cash $'+cash.toLocaleString('en-AU');
 tune.onclick=()=>{if(!lockReason&&!pending&&!updating())void tuneCar(account,plate,status,updating,null,equipment)};
 // Only fetch an existing receipt on reload. Never initiate a paid run.
 if(resume?.run||id){
  run.disabled=true;
  try{
   const runs=await account.dyno(plate);
   if(!current())return;
   const committed=id&&runs.find(row=>row.id===id);
   sheet=committed||runs.find(row=>row.id===resume.run);
   if(committed)id=null;
   if(sheet){
    paint();observer.observe(chart);tune.hidden=false;
    run.textContent='Run again · $'+DYNO_FEE;
    if(lockReason)status.textContent=lockReason;

   }
   if(id)run.textContent=(id?'Retry':'Run dyno')+' · $'+DYNO_FEE;
  }catch{if(current())status.textContent='Previous sheet unavailable. Check your clipboard.'}
  if(!current())return;
  lock(false);
 }
 if(resume?.tuning&&!lockReason)void tuneCar(account,plate,status,updating,resume.draft,equipment,resume.tuneTab);
 run.onclick=async()=>{
  if(!current()||pending||updating()||cash<DYNO_FEE)return;
  lock(true);status.textContent='Measuring wheel power…';
  try{
   const runId=id??crypto.randomUUID();
   const result=await account.dyno(plate,runId,async pull=>{
    if(!current())return false;
    if(!id&&!await task('dyno',{sheet:pull}))return false;
    if(!current())return false;
    id=runId;return true;
   });
   if(!result){status.textContent='Pull cancelled · No charge';return}
   if(!current())return;
   sheet=result.sheet;cash=result.profile.cash;equipment.cash=cash;id=null;
   onProfile(result.profile);paint(true);
   observer.observe(chart);
   status.textContent=lockReason||'Saved to clipboard · Cash $'+cash.toLocaleString('en-AU');
   run.textContent='Run again · $'+DYNO_FEE;tune.hidden=false;
  }catch(error){
   const msg=error?.message??'';
   status.textContent=/^(Not enough cash|Clutch slipped|Missing |Replace failed|Fit spark plugs|No usable wheel power)/.test(msg)?msg:'Run unconfirmed. Retry or check your clipboard.';
   run.textContent=(id?'Retry':'Run dyno')+' · $'+DYNO_FEE;
  }finally{if(current()){lock(false);if(sheet)(lockReason?leave:tune).focus({preventScroll:true})}}
 };
}
