import {cleanProfile} from './profile-v1.3.19.mjs';
import {cleanOilStock} from './oil-v1.3.19.mjs';
import {cleanServiceStock} from './service-v1.3.19.mjs';
// Game economy: prices are original starter-shop values, not retail quotes.
const MODELS=['01','02','03'];
const PACK_ID='shop-pack';
export function shopCatalog(model){
 if(!MODELS.includes(model))throw Error('Select your owned car');
 const part=(id,name,price,kind,type,modelId=model,appearance='')=>({
  id: 'shop-'+id+(modelId==='any'?'':'-'+modelId),name,price,type,collection:'serviceStock',
  fields:{kind,name,condition:100,appearance,modelId}
 });
 const items=[
  {id:'shop-oil',name:'Budget engine oil',price:30,type:'Fluid',collection:'oilStock',fields:{name:'Budget engine oil',volumeLitres:5,condition:100}},
  part('coolant','Budget green coolant',20,'coolant','Fluid','any'),
  part('filter','Stock air filter',20,'filter','Air filters'),
  part('plug','Stock spark plug set',28,'plug','Spark plugs',model,'normal'),
  part('headgasket','Stock head gasket',45,'headgasket','Head gaskets'),
  part('oilfilter','Stock oil filter',12,'oilfilter','Oil filters'),
  part('fuelfilter','Stock fuel filter',15,'fuelfilter','Fuel filters'),
  part('brakefluid','Budget brake fluid',15,'brakefluid','Fluid','any')
 ];
 const pack={id:PACK_ID,name:'Consumables Pack',price:120,type:'Service packs',contents:items.slice(0,5).map(x=>x.id),description:'Engine oil, coolant, stock air filter, spark plug set and stock head gasket.'};
 return [pack,...items];
}
export function createShopStore({sdk,db,auth,deadline=p=>p}){
 function verify(uid,model){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');if(!MODELS.includes(model))throw Error('Invalid car model');}
 async function load(uid,model){
  verify(uid,model);
  const snap=await deadline(sdk.getDocFromServer(sdk.doc(db,'profiles',uid)));
  verify(uid,model);
  if(!snap.exists())throw Error('Player profile unavailable');
  const profile=cleanProfile(snap.data());if(profile.id!==model)throw Error('Owned car changed');
  return {profile,items:shopCatalog(model).map(({collection,fields,...item})=>({...item}))};
 }
 async function purchase(uid,model,id){
  verify(uid,model);
  const catalog=shopCatalog(model),item=catalog.find(x=>x.id===id);
  if(!item)throw Error('Item not available for your car');
  const goods=item.contents?item.contents.map(i=>catalog.find(x=>x.id===i)):[item];
  const profileRef=sdk.doc(db,'profiles',uid);
  const result=await deadline(sdk.runTransaction(db,async tx=>{
   verify(uid,model);
   const snap=await tx.get(profileRef);
   if(!snap.exists())throw Error('Player profile unavailable');
   const profile=cleanProfile(snap.data());
   if(profile.id!==model)throw Error('Owned car changed');
   if(profile.cash<item.price)throw Error('Not enough cash');
   // Firestore requires all reads before the first write.
   const refs=goods.map(g=>sdk.doc(db,g.collection,uid,'items',g.id));
   const saved=await Promise.all(refs.map(ref=>tx.get(ref)));
   const next=goods.map((g,i)=>{
    const old=saved[i].exists()?saved[i].data():null;
    if(old&&(!Number.isSafeInteger(old.quantity)||old.quantity<0||old.quantity>=1000000||Object.entries(g.fields).some(([k,v])=>old[k]!==v)))throw Error('Stock record needs attention');
    return {...g.fields,quantity:(old?.quantity??0)+1,purchasedAt:sdk.serverTimestamp()};
   });
   const stock=goods.map((g,i)=>g.collection==='oilStock'?cleanOilStock(g.id,next[i]):cleanServiceStock(g.id,next[i]));
   verify(uid,model);
   tx.update(profileRef,{cash:profile.cash-item.price,shopPurchase:item.id,shopPurchaseAt:sdk.serverTimestamp()});
   refs.forEach((ref,i)=>tx.set(ref,next[i]));
   return {profile:{...profile,cash:profile.cash-item.price},stock,item:{id:item.id,name:item.name,price:item.price}};
  }));
  verify(uid,model);return result;
 }
 return {load,purchase};
}
