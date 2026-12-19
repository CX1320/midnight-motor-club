// Wear is measured as remaining health. Keep eight decimal places between
// passes. Never round an intact part down to failed in the inventory.
import {COMPONENTS,PART_LABELS} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {cleanProfile} from './profile-v1.3.29.mjs';
const FULL=100000000;
export function wearLabel(percent){
 const wear=Math.max(0,Math.min(100,100-percent));
 const text=wear>0&&wear<.01?'<0.01':wear>99.99&&wear<100?'>99.99':String(Number(wear.toFixed(2)));
 return text+'% wear';
}
const slots={gearbox:'Gearbox',coupler:'Clutch',diff:'Differential',intake:'Intake',exhaust:'Headers',tyres:'Tyres','front-brake':'Front brakes','rear-brake':'Rear brakes',chute0:'Parachute 1',chute1:'Parachute 2'};
const costs={intake:160,exhaust:200,gearbox:2500,coupler:750,diff:1200,tyres:500,'front-brake':250,'rear-brake':200,chute0:1200,chute1:1200,
 block:2200,crankshaft:1100,pistons:900,rods:950,bearings:650,'cylinder-head':1400,cams:700,'valve-springs':420,valvetrain:650,radiator:350,'engine-cooling':450,headGasket:650};
const internals=[...COMPONENTS,'headGasket'];
const units=v=>{if(!Number.isFinite(v)||v<0||v>1)throw Error('Invalid component condition');return Math.round(v*FULL)};
const price=(slot,n)=>Math.ceil(costs[slot]*(FULL-n)/FULL);
const code=(engine,slot)=>internals.includes(slot)?engine+'/'+slot:slot;
const upgradeSlot=slot=>slot.endsWith('-brake')?'brake-pads':slot==='cams'?'cam':slot;
const empty=()=>({health:{},epoch:0,removed:{}});
const read=s=>s.exists()?s.data():empty();
// Reproducible for every pre-existing discovery, including duplicates.
// Index zero belongs to the build. Retail families are not salvage.
export function foundPercent(plate,part,index=0){
 if(!/^(ls|k24|barra|coyote)\//.test(part))return 100;
 let seed=2166136261;
 for(const ch of plate+'|'+part+'|'+index)seed=Math.imul(seed^ch.charCodeAt(0),16777619);
 return 45+(seed>>>0)%46;
}
export function foundHealth(project,part){
 return project.parts.includes(part)?foundPercent(project.plate,part):100;
}
export function currentParts(record,project,upgrades,work={},transmission='manual'){
 const rows=[],conditions={},engine=project.installed,bindings={};
 const active=[...internals,...Object.keys(slots).filter(s=>!s.startsWith('chute')||Number(s.slice(-1))<(work.chutes??0))];
 for(const slot of active){
  const key=code(engine,slot),part=upgrades.find(p=>p.fittedSlot===upgradeSlot(slot));
  const billet=slot==='block'&&work[engine+'-block']||slot==='cylinder-head'&&work[engine+'-head'];
  const n=part?(part.health??part.condition*1e6):(record.health[key]??(billet?FULL:foundHealth(project,key)*1e6));
  if(!Number.isSafeInteger(n)||n<0||n>FULL)throw Error('Invalid stored wear');
  conditions[slot]=n/FULL;
  bindings[slot]=part?{id:part.id,slot:part.fittedSlot}:key;
  const title=slot==='coupler'&&transmission==='automatic'?'Torque converter':slots[slot]??PART_LABELS[slot]??'Head gasket';
  const name=(billet?'Billet ':'')+title;
  if(n<FULL){
   const percent=n/1e6;
   const severity=wearLabel(percent)+(n===0?' · Failed':'');
   rows.push({name,severity,key,health:n,price:part?0:price(slot,n),
    description:part?part.name+' · '+(n?'Replace via tote':'Replace in pits or via tote'):'',epoch:record.epoch});
  }
 }
 rows.sort((a,b)=>a.health-b.health);
 return {conditions,bindings,rows,epoch:record.epoch,engine};
}
export function createWearStore({sdk,auth,db,uid,plate,storage}){
 const ref=sdk.doc(db,'vehicleWear',plate),profile=sdk.doc(db,'profiles',uid);
 const check=()=>{if(!uid||auth.currentUser?.uid!==uid)throw Error('Account changed')};
 const pendingKey='mmc-wear-v1:'+uid+':'+plate;
 let queue=Promise.resolve(),pending=null;
 function enqueue(job){const task=queue.then(job);queue=task.catch(()=>{});return task}
 async function apply(entry){
  check();
  await sdk.runTransaction(db,async tx=>{
   const old=read(await tx.get(ref));
   if(entry.epoch!==old.epoch)return; // paid work supersedes older snapshots
   const updates=await Promise.all(Object.entries(entry.items).map(async ([id,value])=>{
    const stock=sdk.doc(db,'upgradeStock',uid,'items',id),s=await tx.get(stock);
    if(!s.exists()||s.data().fittedPlate!==plate||s.data().fittedSlot!==value.slot)return null;
    const d=s.data(),health=Math.min(d.health??d.condition*1e6,value.health);
    if(health===(d.health??d.condition*1e6))return null;
    return {stock,health,condition:Math.min(d.condition,Math.ceil(health/1e6))};
   }));
   check();
   const health={...old.health};
   let changed=false;
   for(const [key,v] of Object.entries(entry.health)){
    if(v<(health[key]??FULL)){health[key]=v;changed=true}
   }
   if(changed)tx.set(ref,{health,removed:old.removed??{},epoch:old.epoch,motor:entry.engine,job:'wear',at:sdk.serverTimestamp()});
   for(const u of updates)if(u)tx.update(u.stock,{condition:u.condition,health:u.health});
  });
  check();
  if(pending===entry)pending=null;
  try{if(storage?.getItem(pendingKey)===JSON.stringify(entry))storage.removeItem(pendingKey)}catch{}
 }
 function save(context,report){
  check();
  const entry={epoch:context.epoch,engine:context.engine,health:{},items:{}};
  for(const [slot,value] of Object.entries(report)){
   const binding=context.bindings[slot];if(!binding)continue;
   const n=units(value);
   if(n>=units(context.conditions[slot]))continue;
   if(typeof binding==='string')entry.health[binding]=n;
   else entry.items[binding.id]={slot:binding.slot,health:Math.min(n,entry.items[binding.id]?.health??FULL)};
  }
  if(!Object.keys(entry.health).length&&!Object.keys(entry.items).length)return Promise.resolve();
  pending=entry;
  try{storage?.setItem(pendingKey,JSON.stringify(entry))}catch{}
  return enqueue(()=>apply(entry));
 }
 async function load(project,tyres,work={}){
  return enqueue(async()=>{
   check();
   let entry=pending;
   try{entry??=JSON.parse(storage?.getItem(pendingKey)??'null')}catch{}
   if(entry)await apply(entry);
   const doc=await sdk.getDocFromServer(ref);check();
   const record=read(doc);
   const missing=project?.parts?.filter(key=>key.startsWith(project.installed+'/')&&record.health[key]===undefined)??[];
   const seedTyres=Number.isInteger(tyres)&&record.health.tyres===undefined;
   if(!missing.length&&!seedTyres)return record;
   return sdk.runTransaction(db,async tx=>{
    const current=read(await tx.get(ref)),health={...current.health};check();
    if(seedTyres)health.tyres??=tyres*1e6;
    for(const key of missing){
     const [m,slot]=key.split('/');
     const newPart=slot==='block'&&work[m+'-block']||slot==='cylinder-head'&&work[m+'-head'];
     health[key]??=newPart?FULL:foundHealth(project,key)*1e6;
    }
    tx.set(ref,{epoch:current.epoch,motor:project.installed,removed:current.removed??{},health,job:'wear',at:sdk.serverTimestamp()});
    return {...current,health};
   });
  });
 }
 async function repair(quote,project){
  await load();
  return enqueue(()=>sdk.runTransaction(db,async tx=>{
   const [s,p,e]=await Promise.all([tx.get(ref),tx.get(profile),tx.get(sdk.doc(db,'engineProjects',uid))]);
   check();
   const old=read(s),player=cleanProfile(p.data()),key=quote.key,slot=key.split('/').at(-1);
   const motor=e.exists()?e.data().installed:'stock';
   const n=old.health[key]??foundHealth(project,key)*1e6;
   const paid=price(slot,n);
   if(motor!==project.installed||key!==code(motor,slot)||old.epoch!==quote.epoch||n!==quote.health||paid!==quote.price||!paid)throw Error('Condition changed. Reopen Diagnosis.');
   const cash=player.cash-paid;if(cash<0)throw Error('Not enough cash.');
   tx.set(ref,{health:{...old.health,[key]:FULL},removed:old.removed??{},epoch:old.epoch+1,job:key,paid,at:sdk.serverTimestamp()});
   tx.update(profile,{cash,repairPlate:plate,repairAt:sdk.serverTimestamp()});
   return {...player,cash};
  }));
 }
 return {load,save,repair};
}

const types={block:'Blocks',crankshaft:'Crankshafts',pistons:'Pistons',rods:'Connecting rods',bearings:'Bearings','cylinder-head':'Cylinder heads',cams:'Camshafts','valve-springs':'Valve springs',valvetrain:'Valvetrain',radiator:'Radiators','engine-cooling':'Cooling systems',headGasket:'Head gaskets'};
export function takeoffs(record){
 return Object.entries(record.removed??{}).map(([id,p])=>{
  const [motor,slot]=p.key.split('/');
  const title=(p.billet?'CNC billet ':'')+(PART_LABELS[slot]??'Head gasket');
  return {id:'removed:'+id,source:'takeoff',componentType:slot==='headGasket'?'headgasket':slot,billet:p.billet,ref:id,name:(motor==='stock'?'Original':motor.toUpperCase())+' · '+title,
   condition:p.health/1e6,health:p.health,quantity:1,category:slot==='headGasket'?'Consumables':'Engine',type:types[slot],notes:'Removed',epoch:record.epoch};
 });
}
export function factorySpares(record,fitted,motor){
 return fitted.map(p=>{
  const keys=p.slot==='brake-pads'?['front-brake','rear-brake']:p.slot==='cam'?[motor+'/cams']:[p.slot];
  const health=Math.min(...keys.map(k=>record.health[k]??FULL));
  return {id:'factory:'+p.id,source:'original',family:p.family,upgradeId:p.id,name:'Original '+p.type.toLowerCase(),category:p.category,type:p.type,quantity:1,health,condition:health/1e6};
 });
}
// Used duplicates, Ripco stock and exact take-offs share one fit path.
// Both sides of the swap commit together. The original discovery is never sold.
export async function installEnginePart({sdk,auth,db,uid,plate,modelId,item,snapshot}){
 const {engineFamily,effectiveEngine}=await import('./engine-store-v1.13.0.mjs');
 const user=()=>{if(!uid||auth.currentUser?.uid!==uid)throw Error('Account changed')};
 user();
 const doc=(...path)=>sdk.doc(db,...path);
 const ref=doc('vehicleWear',plate),project=doc('engineProjects',uid),work=doc('raceworks',plate);
 const output=crypto.randomUUID();
 await sdk.runTransaction(db,async tx=>{
  const [w,m,b]=await Promise.all([tx.get(ref),tx.get(project),tx.get(work)]);
  const old=read(w),d=m.exists()?m.data():{installed:'stock',parts:[]};
  const motor=effectiveEngine(modelId,d.installed),family=engineFamily(modelId,motor);
  const removed={...old.removed};
  if(motor!==snapshot.engine||old.epoch!==snapshot.epoch)throw Error('Vehicle changed. Reopen the tote.');
  let source,input,slot,health,consume=null;
  if(item.source==='takeoff'){
   source='takeoff';input=item.ref;
   const part=removed[input];
   if(!part||item.epoch!==old.epoch||part.health!==item.health)throw Error('Part changed. Reopen the tote.');
   if(!part.key.startsWith(motor+'/'))throw Error('Fits a different engine.');
   slot=part.key.split('/')[1];health=part.health;delete removed[input];
  }else if(item.source==='engineSpare'){
   source='spare';input=item.part;
   const [id,k]=input.split('/'),qty=d.spares?.[input]??0;
   if(!COMPONENTS.includes(k)||![motor,family].includes(id))throw Error('Fits a different engine.');
   if(!qty||d.spareRevision!==item.revision)throw Error('Spare stock changed. Reopen the tote.');
   slot=k;health=foundPercent(plate,input,qty)*1e6;
   consume=()=>tx.update(project,{spares:{...d.spares,[input]:qty-1},spareRevision:d.spareRevision+1});
  }else if(item.source==='serviceStock'&&item.kind==='headgasket'){
   source='gasket';input=item.stockId;slot='headGasket';
   const stock=doc('serviceStock',uid,'items',input),row=(await tx.get(stock)).data();
   if(row?.kind!=='headgasket'||!row.quantity||![family,modelId,'any'].includes(row.modelId))throw Error('Select a compatible head gasket.');
   health=row.condition*1e6;
   consume=()=>tx.update(stock,{quantity:row.quantity-1});
  }else throw Error('Part cannot be installed.');
  if(!Number.isInteger(health)||health<=0||health>FULL)throw Error('Part has failed.');
  const key=motor+'/'+slot,job=slot==='block'?motor+'-block':slot==='cylinder-head'?motor+'-head':'';
  const billet=job&&b.exists()&&b.data().work[job]&&!Object.values(old.removed??{}).some(p=>p.billet===job)?job:'';
  const previous=old.health[key]??(billet?FULL:foundHealth(d,key)*1e6);
  removed[output]={key,health:previous,billet};
  // A performance cam occupies the cam slot. Unfit it in the same write.
  if(slot==='cams'){
   const sr=doc('vehicleBuilds',plate,'slots','cam'),s=await tx.get(sr);
   const id=s.exists()?s.data().instanceId:'';
   if(id){
    const r=doc('upgradeStock',uid,'items',id),u=await tx.get(r);
    if(u.data()?.fittedPlate!==plate||u.data().fittedSlot!=='cam')throw Error('Cam changed.');
    tx.update(r,{fittedPlate:'',fittedSlot:''});tx.set(sr,{instanceId:''});
   }
  }
  user();consume?.();
  tx.set(ref,{epoch:old.epoch+1,health:{...old.health,[key]:health},removed,job:'install',source,key,input,output,at:sdk.serverTimestamp()});
 });
 user();
}
