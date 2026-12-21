import {serviceLog} from './systems-store-v1.16.23.mjs';
import {support} from '../graphics-overhaul/physics/support-systems-v1.16.20.mjs';
import {piecesFor} from '../graphics-overhaul/physics/kit-pieces-v1.16.20.mjs';
import {inLongBlock,motorFits} from '../graphics-overhaul/physics/swap-fitment-v1.16.16.mjs';
import {hasWheelTubs} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
import {partKg} from '../graphics-overhaul/physics/part-mass-v1.16.16.mjs';
// Repair worn items in place. Only failed or missing items require replacement.
// Manual tote installs
// stay separate, and the mechanic and pit retain their own charges.
import {plugOffer} from './ripco-v1.16.23.mjs';
import {inspectPlug} from './service-v1.16.23.mjs';
import {PRICES,engineFamily,effectiveEngine,SALE_PRICE} from './engine-store-v1.16.12.mjs';
import {foundHealth,originalKeys,upgradeSlot,wearLabel,installEnginePart} from './wear-v1.16.23.mjs';
import {trustedPart,pitPrice} from '../graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';
import {isIridium,iridiumReturn,initialComponent} from './service-v1.16.23.mjs';
export const LABOUR=20;
const FULL=100000000;
export function damagePrice(price,remaining){
 assert(Number.isSafeInteger(remaining)&&remaining>=0&&remaining<=FULL);
 assert(Number.isSafeInteger(price)&&price>0);
 return Math.ceil(price*(FULL-remaining)/FULL);
}
const retail={...PRICES,...Object.fromEntries(Object.entries(support).map(([k,v])=>[k,v[1]])),chassis:2500,gearbox:2500,coupler:750,diff:1200,tyres:500,'front-brake':250,'rear-brake':200,chute0:2500,chute1:2500,intake:160,exhaust:200,headGasket:35,plug:30,filter:20};
const billet={rotary:[10000,11000],i4:[10000,11000],i6:[16000,18000],v6:[15000,16000],v8:[15000,17000]};
const assert=(x,message='Parts changed. Check again.')=>{if(!x)throw Error(message)};
const health=p=>p.health??p.condition*1e6;
const service=s=>s==='plug'||s==='filter';
const match=(p,row,ctx)=>{
 const {slot,key}=row,{modelId,engine,transmission}=ctx;
 const family=engineFamily(modelId,engine);
 if(!p.quantity||p.fittedPlate)return false;
 const motor=ctx.project?.swapBlock?.motor;
 if(motor&&(inLongBlock(slot)||['intake','exhaust'].includes(slot))&&p.source!=='upgradeStock')return false;
 if(p.source==='original')return p.upgradeId===row.fittedId;
 if(p.source==='takeoff')return p.wearKey===key&&(!p.transmission||p.transmission===transmission);
 if(p.source==='engineSpare')return [key,family+'/'+slot].includes(p.part);
 if(p.source==='serviceStock')return (service(slot)||slot==='headGasket')&&p.kind===slot.toLowerCase()&&
  (!p.layout||p.layout===family)&&(!p.modelId||p.modelId===modelId);
 if(p.source==='upgradeStock'){
  const product=trustedPart(p.catalogId,modelId,transmission);
  if(!product||!motorFits(product,motor)||product.blockMotor&&product.blockMotor!==motor||row.premium||product.requiresTubs&&!hasWheelTubs(ctx.work,modelId,product))return false;
  if(product.slot==='brake-pads'&&slot.endsWith('-brake'))return !ctx.fitted.some(q=>q.fittedSlot.endsWith('-brake'));
  return product.slot===upgradeSlot(slot,ctx.fitted);
 }
 return false;
};
function addService(rows,kind,d){
 if(!d||(kind==='filter'&&d.installed===false))return;
 const value=d.installed?d.condition:0;
 if(!Number.isInteger(value)||value===100)return;
 rows.push({key:kind,slot:kind,name:kind==='plug'?'Spark plugs':'Air filter',health:value*1e6,
  severity:d.installed?wearLabel(value):'Missing',missing:!d.installed});
}
function plugOrder(modelId,engine,plug){
 if(!plug?.iridium)return null;
 return plugOffer(modelId,{installed:engine},plug.shopId??'raceworks',plug.endurance);
}
export function replacementPlan(ctx,stock,inspection={},paid=false){
 const garage=paid==='garage';
 const {modelId,engine,work,plate,transmission}=ctx;
 const rows=ctx.rows.map(r=>({...r}));
 addService(rows,'filter',inspection.filter);addService(rows,'plug',inspection.sparkPlug);
 const entries=[],used=new Set();
 for(const row of rows.sort((a,b)=>a.health-b.health)){
  const {slot,key}=row,group=upgradeSlot(slot,ctx.fitted);
  const fitted=ctx.fitted.find(p=>p.fittedSlot===group);
  row.fittedId=fitted?.id||'';row.physicalSlot=group;
  row.engine=engine;row.plate=plate;row.transmission=transmission;
  const job=slot==='block'?engine+'-block':slot==='cylinder-head'?engine+'-head':'';
  row.premium=job&&work[job]?job:'';
  if(paid&&(!garage&&slot==='block'||row.missing&&inLongBlock(slot)))continue;
  if(paid){
   if(fitted&&used.has(fitted.id))continue;
   if(fitted)used.add(fitted.id);
   row.base=fitted?.price??(row.premium?billet[engineFamily(modelId,engine)][slot==='block'?1:0]:retail[slot]);
   assert(Number.isSafeInteger(row.base)&&row.base>0,'Replacement price unavailable.');
   if(garage)row.garage=true;
   if(garage||row.health>0){
    const plug=slot==='plug'&&plugOrder(modelId,engine,inspection.sparkPlug);
    if(plug){row.base=plug.price;row.name=plug.name;row.plugId=plug.id}
   }
   row.retail=row.base;
   row.base=damagePrice(row.retail,row.health);
   row.total=garage?row.base:row.base+Math.ceil(row.base*LABOUR/100);
   row.catalogId=fitted?.catalogId||'';
  }else{
   const matches=stock.filter(p=>match(p,row,ctx));
   const candidates=matches.filter(p=>Number.isSafeInteger(health(p))&&health(p)>row.health&&health(p)<=FULL);
   candidates.sort((a,b)=>health(b)-health(a)||Number(b.catalogId===fitted?.catalogId)-Number(a.catalogId===fitted?.catalogId));
   row.item=candidates[0];
   row.reason=matches.length?'No better spare':'Not in totes';
   if(row.item){
    row.next=health(row.item);
    // Pads are sold as a set. Never consume a set twice or put worse
    // pads on the other axle to improve the first one.
    if(slot.endsWith('-brake')&&(group==='brake-pads'||row.item.slot==='brake-pads')){
     if(used.has('brake-pads'))continue;
     const other=slot==='front-brake'?'rear-brake':'front-brake';
     if(!fitted&&row.next<Math.round(ctx.conditions[other]*FULL)){
      row.item=candidates.find(p=>p.wearKey===key);row.next=row.item?health(row.item):null;
     }
     if(row.item&&(fitted||row.item.slot==='brake-pads'))used.add('brake-pads');
    }
    if(row.item&&used.has(row.item.id))continue;
    if(row.item)used.add(row.item.id);
   }
  }
  entries.push(row);
 }
 return entries;
}
const defaults={health:{},removed:{},epoch:0};
const refs=o=>(...p)=>o.sdk.doc(o.db,...p);
function check(o){assert(o.uid&&o.auth.currentUser?.uid===o.uid,'Account changed.')}
const data=(s,d)=>s.exists()?s.data():d;
export async function fitBetter(o,ctx,row){
 check(o);
 const {item,slot}=row;
 assert(item&&health(item)>row.health&&match(item,row,ctx));
 if(item.source==='original'||item.source==='upgradeStock')
  return o.performanceStore.fit(o.uid,o.plate,item.upgradeId||item.id,item.source==='original',row);
 if(service(slot))return o.componentStore.operate(o.uid,o.plate,o.modelId,slot,'fit',item.stockId,row.health/1e6);
 return installEnginePart({...o,item,snapshot:{...ctx,expected:row.health,fittedId:row.fittedId}});
}
// A transaction per replacement keeps the number of document checks
// bounded. Quotes are checked again before each debit, including retries.
export async function newPart(o,row,pit=false,atRaceworks=false){
 const {uid,plate,modelId,sdk,db}=o,doc=refs(o),{slot,key}=row;
 const garage=row.garage===true&&!pit&&!atRaceworks;
 const repair=(row.health>0||support[slot]||slot==='chassis')&&!pit&&!atRaceworks;
 const charge=price=>{
  const base=damagePrice(price,row.health);
  return garage?base:base+Math.ceil(base*LABOUR/100);
 };
 const billetOrder=atRaceworks&&!pit&&slot==='block'&&key===row.engine+'/block'&&row.premium===row.engine+'-block'&&!row.fittedId;
 assert(garage?slot!=='block'||row.physicalSlot==='block'&&key===row.engine+'/block':atRaceworks?billetOrder:slot!=='block'&&!key.endsWith('/block')&&row.physicalSlot!=='block','Buy engine blocks at C&S.');
 const profile=doc('profiles',uid),ref=doc('vehicleWear',plate),newId=crypto.randomUUID();
 let output=service(slot)?'returned-'+plate+'-'+newId:newId;
 const physical=row.physicalSlot??upgradeSlot(slot),sr=doc('vehicleBuilds',plate,'slots',physical);
 const stock=id=>doc('upgradeStock',uid,'items',id);
 check(o);
 return sdk.runTransaction(db,async tx=>{
  const [p,w,e,s,b]=await Promise.all([profile,ref,doc('engineProjects',uid),sr,doc('raceworks',plate)].map(r=>tx.get(r)));
  check(o);
  const log=await serviceLog(tx,sdk,db,plate);
  const player=cleanProfile(p.data()),old=data(w,defaults),motor=effectiveEngine(modelId,data(e,{}).installed||'stock');
  const active=data(s,{}).instanceId||'',healthMap={...old.health},removed={...old.removed};
  if(e.data()?.swapBlock&&inLongBlock(slot))assert(active&&!billetOrder,'Install the matching part first.');
  const at=sdk.serverTimestamp(),cost=row.total,cash=player.cash-cost;
  assert(player.id===modelId&&row.plate===plate&&player.transmission===row.transmission&&motor===row.engine&&active===row.fittedId);
  assert(Number.isSafeInteger(cost)&&cost>0&&cash>=0,'Not enough cash.');
  assert(row.health<FULL&&row.health>=0);
  const record={epoch:old.epoch+1,health:healthMap,removed,at,job:'supply',key,output,paid:cost,source:'stock'};
  if(active){
   const product=trustedPart(row.catalogId,modelId,player.transmission);
   assert(product&&motorFits(product,e.data()?.swapBlock?.motor));
   assert(!product?.requiresTubs||hasWheelTubs(data(b,{}).work,modelId,product),'Fit wheel tubs at C&S first.');
   const [u,extra,c]=await Promise.all([tx.get(stock(active)),tx.get(stock(newId)),product?.retail?null:tx.get(doc('partsCatalog',row.catalogId))]);
   const prev=u.data();
   assert(!extra.exists()&&product&&(product.retail||c.data()?.enabled&&c.data().price===product.price)&&prev?.catalogId===row.catalogId&&
    prev.fittedPlate===plate&&prev.fittedSlot===product.slot&&product.slot===physical&&health(prev)===row.health);
   assert(pit?row.health===0&&cost===pitPrice(product.price):cost===charge(product.price));
   if(repair){
    // Repair the installed hardware without a sellable duplicate or free refill.
    const restored={condition:100,health:FULL};
    if(prev.pieceHealth){
     restored.startHealth=FULL;
     restored.pieceHealth=Object.fromEntries(Object.entries(prev.pieceHealth).map(([k,v])=>[k,v>0?FULL:v]));
    }
    tx.update(stock(active),restored);
    Object.assign(record,{source:'upgrade',input:active,key:product.slot});
   }else{
    if(garage&&slot==='block'&&e.data()?.swapBlock){
     const block=e.data().swapBlock;
     assert(block.instanceId===active&&block.motor===product.blockMotor&&block.motor===motor);
     tx.update(doc('engineProjects',uid),{swapBlock:{...block,instanceId:newId}});
    }
    Object.assign(record,{source:pit?'pit':'upgrade',input:active,key:product.slot});
    tx.update(stock(active),{fittedPlate:'',fittedSlot:''});
    // Only a new kit comes with a new charge. The displaced kit keeps its own bottle.
    tx.set(stock(newId),{catalogId:row.catalogId,condition:100,paidPrice:product.price,purchasedAt:at,fittedPlate:plate,fittedSlot:product.slot,
     ...(product.adderKind==='nitrous'?{startHealth:FULL,pieceHealth:Object.fromEntries(piecesFor(product).map(piece=>[piece.key,FULL]))}:{}),
     ...(product.slot==='nitrous'?{bottleRemaining:1,bottleEpoch:0}:{})});
    tx.set(sr,{instanceId:newId});
   }
  }else if(service(slot)){
   const part=doc('vehicleService',plate,'items',slot),prev=data(await tx.get(part),initialComponent(slot));
   const plug=(garage||repair)&&slot==='plug'?plugOrder(modelId,motor,inspectPlug(prev)):null;
   assert(key===slot&&prev.condition*1e6===row.health&&!pit&&cost===charge(plug?.price??retail[slot]));
   if(garage)assert(plug?.id===row.plugId&&prev.installed===!row.missing);
   if(slot==='plug'&&isIridium(prev.stockId))record.output=output=iridiumReturn(plate,prev.stockId,newId);
   const next={...initialComponent(slot),action:'new',updatedAt:at};
   if(plug){next.action='fit';next.stockId=plug.id}
   if(prev.installed&&!repair){
    const stockRef=id=>doc('serviceStock',uid,'items',id);
    const prior=prev.stockId?(await tx.get(stockRef(prev.stockId))).data()?.modelId:null;
    assert(!(await tx.get(stockRef(output))).exists());
    next.returnId=output;
    tx.set(stockRef(output),{kind:slot,name:slot==='plug'?'Removed spark plugs':'Removed air filter',quantity:1,
     condition:prev.condition,appearance:prev.appearance,modelId:Object.hasOwn(billet,prior)?prior:modelId});
   }
   record.source='service';
   tx.set(part,next);
  }else{
   const job=slot==='block'?motor+'-block':slot==='cylinder-head'?motor+'-head':'';
   const premium=job&&data(b,{}).work?.[job]&&!Object.values(removed).some(p=>p.billet===job)?job:'';
   const saved=healthMap[key]??(premium||!e.data()?.parts?FULL:foundHealth(e.data(),key)*1e6);
   assert(premium===row.premium&&!pit&&saved===row.health);
   const base=premium?billet[engineFamily(modelId,motor)][slot==='block'?1:0]:retail[slot];
   if(billetOrder){
    assert(cost===base&&!removed['vacant-'+key]);
    record.source='raceworks';
   }else{
    if(garage)assert(!removed['vacant-'+key]||slot!=='block','Fit a compatible block first.');
    assert(cost===charge(base));
   }
   const trans=['gearbox','coupler'].includes(slot)?{transmission:player.transmission}:{};
   if(removed['vacant-'+key])delete removed['vacant-'+key];
   else if(!repair)removed[output]={key,health:row.health,billet:'',premium,...trans};
   healthMap[key]=FULL;
  }
  check(o);
  if(repair)Object.assign(record,{job:'repair',output:''});
  log((repair?'Repair':'Replacement')+' · '+(row.name??slot)+' · $'+cost);
  tx.set(ref,record);
  tx.update(profile,{cash,repairPlate:plate,repairAt:at});
  return {...player,cash};
 });
}
export const disposable=p=>['original','takeoff','upgradeStock'].includes(p?.source)||
 p?.source==='serviceStock'&&p.stockId?.startsWith('returned-');
