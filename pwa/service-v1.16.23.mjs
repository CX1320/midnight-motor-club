import {serviceLog} from './systems-store-v1.16.23.mjs';
import {stockLimit,validOffset} from '../graphics-overhaul/physics/ignition-range-v1.16.7.mjs';
import {modelIds} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {STOCK,engineFamily} from './engine-store-v1.16.11.mjs';
// Persistent coolant, filter, and plug servicing for the registered starter.
// An absent record is an original full/clean/fitted component, after a server read.
const KINDS=['coolant','filter','plug'];
const PLATE=/^[A-Z]{3}-[0-9]{3}$/;
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const MODELS=modelIds;
const APPEARANCES=['normal','carbon-fouled','oil-fouled','overheated','worn','ash-fouled'];
const CLEANABLE=['carbon-fouled','oil-fouled','ash-fouled'];
// Timing is an in-game offset from the engine's unchanged stock calibration.
export const validTimingOffset=validOffset;
export const DEFAULT_PLUG_GAP=100; // hundredths of a millimetre; provisional game setting
// Brand-independent game heat scale: 1 coldest, 5 standard, 9 hottest.
export const DEFAULT_PLUG_HEAT=5;
export const validPlugHeat=v=>Number.isInteger(v)&&v>=1&&v<=9;
export const validPlugGap=v=>Number.isInteger(v)&&v>=40&&v<=150&&v%5===0;
export const isIridium=id=>/^(shop-(rookline|vanta|overpass|raceworks)-|returned-[A-Z]{3}-[0-9]{3}-iridium-)/.test(id);
// Service stock is stacked by engine layout. Keep supplier identity on
// takeoffs without changing saved document fields or historic generic IDs.
export const plugLines={
 rookline:{brand:'Rookline',line:'Firefly I6',tip:'0.6 mm',unit:18,retention:.34},
 vanta:{brand:'Vanta',line:'Arcflash I5',tip:'0.5 mm',unit:22,retention:.38},
 overpass:{brand:'Overpass',line:'Bluewire I4',tip:'0.4 mm',unit:26,retention:.36}
};
export const plugSupplier=id=>/^(?:shop-|returned-[A-Z]{3}-[0-9]{3}-iridium-)(rookline|vanta|overpass)-/.exec(id)?.[1];
export const endurance=id=>isIridium(id)&&/-endurance-/.test(id);
export function iridiumReturn(plate,id,token){
 const shop=plugSupplier(id);
 return 'returned-'+plate+'-iridium-'+(shop?shop+'-':'')+(endurance(id)?'endurance-':'')+token;
}
export function plugLabel(shop,layout){
 const p=plugLines[shop];
 return p.brand+' '+p.line+' · '+(STOCK[layout]??layout)+' '+p.tip+' iridium plugs';
}
const quality=v=>Number.isInteger(v)&&v>=0&&v<=100;
const validId=id=>typeof id==='string'&&ID.test(id);
export function initialComponent(kind){
 if(!KINDS.includes(kind))throw Error('Unknown component');
 return {installed:true,condition:100,appearance:kind==='plug'?'normal':'',action:'initial',stockId:''};
}
export function cleanComponent(kind,d){
 if(!KINDS.includes(kind)||!d||typeof d.installed!=='boolean'||!quality(d.condition)||typeof d.stockId!=='string')throw Error('Invalid component state');
 if(kind==='coolant'&&(!quality(d.quality??100)||!Number.isSafeInteger(d.revision??0)||d.installed!==(d.condition>0)||d.appearance!==''))throw Error('Invalid coolant state');
 if(kind==='filter'&&(d.appearance!==''||(!d.installed&&d.condition!==0)))throw Error('Invalid filter state');
 if(kind==='plug'&&(d.installed?!APPEARANCES.includes(d.appearance):d.appearance!==''||d.condition!==0))throw Error('Invalid plug state');
 // States written by service actions; future wear tracking can extend these actions.
 const actions={coolant:['drain','fill'],filter:['remove','fit','new'],plug:['fit','clean','new']};
 if(!actions[kind].includes(d.action)&&d.action!=='wear')throw Error('Invalid component action');
 if((['fill','fit','remove'].includes(d.action)||d.action==='clean'&&isIridium(d.stockId))?!validId(d.stockId):d.stockId!=='')throw Error('Invalid component stock reference');
 return {...(kind==='coolant'?{quality:d.quality??100,revision:d.revision??0}:{}),installed:d.installed,condition:d.condition,appearance:d.appearance,action:d.action,stockId:d.stockId};
}
const STOCK_TYPES={coolant:'Fluid',filter:'Air filters',plug:'Spark plugs',headgasket:'Head gaskets',oilfilter:'Oil filters',fuelfilter:'Fuel filters',brakefluid:'Fluid'};
export function cleanServiceStock(id,d){
 if(!validId(id)||!d||!Object.hasOwn(STOCK_TYPES,d.kind)||typeof d.name!=='string'||!d.name.trim()||d.name.length>100||!Number.isSafeInteger(d.quantity)||d.quantity<0||!quality(d.condition))throw Error('Invalid service stock');
 const layout=Object.hasOwn(STOCK,d.modelId)?d.modelId:null;
 const kind=d.kind,fluid=['coolant','brakefluid'].includes(kind);
 if(fluid?(d.modelId!=='any'||d.condition!==100||d.appearance!==''):(!(d.modelId==='any'||layout||MODELS.includes(d.modelId))||(kind==='plug'?!APPEARANCES.includes(d.appearance):d.appearance!=='')))throw Error('Invalid part fitment or condition');
 const shop=kind==='plug'&&layout&&plugSupplier(id);
 const label=endurance(id)?{line:'Endurance',name:(plugLines[shop]?.brand??'C&S')+' Endurance · '+STOCK[layout]+' iridium plugs'}:shop?{line:plugLines[shop].line,name:plugLabel(shop,layout)}:{};
 return {id:'service:'+id,stockId:id,name:(layout?STOCK[layout]+' · ':'')+(isIridium(id)?'Iridium spark plug set':d.name),quantity:d.quantity,condition:d.condition,appearance:d.appearance,kind,category:'Consumables',type:STOCK_TYPES[kind],...(fluid?{fluidKind:kind==='coolant'?'Coolant':'Brake fluid',universal:true}:layout?{layout}:d.modelId==='any'?{universal:true}:{modelId:d.modelId}),source:'serviceStock',...label};
}
export function inspectPlug({installed,condition,appearance,stockId}){
 const p=plugLines[plugSupplier(stockId)];
 const identity=endurance(stockId)?{endurance:true,shopId:plugSupplier(stockId)??'raceworks',line:'Endurance',name:(p?.brand??'C&S')+' Endurance iridium plugs'}:p?{shopId:plugSupplier(stockId),line:p.line,name:p.brand+' '+p.line+' · '+p.tip+' iridium plugs'}:/^shop-raceworks-/.test(stockId)?{shopId:'raceworks'}:/^shop-ripco-/.test(stockId)?{shopId:'ripco'}:{};
 return {installed,condition,appearance,...(isIridium(stockId)?{iridium:true}:{}),...identity};
}
export function componentInspection(parts){
 return {coolantPercent:parts.coolant.condition,coolantQuality:parts.coolant.quality??100,coolantRevision:parts.coolant.revision??0,filter:{installed:parts.filter.installed,condition:parts.filter.condition},sparkPlug:inspectPlug(parts.plug)};
}
export function createServiceStore({sdk,db,auth,deadline=p=>p,newId=()=>crypto.randomUUID()}){
 function check(uid,plate,modelId){
  if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');
  if(typeof plate!=='string'||!PLATE.test(plate)||!MODELS.includes(modelId))throw Error('Invalid registered vehicle');
 }
 function stateOf(kind,snap){return snap.exists()?cleanComponent(kind,snap.data()):initialComponent(kind);}
 const componentRef=(plate,kind)=>sdk.doc(db,'vehicleService',plate,'items',kind);
 const stockRef=(uid,id)=>sdk.doc(db,'serviceStock',uid,'items',id);
 async function load(uid,plate,modelId){
  check(uid,plate,modelId);
  const [inventory,...parts]=await deadline(Promise.all([sdk.getDocsFromServer(sdk.collection(db,'serviceStock',uid,'items')),...KINDS.map(kind=>sdk.getDocFromServer(componentRef(plate,kind)))]));
  check(uid,plate,modelId);
  const stock=[];
  for(const item of inventory.docs){try{const part=cleanServiceStock(item.id,item.data());if(part.quantity>0)stock.push(part);}catch{}}
  return {inspection:componentInspection(Object.fromEntries(KINDS.map((kind,i)=>[kind,stateOf(kind,parts[i])]))),stock};
 }
 async function operate(uid,plate,modelId,kind,action,id='',expected=null){
  check(uid,plate,modelId);
  const allowed={coolant:['drain','fill'],filter:['remove','fit'],plug:['clean','fit']};
  if(!allowed[kind]?.includes(action))throw Error('Invalid service action');
  if(['fill','fit'].includes(action)&&!validId(id))throw Error('Select a compatible part');
  const token=action==='remove'||action==='fit'?newId():'';
 const issued=token?'returned-'+plate+'-'+token:'';
  const ref=componentRef(plate,kind);
  const result=await deadline(sdk.runTransaction(db,async tx=>{
   check(uid,plate,modelId);
   const saved=stateOf(kind,await tx.get(ref));
   const log=await serviceLog(tx,sdk,db,plate);
   if(expected!=null&&(saved.installed?saved.condition:0)!==expected)throw Error('Condition changed.');
   const returnedId=kind==='plug'&&isIridium(saved.stockId)&&issued?iridiumReturn(plate,saved.stockId,token):issued;
   let next,returned=null,used=null;
   if(action==='drain'){
    if(saved.condition===0)throw Error('Coolant already drained');
    next={installed:false,condition:0,appearance:'',action,stockId:''};
   }else if(action==='remove'){
    if(!saved.installed)throw Error('No filter fitted');
    const partRef=stockRef(uid,returnedId);
    if((await tx.get(partRef)).exists())throw Error('Returned part already exists');
    const original=saved.stockId?(await tx.get(stockRef(uid,saved.stockId))).data()?.modelId:null;
    const part={kind:'filter',name:'Removed air filter',quantity:1,condition:saved.condition,appearance:'',
     modelId:Object.hasOwn(STOCK,original)?original:modelId};
    next={installed:false,condition:0,appearance:'',action,stockId:returnedId};
    returned=cleanServiceStock(returnedId,part);tx.set(partRef,part);
   }else if(action==='clean'){
    if(!saved.installed||!CLEANABLE.includes(saved.appearance))throw Error('Only fouled plugs can be cleaned');
    next={...saved,appearance:'normal',action,stockId:isIridium(saved.stockId)?saved.stockId:''};
   }else{
    if(kind==='coolant'&&saved.condition!==0)throw Error('Drain coolant before filling');
    const partRef=stockRef(uid,id),snap=await tx.get(partRef);
    if(!snap.exists())throw Error('Part not in stock');
    const part=cleanServiceStock(id,snap.data());
    if(part.layout){
     const motor=await tx.get(sdk.doc(db,'engineProjects',uid));
     if(part.layout!==engineFamily(modelId,motor.exists()?motor.data().installed:'stock'))throw Error('Different engine type');
    }
    if(expected!=null&&part.condition<=expected)throw Error('No better spare.');
    if(part.kind!==kind||part.quantity<1||(part.modelId&&part.modelId!==modelId))throw Error('Part not compatible or in stock');
    next={installed:true,condition:part.condition,appearance:part.appearance,action,stockId:id};
    if(action==='fit'&&saved.installed){
     const prior=saved.stockId?(await tx.get(stockRef(uid,saved.stockId))).data()?.modelId:null;
     const old={kind,name:kind==='plug'?'Removed spark plugs':'Removed air filter',quantity:1,condition:saved.condition,appearance:saved.appearance,modelId:Object.hasOwn(STOCK,prior)?prior:modelId};
     const outgoing=stockRef(uid,returnedId);
     if((await tx.get(outgoing)).exists())throw Error('Part already returned');
     returned=cleanServiceStock(returnedId,old);tx.set(outgoing,old);next.returnId=returnedId;
    }
    used={...part,quantity:part.quantity-1};tx.update(partRef,{quantity:used.quantity});
   }
   if(kind==='coolant')Object.assign(next,{quality:next.installed?100:0,revision:(saved.revision??0)+1});
   log(({coolant:'Coolant',plug:'Spark plugs',filter:'Air filter'})[kind]+' · '+action);
   check(uid,plate,modelId);tx.set(ref,{...next,updatedAt:sdk.serverTimestamp()});
   return {kind,state:next,returned,used};
  }));
  check(uid,plate,modelId);return result;
 }
 async function loadPlugSettings(uid,plate,modelId){
  check(uid,plate,modelId);
  const ref=sdk.doc(db,'vehiclePlugGap',plate);
  const saved=await deadline(sdk.getDocFromServer(ref));
  check(uid,plate,modelId);
  const data=saved.exists()?saved.data():null;
  const gap=data?data.gap:DEFAULT_PLUG_GAP;
  const heatRange=data&&Object.hasOwn(data,'heatRange')?data.heatRange:DEFAULT_PLUG_HEAT;
  if(!validPlugGap(gap)||!validPlugHeat(heatRange))throw Error('Invalid saved spark plug settings');
  return {gap,heatRange};
 }
 async function savePlugSettings(uid,plate,modelId,gap,heatRange){
  check(uid,plate,modelId);
  if(!validPlugGap(gap))throw Error('Invalid spark gap');
  if(!validPlugHeat(heatRange))throw Error('Invalid plug heat range');
  const ref=sdk.doc(db,'vehiclePlugGap',plate);
  await deadline(sdk.runTransaction(db,async tx=>{
   check(uid,plate,modelId);
   if(!stateOf('plug',await tx.get(componentRef(plate,'plug'))).installed)throw Error('No spark plugs fitted');
   tx.set(ref,{gap,heatRange,updatedAt:sdk.serverTimestamp()});
  }));
  check(uid,plate,modelId);return {gap,heatRange};
 }
 async function loadTiming(uid,plate,modelId){
  check(uid,plate,modelId);
  const snap=await deadline(sdk.getDocFromServer(sdk.doc(db,'vehicleTune',plate)));
  check(uid,plate,modelId);
  const timing=snap.exists()?snap.data().ignitionTimingOffset:0;
  if(!validTimingOffset(timing))throw Error('Invalid saved timing');
  return timing;
 }
 async function saveTiming(uid,plate,modelId,timing){
  check(uid,plate,modelId);
  if(!validTimingOffset(timing))throw Error('Invalid timing offset');
  await deadline(sdk.runTransaction(db,async tx=>{
   if(Math.abs(timing)>stockLimit){
    const build=await tx.get(sdk.doc(db,'raceworks',plate));
    if(build.data()?.work?.ecu!==1)throw Error('Fit an ECU at C&S to adjust timing beyond ±'+stockLimit+'°.');
   }
   check(uid,plate,modelId);
   tx.set(sdk.doc(db,'vehicleTune',plate),{ignitionTimingOffset:timing,updatedAt:sdk.serverTimestamp()});
  }));
  check(uid,plate,modelId);return timing;
 }
 return {load,operate,loadPlugSettings,savePlugSettings,loadTiming,saveTiming};
}
