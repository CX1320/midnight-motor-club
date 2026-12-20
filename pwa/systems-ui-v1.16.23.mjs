import {devices,installedGuards} from '../graphics-overhaul/physics/containment-v1.16.23.mjs';
import {groups,parts,channels,settings,fuels} from '../graphics-overhaul/physics/systems-v1.16.23.mjs';
const el=(tag,cls,text)=>{
 const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;
};
const button=(text,click,cls='')=>{const n=el('button',cls,text);n.type='button';n.onclick=click;return n};
const money=n=>'$'+n.toLocaleString('en-AU');
const reading=(n,suffix='',dp=0)=>Number.isFinite(n)?n.toFixed(dp)+suffix:'—';
const headings={pit:'Fluids & battery',scan:'Test equipment',history:'Service history',tune:'Adjustments'};
const tests={
 'Compression':['compression','compression retained',100,'%','Compression falls as the cylinder seal wears.'],
 'Leak-down':['leakDown','leakage',1,'%','Check the rings, valves and head gasket.'],
 'Oil pressure':['oilPsi','oil gallery pressure',1,' psi','Inspect oil level, filter, pickup and pump.'],
 'Fuel pressure':['fuelPsi','fuel pressure',1,' psi','Check the regulator, fuel filter and pump.'],
 'Cooling system':['coolantLeak','leak severity',100,'%','Inspect the cap, hoses and water seals.'],
 'Boost leak':['boost','manifold boost',1,' psi','Inspect charge piping, clamps and bypass valve.'],
 'Battery load':['volts','charging voltage',1,' V','Inspect the battery, alternator and earths.'],
 'Spark check':['spark','misfire severity',100,'%','Inspect the plug tips, gap, coils and leads.'],
 'Brake pressure':['brake','hydraulic efficiency',1,'%','Inspect the master cylinder, lines and fluid.'],
 'Fuel mixture':['lambda','lambda',1,'','Inspect injector duty, jetting and fuel trim.']
};
export function troubleCodes(g){
 return [
  [g.volts<11.8,'P0562','Low system voltage'],
  [g.oilPsi<12,'P0524','Low oil pressure'],
  [g.coolant>121,'P0217','Engine overtemperature'],
  [g.lean>.28,'P0171','Lean mixture'],
  [g.rich>.28,'P0172','Rich mixture'],
  [g.spark>.24,'P0300','Misfire'],
  [g.charge>65,'P0127','Intake charge too hot'],
  [g.line>0&&g.line<80,'P0868','Low transmission pressure']
 ].filter(([flag])=>flag);
}
export async function openSystems({shop='',onChange}){
 const dialog=el('dialog','sys-panel');dialog.id='vehicle-systems';
 const header=el('header'),title=el('strong','',shop?'Performance systems':'Service diagnostics'),wallet=el('span'),close=button('×',()=>dialog.close(),'sys-close');
 close.setAttribute('aria-label','Close systems');
 header.append(title,wallet,close);
 const gauges=el('div','sys-gauges'),main=el('div','sys-main'),nav=el('nav'),body=el('section'),footer=el('footer','','Reading vehicle…');
 footer.setAttribute('role','status');main.append(nav,body);dialog.append(header,gauges,main,footer);document.body.append(dialog);
 dialog.onclose=()=>dialog.remove();dialog.showModal();
 let data,section=shop?'':'scan',pending=false,asked='';
 function row(name,detail,value,kind=''){
  const wrap=el('div','sys-row '+kind),label=el('div');
  label.append(el('b','',name),el('small','',detail));wrap.append(label);
  if(value!=null)wrap.append(typeof value==='string'?el('strong','',value):value);
  body.append(wrap);return wrap;
 }
 async function load(action){
  if(pending)return;
  pending=true;close.disabled=true;dialog.oncancel=e=>e.preventDefault();
  try{
   const scroll=action?body.scrollTop:0;
   data=await window.MMCAccount.systems(shop,action);
   if(action)onChange(data.profile);
   asked='';render();body.scrollTop=scroll;
   footer.textContent=action?action.label+' · saved':shop?'Choose a package to fit it directly.':'Select a system to inspect individual parts.';
  }catch(e){footer.textContent=e.message}
  finally{pending=false;close.disabled=false;dialog.oncancel=null}
 }
 function order(a){
  const buy=button(a.price?money(a.price):a.section==='tune'?'Set':'Free',()=>{
   if(pending)return;
   if(a.price&&asked!==a.id){
    asked=a.id;
    for(const b of body.querySelectorAll('[data-price]'))b.textContent=b.dataset.price;
    buy.textContent='Confirm '+money(a.price);footer.textContent=a.label+' · '+a.description;return;
   }
   void load(a);
  });
  buy.dataset.action=a.id;buy.dataset.price=buy.textContent;return buy;
 }
 function render(){
  const {plate,profile,record:r,fit,actions,history,gauges:g,peak}=data,w=r.weather;
  wallet.textContent=plate+'   /   '+money(profile.cash);
  gauges.replaceChildren();
  for(const [k,v] of [['Fuel',reading(r.litres,' L',1)],['Battery',reading(r.charge*100,'%')],['Air',reading(w.temp,'°C')],['Track',reading(w.road,'°C')],['Density altitude',reading(w.altitude,' m')],['Surface',w.rain>.08?'Wet':'Dry']]){
   const tile=el('div');tile.append(el('small','',k),el('b','',v));gauges.append(tile);
  }
  const items=channels(fit);
  const keys=shop?[]:Object.keys(headings);
  for(const p of items)if(!keys.includes(p.group))keys.push(p.group);
  if(!keys.includes(section))section=keys[0];
  const y=nav.scrollTop;nav.replaceChildren();
  for(const k of keys){
   const node=button(headings[k]??groups[k].title,()=>{section=k;asked='';render();body.scrollTop=0;nav.querySelector('[aria-current=true]')?.focus({preventScroll:true})});
   node.setAttribute('aria-current',String(section===k));
   if(items.some(p=>p.group===k&&r.health[p.id]===0))node.className='sys-fault';
   nav.append(node);
  }
  nav.scrollTop=y;body.replaceChildren();
  const list=actions.filter(x=>x.section===section);
  const heading=el('h2','',headings[section]??groups[section].title);
  body.append(heading);
  if(section==='scan'){
   row('Fault memory','Readings from the last pass',Object.keys(g).length?'Recorded':'No data');
   const codes=troubleCodes(g);
   for(const [,code,label] of codes)row(code,label,'Stored','sys-fault');
   const bad=items.filter(p=>r.health[p.id]<.78).sort((a,b)=>r.health[a.id]-r.health[b.id]);
   for(const p of bad)row(p.label,groups[p.group].title,button('Inspect',()=>{section=p.group;render();body.scrollTop=0}),'sys-fault');
   if(!bad.length&&!codes.length)row('No major faults stored','Use the tests below to investigate symptoms.');
   for(const [name,[key,label,scale,suffix,hint]] of Object.entries(tests)){
    if(key==='boost'&&!fit.boost)continue;
    if(key==='compression'&&fit.rotary){
     row('Rotor seal test','Compression retained',reading(g.compression*100,'%'));continue;
    }
    const test=button('Read',()=>{
     const leak=Math.max(...['pipe','bov','cooler'].map(k=>1-(r.health[k]??1)));
     const result=key==='boost'?reading(leak*100,'% leakage',1):reading(g[key]*scale,suffix,key==='lambda'?2:1);
     test.textContent=result;
     footer.textContent=result==='—'?'Run the car first to collect readings.':hint;
    });
    row(name,key==='boost'?'Charge circuit seal':label,test);
   }
   for(const [label,key,unit] of [['Oil temperature','oil','°C'],['Coolant temperature','coolant','°C'],['Exhaust temperature','egt','°C'],['Intake charge','charge','°C'],['Brake temperature','disc','°C'],['Injector duty','duty','%'],['Line pressure','line',' psi'],['Bottle pressure','bottlePsi',' psi']]){
    if(key==='line'&&!fit.auto||key==='duty'&&!fit.efi||key==='bottlePsi'&&!fit.nitrous)continue;
    row(label,'Last recorded',reading(g[key],unit));
   }
   row('Local weather',reading(w.pressure,' kPa',1)+' · '+reading(w.humidity*100,'% humidity'),reading(w.cross,' m/s crosswind',1));
  }else if(section==='history'){
   if(!history.length)row('No service entries','Future workshop jobs and failures will appear here.');
   for(const entry of history)row(entry.description,new Date(entry.at).toLocaleString('en-AU'));
  }else if(section==='tune'){
   for(const [key,[label,choices]] of Object.entries(settings)){
    if(!list.some(a=>a.id.startsWith('tune-'+key+'-')))continue;
    const select=el('select');select.setAttribute('aria-label',label);
    for(const value of choices)select.append(new Option(String(value),value));
    select.value=r.settings[key]??choices[Math.floor(choices.length/2)];
    select.onchange=()=>void load(list.find(a=>a.id==='tune-'+key+'-'+select.value));
    row(label,'Saved to this car',select);
   }
  }else if(section==='pit'){
   row(fuels[r.fuel][0],'Current tank',reading(r.litres,' / 40 L',1));
   if(fit.auto)row('Transmission fluid',r.atf<.65?'Low level':(r.health.atf??1)<.6?'Brown · service due':'Red',reading(r.atf*100,'%'));
   for(const a of list)row(a.label,a.description,order(a));
  }else{
   const group=groups[section],level=r.upgrades[section];
   if(section==='safety'){
    const guards=installedGuards(r);
    for(const [id,[title,,required,note]] of Object.entries(devices)){
     if(!fit[required])continue;
     if(guards[id])row(title,note,'Fitted');
     else if(r.upgrades[id]||id==='suppression'&&r.upgrades.safety===2||id==='diaper'&&r.upgrades.safety)row(title,'Service required','Inactive','sys-fault');
    }
   }
   row('Fitted package',level===2?group.race:level===1?group.street:'Standard',level===2?'Competition':level===1?'Street':'Stock');
   if(shop){
    for(const a of list)row(a.label,a.description,order(a));
    if(!list.length)row('Top package fitted','Visit Service to inspect or repair individual parts.');
   }else{
    const rows=items.filter(p=>p.group===section).sort((a,b)=>r.health[a.id]-r.health[b.id]);
    for(const p of rows){
     const h=r.health[p.id],action=list.find(a=>a.id==='fix-'+p.id);
     row(p.label,(h===0?'Failed':h===1?'Healthy':reading((1-h)*100,'% wear',2))+' · Peak '+reading(peak[p.id]*100,'%'),action?order(action):'OK',h===0?'sys-fault':'');
    }
   }
  }
 }
 await load();
}
