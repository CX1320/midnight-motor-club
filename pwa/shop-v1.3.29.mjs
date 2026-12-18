import {cleanProfile} from './profile-v1.3.29.mjs';
import {cleanOilStock} from './oil-v1.3.29.mjs';
import {cleanServiceStock} from './service-v1.3.29.mjs';
// Game economy: prices are original starter-shop values, not retail quotes.
const MODELS=['01','02','03'];
const PACK_ID='shop-pack',PIT_PACK_ID='pit-pack',BASE_PACK_PRICE=120;
export function venuePrice(price,venue='town'){
 if(!Number.isSafeInteger(price)||price<0||price>1e9||!['town','pits'].includes(venue))throw Error('Invalid shop price or venue');
 return venue==='pits'?Math.ceil(price*11/10):price;
}
// The five delivered items share account-wide stock IDs, independent of car.
function packGoods(){
 const part=(id,name,kind,type,appearance='')=>({
  id:'shop-'+id,name,type,collection:'serviceStock',
  fields:{kind,name,condition:100,appearance,modelId:'any'}
 });
 return [
  {id:'shop-oil',name:'Budget engine oil',type:'Fluid',collection:'oilStock',fields:{name:'Budget engine oil',volumeLitres:5,condition:100}},
  part('coolant','Budget green coolant','coolant','Fluid'),
  part('filter','Stock air filter','filter','Air filters'),
  part('plug','Stock spark plug set','plug','Spark plugs','normal'),
  part('headgasket','Stock head gasket','headgasket','Head gaskets')
 ];
}
export function shopCatalog(model,venue='town'){
 if(!MODELS.includes(model))throw Error('Select your owned car');
 return [{id:venue==='pits'?PIT_PACK_ID:PACK_ID,name:'Consumables Pack',price:venuePrice(BASE_PACK_PRICE,venue),type:'Service packs',
  contents:packGoods().map(x=>x.id),
  description:'Universal fitment: 5 L engine oil, coolant, stock air filter, spark plug set and stock head gasket.'}];
}
export function createShopStore({sdk,db,auth,deadline=p=>p}){
 function verify(uid,model){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');if(!MODELS.includes(model))throw Error('Invalid car model');}
 async function load(uid,model,venue='town'){
  verify(uid,model);
  const snap=await deadline(sdk.getDocFromServer(sdk.doc(db,'profiles',uid)));
  verify(uid,model);
  if(!snap.exists())throw Error('Player profile unavailable');
  const profile=cleanProfile(snap.data());if(profile.id!==model)throw Error('Owned car changed');
  return {profile,items:shopCatalog(model,venue).map(({collection,fields,...item})=>({...item}))};
 }
 async function purchase(uid,model,id,venue='town'){
  verify(uid,model);
  const catalog=shopCatalog(model,venue),item=catalog.find(x=>x.id===id);
  if(!item)throw Error('Item not available for your car');
  const goods=packGoods();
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
