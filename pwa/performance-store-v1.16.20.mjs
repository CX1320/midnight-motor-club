import {supplier as seller} from '../graphics-overhaul/physics/progression-v1.16.20.mjs';
import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {effectiveEngine} from './engine-store-v1.16.20.mjs';
import {sizeClass} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {kitStore} from './kit-store-v1.16.20.mjs';
import {checkBlock,swapBlock} from './block-swap-v1.16.20.mjs';
import {motorFits,swapSlots} from '../graphics-overhaul/physics/swap-fitment-v1.16.16.mjs';
import {hasWheelTubs} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
import {originalKeys} from './wear-v1.16.11.mjs';
// The device store commits owner stock, fitted slots and payments together.
import {cleanProfile} from './profile-v1.16.3.mjs';
import {range,CATALOG_BY_ID,SHOPS,fits,pitPrice} from '../graphics-overhaul/physics/workshop-catalog-v1.16.20.mjs';
const instancePattern=/^[A-Za-z0-9_-]{16,80}$/;
const validInstance=id=>typeof id==='string'&&instancePattern.test(id);
const ensure=(b,m)=>{if(!b)throw Error(m);};
const readStock=(id,d)=>{ensure(validInstance(id)&&CATALOG_BY_ID.has(d.catalogId)&&Number.isInteger(d.condition)&&d.condition>=0&&d.condition<=100&&typeof d.fittedPlate==='string'&&typeof d.fittedSlot==='string','Invalid part record');return {...CATALOG_BY_ID.get(d.catalogId),...d,id,quantity:1,source:'upgradeStock'};};
// Supply per pound, rounded to a whole game dollar only after measuring the
// top-up. https://ballisticperformanceparts.com/Nitrous-Oxide-Refills-Melbourne-Dragracing-Calder-Park-ballistick-performance-parts-Nitrous-Oxide-Vic
export function refillOffer(item){
 if(!item||item.slot!=='nitrous'||!item.fittedPlate||item.fittedSlot!=='nitrous'||item.condition<=0)return null;
 const remaining=item.bottleRemaining??1;
 if(!Number.isFinite(remaining)||remaining<0||remaining>=1)return null;
 const lb=item.physics.bottleLb*(1-remaining),price=Math.max(1,Math.round(lb*18));
 return {id:'refill-'+item.id,instanceId:item.id,bottleEpoch:item.bottleEpoch??0,
  remaining,capacity:item.physics.bottleLb,shopId:item.shopId,refill:true,retail:true,group:'Intake & exhaust',type:'Nitrous refills',
  adderKind:'nitrous',name:'C&S Top Up · '+item.physics.bottleLb+' lb nitrous refill',line:'Top Up',
  price,description:item.line+' · '+(lb<.01?'<0.01':lb.toFixed(2))+' lb at $18/lb. Fills the fitted bottle.'};
}
export function createPerformanceStore({sdk,db,auth,deadline=p=>p}){
 const doc=(...p)=>sdk.doc(db,...p),get=ref=>sdk.getDocFromServer(ref);
 const check=uid=>ensure(uid&&auth.currentUser?.uid===uid,'Player account changed');
 const stock=(u,id)=>doc('upgradeStock',u,'items',id),slot=(plate,s)=>doc('vehicleBuilds',plate,'slots',s),prof=u=>doc('profiles',u);
 const profile=snap=>{ensure(snap.exists(),'Profile unavailable');return cleanProfile(snap.data());};
 const kits=kitStore({sdk,db,check,profile,deadline,prof,slot,stock});
 async function load(uid,plate,{includeCatalog=false,pits=false,fittedOnly=false,supplier=null}={}){
  check(uid);
  const stockRef=sdk.collection(db,'upgradeStock',uid,'items');
  // Race inspections must never download the owner's entire tote collection.
  const source=fittedOnly?sdk.query(stockRef,sdk.where('fittedPlate','==',plate)):stockRef;
  const [ps,ss]=await deadline(Promise.all([get(prof(uid)),sdk.getDocsFromServer(source)]));check(uid);
  const p=profile(ps),inventory=ss.docs.map(s=>readStock(s.id,s.data())),fitted=inventory.filter(x=>x.fittedPlate===plate);
  if(fitted.some(x=>x.slot==='nitrous')){
   const mount=(await deadline(get(slot(plate,'nitrous')))).data()?.instanceId;
   check(uid);
   for(const x of fitted)if(x.slot==='nitrous')x.mountedInstance=mount??'';
  }
  if(!fittedOnly){inventory.push(...await kits.inventory(uid));check(uid)}
  const offers=includeCatalog?range.filter(c=>(supplier===null||supplier===seller(c))&&fits(c,p.id,p.transmission)):[];
  const replacements=pits?fitted.filter(x=>x.condition===0&&x.slot!=='block').map(x=>({...x,id:x.id,price:pitPrice(x.price),type:'Failed fitted parts',description:'Exact fitted replacement · 10% track surcharge'})):[];
  return {profile:p,inventory,fitted,offers,replacements,ratings:ps.data().repRivals??{}};
 }
 async function purchase(uid,{id,expectedPrice,shop,instanceId=crypto.randomUUID()}){
  check(uid);ensure(validInstance(instanceId)&&Object.hasOwn(SHOPS,shop),'Invalid purchase');
  return deadline(sdk.runTransaction(db,async tx=>{
   check(uid);const [ps,ss]=await Promise.all([tx.get(prof(uid)),tx.get(stock(uid,instanceId))]);
   await requireAccess({sdk,db,uid,tx,shop},ps.data());
   const p=profile(ps),c=CATALOG_BY_ID.get(id);
   ensure(c&&fits(c,p.id,p.transmission)&&seller(c)===shop&&c.price===expectedPrice,'Offer changed');
   ensure(!c.adderKind,'Buy kit pieces separately.');
   if(ss.exists()){const prior=readStock(instanceId,ss.data());ensure(prior.catalogId===id&&prior.paidPrice===expectedPrice,'Purchase ID already used');return {profile:p};}
   ensure(c.slot!=='block'||shop==='raceworks'||c.house||c.id.startsWith('pro16_'),'Block unavailable.');
   // Older receipts can still be replayed and fitted. Only current stock can be ordered.
   ensure(range.includes(c),'This range has changed. Reopen the shop.');
   ensure(p.cash>=c.price,'Not enough cash');const t=sdk.serverTimestamp();
   check(uid);tx.update(prof(uid),{cash:p.cash-c.price,upgradePurchaseId:instanceId,upgradePurchaseAt:t});
   tx.set(stock(uid,instanceId),{catalogId:id,...(c.modular?{bottleRemaining:1,bottleEpoch:0}:{}),condition:100,paidPrice:c.price,purchasedAt:t,fittedPlate:'',fittedSlot:''});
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
   const projectRef=doc('engineProjects',uid),project=(await tx.get(projectRef)).data()??{};
   const motor=effectiveEngine(p.id,project.installed||'stock');
   const active=project.swapBlock?.motor;
   const ctx={tx,uid,plate,project,slot,stock,readStock,check,kits};
   if(!item.blockMotor&&(active||item.slot==='block')){
    const block=item.slot==='block'?old:(await tx.get(slot(plate,'block'))).data()?.instanceId;
    await checkBlock(ctx,block);
   }
   if(!remove)ensure(motorFits(item,active),'Part does not fit this engine. Check the fitted block.');
   const bare=active&&swapSlots.includes(item.slot);
   if(!remove&&item.requiresTubs){
    const build=(await tx.get(doc('raceworks',plate))).data()?.work;
    ensure(hasWheelTubs(build,p.id,item),'Fit '+(item.revision==='mm9'||item.clearance==='big'?'big-tyre ':'')+(item.dragUse?'driven':'front'===item.axle?'front':'rear')+' wheel tubs under Chassis at Vanta or Overpass before fitting these wheels.');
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
   if(!remove&&!active&&!item.blockMotor&&['block','cylinder-head'].includes(item.slot)){
    const job=motor+(item.slot==='block'?'-block':'-head');
    const work=(await tx.get(doc('raceworks',plate))).data()?.work;
    if(work?.[job]&&!Object.values(w.removed??{}).some(p=>p.billet===job))throw Error('Remove the fitted billet part first.');
   }
   const original=Math.min(...keys.map(k=>w.health?.[k]??100000000));
   if(remove&&!bare&&!item.blockMotor)ensure(!keys.some(k=>w.removed?.['vacant-'+k]),'Original part unavailable. Fit a replacement.');
   if(expected){
    // A quoted repair may replace the same block, never change motor family.
    if(item.blockMotor)ensure(!remove&&active===item.blockMotor,'Part changed. Check again.');
    const prev=old?(await tx.get(stock(uid,old))).data():null;
    const prior=prev?(prev.health??prev.condition*1e6):bare?0:w.health?.[expected.key]??100000000;
    const next=remove?original:item.health??item.condition*1e6;
    ensure(!(bare&&remove)&&old===expected.fittedId&&motor===expected.engine&&prior===expected.health&&next===expected.next&&next>prior,'Part changed. Check again.');
    if(!old&&item.slot==='brake-pads')ensure(keys.every(k=>(w.health?.[k]??100000000)<=next),'Other axle has better pads.');
   }
   if(item.blockMotor)return swapBlock(ctx,{item,remove,old,sr,projectRef});
   if(remove&&item.adderKind&&item.condition>0){
    ensure(old===id&&item.fittedPlate===plate&&item.fittedSlot===item.slot,'Part is not fitted');
    await kits.remove(tx,uid,[item]);tx.set(sr,{instanceId:''});return;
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
 async function refill(uid,plate,shop,quote){
  check(uid);
  const id=quote.instanceId;
  ensure(validInstance(id),'Invalid bottle');
  return deadline(sdk.runTransaction(db,async tx=>{
   const ref=stock(uid,id);
   const [ps,kit,installed,engine]=await Promise.all([tx.get(prof(uid)),tx.get(ref),tx.get(slot(plate,'nitrous')),tx.get(doc('engineProjects',uid))]);
   await requireAccess({sdk,db,uid,tx,shop},ps.data());
   const p=profile(ps);
   ensure(kit.exists()&&installed.data()?.instanceId===id,'Bottle changed');
   const item=readStock(id,kit.data()),offer=refillOffer(item);
   ensure(offer&&item.fittedPlate===plate&&fits(item,p.id,p.transmission)&&motorFits(item,engine.data()?.swapBlock?.motor)&&offer.shopId===shop&&
    offer.id===quote.id&&offer.price===quote.price&&offer.remaining===quote.remaining&&offer.bottleEpoch===quote.bottleEpoch,
    'Refill changed. Reopen Cut & Shut.');
   ensure(p.cash>=offer.price,'Not enough cash');
   check(uid);
   tx.update(prof(uid),{cash:p.cash-offer.price});
   tx.update(ref,{bottleRemaining:1,bottleEpoch:offer.bottleEpoch+1});
   return {profile:{...p,cash:p.cash-offer.price}};
  }));
 }
 return {load,purchase,fit,refill,kit:kits.kit,buyPiece:kits.buyPiece,installKit:kits.installKit};
}
