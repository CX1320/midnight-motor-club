import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {byId,cutLayouts,cutMotors} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {foundPercent,wearLabel,stackChoice} from './wear-v1.16.11.mjs';
import {factoryMotors,factoryField,ALL,pileParts,SETS,complete,drawPart,COMPONENTS,MOTORS,PART_LABELS} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {classifyInventoryPart} from '../graphics-overhaul/physics/part-catalog.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.3.mjs';
export const SALE_PRICE=10;
export const engineDrive=Object.freeze({...factoryField('drive'),ls60:'RWD',...Object.fromEntries(Object.entries(cutMotors).map(([id,c])=>[id,c.drive])),ls:'RWD',coyote:'RWD',barra:'RWD',k24:'FWD',hemi:'RWD',bbf:'RWD',sbf:'RWD'});
export const BLOCK_NOTICE='Remove the fitted block in Fitted Parts before swapping engines.';
export function compatibleDrive(car,engine){
 return ['FWD','RWD','AWD'].includes(car)&&['FWD','RWD','AWD'].includes(engine)
  &&(car!=='FWD'||engine==='FWD');
}
export function canSwap(model,id){
 return id==='stock'||compatibleDrive(STARTER_SPECS[model]?.drive,engineDrive[id]);
}
export function effectiveEngine(model,id){
 return canSwap(model,id)?id:'stock';
}
export const TYPES=Object.freeze({block:'Blocks',crankshaft:'Crankshafts',pistons:'Pistons',rods:'Connecting rods',
 bearings:'Bearings','cylinder-head':'Cylinder heads',cams:'Camshafts','valve-springs':'Valve springs',
 valvetrain:'Valvetrain',radiator:'Radiators','engine-cooling':'Cooling systems'});
export const PRICES=Object.freeze({block:120,crankshaft:80,pistons:60,rods:50,bearings:20,
 'cylinder-head':100,cams:75,'valve-springs':25,valvetrain:45,radiator:40,'engine-cooling':35});
