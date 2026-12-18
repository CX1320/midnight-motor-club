// Owner stock and fitted slots are transactionally paired by Firestore rules.
import {cleanProfile} from './profile-v1.3.29.mjs';
import {CATALOG_BY_ID,SHOPS,fits,pitPrice} from '../graphics-overhaul/physics/performance-catalog.mjs';
const instancePattern=/^[A-Za-z0-9_-]{16,80}$/;
const validInstance=id=>typeof id==='string'&&instancePattern.test(id);
const cleanOffer=(id,data)=>{
 const p=CATALOG_BY_ID.get(id);
 if(!p||data?.price!==p.price||data.slot!==p.slot||data.shopId!==p.shopId||data.enabled!==true||data.initialCondition!==100||!p.fitmentModelIds.every(m=>data.fitmentModelIds?.includes(m))||!p.fitmentTransmissions.every(t=>data.fitmentTransmissions?.includes(t)))return null;
 return p;
};
const ensure=(b,m)=>{if(!b)throw Error(m);};
const readStock=(id,d)=>{ensure(validInstance(id)&&CATALOG_BY_ID.has(d.catalogId)&&Number.isInteger(d.condition)&&d.condition>=0&&d.condition<=100&&typeof d.fittedPlate==='string'&&typeof d.fittedSlot==='string','Invalid part record');return {...CATALOG_BY_ID.get(d.catalogId),...d,id,quantity:1,source:'upgradeStock'};};
const stockPrices={filter:30,plug:40};
export function createPerformanceStore({sdk,db,auth,deadline=p=>p}){
 const doc=(...p)=>sdk.doc(db,...p),get=ref=>sdk.getDocFromServer(ref);
 const check=uid=>ensure(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const stock=(u,id)=>doc('upgradeStock',u,'items',id),slot=(plate,s)=>doc('vehicleBuilds',plate,'slots',s),prof=u=>doc('profiles',u),catalog=id=>doc('partsCatalog',id);
 const service=(plate,kind)=>doc('vehicleService',plate,'items',kind);
 const profile=snap=>{ensure(snap.exists(),'Profile unavailable');return cleanProfile(snap.data());};
 async function load(uid,plate,{includeCatalog=false,pits=false}={}){
  check(uid);
  const requests=[get(prof(uid)),sdk.getDocsFromServer(sdk.collection(db,'upgradeStock',uid,'items'))];
  if(includeCatalog)requests.push(sdk.getDocsFromServer(sdk.collection(db,'partsCatalog')));
  if(pits)requests.push(Promise.all(Object.keys(stockPrices).map(async kind=>({kind,snap:await get(service(plate,kind))}))));
  const [ps,ss,...extra]=await deadline(Promise.all(requests));check(uid);
  const p=profile(ps),inventory=ss.docs.map(s=>readStock(s.id,s.data())),fitted=inventory.filter(x=>x.fittedPlate===plate);
  const offers=includeCatalog?extra.shift().docs.map(s=>cleanOffer(s.id,s.data())).filter(x=>x&&fits(x,p.id,p.transmission)):[];
  const replacements=pits?[...fitted.filter(x=>x.condition===0).map(x=>({...x,id:x.id,price:pitPrice(x.price),type:'Failed fitted parts',description:'Exact fitted replacement · 10% track surcharge'})),...extra[0].filter(({snap})=>snap.exists()&&snap.data().installed===true&&snap.data().condition===0).map(({kind})=>({id:'factory-'+kind,kind,name:kind==='filter'?'Stock air filter':'Stock spark plug set',price:pitPrice(stockPrices[kind]),type:'Failed fitted parts',description:'Exact stock replacement · 10% track surcharge'}))]:[];
  return {profile:p,inventory,fitted,offers,replacements};
 }
 async function purchase(uid,{id,expectedPrice,shop,instanceId=crypto.randomUUID()}){
  check(uid);ensure(validInstance(instanceId)&&Object.hasOwn(SHOPS,shop),'Invalid purchase');
  return deadline(sdk.runTransaction(db,async tx=>{
   check(uid);const [ps,cs,ss]=await Promise.all([tx.get(prof(uid)),tx.get(catalog(id)),tx.get(stock(uid,instanceId))]);
   const p=profile(ps);ensure(cs.exists(),'Catalogue unavailable');const c=cleanOffer(id,cs.data());
   ensure(c&&fits(c,p.id,p.transmission)&&c.shopId===shop&&c.price===expectedPrice,'Offer changed');
   if(ss.exists()){const prior=readStock(instanceId,ss.data());ensure(prior.catalogId===id&&prior.paidPrice===expectedPrice,'Purchase ID already used');return {profile:p};}
   ensure(p.cash>=c.price,'Not enough cash');const t=sdk.serverTimestamp();
   check(uid);tx.update(prof(uid),{cash:p.cash-c.price,upgradePurchaseId:instanceId,upgradePurchaseAt:t});
   tx.set(stock(uid,instanceId),{catalogId:id,condition:100,paidPrice:c.price,purchasedAt:t,fittedPlate:'',fittedSlot:''});
   return {profile:{...p,cash:p.cash-c.price}};
  }));
 }
 async function fit(uid,plate,id,remove=false){
  check(uid);ensure(validInstance(id),'Invalid part');
  await deadline(sdk.runTransaction(db,async tx=>{
   check(uid);const [ps,ss]=await Promise.all([tx.get(prof(uid)),tx.get(stock(uid,id))]);const p=profile(ps);
   ensure(ss.exists(),'Part unavailable');const item=readStock(id,ss.data());ensure(fits(item,p.id,p.transmission),'Part does not fit');
   const sr=slot(plate,item.slot),current=await tx.get(sr),old=current.exists()?current.data().instanceId:'';
   if(remove){ensure(old===id&&item.fittedPlate===plate&&item.fittedSlot===item.slot,'Part is not fitted');tx.update(stock(uid,id),{fittedPlate:'',fittedSlot:''});tx.set(sr,{instanceId:''});return;}
   ensure(item.fittedPlate===''&&item.fittedSlot===''&&item.condition>0,'Part unavailable or failed');
   if(old){const prev=await tx.get(stock(uid,old));ensure(prev.exists()&&prev.data().fittedPlate===plate&&prev.data().fittedSlot===item.slot,'Fitted part record unavailable');tx.update(stock(uid,old),{fittedPlate:'',fittedSlot:''});}
   check(uid);tx.update(stock(uid,id),{fittedPlate:plate,fittedSlot:item.slot});tx.set(sr,{instanceId:id});
  }));
  check(uid);return load(uid,plate);
 }
 async function replace(uid,plate,id,expectedPrice){
  check(uid);const factory=id.startsWith('factory-'),kind=factory?id.slice(8):'';
  ensure(factory?Object.hasOwn(stockPrices,kind):validInstance(id),'Invalid replacement');
  return deadline(sdk.runTransaction(db,async tx=>{
   check(uid);const pr=prof(uid),ref=factory?service(plate,kind):stock(uid,id);
   const [ps,ss]=await Promise.all([tx.get(pr),tx.get(ref)]);const p=profile(ps);ensure(ss.exists(),'Part not fitted');
   const d=ss.data();let price;ensure(d.condition===0,'Part is not failed');
   if(factory){ensure(d.installed===true,'Part not fitted');price=pitPrice(stockPrices[kind]);}
   else{const item=readStock(id,d);ensure(item.fittedPlate===plate&&item.fittedSlot===item.slot,'Part not fitted');const [cs,sr]=await Promise.all([tx.get(catalog(item.catalogId)),tx.get(slot(plate,item.slot))]);ensure(cs.exists()&&cleanOffer(item.catalogId,cs.data())&&sr.exists()&&sr.data().instanceId===id,'Replacement unavailable');price=pitPrice(item.price);}
   ensure(price===expectedPrice&&p.cash>=price,'Price changed or not enough cash');
   const t=sdk.serverTimestamp();check(uid);tx.update(pr,{cash:p.cash-price,pitReplacementId:id,pitReplacementAt:t});
   if(factory)tx.set(ref,{installed:true,condition:100,appearance:kind==='plug'?'normal':'',action:'pit-replace',stockId:'',updatedAt:t});
   else tx.update(ref,{condition:100});
   return {profile:{...p,cash:p.cash-price}};
  }));
 }
 return {load,purchase,fit,replace};
}