export async function dispose(o,item){
 const output=crypto.randomUUID();
 const {sdk,db,plate,uid}=o,doc=refs(o),profile=doc('profiles',uid),ref=doc('vehicleWear',plate);
 check(o);assert(disposable(item));
 return sdk.runTransaction(db,async tx=>{
  const [p,w]=await Promise.all([tx.get(profile),tx.get(ref)]);
  const player=cleanProfile(p.data()),old=data(w,defaults),removed={...old.removed},condition={...old.health};
  const source=item.source,input=item.ref||item.stockId||item.upgradeId||item.id;
  const at=sdk.serverTimestamp();
  let score,key='';
  if(source==='takeoff'){
   const part=removed[input];assert(part&&!part.sold&&part.key===item.wearKey&&old.epoch===item.epoch);
   score=part.health;
   if(part.billet)removed[input]={...part,sold:true};else delete removed[input];
  }else if(source==='original'){
   const fitted=(await tx.get(doc('upgradeStock',uid,'items',input))).data();
   const engine=data(await tx.get(doc('engineProjects',uid)),{}).installed||'stock';
   assert(fitted?.fittedPlate===plate&&!trustedPart(fitted.catalogId,player.id,player.transmission)?.requiredMotor&&fitted.fittedSlot===item.slot&&!['induction','nitrous'].includes(item.slot));
   key=originalKeys(item.slot,effectiveEngine(player.id,engine))[0];
   assert(!removed['vacant-'+key]);
   const keys=item.slot==='brake-pads'?[key,'rear-brake']:[key];
   score=Math.min(...keys.map(k=>condition[k]??FULL));
   for(const k of keys){condition[k]=0;removed['vacant-'+k]={sold:true}}
  }else if(source==='upgradeStock'){
   const ref=doc('upgradeStock',uid,'items',input),d=(await tx.get(ref)).data();
   assert(d?.fittedPlate===''&&d.fittedSlot===''&&d.catalogId===item.catalogId);
   score=health(d);tx.delete(ref);
  }else{
   const ref=doc('serviceStock',uid,'items',input),d=(await tx.get(ref)).data();
   assert(input.startsWith('returned-')&&d?.quantity===1&&d.kind===item.kind);
   score=d.condition*1e6;tx.update(ref,{quantity:0});
  }
  assert(score===health(item)&&Number.isSafeInteger(score)&&score>=0&&score<=FULL);
  const credit=score===0?0:SALE_PRICE,cash=player.cash+credit;
  check(o);
  if(!credit){
   const grams=Math.round(partKg(item,{modelId:player.id,engine:o.engine,transmission:player.transmission})*1000);
   assert(Number.isSafeInteger(grams)&&grams>0,'Part weight unavailable.');
   tx.set(doc('scrapStock',uid,'items',output),{plate,name:item.name,grams,at});
  }
  tx.set(ref,{job:'dispose',at,source,input,output,key,epoch:old.epoch+1,removed,health:condition,paid:credit});
  tx.update(profile,{cash,repairPlate:plate,repairAt:at});
  return {...player,cash};
 });
}