export const tabs=COMPONENTS.map(k=>PART_LABELS[k]);
export function shopTab(item){
 const key=classifyInventoryPart(item)?.componentType;
 return COMPONENTS.includes(key)?PART_LABELS[key]:item.type;
}
export const STOCK=Object.freeze({rotary:'Twin rotor',i4:'4 cylinder',i6:'Straight six',v6:'V6',v8:'V8'});
const swapFamily={...cutLayouts,...factoryField('family'),ls60:'v8',ls:'v8',coyote:'v8',barra:'i6',k24:'i4',hemi:'v8',bbf:'v8',sbf:'v8'};
export function engineFamily(model,id){
 const motor=effectiveEngine(model,id);
 if(motor==='stock')return byId[model]?.layout??(model==='01'?'v6':'i4');
 return swapFamily[motor];
}
const retail=Object.keys(STOCK).flatMap(id=>COMPONENTS.map(key=>id+'/'+key));
function spare(part,revision){
 const [id,key]=part.split('/');
 return {id:'salvage:'+part,part,revision,source:'engineSpare',category:'Engine',
  type:TYPES[key],componentType:key,name:(STOCK[id]??MOTORS[id].name)+' · '+PART_LABELS[key],price:PRICES[key]};
}
// The discovery list is permanent. Spare counts and current swaps can change.
export function unlocked(model,project,layout,component){
 if(!Object.hasOwn(STARTER_SPECS,model)||!Object.hasOwn(STOCK,layout))return false;
 if(engineFamily(model,'stock')===layout)return true;
 // Allow filters, plugs and fluids for the active conversion without
 // creating salvage discoveries or supplying generic internals.
 if(!component&&project.swapBlock&&swapFamily[project.swapBlock.motor]===layout)return true;
 return Object.keys(SETS).some(id=>swapFamily[id]===layout&&
  (project.discovered?.includes(id+'/block')||(component?project.parts.includes(id+'/'+component):complete(project.parts,id))));
}
export function offers(project,model){
 return retail.filter(part=>!part.endsWith('/block')&&unlocked(model,project,...part.split('/'))).map(part=>{
  const [id,key]=part.split('/');
  const type=['radiator','engine-cooling'].includes(key)?'Cooling':
   ['cams','cylinder-head','valve-springs','valvetrain'].includes(key)?'Cylinder head':'Short block';
  return {...spare(part,project.spareRevision??0),group:STOCK[id]+' parts',type,
   description:'New stock spare for '+STOCK[id]+' engines. Stores in the Engine tote.'};
 });
}
function check(ok,message){if(!ok)throw Error(message)}
// Give unfinished builds a steady supply of new parts, even on the last one.
export function drawFind(parts,roll){
 parts=parts.filter(p=>pileParts.includes(p));
 if(parts.length===0)return drawPart(parts,()=>roll);
 if(parts.length===pileParts.length)return parts[Math.floor(parts.length*roll)];
 if(roll<.25)return parts[Math.floor(parts.length*roll*4)];
 return drawPart(parts,()=>(roll-.25)/.75);
}
export function toteSpares(project){
 return Object.entries(project.spares??{}).filter(([,n])=>n>0).map(([part,quantity])=>({
  ...spare(part,project.spareRevision),quantity,canSell:true,
  condition:stackChoice(project,part,quantity).condition,
  notes:retail.includes(part)?'New':'Used'
 }));
}
export function createEngineStore({sdk,db,auth,modelId,random=Math.random}){
 const owner=uid=>check(uid&&auth.currentUser?.uid===uid,'Account changed. Reopen the stand.');
 function validEngine({parts,installed,swapBlock}){
  const built=id=>id==='stock'||(typeof id==='string'&&complete(parts,id));
  if(swapBlock==null)return built(installed);
  // A purchased block changes the active motor, never the salvage ledger.
  return typeof installed==='string'&&Object.hasOwn(MOTORS,installed)&&canSwap(modelId,installed)&&
   swapBlock.motor===installed&&typeof swapBlock.instanceId==='string'&&swapBlock.instanceId.trim()!==''&&
   built(swapBlock.previous);
 }
 function decode(s,plate){
  if(!s.exists())return {plate,parts:[],installed:'stock'};
  const d=s.data();
  check(d.plate===plate&&Array.isArray(d.parts)&&d.parts.every(p=>ALL.includes(p))&&new Set(d.parts).size===d.parts.length&&
   validEngine(d),'Engine inventory unavailable for this car.');
  check(Number.isSafeInteger(d.spareRevision??0)&&Object.entries(d.spares??{}).every(([p,n])=>(d.parts.includes(p)||d.discovered?.includes(p)||retail.includes(p))&&Number.isSafeInteger(n)&&n>=0),'Spare inventory unavailable.');
  // A pre-restriction swap stays collected. Never discard a saved build.
  return {...d,installed:effectiveEngine(modelId,d.installed)};
 }
 return async function action(uid,plate,method='load',id,previous){
  owner(uid);
  const ref=sdk.doc(db,'engineProjects',uid);
  if(method==='load'){
   const doc=await sdk.getDocFromServer(ref);owner(uid);return decode(doc,plate);
  }
  const roll=method==='claim'?random():0;
  const result=await sdk.runTransaction(db,async tx=>{
   owner(uid);const snap=await tx.get(ref),d=decode(snap,plate);owner(uid);
   if(['stand','restore','sellEngine'].includes(method)){
    const {restore}=await import('./restoration-v1.16.17.mjs');
    const result=await restore({sdk,db,tx,ref,uid,plate,d,id,method,previous,prices:PRICES,modelId});
    owner(uid);return result;
   }
   if(method==='begin'){
    // A lost acknowledgement must never restart a server timer. A retry
    // may also arrive after the same request was successfully claimed.
    if(id===d.search&&id)return d;
    if(previous!==undefined&&previous!==(d.search??''))throw Object.assign(Error('Another search started.'),{code:'search-replaced'});
    const search={search:id,startedAt:sdk.serverTimestamp(),claimed:false};
    if(snap.exists())tx.update(ref,{...search,...(d.duplicate!==undefined?{duplicate:''}:{})});
    else tx.set(ref,{...d,...search});
    return;
   }
   const revision=d.spareRevision??0;
   if(method==='claim'){
    if(!id||id!==d.search)throw Object.assign(Error('Another search started.'),{code:'search-replaced'});
    if(d.claimed)return d;
    const part=drawFind(d.parts,roll);
    const change=d.parts.includes(part)?
     {duplicate:part,spares:{...d.spares,[part]:(d.spares?.[part]??0)+1},spareRevision:revision+1}:
     {parts:[...d.parts,part]};
    tx.update(ref,{...change,claimed:true});
    return {...d,...change,claimed:true};
   }
   if(method==='crate'){
    await requireAccess({sdk,db,uid,tx});
    const motor=factoryMotors[id];
    check(motor&&motor.price===previous&&d.plate===plate,'Engine offer changed.');
    check(!d.parts.some(key=>SETS[id].includes(key)),'Already owned. Check the engine stand.');
    const profile=sdk.doc(db,'profiles',uid),player=(await tx.get(profile)).data();
    owner(uid);check(player?.id===modelId&&Number.isSafeInteger(player.cash)&&player.cash>=motor.price,'Check the car and balance.');
    const cash=player.cash-motor.price;
    const next={...d,parts:[...d.parts,...SETS[id]],spareRevision:revision+1};
    tx.set(ref,next);tx.update(profile,{cash});
    return {...next,cash};
   }
   if(method==='sell'||method==='buy'){
    const buying=method==='buy',qty=d.spares?.[id]??0;
    check((buying?retail.includes(id)&&!id.endsWith('/block')&&unlocked(modelId,d,...id.split('/')):(d.parts.includes(id)||d.discovered?.includes(id)||retail.includes(id))&&qty>0)&&revision===previous,'Spare inventory changed.');
    const profile=sdk.doc(db,'profiles',uid),player=await tx.get(profile);
    owner(uid);check(player.exists()&&Number.isFinite(player.data().cash),'Balance unavailable.');
    const cash=player.data().cash+(buying?-PRICES[id.split('/')[1]]:SALE_PRICE);
    check(cash>=0,'Not enough cash.');
    const change={spares:{...d.spares,[id]:qty+(buying?1:-1)},tradedPart:id,spareRevision:revision+1};
    if(!buying&&d.spareGrades?.[id]?.[qty]!=null){
     const grades={...d.spareGrades[id]};delete grades[qty];
     change.spareGrades={...d.spareGrades,[id]:grades};
    }
    if(snap.exists())tx.update(ref,change);
    else tx.set(ref,{...d,search:'',claimed:true,...change});
    tx.update(profile,{cash});
    return {...d,...change,cash};
   }
   check(!d.swapBlock,BLOCK_NOTICE);
   // 'stock' remains the compatibility lookup for the original motor.
   // An empty bay is explicit and never counts as a running stock engine.
   if(method==='remove'){
    check(!d.emptyBay&&previous===d.installed,'Engine changed. Reopen the stand.');
    const saved=(await tx.get(sdk.doc(db,'raceworks',plate))).data();
    const fuelling={...d.fuelling},fuel=saved?.work?.['fuel-'+previous];
    if(previous!=='stock'&&fuel)fuelling[previous]=fuel;
    const next={...d,installed:'stock',emptyBay:true,fuelling};
    tx.set(ref,next);return next;
   }
   check(d.emptyBay===true,'Remove the fitted engine at the engine stand first.');
   check(method==='fit'&&(id==='stock'||complete(d.parts,id)),'Collect all the parts before swapping.');
   check(canSwap(modelId,id),'This engine does not fit the car’s drivetrain.');
   check(id==='stock'||!Object.values(d.parked??{}).some(p=>(p.swapBlock?.previous??p.installed)===id),'Engine fitted in another car.');

   check(d.installed===previous,'Engine changed on another device. Reopen the stand.');
   // The stand is shared across the fleet. Move a converted donor's fuel
   // setting with it. Each original engine keeps its own plate's setting.
   const job=sdk.doc(db,'raceworks',plate),saved=(await tx.get(job)).data();
   const work={...saved?.work},fuelling={...d.fuelling};
   if(d.installed!=='stock'&&work['fuel-'+d.installed])fuelling[d.installed]=work['fuel-'+d.installed];
   if(id!=='stock'&&fuelling[id]&&work['fuel-'+id]!==fuelling[id]){
    work['fuel-'+id]=fuelling[id];
    tx.set(job,{...saved,work});
   }
   tx.update(ref,{installed:id,emptyBay:false,fuelling});
   return {...d,installed:id,emptyBay:false,fuelling};
  });
  owner(uid);return result;
 };
}
export {wearLabel};
export {partNote,illustrate} from './part-guide-v1.16.2.mjs';

export {vehicleMass,kgText} from '../graphics-overhaul/physics/part-mass-v1.16.16.mjs';
