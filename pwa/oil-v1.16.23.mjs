import {serviceLog,snapshot} from './systems-store-v1.16.23.mjs';
// Starter-car oil servicing. The default is derived ONLY after a successful
// server read proves no oil-service document exists for the owned plate.
const PLATE=/^[A-Z]{3}-[0-9]{3}$/;
const STOCK_ID=/^[A-Za-z0-9_-]{1,128}$/;
export const DAD_OIL_ID='garage-entitlement:dad-oil';
const INITIAL={oilPercent:100,oilCondition:100,source:'initial',stockId:''};
const quality=v=>Number.isInteger(v)&&v>=0&&v<=100;
export function cleanOilState(v){
 if(!v||!quality(v.oilCondition)||!quality(v.oilPercent))throw Error('Invalid oil state');
 const valid=v.oilPercent===0?(v.source==='drain'||v.source==='wear')&&v.oilCondition===0&&v.stockId==='':
  v.source==='wear'&&v.stockId===''||(v.source==='failure'&&v.oilCondition===0&&v.stockId==='')||(v.source==='dad'&&v.oilCondition===0&&v.stockId==='')||(v.source==='stock'&&typeof v.stockId==='string'&&STOCK_ID.test(v.stockId));
 if(!valid)throw Error('Invalid oil state');
 return {oilPercent:v.oilPercent,oilCondition:v.oilCondition,source:v.source,stockId:v.stockId};
}
export function cleanOilStock(id,v){
 if(typeof id!=='string'||!STOCK_ID.test(id)||!v||typeof v.name!=='string'||!v.name.trim()||v.name.length>100||
    !Number.isSafeInteger(v.quantity)||v.quantity<0||!Number.isFinite(v.volumeLitres)||v.volumeLitres<=0||!quality(v.condition))throw Error('Invalid oil stock');
 return {id,name:v.name,quantity:v.quantity,volumeLitres:v.volumeLitres,condition:v.condition,category:'Consumables',type:'Fluid',fluidKind:'Engine oil',source:'oilStock',universal:true};
}
export function createOilStore({sdk,db,auth,deadline=p=>p}){
 function assertAccount(uid,plate){
  if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');
  if(typeof plate!=='string'||!PLATE.test(plate))throw Error('Invalid owned plate');
 }
 function stateOf(snap){return snap.exists()?cleanOilState(snap.data()):{...INITIAL};}
 async function load(uid,plate){
  assertAccount(uid,plate);
  const [snap,inventory,sys,motor]=await deadline(Promise.all([
   sdk.getDocFromServer(sdk.doc(db,'vehicleOil',plate)),
   sdk.getDocsFromServer(sdk.collection(db,'oilStock',uid,'items')),
   sdk.getDocFromServer(sdk.doc(db,'vehicleSystems',plate)),
   sdk.getDocFromServer(sdk.doc(db,'engineProjects',uid))
  ]));
  assertAccount(uid,plate);
  const stock=[];
  for(const item of inventory.docs){try{const valid=cleanOilStock(item.id,item.data());if(valid.quantity>0)stock.push(valid);}catch{}}
  const emulsion=snapshot(sys.data(),motor.data()?.installed??'stock').health.emulsion;
  return {inspection:{...stateOf(snap),coolantInOil:emulsion===0},stock};
 }
 async function operate(uid,plate,action,stockId=''){
  assertAccount(uid,plate);
  if(action!=='drain'&&action!=='fill')throw Error('Invalid oil service action');
  if(action==='fill'&&stockId!==DAD_OIL_ID&&(typeof stockId!=='string'||!STOCK_ID.test(stockId)))throw Error('Select an oil bottle');
  const ref=sdk.doc(db,'vehicleOil',plate);
  const result=await deadline(sdk.runTransaction(db,async tx=>{
   assertAccount(uid,plate);
   const saved=stateOf(await tx.get(ref));
   const log=await serviceLog(tx,sdk,db,plate);
   let inspection,used=null,oilMotor=null;
   if(action==='fill'&&stockId!==DAD_OIL_ID){
    const project=(await tx.get(sdk.doc(db,'engineProjects',uid))).data();
    if(project?.plate&&project.plate!==plate)throw Error('Car changed. Reopen Service.');
    oilMotor=project?.installed??'stock';
   }
   if(action==='drain'){
    if(saved.oilPercent===0)throw Error('Oil already drained');
    inspection={oilPercent:0,oilCondition:0,source:'drain',stockId:''};
   }else{
    if(saved.oilPercent!==0)throw Error('Drain the oil before filling');
    if(stockId===DAD_OIL_ID)inspection={oilPercent:100,oilCondition:0,source:'dad',stockId:''};
    else{
     const stockRef=sdk.doc(db,'oilStock',uid,'items',stockId),snap=await tx.get(stockRef);
     if(!snap.exists())throw Error('Oil bottle not in stock');
     const oil=cleanOilStock(stockId,snap.data());
     if(oil.quantity<1)throw Error('Oil bottle not in stock');
     inspection={oilPercent:100,oilCondition:oil.condition,source:'stock',stockId};
     used={...oil,quantity:oil.quantity-1};
     tx.update(stockRef,{quantity:used.quantity});
    }
   }
   assertAccount(uid,plate);
   log(action==='drain'?'Drained engine oil':'Filled engine oil · '+inspection.oilCondition+'% condition',inspection.oilCondition===100?oilMotor:null);
   tx.set(ref,{...inspection,updatedAt:sdk.serverTimestamp()});
   return {inspection,used};
  }));
  assertAccount(uid,plate);return result;
 }
 return {load,operate};
}
