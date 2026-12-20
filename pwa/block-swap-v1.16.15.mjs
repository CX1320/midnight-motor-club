import {motorFits,swapSlots} from '../graphics-overhaul/physics/swap-fitment-v1.16.3.mjs';
import {CATALOG_BY_ID} from '../graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs';

function verify(ok){
 if(!ok)throw Error('Engine parts changed. Reopen the tote.');
}

// The installed block must agree with both the build slot and the owner's
// receipt. A stale project must never let a replacement orphan the old block.
async function fitted({tx,stock,uid,plate,readStock},key,id){
 const ref=stock(uid,id),saved=(await tx.get(ref)).data();
 verify(saved?.fittedPlate===plate&&saved.fittedSlot===key);
 const item=readStock(id,saved);
 verify(item.slot===key);
 return {ref,item};
}

export async function checkBlock(ctx,old){
 const {project,plate}=ctx,active=project.swapBlock;
 const held=old?await fitted(ctx,'block',old):null;
 verify(held?.item.blockMotor===active?.motor);
 if(active)verify(project.plate===plate&&project.installed===active.motor&&
  old===active.instanceId&&active.previous);
 return held;
}

export async function swapBlock(ctx,{item,remove,old,sr,projectRef}){
 const {tx,uid,plate,project,slot,stock,check}=ctx;
 verify((project.plate==null||project.plate===plate)&&Array.isArray(project.parts??[]));
 if(!remove&&(project.emptyBay!==true||project.swapBlock))throw Error('Remove the fitted engine or C&S block first.');
 const held=await checkBlock(ctx,old);
 if(remove)verify(old===item.id&&project.swapBlock);
 else verify(item.fittedPlate===''&&item.fittedSlot===''&&item.condition>0);
 const motor=remove?undefined:item.blockMotor;
 const previous=project.swapBlock?.previous||project.installed||'stock';
 const next={...project,plate,parts:project.parts??[],installed:motor||'stock',emptyBay:!!remove};
 if(remove)delete next.swapBlock;
 else next.swapBlock={motor,instanceId:item.id,previous};

 // A shared slot may contain either a universal part or a motor-specific
 // one. Read its actual receipt before deciding which hardware to return.
 const keys=new Set(swapSlots);
 for(const part of CATALOG_BY_ID.values()){
  if(part.slot!=='block'&&!motorFits(part,motor))keys.add(part.slot);
 }
 const displaced=[],assemblies=[];
 for(const key of keys){
  const build=slot(plate,key),id=(await tx.get(build)).data()?.instanceId;
  if(!id)continue;
  const part=await fitted(ctx,key,id);
  if(motorFits(part.item,motor))continue;
  // Working kits return as separate pieces. Keep a failed assembly intact
  // as a failed receipt, just like manual removal in Fitted Parts.
  const strip=part.item.adderKind&&part.item.condition>0;
  if(strip)assemblies.push(part.item);
  displaced.push({ref:part.ref,build,strip});
 }
 // Keep wear, purchase details and the project discovery ledger intact.
 // Only change fitment after reading every affected receipt.
 if(assemblies.length)await ctx.kits.remove(tx,uid,assemblies);
 check(uid);
 for(const {ref,build,strip} of displaced){
  if(!strip)tx.update(ref,{fittedPlate:'',fittedSlot:''});
  tx.set(build,{instanceId:''});
 }
 if(held)tx.update(held.ref,{fittedPlate:'',fittedSlot:''});
 if(!remove)tx.update(stock(uid,item.id),{fittedPlate:plate,fittedSlot:'block'});
 tx.set(sr,{instanceId:remove?'':item.id});
 tx.set(projectRef,next);
}
