import {lesson} from './workshop-lessons-v1.16.15.mjs';
import {toteForComponent} from '../graphics-overhaul/physics/part-catalog.mjs';
import {drawing} from './part-art-v1.16.0.mjs';

// A job owns one modal and returns only a completion flag. Inventory and
// receipts remain exclusively in the garage, salvage and dyno stores.
const aliases={headGasket:'cylinder-head',filter:'air-filter',plug:'spark-plugs',coupler:'clutch',diff:'differential',
 induction:'turbo',nitrous:'nitrous-kit','front-brake':'front-brakes','rear-brake':'rear-brakes','brake-pads':'brake-assembly',
 'front-springs':'springs','rear-springs':'springs','front-shocks':'shocks','rear-shocks':'shocks',chute0:'parachutes',chute1:'parachutes',cam:'cams'};
export function repairGroups(rows){
 const groups=new Map();
 for(const row of rows){
  if(!row.item&&!row.garage)continue;
  const slot=row.slot??row.key.split('/').at(-1);
  const tote=toteForComponent(aliases[slot]??slot)??toteForComponent(row.item?.componentType??slot);
  if(!tote)throw Error('No repair category for '+row.name);
  if(!groups.has(tote.id))groups.set(tote.id,{...tote,parts:[]});
  groups.get(tote.id).parts.push(row);
 }
 return [...groups.values()];
}
function node(parent,tag,cls='',text=''){
 const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
}
function button(parent,label,fn,cls=''){
 const n=node(parent,'button',cls,label);n.type='button';n.onclick=fn;return n;
}
const mix=list=>{
 const a=[...list];
 for(let i=a.length-1;i>0;i--){const k=Math.floor(Math.random()*(i+1));[a[i],a[k]]=[a[k],a[i]]}
 return a;
};
const jobs={
 pile:['Sort the salvage','Find the three matching parts in the tray.'],
 hoist:['Level the lift','Line up both hoist arms with the gold stops.'],
 consumables:['Service tray','Pick the matching supplies in order.'],
 remove:['Remove engine','With the engine supported, undo the numbered mounts in order.'],
 install:['Secure the engine','Tighten the mounts in numbered order.'],
 engine:['Seat the head','Tighten the six bolts in numbered order.'],
 'induction-fuel-exhaust':['Connect the lines','Select a hose, then its matching port.'],
 transmission:['Check the gears','Shift through the marked positions in order.'],
 driveline:['Index the flange','Turn the coupling to line up the two marks.'],
 'suspension-steering':['Set the springs','Match both spring seats to the gold marks.'],
 'wheels-tyres':['Seat the wheel','Tighten the nuts in the numbered star pattern.'],
 brakes:['Bleed the brakes','Pump into the gold band, then open the bleed valve.'],
 'body-safety':['Secure the harness','Clip each numbered strap into its matching buckle.'],
 dyno:['Drive the dyno','']
};
export async function garageTasks(rows){
 const groups=repairGroups(rows);
 if(!groups.length)return false;
 for(const [i,g] of groups.entries()){
  if(!await task(g.id,{caption:(i+1)+' / '+groups.length+'   ·   '+g.name,parts:g.parts}))return false;
 }
 return true;
}
export function task(kind,{caption,parts=[],sheet,repair}={}){
 const [title,hint]=repair?[parts[0].name,'']:jobs[kind];
 const d=node(document.body,'dialog','field-task');
 d.id='field-task';d.dataset.job=kind;d.setAttribute('aria-labelledby','field-title');
 const header=node(d,'header'),names=node(header,'div');
 node(names,'small','',caption??(kind==='dyno'?'CUT & SHUT   /   GEAR '+sheet.gear:'RIVERDALE   /   SALVAGE'));
 node(names,'h2','',title).id='field-title';
 const close=button(header,'×',()=>d.close());close.setAttribute('aria-label','Cancel task');
 const note=node(d,'p','job-hint',hint);note.setAttribute('role','status');
 const board=node(d,'section','job-board');
 const footer=node(d,'footer'),desc=node(footer,'span','',parts.map(p=>p.name).join(' · '));
 desc.title=desc.textContent;
 const meter=node(footer,'strong');
 let passed=false,stop=()=>{};
 const done=()=>{if(d.open&&!passed){passed=true;d.close()}};
 const progress=(n,max)=>{meter.textContent=n+' / '+max};
 const flash=(b,msg)=>{
  note.textContent=msg;b.animate?.([{borderColor:'#ff5845',transform:'translateX(-3px)'},{transform:'translateX(3px)'},{}],{duration:190});
 };
 const art=(el,k)=>el.style.setProperty('--diagram',drawing(k));
 function sort(){
  const service=kind==='consumables';
  const keys=mix(service?['plug','filter','oil','coolant','headgasket','oilfilter']:['pistons','crankshaft','rods','cams','block','bearings','valve-springs','radiator']).slice(0,6);
  const order=mix(keys).slice(0,3);
  const sample=node(board,'div','sample diagram'),tray=node(board,'div','sort-tray');
  let i=0;
  function next(){
   art(sample,order[i]);sample.dataset.part=order[i];sample.setAttribute('aria-label','Match '+order[i]);sample.setAttribute('role','img');
   progress(i,order.length);
  }
  for(const k of keys){
   const b=button(tray,'',()=>{
    if(order[i]!==k)return flash(b,'Check the outline and try again.');
    b.disabled=true;b.classList.add('fitted');note.textContent=hint;
    if(++i===order.length)done();else next();
   },'diagram');
   b.dataset.part=k;b.setAttribute('aria-label',k);art(b,k);
  }
  next();
 }
 function sequence(){
  const wheel=kind==='wheels-tyres',box=kind==='transmission';
  const layout=kind==='remove'?[6,2,4,3,1,5]:kind==='install'?[1,5,3,4,6,2]:wheel?[1,4,2,5,3]:box?[1,3,2,4]:[5,1,3,4,2,6];
  const panel=node(board,'div','fasteners '+(wheel?'rim':box?'shift':'head'));
  const offset=wheel?Math.floor(Math.random()*5):0;
  let i=1;progress(0,layout.length);
  layout.forEach((n,j)=>{
   const b=button(panel,String(n),()=>{
    if(i!==n)return flash(b,'Follow the sequence. Next is '+i+'.');
    b.disabled=true;b.classList.add('fitted');note.textContent=hint;
    progress(i,layout.length);if(++i>layout.length)done();
   },'bolt');
   if(wheel){
    const a=(j+offset)*2*Math.PI/5;
    b.style.left=50+34*Math.sin(a)+'%';b.style.top=50-34*Math.cos(a)+'%';
   }
  });
 }
 function balance(){
  const spring=kind!=='hoist';
  const targets=[2+Math.floor(Math.random()*2),3+Math.floor(Math.random()*2)];
  const values=[0,6],labels=spring?['Front','Rear']:['Left','Right'];
  const lifts=node(board,'div','lifts');
  for(let i=0;i<2;i++){
   const col=node(lifts,'div','lift');
   node(col,'strong','',labels[i]);
   const track=node(col,'div','lift-rail');
   const item=node(track,'div','lift-arm '+(spring?'coil':''));
   const level=node(col,'output');
   track.style.setProperty('--aim',10+targets[i]*13+'%');
   const adjust=delta=>{
    values[i]=Math.max(0,Math.min(6,values[i]+delta));
    item.style.bottom=10+values[i]*13+'%';
    level.textContent=values[i]+' / '+targets[i];
    col.classList.toggle('aligned',values[i]===targets[i]);
    const n=values.filter((v,j)=>v===targets[j]).length;
    progress(n,2);if(n===2)done();
   };
   const actions=node(col,'div','lift-actions');
   for(const [mark,delta] of [['−',-1],['+',1]]){
    const b=button(actions,mark,()=>adjust(delta));b.setAttribute('aria-label',(delta<0?'Lower ':'Raise ')+labels[i]);
   }
   adjust(0);
  }
 }
 function connect(){
  const labels=kind==='body-safety'?['01','02','03']:['AIR','FUEL','VAC'];
  const lines=node(board,'div','patch'),left=node(lines,'div'),right=node(lines,'div');
  let active=null,n=0;progress(n,3);
  const colours=['#5bbcff','#ffd073','#f57d6b'];
  for(const side of [left,right])for(const label of mix(labels)){
   const b=button(side,label,()=>{
    if(side===left){
     active?.classList.remove('live');active=b;b.classList.add('live');return;
    }
    if(active?.textContent!==label)return flash(b,'Select the matching end on the left.');
    for(const end of [active,b]){end.disabled=true;end.className='fitted'}
    active=null;note.textContent=hint;progress(++n,3);if(n===3)done();
   });
   b.style.setProperty('--cable',colours[labels.indexOf(label)]);
  }
 }
 function flange(){
  const wheel=node(board,'div','flange diagram');art(wheel,'gears');
  const mark=node(wheel,'i'),buttons=node(board,'div','tool-actions');
  let step=mix([-3,-2,2,3])[0];
  function turn(delta){
   step=(step+delta+12)%12;
   mark.style.transform='rotate('+step*30+'deg)';
   meter.textContent=(step>6?step-12:step)*30+'°';
   if(!step)done();
  }
  button(buttons,'↶  Left',()=>turn(-1));button(buttons,'Right  ↷',()=>turn(1));turn(0);
 }
 function bleed(){
  const panel=node(board,'div','bleed');
  const gauge=node(panel,'div','pressure'),fill=node(gauge,'i');
  const tools=node(panel,'div','tool-actions');
  let count=0,psi=0;progress(0,2);
  function pressure(n){
   psi=n;fill.style.width=psi+'%';desc.textContent='Pressure '+psi+'%';
  }
  button(tools,'Pump',()=>{pressure(Math.min(100,psi+20));note.textContent=hint});
  button(tools,'Open valve',()=>{
   if(psi>=60&&psi<=80){progress(++count,2);if(count===2)done()}
   else note.textContent='Build 60–80% pressure before opening the valve.';
   pressure(0);
  });
  pressure(0);
 }
 const promise=new Promise(resolve=>{
  d.onclose=()=>{stop();d.remove();resolve(passed)};
 });
 d.onkeydown=e=>{if(e.repeat&&['Enter',' '].includes(e.key))e.preventDefault()};
 if(repair)lesson({board,note,desc,meter,done,part:parts[0],title:names.querySelector('h2')});
 else if(kind==='dyno')stop=pullTask({board,sheet,note,desc,meter,done,d});
 else if(['pile','consumables'].includes(kind))sort();
 else if(['remove','install','engine','wheels-tyres','transmission'].includes(kind))sequence();
 else if(['hoist','suspension-steering'].includes(kind))balance();
 else if(['body-safety','induction-fuel-exhaust'].includes(kind))connect();
 else if(kind==='driveline')flange();
 else bleed();
 d.showModal();board.querySelector('input,button')?.focus({preventScroll:true});
 return promise;
}

