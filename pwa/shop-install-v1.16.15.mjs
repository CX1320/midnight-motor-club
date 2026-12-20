import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {createEngineStore,PRICES,engineFamily} from './engine-store-v1.16.15.mjs';
import {createServiceStore} from './service-v1.16.11.mjs';
import {createShopStore} from './ripco-v1.16.15.mjs';
import {installEnginePart} from './wear-v1.16.11.mjs';
import {createPerformanceStore} from './performance-store-v1.16.15.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';

// The local store exposes staged writes to subsequent reads. Scope the normal
// supplier and fitting actions to the same transaction so either both succeed
// or the complete order (including labour) is discarded.
export async function buyAndInstall({sdk,auth,db,uid,modelId,plate},item,shop,snapshot){
 const check=(v,msg='Order changed. Reopen the shop.')=>{if(!v)throw Error(msg)};
 const receipt=crypto.randomUUID(),fee=Math.ceil(item.price/10);
 check(Number.isSafeInteger(item.price)&&item.price>0);
 return sdk.runTransaction(db,async tx=>{
  const wallet=sdk.doc(db,'profiles',uid),car=sdk.doc(db,'starterVehicles',uid);
  await requireAccess({sdk,db,uid,tx,shop});
  const before=cleanProfile((await tx.get(wallet)).data());
  check(auth.currentUser?.uid===uid&&before.id===modelId&&(await tx.get(car)).data()?.plate===plate);
  check(before.cash>=item.price+fee,'Not enough cash for installation.');
  const local={...sdk,runTransaction:(_,fn)=>fn(tx),getDocFromServer:ref=>tx.get(ref)};
  const ctx={sdk:local,db,auth,uid,plate,modelId};
  const project=(await tx.get(sdk.doc(db,'engineProjects',uid))).data()??{installed:'stock',parts:[]};
  if(item.crate||item.blockMotor)check(project.emptyBay===true&&!project.swapBlock,'Remove the fitted engine or C&S block first.');
  if(item.crate){
   check(shop==='raceworks'&&item.id==='crate-'+item.crate);
   const store=createEngineStore(ctx);
   await store(uid,plate,'crate',item.crate,item.price);
   await store(uid,plate,'fit',item.crate,project.installed);
  }else if(item.source==='engineSpare'){
   check(shop==='ripco'&&PRICES[item.componentType]===item.price&&item.part===engineFamily(modelId,project.installed)+'/'+item.componentType,'Different engine type.');
   const next=await createEngineStore(ctx)(uid,plate,'buy',item.part,item.revision);
   await installEnginePart({...ctx,snapshot,item:{...item,condition:100,revision:next.spareRevision}});
  }else if(item.kind==='plug'||item.kind==='headgasket'){
   const sale=await createShopStore(ctx).purchase(uid,modelId,item.id,shop==='ripco'?'town':shop,item.price);
   const part=sale.stock[0];check(part.kind===item.kind&&sale.stock.length===1);
   if(item.kind==='plug')await createServiceStore(ctx).operate(uid,plate,modelId,'plug','fit',part.stockId);
   else await installEnginePart({...ctx,item:part,snapshot});
  }else{
   const store=createPerformanceStore(ctx);
   await store.purchase(uid,{id:item.id,expectedPrice:item.price,shop,instanceId:receipt});
   await store.fit(uid,plate,receipt);
  }
  const after=cleanProfile((await tx.get(wallet)).data());
  check(auth.currentUser?.uid===uid&&after.cash===before.cash-item.price);
  tx.update(wallet,{cash:after.cash-fee});
  return {...after,cash:after.cash-fee};
 });
}
