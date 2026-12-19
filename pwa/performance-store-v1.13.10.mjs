import {hasWheelTubs} from '../graphics-overhaul/physics/raceworks-v1.13.10.mjs';
import {originalKeys} from './wear-v1.13.7.mjs';
// Owner stock and fitted slots are transactionally paired by Firestore rules.
import {cleanProfile} from './profile-v1.3.29.mjs';
import {range,CATALOG_BY_ID,SHOPS,fits,pitPrice} from '../graphics-overhaul/physics/workshop-catalog-v1.13.10.mjs';
const instancePattern=/^[A-Za-z0-9_-]{16,80}$/;
const validInstance=id=>typeof id==='string'&&instancePattern.test(id);
const cleanOffer=(id,data)=>{
 const p=CATALOG_BY_ID.get(id);
 if(!p||data?.price!==p.price||data.slot!==p.slot||data.shopId!==p.shopId||data.enabled!==true||data.initialCondition!==100||!p.fitmentModelIds.every(m=>data.fitmentModelIds?.includes(m))||!p.fitmentTransmissions.every(t=>data.fitmentTransmissions?.includes(t)))return null;
 return p;
};
const ensure=(b,m)=>{if(!b)throw Error(m);};
const readStock=(id,d)=>{ensure(validInstance(id)&&CATALOG_BY_ID.has(d.catalogId)&&Number.isInteger(d.condition)&&d.condition>=0&&d.condition<=100&&typeof d.fittedPlate==='string'&&typeof d.fittedSlot==='string','Invalid part record');return {...CATALOG_BY_ID.get(d.catalogId),...d,id,quantity:1,source:'upgradeStock'};};
export function createPerformanceStore({sdk,db,auth,deadline=p=>p}){
 const doc=(...p)=>sdk.doc(db,...p),get=ref=>sdk.getDocFromServer(ref);
 const check=uid=>ensure(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const stock=(u,id)=>doc('upgradeStock',u,'items',id),slot=(plate,s)=>doc('vehicleBuilds',plate,'slots',s),prof=u=>doc('profiles',u),catalog=id=>doc('partsCatalog',id);
 const profile=snap=>{ensure(snap.exists(),'Profile unavailable');return cleanProfile(snap.data());};
 async function load(uid,plate,{includeCatalog=false,pits=false,fittedOnly=false,supplier=null}={}){
  check(uid);
  const stockRef=sdk.collection(db,'upgradeStock',uid,'items');
  // Race inspections must never download the owner's entire tote collection.
  const source=fittedOnly?sdk.query(stockRef,sdk.where('fittedPlate','==',plate)):stockRef;
  const requests=[get(prof(uid)),sdk.getDocsFromServer(source)];
  if(includeCatalog){
   const products=sdk.collection(db,'partsCatalog');
   requests.push(sdk.getDocsFromServer(supplier?sdk.query(products,sdk.where('shopId','==',supplier)):products));
  }
  const [ps,ss,...extra]=await deadline(Promise.all(requests));check(uid);
  const p=profile(ps),inventory=ss.docs.map(s=>readStock(s.id,s.data())),fitted=inventory.filter(x=>x.fittedPlate===plate);
  const offers=includeCatalog?extra.shift().docs.map(s=>cleanOffer(s.id,s.data())).filter(x=>x&&x.slot!=='block'&&fits(x,p.id,p.transmission)):[];
  const replacements=pits?fitted.filter(x=>x.condition===0&&x.slot!=='block').map(x=>({...x,id:x.id,price:pitPrice(x.price),type:'Failed fitted parts',description:'Exact fitted replacement · 10% track surcharge'})):[];
  if(includeCatalog)offers.push(...range.filter(c=>fits(c,p.id,p.transmission)));
  return {profile:p,inventory,fitted,offers,replacements,ratings:ps.data().repRivals??{}};
 }
 async function purchase(uid,{id,expectedPrice,shop,instanceId=crypto.randomUUID()}){
  check(uid);ensure(validInstance(instanceId)&&Object.hasOwn(SHOPS,shop),'Invalid purchase');
  return deadline(sdk.runTransaction(db,async tx=>{
   check(uid);const [ps,cs,ss]=await Promise.all([tx.get(prof(uid)),CATALOG_BY_ID.get(id)?.retail?null:tx.get(catalog(id)),tx.get(stock(uid,instanceId))]);
   const p=profile(ps);const c=cs===null?CATALOG_BY_ID.get(id):cleanOffer(id,cs.data());
   ensure(c&&fits(c,p.id,p.transmission)&&c.shopId===shop&&c.price===expectedPrice,'Offer changed');
   if(ss.exists()){const prior=readStock(instanceId,ss.data());ensure(prior.catalogId===id&&prior.paidPrice===expectedPrice,'Purchase ID already used');return {profile:p};}
   ensure(c.slot!=='block'||shop==='raceworks','Blocks are only sold at C&S.');
   ensure(!c.retail||range.includes(c),'This range has changed. Reopen the shop.');
   ensure(p.cash>=c.price,'Not enough cash');const t=sdk.serverTimestamp();
   check(uid);tx.update(prof(uid),{cash:p.cash-c.price,upgradePurchaseId:instanceId,upgradePurchaseAt:t});
   tx.set(stock(uid,instanceId),{catalogId:id,condition:100,paidPrice:c.price,purchasedAt:t,fittedPlate:'',fittedSlot:''});
   return {profile:{...p,cash:p.cash-c.price}};
  }));
 }
 // A legacy pad kit can be the only remaining brakes on both axles.
 // Find an owned partner, then lock and recheck it in the same swap.
 async function brakePartner(tx,uid,plate,p,item,opposite){
  const ref=slot(plate,opposite);
  ensure(!(await tx.get(ref)).data()?.instanceId,'Brakes changed. Reopen the tote.');
  const usable=x=>x.slot===opposite&&x.fittedPlate===''&&x.fittedSlot===''&&
   x.condition>0&&fits(x,p.id,p.transmission);
  const health=x=>x.health??x.condition*1e6;
  const list=await sdk.getDocsFromServer(sdk.collection(db,'upgradeStock',uid,'items'));
  const choices=list.docs.map(s=>readStock(s.id,s.data())).filter(usable);
  choices.sort((a,b)=>health(b)-health(a)||Number(b.shopId===item.shopId)-Number(a.shopId===item.shopId)||a.id.localeCompare(b.id));
  const best=choices[0],axle=opposite==='rear-brake'?'rear':'front';
  ensure(best,'You need working '+axle+' brakes in your tote. The fitted kit covers both axles.');
  const part=stock(uid,best.id),saved=await tx.get(part);
  ensure(saved.exists()&&saved.data().catalogId===best.catalogId&&usable(readStock(best.id,saved.data())),'Brakes changed. Reopen the tote.');
  return {ref,part,id:best.id,slot:opposite,name:best.name};
 }
 async function fit(uid,plate,id,remove=false,expected=null){
  check(uid);ensure(validInstance(id),'Invalid part');
  const pairedBrake=await deadline(sdk.runTransaction(db,async tx=>{
   check(uid);const [ps,ss]=await Promise.all([tx.get(prof(uid)),tx.get(stock(uid,id))]);const p=profile(ps);
   ensure(ss.exists(),'Part unavailable');const item=readStock(id,ss.data());ensure(fits(item,p.id,p.transmission),'Part does not fit');
   const sr=slot(plate,item.slot),current=await tx.get(sr),old=current.exists()?current.data().instanceId:'';
   const w=(await tx.get(doc('vehicleWear',plate))).data()??{};
   const project=(await tx.get(doc('engineProjects',uid))).data()??{};
   const motor=p.id==='03'&&project.installed!=='k24'?'stock':project.installed||'stock';
   if(!remove&&item.requiresTubs){
    const build=(await tx.get(doc('raceworks',plate))).data()?.work;
    ensure(hasWheelTubs(build,p.id),'Fit '+item.axle+' wheel tubs at C&S › Chassis before fitting these wheels.');
   }
   const keys=originalKeys(item.slot,motor);
   // Older pad sets occupy both axles. Never charge wear to two sets at once.
   const conflicts=item.slot==='brake-pads'?['front-brake','rear-brake']:item.slot.endsWith('-brake')?['brake-pads']:[];
   const displaced=[];
   let partner=null;
   if(!remove)for(const other of conflicts){
    const ref=slot(plate,other),held=(await tx.get(ref)).data()?.instanceId;
    if(!held)continue;
    ensure(!expected,'Brake set changed.');
    const part=stock(uid,held),saved=(await tx.get(part)).data();
    ensure(saved?.fittedPlate===plate&&saved.fittedSlot===other,'Brake set changed.');
    if(other==='brake-pads'){
     const opposite=item.slot==='rear-brake'?'front-brake':'rear-brake';
     if(w.removed?.['vacant-'+opposite]||w.health?.[opposite]===0)
      partner=await brakePartner(tx,uid,plate,p,item,opposite);
    }
    displaced.push({part,ref});
   }
   if(!remove&&['block','cylinder-head'].includes(item.slot)){
    const job=motor+(item.slot==='block'?'-block':'-head');
    const work=(await tx.get(doc('raceworks',plate))).data()?.work;
    if(work?.[job]&&!Object.values(w.removed??{}).some(p=>p.billet===job))throw Error('Remove the fitted billet part first.');
   }
   const original=Math.min(...keys.map(k=>w.health?.[k]??100000000));
   if(remove)ensure(!keys.some(k=>w.removed?.['vacant-'+k]),'Original part unavailable. Fit a replacement.');
   if(expected){
    const prev=old?(await tx.get(stock(uid,old))).data():null;
    const prior=prev?(prev.health??prev.condition*1e6):w.health?.[expected.key]??100000000;
    const next=remove?original:item.health??item.condition*1e6;
    ensure(old===expected.fittedId&&motor===expected.engine&&prior===expected.health&&next===expected.next&&next>prior,'Part changed. Check again.');
    if(!old&&item.slot==='brake-pads')ensure(keys.every(k=>(w.health?.[k]??100000000)<=next),'Other axle has better pads.');
   }
   if(remove){ensure(old===id&&item.fittedPlate===plate&&item.fittedSlot===item.slot,'Part is not fitted');tx.update(stock(uid,id),{fittedPlate:'',fittedSlot:''});tx.set(sr,{instanceId:''});return;}
   ensure(item.fittedPlate===''&&item.fittedSlot===''&&item.condition>0,'Part unavailable or failed');
   if(old){const prev=await tx.get(stock(uid,old));ensure(prev.exists()&&prev.data().fittedPlate===plate&&prev.data().fittedSlot===item.slot,'Fitted part record unavailable');tx.update(stock(uid,old),{fittedPlate:'',fittedSlot:''});}
   for(const {part,ref} of displaced){tx.update(part,{fittedPlate:'',fittedSlot:''});tx.set(ref,{instanceId:''});}
   if(partner){
    tx.update(partner.part,{fittedPlate:plate,fittedSlot:partner.slot});
    tx.set(partner.ref,{instanceId:partner.id});
   }
   check(uid);tx.update(stock(uid,id),{fittedPlate:plate,fittedSlot:item.slot});tx.set(sr,{instanceId:id});
   return partner?.name;
  }));
  check(uid);return {...await load(uid,plate),pairedBrake};
 }
 return {load,purchase,fit};
}