// The rollers load progressively. A partial trigger can hold a steady RPM,
// while the pedal and W can be feathered. Only uninterrupted time counts.
function pullTask({board,sheet,note,desc,meter,done,d}){
 const points=sheet.points,low=points[0].rpm,high=points.at(-1).rpm;
 const min=.53,max=.77,duration=3;
 const face=node(board,'div','dyno-drive'),readout=node(face,'div','dyno-strip');
 const rpm=node(readout,'strong'),timer=node(readout,'strong','dyno-clock');
 const gauge=node(face,'div','rpm-rail'),band=node(gauge,'div','rpm-band'),needle=node(gauge,'i');
 band.style.left=min*100+'%';band.style.width=(max-min)*100+'%';
 const scale=node(face,'div','rpm-scale');
 for(let i=0;i<=4;i++)node(scale,'span','',String(Math.round(low+(high-low)*i/4)));
 const track=node(face,'div','dyno-time'),fill=node(track,'div');
 const pedal=button(face,'Throttle',e=>{if(!e.detail)latched=!latched},'pedal');
 let pointer=null,latched=false,frame,last=null,x=0,held=0,live=false;
 desc.textContent='Hold pedal · W · throttle trigger';
 pedal.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  pointer=e.pointerId;latched=false;pedal.setPointerCapture(pointer);
 };
 pedal.onlostpointercapture=pedal.onpointerup=pedal.onpointercancel=e=>{
  if(e.pointerId===pointer)pointer=null;
 };
 const reset=()=>{
  latched=false;pointer=null;last=null;held=0;
  if(live){window.MMCDriveAudio?.dynoStop?.();live=false}
 };
 function render(now){
  if(!d.open)return;
  frame=requestAnimationFrame(render);
  if(document.hidden||!document.hasFocus()){reset();return}
  const dt=last===null?0:Math.min(.1,(now-last)/1000);last=now;
  const pad=window.MMCInput?.getState?.(),keyboard=pad?.keys?.includes('KeyW');
  const trigger=pad?.dynoThrottle??0;
  if(trigger>.05||keyboard)latched=false;
  const throttle=latched||keyboard||pointer!==null?1:trigger;
  const before=x;
  x+=Math.max(-.22*dt,Math.min(.42*dt,throttle-x));
  const inBand=x>=min&&x<=max;
  held=inBand&&before>=min&&before<=max?Math.min(duration,held+dt):0;
  if(held>=duration){done();return}
  const phase=inBand?'hold':x>max?'high':'low';
  if(d.dataset.stage!==phase){
   d.dataset.stage=phase;
   note.textContent=inBand?'Keep the needle inside the gold zone.':
    x>max?'Lift off to bring the RPM back down.':'Hold RPM in the gold zone for '+duration+' seconds.';
  }
  const value=Math.round(low+x*(high-low));
  const sample=points.find(p=>p.rpm>=value)??points.at(-1);
  meter.textContent=Math.round(sample.hub)+' HUB RPM';
  rpm.textContent=value.toLocaleString('en-AU')+' RPM';
  timer.textContent=(Math.ceil((duration-held)*10)/10).toFixed(1)+' s';
  fill.style.transform='scaleX('+held/duration+')';
  needle.style.left=x*100+'%';
  pedal.setAttribute('aria-pressed',String(throttle>.05));
  pedal.textContent=latched?'Lift off':'Throttle';
  if(!live){live=true;window.MMCDriveAudio?.dynoStart?.()}
  window.MMCDriveAudio?.dynoSample?.(sheet,value,throttle);
 }
 frame=requestAnimationFrame(render);
 window.addEventListener('blur',reset);
 document.addEventListener('visibilitychange',reset);
 return ()=>{
  window.removeEventListener('blur',reset);
  document.removeEventListener('visibilitychange',reset);
  cancelAnimationFrame(frame);reset();
 };
}
