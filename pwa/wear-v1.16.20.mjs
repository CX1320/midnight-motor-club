import {saveSystems} from './systems-store-v1.16.20.mjs';
import {support,supportSlots} from '../graphics-overhaul/physics/support-systems-v1.16.20.mjs';
// Wear is measured as remaining health. Keep eight decimal places between
// passes. Never round an intact part down to failed in the inventory.
import {inLongBlock,swapSlots} from '../graphics-overhaul/physics/swap-fitment-v1.16.3.mjs';
import {COMPONENTS,PART_LABELS,MOTORS} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';

const FULL=100000000;
export function wearLabel(percent){
 const wear=Math.max(0,Math.min(100,100-percent));
 const text=wear>0&&wear<.01?'<0.01':wear>99.99&&wear<100?'>99.99':String(Number(wear.toFixed(2)));
 return text+'% wear';
}
import {drivetrain} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';
export const slots={...Object.fromEntries(Object.entries(support).map(([k,v])=>[k,v[0]])),chassis:'Chassis',gearbox:'Gearbox',coupler:'Clutch',diff:'Differential',intake:'Intake',exhaust:'Headers',tyres:'Tyres','front-brake':'Front brakes','rear-brake':'Rear brakes',chute0:'Parachute 1',chute1:'Parachute 2'};
// These upgrades have no removable factory equivalent. Track only the fitted item.
const optional={'induction':'Forced induction',nitrous:'Nitrous system','front-springs':'Front springs','rear-springs':'Rear springs','front-shocks':'Front dampers','rear-shocks':'Rear dampers'};
const internals=[...COMPONENTS,'headGasket'];
const engineFailure=slot=>['rings','valves'].includes(slot)||internals.includes(slot)&&!['engine-cooling','radiator'].includes(slot);
export const hasBlownEngine=rows=>rows.some(r=>!r.missing&&r.health===0&&engineFailure(r.slot));
const units=v=>{if(!Number.isFinite(v)||v<0||v>1)throw Error('Invalid component condition');return Math.round(v*FULL)};
const code=(engine,slot)=>internals.includes(slot)||slot==='rings'||slot==='valves'?engine+'/'+slot:slot;
export const upgradeSlot=(slot,fitted=[])=>slot.endsWith('-brake')&&fitted.some(p=>p.fittedSlot==='brake-pads')?'brake-pads':slot==='cams'?'cam':slot;
export const originalKeys=(slot,motor)=>slot==='brake-pads'?['front-brake','rear-brake']:[code(motor,slot==='cam'?'cams':slot)];
const empty=()=>({health:{},epoch:0,removed:{}});
const read=s=>s.exists()?s.data():empty();
// Reproducible for every pre-existing discovery, including duplicates.
// Index zero belongs to the build. Retail families are not salvage.
export function foundPercent(plate,part,index=0){
 if(!/^(ls|k24|barra|coyote|jz|rb|rew|evo)\//.test(part))return 100;
 let seed=2166136261;
 for(const ch of plate+'|'+part+'|'+index)seed=Math.imul(seed^ch.charCodeAt(0),16777619);
 return 45+(seed>>>0)%46;
}
// Found duplicates were originally stored as a count. When the cleanest
// one is below the top, preserve the displaced grade at its old index.
export function stackChoice(project,part,quantity){
 const grades=project.spareGrades?.[part];
 let condition=foundPercent(project.plate,part,quantity),index=quantity;
 if(condition===100)return {index,condition};
 condition=grades?.[quantity]??condition;
 for(let i=quantity-1;i>0&&condition<90;i--){
  const score=grades?.[i]??foundPercent(project.plate,part,i);
  if(score>condition){condition=score;index=i}
 }
 return {index,condition};
}
export function removeBest(project,part,qty,index){
 const all={...project.spareGrades},grades={...all[part]};
 if(index===qty&&grades[qty]==null)return {};
 if(index!==qty)grades[index]=grades[qty]??foundPercent(project.plate,part,qty);
 delete grades[qty];
 if(Object.keys(grades).length)all[part]=grades;else delete all[part];
 return {spareGrades:all};
}
export function foundHealth(project,part){
 return project.parts.includes(part)?foundPercent(project.plate,part):100;
}
export function currentParts(record,project,upgrades,work={},transmission='manual',modelId){
 const rows=[],conditions={},engine=project.installed,bindings={};
 const extras=supportSlots(upgrades.find(p=>p.fittedSlot==='induction')?.adderKind,modelId&&drivetrain(modelId,work)==='FWD');
 const active=[...internals,...Object.keys(slots).filter(s=>support[s]?extras.includes(s):!s.startsWith('chute')||Number(s.slice(-1))<(work.chutes??0))];
 for(const slot of Object.keys(optional))if(upgrades.some(p=>p.fittedSlot===slot))active.push(slot);
 for(const slot of active){
  const key=code(engine,slot),part=upgrades.find(p=>p.fittedSlot===upgradeSlot(slot,upgrades));
  if(project.swapBlock&&inLongBlock(slot)&&(part?.requiredMotor!==engine||
     slot==='block'&&part?.id!==project.swapBlock.instanceId)){
   // A stand discovery, empty wear key or old billet receipt cannot fill a bare block.
   conditions[slot]=0;
   bindings[slot]=key;
   rows.push({name:MOTORS[engine].name+' · '+(PART_LABELS[slot]??'Head gasket'),severity:'Missing',
    missing:true,slot,key,health:0,epoch:record.epoch,description:'Fit the matching part from Cut & Shut.'});
   continue;
  }
  const billet=!project.swapBlock&&(slot==='block'&&work[engine+'-block']||slot==='cylinder-head'&&work[engine+'-head']);
  const n=part?(part.health??part.condition*1e6):(record.health[key]??(billet?FULL:foundHealth(project,key)*1e6));
  if(!Number.isSafeInteger(n)||n<0||n>FULL)throw Error('Invalid stored wear');
  conditions[slot]=n/FULL;
  bindings[slot]=part?{id:part.id,slot:part.fittedSlot}:key;
  if(slot==='nitrous'){
   const bottleEpoch=part.bottleEpoch??0,bottleRemaining=part.bottleRemaining??1;
   if(!Number.isSafeInteger(bottleEpoch)||bottleEpoch<0)throw Error('Invalid bottle refill count');
   units(bottleRemaining);
   Object.assign(bindings.nitrous,{bottleEpoch,bottleRemaining});
  }
  const title=slot==='coupler'&&transmission==='automatic'?'Torque converter':slots[slot]??optional[slot]??PART_LABELS[slot]??'Head gasket';
  const name=part?.name??(billet?'Billet ':'')+title;
  if(n<FULL){
   const percent=n/1e6;
   const severity=wearLabel(percent)+(n===0?' · Failed':'');
   rows.push({name,severity,key,health:n,slot,...(part?{family:part.family}:{}),...(billet?{premium:true}:{}),
    description:part?.description??'',epoch:record.epoch});
  }
 }
 rows.sort((a,b)=>a.health-b.health);
 // Empty gas is not broken hardware. Only durability belongs in conditions.
 return {conditions,bindings,rows,epoch:record.epoch,engine,
  ...(bindings.nitrous?{bottleRemaining:bindings.nitrous.bottleRemaining}:{})};
}
export function createWearStore({sdk,auth,db,uid,plate,storage}){
 const ref=sdk.doc(db,'vehicleWear',plate);
 const check=()=>{if(!uid||auth.currentUser?.uid!==uid)throw Error('Account changed')};
 const pendingKey='mmc-wear-v1:'+uid+':'+plate;
 let queue=Promise.resolve(),pending=null;
 function enqueue(job){const task=queue.then(job);queue=task.catch(()=>{});return task}
 async function apply(entry){
  check();
  await sdk.runTransaction(db,async tx=>{
   const old=read(await tx.get(ref));
   if(entry.epoch!==old.epoch)return; // paid work supersedes older snapshots
   const oilRef=sdk.doc(db,'vehicleOil',plate);
   let blown=Object.entries(entry.health).some(([key,value])=>value===0&&old.health?.[key]!==0&&key.startsWith(entry.engine+'/')&&engineFailure(key.split('/')[1]));
   const updates=await Promise.all(Object.entries(entry.items).map(async ([id,value])=>{
    const stock=sdk.doc(db,'upgradeStock',uid,'items',id),s=await tx.get(stock);
    if(!s.exists()||s.data().fittedPlate!==plate||s.data().fittedSlot!==value.slot)return null;
    const d=s.data(),previous=d.health??d.condition*1e6,changes={};
    if(value.health<previous){
     if(value.health===0&&engineFailure(value.slot==='cam'?'cams':value.slot))blown=true;
     changes.health=value.health;
     changes.condition=Math.min(d.condition,Math.ceil(value.health/1e6));
    }
    // A refill starts a new bottle. Late reports may still record hardware
    // wear but cannot drain a replacement charge or a different instance.
    if(value.slot==='nitrous'&&value.bottleEpoch===(d.bottleEpoch??0)&&
       value.bottleRemaining!=null&&value.bottleRemaining<(d.bottleRemaining??1)){
     units(value.bottleRemaining);
     changes.bottleRemaining=value.bottleRemaining;
    }
    return Object.keys(changes).length?{stock,changes}:null;
   }));
   check();
   // Only the first transition to a failed internal contaminates the oil.
   // Do not refill a drained sump or spoil a fresh fill on receipt replay.
   const priorOil=blown||entry.service?await tx.get(oilRef):null;
   const priorCoolant=entry.coolant?await tx.get(sdk.doc(db,'vehicleService',plate,'items','coolant')):null;
   const systemsRef=sdk.doc(db,'vehicleSystems',plate);
   const systems=entry.systems?saveSystems((await tx.get(systemsRef)).data(),entry):null;
   if(entry.service){
    const {run,seconds,leak,dust}=entry.service;
    const targets=['filter','plug'].map(k=>sdk.doc(db,'vehicleService',plate,'items',k));
    const snapshots=await Promise.all(targets.map(t=>tx.get(t)));
    // Cumulative elapsed time per run. Keep fractional service wear between passes.
    for(const [i,ref] of [...targets,oilRef].entries()){
     const fluid=i===2;
     if(fluid&&blown)continue;
     const saved=(fluid?priorOil:snapshots[i]).data()??(fluid?
      {oilCondition:100,oilPercent:100,source:'wear',stockId:''}:
      {installed:true,condition:100,appearance:i?'normal':'',action:'wear',stockId:''});
     if(fluid?!saved.oilPercent:!saved.installed)continue;
     const dt=seconds-(saved.run===run?saved.seconds:0);
     if(dt<=0)continue;
     const age=(saved.fraction??0)+dt*(fluid?(1+leak*4+(dust?2:0))/20:i?(1+leak*3)/60:1/45);
     const value=Math.max(0,(fluid?saved.oilCondition:saved.condition)-Math.floor(age));
     const change={run,seconds,fraction:age%1,updatedAt:sdk.serverTimestamp()};
     if(fluid){
      const burn=(saved.burn??0)+dt*leak*.25;
      change.oilPercent=Math.max(0,saved.oilPercent-Math.floor(burn));
      change.burn=burn%1;
      change.oilCondition=change.oilPercent?value:0;
      if(!change.oilPercent)Object.assign(change,{source:'wear',stockId:''});
     }else{
      change.condition=value;
      if(i===1&&saved.appearance==='normal'){
       if(leak>.5&&seconds>5)change.appearance='oil-fouled';
       else if(value<45)change.appearance='worn';
      }
     }
     tx.set(ref,{...saved,...change});
    }
   }
   if(systems)tx.set(systemsRef,systems);
   if(entry.coolant){
    const fluid=sdk.doc(db,'vehicleService',plate,'items','coolant');
    const existing=priorCoolant.data()??{installed:true,condition:100,appearance:'',action:'wear',stockId:''};
    if(existing.installed&&(existing.revision??0)===entry.coolant.revision){
     const condition=Math.min(existing.condition,entry.coolant.level);
     const quality=Math.min(existing.quality??100,entry.coolant.quality);
     if(condition<existing.condition||quality<(existing.quality??100))
      tx.set(fluid,{...existing,installed:condition>0,condition,quality,updatedAt:sdk.serverTimestamp()});
    }
   }
   if(blown){
    const oil=priorOil;
    if(oil.data()?.oilPercent!==0)tx.set(oilRef,{source:'failure',oilPercent:oil.data()?.oilPercent??100,oilCondition:0,stockId:'',updatedAt:sdk.serverTimestamp()});
   }
   const health={...old.health};
   let changed=false;
   for(const [key,v] of Object.entries(entry.health)){
    if(v<(health[key]??FULL)){health[key]=v;changed=true}
   }
   if(changed)tx.set(ref,{health,removed:old.removed??{},epoch:old.epoch,motor:entry.engine,job:'wear',at:sdk.serverTimestamp()});
   for(const u of updates)if(u)tx.update(u.stock,u.changes);
  });
  check();
  if(pending===entry)pending=null;
  try{if(storage?.getItem(pendingKey)===JSON.stringify(entry))storage.removeItem(pendingKey)}catch{}
 }
 function save(context,report,seconds){
  check();
  if(context.mode==='guest')return Promise.resolve();
  const entry={epoch:context.epoch,engine:context.engine,health:{},items:{}};
  for(const [slot,value] of Object.entries(report)){
   const binding=context.bindings[slot];if(!binding)continue;
   const n=units(value);
   if(n>=units(context.conditions[slot]))continue;
   if(typeof binding==='string')entry.health[binding]=n;
   else entry.items[binding.id]={slot:binding.slot,health:Math.min(n,entry.items[binding.id]?.health??FULL)};
  }
  const kit=context.bindings.nitrous;
  if(kit&&report.bottleRemaining!=null){
   const remaining=units(report.bottleRemaining)/FULL;
   if(remaining<kit.bottleRemaining){
    const item=entry.items[kit.id]??={slot:'nitrous'};
    item.bottleEpoch=kit.bottleEpoch;
    item.bottleRemaining=remaining;
   }
  }
  if(context.runId&&context.service&&Number.isFinite(seconds)&&seconds>0){
   const leak=Math.max(report.systems?.gauges?.oilLeak??0,1-Math.min(report.rings??1,report.headGasket??1));
   if(report.systems)entry.systems=report.systems;
   entry.service={run:context.runId,seconds,leak,dust:!context.service.filter.installed};
  }
  if(Number.isSafeInteger(report.coolantRevision))entry.coolant={revision:report.coolantRevision,
   quality:Math.round(units(report.coolantQuality)/1e6),level:Math.round(units(report.coolantLevel)/1e6)};
  if(!entry.service&&!entry.coolant&&!Object.keys(entry.health).length&&!Object.keys(entry.items).length)return Promise.resolve();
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
 return {load,save};
}

const types={block:'Blocks',crankshaft:'Crankshafts',pistons:'Pistons',rods:'Connecting rods',bearings:'Bearings','cylinder-head':'Cylinder heads',cams:'Camshafts','valve-springs':'Valve springs',valvetrain:'Valvetrain',radiator:'Radiators','engine-cooling':'Cooling systems',headGasket:'Head gaskets'};
const chassisTypes={gearbox:'Gearboxes',coupler:'Clutches',intake:'Intake manifolds',exhaust:'Headers',diff:'Differentials',tyres:'Street tyres','front-brake':'Pads','rear-brake':'Pads',chute0:'Parachutes',chute1:'Parachutes'};
export function takeoffs(record){
 return Object.entries(record.removed??{}).filter(([,p])=>!p.sold).map(([id,p])=>{
  if(Object.hasOwn(slots,p.key)){
   const auto=p.transmission==='automatic',coupler=p.key==='coupler';
   const name=coupler&&auto?'Torque converter':slots[p.key];
   return {id:'removed:'+id,source:'takeoff',ref:id,epoch:record.epoch,wearKey:p.key,transmission:p.transmission,
    name:'Original · '+name,kind:p.key,
    category:({tyres:'Wheels & tyres',intake:'Intake & boost',exhaust:'Exhaust & cooling','front-brake':'Suspension & brakes','rear-brake':'Suspension & brakes',chute0:'Body & safety',chute1:'Body & safety'})[p.key]??'Drivetrain',type:coupler&&auto?'Torque converters':chassisTypes[p.key],
    condition:p.health/1e6,health:p.health,quantity:1,notes:'Removed'};
  }
  const [motor,slot]=p.key.split('/');
  const title=(p.billet||p.premium?'CNC billet ':'')+(PART_LABELS[slot]??'Head gasket');
  return {id:'removed:'+id,source:'takeoff',componentType:slot==='headGasket'?'headgasket':slot,wearKey:p.key,billet:p.billet||p.premium||'',ref:id,name:(motor==='stock'?'Original':motor.toUpperCase())+' · '+title,
   condition:p.health/1e6,health:p.health,quantity:1,category:slot==='headGasket'?'Consumables':'Engine',type:types[slot],notes:'Removed',epoch:record.epoch};
 });
}
export function factorySpares(record,fitted,motor,project){
 const displaced=fitted.map(p=>{
  // Remove in Fitted parts returns optional hardware to the tote.
  if(Object.hasOwn(optional,p.slot)||p.requiredMotor)return null;
  const keys=originalKeys(p.slot,motor);
  const health=Math.min(...keys.map(k=>record.health[k]??FULL));
  if(keys.some(k=>record.removed?.['vacant-'+k]))return null;
  return {id:'factory:'+p.id,source:'original',slot:p.slot,family:p.family,componentType:p.componentType,transmission:p.transmission,upgradeId:p.id,name:p.slot==='tyres'?'Original street tyres':'Original '+p.type.toLowerCase(),category:p.category,type:p.slot==='tyres'?'Street tyres':p.type,quantity:1,health,condition:health/1e6};
 }).filter(Boolean);
 const prior=project?.swapBlock?.previous;
 if(!prior)return displaced;
 // Stowed originals are the same physical parts returned on block removal.
 // They remain tied to their original wear keys, with no second sale receipt.
 const label=MOTORS[prior]?.name??'Original';
 for(const slot of ['block',...swapSlots]){
  const k=slot==='cam'?'cams':slot,key=code(prior,k);
  if(record.removed?.['vacant-'+key])continue;
  const health=record.health[key]??foundHealth(project,key)*1e6;
  displaced.push({id:'parked:'+key,source:'parked',wearKey:key,slot,componentType:k==='headGasket'?'head-gasket':k,
   name:label+' · '+(PART_LABELS[k]??'Head gasket'),quantity:1,health,condition:health/1e6,
   type:types[k],category:k==='headGasket'?'Consumables':'Engine',
   compatibility:'Stored with previous engine. Remove the C&S block in Fitted Parts to restore.'});
 }
 return displaced;
}
// Used duplicates, Ripco stock and exact take-offs share one fit path.
// Both sides of the swap commit together. The original discovery is never sold.
export async function installEnginePart({sdk,auth,db,uid,plate,modelId,item,snapshot}){
 const {engineFamily,effectiveEngine}=await import('./engine-store-v1.16.11.mjs');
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
   if(!part||part.sold||item.epoch!==old.epoch||part.health!==item.health)throw Error('Part changed. Reopen the tote.');
   if(Object.hasOwn(slots,part.key)){
    if(part.transmission&&part.transmission!==snapshot.transmission)throw Error('Different transmission.');
    slot=part.key;
   }else if(!part.key.startsWith(motor+'/'))throw Error('Fits a different engine.');
   slot??=part.key.split('/')[1];health=part.health;delete removed[input];
  }else if(item.source==='engineSpare'){
   source='spare';input=item.part;
   const [id,k]=input.split('/'),qty=d.spares?.[input]??0;
   if(!COMPONENTS.includes(k)||![motor,family].includes(id))throw Error('Fits a different engine.');
   if(!qty||d.spareRevision!==item.revision)throw Error('Spare stock changed. Reopen the tote.');
   slot=k;
   const best=stackChoice(d,input,qty);
   health=best.condition*1e6;
   if(item.condition!==best.condition)throw Error('Stock changed. Reopen the tote.');
   const grades=removeBest(d,input,qty,best.index);
   consume=()=>tx.update(project,{...grades,spares:{...d.spares,[input]:qty-1},spareRevision:d.spareRevision+1});
  }else if(item.source==='serviceStock'&&item.kind==='headgasket'){
   source='gasket';input=item.stockId;slot='headGasket';
   const stock=doc('serviceStock',uid,'items',input),row=(await tx.get(stock)).data();
   if(row?.kind!=='headgasket'||!row.quantity||![family,modelId,'any'].includes(row.modelId))throw Error('Select a compatible head gasket.');
   health=row.condition*1e6;
   consume=()=>tx.update(stock,{quantity:row.quantity-1});
  }else throw Error('Part cannot be installed.');
  if(d.swapBlock&&(inLongBlock(slot)||['intake','exhaust'].includes(slot)))
   throw Error('Requires a matching C&S part for this engine.');
  if(!Number.isInteger(health)||health<=0||health>FULL)throw Error('Part has failed.');
  const key=code(motor,slot),job=slot==='block'?motor+'-block':slot==='cylinder-head'?motor+'-head':'';
  const billet=job&&b.exists()&&b.data().work[job]&&!Object.values(old.removed??{}).some(p=>p.billet===job)?job:'';
  const previous=old.health[key]??(billet?FULL:foundHealth(d,key)*1e6);
  if(snapshot.expected!=null&&(!snapshot.fittedId&&previous!==snapshot.expected||health<=snapshot.expected))throw Error('Condition changed. Check again.');
  if(!snapshot.bindings[slot])throw Error('Part not fitted on this vehicle.');
  let marker='';
  if(item.source==='takeoff'&&old.removed[input].premium&&!billet){
   // Reinstalling a second billet copy transfers the detached marker.
   for(const [id,p] of Object.entries(removed))if(p.billet===job){marker=id;if(p.sold)delete removed[id];else removed[id]={key,health:p.health,billet:'',premium:job}}
  }
  const trans=['coupler','gearbox'].includes(slot)?{transmission:snapshot.transmission}:{};
  if(removed['vacant-'+key])delete removed['vacant-'+key];
  else removed[output]={key,health:previous,billet:item.billet?'':billet,...(item.billet&&billet?{premium:billet}:{}),...trans};
  // Return the displaced upgrade in the same transaction as its factory replacement.
  if(!slot.startsWith('chute')){
   const physical=upgradeSlot(slot,snapshot.fitted??[]),sr=doc('vehicleBuilds',plate,'slots',physical),s=await tx.get(sr);
   if(slot.endsWith('-brake')){
    const alternate=physical==='brake-pads'?slot:'brake-pads';
    if((await tx.get(doc('vehicleBuilds',plate,'slots',alternate))).data()?.instanceId)throw Error('Brake set changed.');
   }
   const id=s.exists()?s.data().instanceId:'';
   if(snapshot.expected!=null&&id!==(snapshot.fittedId||''))throw Error('Fitment changed.');
   if(id){
    const r=doc('upgradeStock',uid,'items',id),u=await tx.get(r);
    if(u.data()?.fittedPlate!==plate||u.data().fittedSlot!==physical||snapshot.expected!=null&&(u.data().health??u.data().condition*1e6)!==snapshot.expected)throw Error('Part changed.');
    tx.update(r,{fittedPlate:'',fittedSlot:''});tx.set(sr,{instanceId:''});
   }
  }
  user();consume?.();
  tx.set(ref,{epoch:old.epoch+1,health:{...old.health,[key]:health},removed,job:'install',source,key,input,output,marker,at:sdk.serverTimestamp()});
 });
 user();
}
