import {supplier,shopCopy} from '../graphics-overhaul/physics/progression-v1.16.20.mjs';
import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
// A loose piece has one physical location. A fitted assembly owns its pieces
// until it is stripped. Opening a checklist never reserves or creates stock.
import {completeKit} from './nitrous-fit-v1.16.20.mjs';
import {shelfPiece} from '../graphics-overhaul/physics/kit-shelves-v1.16.20.mjs';
import {piecesFor} from '../graphics-overhaul/physics/kit-pieces-v1.16.20.mjs';
import {CATALOG_BY_ID,fits} from '../graphics-overhaul/physics/workshop-catalog-v1.16.20.mjs';
import {motorFits} from '../graphics-overhaul/physics/swap-fitment-v1.16.16.mjs';
const full=100000000;
const ensure=(ok,message='Kit changed. Reopen the parts list.')=>{if(!ok)throw Error(message)};
export function looseParts(parts={}){
 return Object.entries(parts).map(([key,p])=>{
  const item=shelfPiece(key);
  ensure(item&&p.health>0&&p.health<=full);
  return {...item,...p,id:'piece-'+key,pieceKey:key,fittedPlate:'',fittedSlot:'',
   source:'kitPiece',quantity:1,condition:Math.ceil(p.health/1e6),
   notes:'Kit component',retail:true};
 });
}
function strip(parts,product,data){
 const health=data.health??data.condition*1e6;
 const loss=Math.max(0,(data.startHealth??full)-health);
 const pieces=piecesFor(product);
 ensure(pieces.length>0);
 for(const piece of pieces){
  if(product.adderKind==='nitrous'&&!(data.pieceHealth?.[piece.key]>0))continue;
  ensure(!Object.hasOwn(parts,piece.key));
  parts[piece.key]={health:Math.max(1,(data.pieceHealth?.[piece.key]??full)-loss),
   ...(piece.bottle?{bottleRemaining:data.bottleRemaining??1}:{})};
 }
}
export function kitStore({sdk,db,check,profile,deadline,prof,slot,stock}){
 const bin=uid=>sdk.doc(db,'kitPieces',uid);
 const inventory=async uid=>looseParts((await sdk.getDocFromServer(bin(uid))).data()?.parts);
 function run(action,uid,plate,shop,id,key){
  check(uid);
  const item=CATALOG_BY_ID.get(id);
  ensure(item?.adderKind&&supplier(item)===shop,'Wrong kit or supplier.');
  const required=piecesFor(item),position=slot(plate,item.slot);
  ensure(required.length>0);
  return deadline(sdk.runTransaction(db,async tx=>{
   const [ps,loose,mount,engine]=await Promise.all([prof(uid),bin(uid),position,sdk.doc(db,'engineProjects',uid)].map(ref=>tx.get(ref)));
   await requireAccess({sdk,db,uid,tx,shop},ps.data());
   const p=profile(ps),parts={...loose.data()?.parts},old=mount.data()?.instanceId;
   ensure(fits(item,p.id,p.transmission),'Kit does not fit this vehicle.');
   const project=engine.data();
   ensure((!project?.plate||project.plate===plate)&&motorFits(item,project?.swapBlock?.motor),'Kit does not fit this engine. Check the fitted block.');
   const prior=old?(await tx.get(stock(uid,old))).data():null;
   check(uid);
   const available={...parts};
   if(old){
    const prev=CATALOG_BY_ID.get(prior?.catalogId);
    ensure(prev?.adderKind&&prev.slot===item.slot&&prior.fittedPlate===plate&&prior.fittedSlot===item.slot);
    if(prior.condition>0)strip(available,prev,prior);
   }
   const status=(profile,installed)=>({profile,installed,parts:required.map(piece=>({
    ...shopCopy(piece),group:shelfPiece(piece.key).group,type:shelfPiece(piece.key).type,owned:!!available[piece.key],mounted:!!available[piece.key]&&!parts[piece.key]
   }))});
   const installed=prior?.catalogId===id&&prior.condition>0&&(item.adderKind!=='nitrous'||completeKit(prior));
   if(action==='read')return status(p,installed);
   ensure(!installed,'Already fitted.');
   if(action==='buy'){
    const piece=required.find(piece=>piece.key===key);
    ensure(piece,'Piece does not fit this kit.');
    ensure(!available[key],'Piece already owned.');
    ensure(p.cash>=piece.price,'Not enough cash.');
    const cash=p.cash-piece.price;
    parts[key]=available[key]={health:full,...(piece.bottle?{bottleRemaining:1}:{})};
    tx.update(prof(uid),{cash});
    tx.set(bin(uid),{parts});
    return status({...p,cash},false);
   }
   ensure(action==='install'&&required.every(piece=>available[piece.key]),'Buy every required piece before installation.');
   // Only strip the previous assembly once all fitment and ownership checks
   // have passed. Incompatible pieces return to the tote in the same commit.
   const next={...available},pieceHealth={};
   const instance=crypto.randomUUID();
   let bottle;
   for(const piece of required){
    pieceHealth[piece.key]=next[piece.key].health;
    if(piece.bottle)bottle=next[piece.key].bottleRemaining;
    delete next[piece.key];
   }
   const health=Math.min(...Object.values(pieceHealth));
   ensure(health>0&&health<=full);
   if(old){
    if(prior.condition>0)tx.delete(stock(uid,old));
    else tx.update(stock(uid,old),{fittedPlate:'',fittedSlot:''});
   }
   tx.set(bin(uid),{parts:next});
   tx.set(stock(uid,instance),{catalogId:id,health,condition:Math.ceil(health/1e6),
    pieceHealth,startHealth:health,paidPrice:item.price,purchasedAt:sdk.serverTimestamp(),
    fittedPlate:plate,fittedSlot:item.slot,...(item.slot==='nitrous'?{bottleRemaining:bottle??1,bottleEpoch:0}:{})});
   tx.set(position,{instanceId:instance});
   return status(p,true);
  }));
 }
 // A block change can strip induction and nitrous together. Merge both
 // assemblies with the same snapshot so neither can overwrite the other.
 async function remove(tx,uid,assemblies){
  const parts={...(await tx.get(bin(uid))).data()?.parts};
  for(const part of assemblies)strip(parts,part,part);
  check(uid);
  tx.set(bin(uid),{parts});
  for(const part of assemblies)tx.delete(stock(uid,part.id));
 }
 return {inventory,remove,kit:(...args)=>run('read',...args),buyPiece:(...args)=>run('buy',...args),installKit:(...args)=>run('install',...args)};
}
