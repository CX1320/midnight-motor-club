// Development-only generic upgrade catalog and atomic purchase adapter.
// The existing consumables pack still uses its original store and stock.
import {toteForComponent,groupToteInventory} from '../graphics-overhaul/physics/part-catalog.mjs';
const id=(x,n,pattern=/^[A-Za-z0-9_-]{1,100}$/)=>{if(typeof x!=='string'||!pattern.test(x))throw Error('Invalid '+n);return x;};
const integer=(x,n,min=0,max=Number.MAX_SAFE_INTEGER)=>{if(!Number.isSafeInteger(x)||x<min||x>max)throw Error('Invalid '+n);return x;};
const text=(x,n)=>{if(typeof x!=='string'||!x.trim())throw Error('Invalid '+n);return x;};
export function cleanUpgradeCatalog(catalogId,d){
 id(catalogId,'catalog ID');id(d?.partId,'part ID');id(d?.revision,'part revision');
 const tote=toteForComponent(d.componentType);
 if(!tote||tote.id!==d.toteId)throw Error('Part does not belong to approved tote');
 if(typeof d.enabled!=='boolean'||!Array.isArray(d.fitmentModelIds)||!d.fitmentModelIds.length||d.fitmentModelIds.some(v=>typeof v!=='string'||!v))throw Error('Invalid upgrade availability/fitment');
 return {...d,catalogId,name:text(d.name,'part name'),price:integer(d.price,'price',1,1e9),
  initialCondition:integer(d.initialCondition,'initial condition',1,100),minimumRep:integer(d.minimumRep,'minimum REP'),
  category:tote.name,fitmentModelIds:[...d.fitmentModelIds]};
}
function ownedProfile(d){
 if(typeof d?.id!=='string'||!Number.isFinite(d.cash)||d.cash<0||!Number.isFinite(d.rep)||d.rep<0)throw Error('Invalid server profile');
 return d;
}
function purchasedItem(instanceId,d){
 id(instanceId,'inventory instance ID',/^[A-Za-z0-9_-]{16,80}$/);
 return {id:instanceId,catalogId:id(d?.catalogId,'catalog ID'),condition:integer(d.condition,'condition',0,100),paidPrice:integer(d.paidPrice,'paid price',1,1e9),quantity:1,source:'upgradeStock'};
}
export function upgradePurchaseEligible(profile,c){
 return c.enabled&&profile.rep>=c.minimumRep&&(c.fitmentModelIds.includes('any')||c.fitmentModelIds.includes(profile.id));
}
export function createUpgradeCatalogStore({sdk,db,auth,deadline=p=>p}){
 function verify(uid){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');}
 async function load(uid){
  verify(uid);
  const [profileSnap,catalogSnap,inventorySnap]=await deadline(Promise.all([
   sdk.getDocFromServer(sdk.doc(db,'profiles',uid)),
   sdk.getDocsFromServer(sdk.collection(db,'partsCatalog')),
   sdk.getDocsFromServer(sdk.collection(db,'upgradeStock',uid,'items'))
  ]));
  verify(uid);
  if(!profileSnap.exists())throw Error('Profile not found');
  const profile=ownedProfile(profileSnap.data()),catalog=new Map(),invalidCatalog=[];
  for(const doc of catalogSnap.docs){
   try{catalog.set(doc.id,cleanUpgradeCatalog(doc.id,doc.data()));}
   catch(e){invalidCatalog.push({id:doc.id,error:e.message});}
  }
  const inventory=[],unresolved=[];
  for(const doc of inventorySnap.docs){
   try{
    const part=purchasedItem(doc.id,doc.data()),entry=catalog.get(part.catalogId);
    if(!entry)unresolved.push(part);else inventory.push({...entry,...part});
   }catch(e){unresolved.push({id:doc.id,error:e.message});}
  }
  return {profile,offers:[...catalog.values()].filter(c=>upgradePurchaseEligible(profile,c)),inventory,
   ...groupToteInventory(inventory),unresolved,invalidCatalog};
 }
 // Call only after the user confirms the shown price. A stable unique
 // request/instance ID permits retry after a lost response without another
 // debit. Rules require stock creation and exact matching profile change.
 async function purchase(uid,{catalogId,expectedPrice,instanceId}){
  verify(uid);id(catalogId,'catalog ID');integer(expectedPrice,'confirmed price',1,1e9);
  id(instanceId,'inventory instance ID',/^[A-Za-z0-9_-]{16,80}$/);
  const profileRef=sdk.doc(db,'profiles',uid),catalogRef=sdk.doc(db,'partsCatalog',catalogId),stockRef=sdk.doc(db,'upgradeStock',uid,'items',instanceId);
  const result=await deadline(sdk.runTransaction(db,async tx=>{
   verify(uid);
   const [profileSnap,offerSnap,stockSnap]=await Promise.all([tx.get(profileRef),tx.get(catalogRef),tx.get(stockRef)]);
   if(!profileSnap.exists())throw Error('Profile not found');
   const profile=ownedProfile(profileSnap.data());
   if(stockSnap.exists()){
    const prior=purchasedItem(instanceId,stockSnap.data());
    if(prior.catalogId!==catalogId||prior.paidPrice!==expectedPrice)throw Error('Purchase instance already used');
    return {profile,part:prior,alreadyPurchased:true};
   }
   if(!offerSnap.exists())throw Error('Upgrade no longer exists');
   const offer=cleanUpgradeCatalog(catalogId,offerSnap.data());
   if(!upgradePurchaseEligible(profile,offer))throw Error('Upgrade unavailable for your current car or progression');
   if(offer.price!==expectedPrice)throw Error('Price changed — confirm the new price');
   if(profile.cash<offer.price)throw Error('Not enough cash');
   const stock={catalogId,condition:offer.initialCondition,paidPrice:offer.price,purchasedAt:sdk.serverTimestamp()};
   verify(uid);
   tx.update(profileRef,{cash:profile.cash-offer.price,upgradePurchaseId:instanceId,upgradePurchaseAt:sdk.serverTimestamp()});
   tx.set(stockRef,stock);
   return {profile:{...profile,cash:profile.cash-offer.price},part:{...offer,...purchasedItem(instanceId,stock)},alreadyPurchased:false};
  }));
  verify(uid);return result;
 }
 return {load,purchase};
}
