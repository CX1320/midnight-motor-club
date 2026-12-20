import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {modelIds} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';
import {cleanOilStock} from './oil-v1.16.11.mjs';
import {cleanServiceStock,plugLabel,plugLines} from './service-v1.16.19.mjs';
// Game economy: prices are original starter-shop values, not retail quotes.
const MODELS=modelIds;
import {brands} from '../graphics-overhaul/physics/workshop-catalog-v1.16.19.mjs';
import {STOCK,unlocked,engineFamily} from './engine-store-v1.16.12.mjs';
const BASE_PACK_PRICE=120;
// Oil and coolant are shared. Solid parts stack by engine layout.
function packGoods(layout){
 const part=(id,name,kind,type,appearance='')=>({
  id:'shop-'+id+(kind==='coolant'?'':'-'+layout),name,type,collection:'serviceStock',
  fields:{kind,name,condition:100,appearance,modelId:kind==='coolant'?'any':layout}
 });
 return [
  {id:'shop-oil',name:'Budget engine oil',type:'Fluid',collection:'oilStock',fields:{name:'Budget engine oil',volumeLitres:5,condition:100}},
  part('coolant','Budget green coolant','coolant','Fluid'),
  part('filter','Stock air filter','filter','Air filters'),
  part('plug','Stock spark plug set','plug','Spark plugs','normal'),
  part('headgasket','Stock head gasket','headgasket','Head gaskets')
 ];
}
export function shopCatalog(model,venue='town',project={parts:[]}){
 if(!MODELS.includes(model))throw Error('Select your owned car');
 if(venue!=='town')throw Error('Stock parts are only sold at Ripco');
 const packs=Object.entries(STOCK).filter(([id])=>unlocked(model,project,id)).map(([id,name])=>({
  id:'shop-pack-'+id,layout:id,name:name+' service pack',group:'Service consumables',type:'Service packs',
  price:BASE_PACK_PRICE,contents:packGoods(id).map(x=>x.id),
  description:name+' filter, plugs and head gasket, plus 5 L engine oil and coolant.'
  }));
 const singles=packs.flatMap(({layout})=>packGoods(layout).filter(g=>['plug','headgasket'].includes(g.fields.kind)).map(g=>({
  id:g.id,name:STOCK[layout]+' · '+g.name,kind:g.fields.kind,layout,price:g.fields.kind==='plug'?30:35,
  group:'Service consumables',type:g.type
 })));
 return [...packs,...singles];
}
export function plugOffer(model,project,shop,longLife=false){
 if(!Object.hasOwn(brands,shop)||shop==='ripco')throw Error('Invalid plug supplier');
 const layout=engineFamily(model,project?.installed??'stock');
 const count={rotary:4,i4:4,i6:6,v6:6,v8:8}[layout];
 const {unit:cost,tip,line}=plugLines[shop]??{unit:35,tip:'Fine-wire'};
 if(longLife)return {id:'shop-'+shop+'-endurance-'+layout,line:'Endurance',name:brands[shop]+' Endurance · '+STOCK[layout]+' iridium plugs',shopId:shop,
  kind:'plug',layout,group:'Ignition',type:'Spark plugs',price:count*(cost+11),retail:true,massDelta:0,
  description:'Set of '+count+'. Keeps a cleaner spark as the electrodes wear.'};
 return {id:'shop-'+shop+'-'+layout,line,name:line?plugLabel(shop,layout):brands[shop]+' '+STOCK[layout]+' iridium spark plugs',shopId:shop,
  kind:'plug',layout,group:'Ignition',type:'Spark plugs',price:count*cost,retail:true,massDelta:0,
  description:tip+' iridium centre electrode · set of '+count+'.'};
}
export function createShopStore({sdk,db,auth,deadline=p=>p}){
 function verify(uid,model){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');if(!MODELS.includes(model))throw Error('Invalid car model');}
 async function load(uid,model,venue='town',project){
  verify(uid,model);
  const snap=await deadline(sdk.getDocFromServer(sdk.doc(db,'profiles',uid)));
  verify(uid,model);
  if(!snap.exists())throw Error('Player profile unavailable');
  const profile=cleanProfile(snap.data());if(profile.id!==model)throw Error('Owned car changed');
  return {profile,items:shopCatalog(model,venue,project).map(({collection,fields,...item})=>({...item}))};
 }
 async function purchase(uid,model,id,venue='town',expectedPrice){
  verify(uid,model);
  const profileRef=sdk.doc(db,'profiles',uid);
  const result=await deadline(sdk.runTransaction(db,async tx=>{
   verify(uid,model);
   const [snap,engine]=await Promise.all([tx.get(profileRef),tx.get(sdk.doc(db,'engineProjects',uid))]);
   await requireAccess({sdk,db,uid,tx,shop:venue},snap.data());
   const project=engine.exists()?engine.data():undefined;
   const item=venue==='town'?shopCatalog(model,venue,project).find(x=>x.id===id):plugOffer(model,project,venue,id.includes('-endurance-'));
   if(!item)throw Error('Engine type locked');
   if(item.id!==id||expectedPrice!=null&&item.price!==expectedPrice)throw Error('Offer changed');
   const goods=packGoods(item.layout).filter(g=>!item.kind||g.fields?.kind===item.kind);
   if(item.retail){goods[0].id=id;goods[0].fields.name='Iridium spark plug set';}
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
