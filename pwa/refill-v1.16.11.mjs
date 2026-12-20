import {refillOffer} from './performance-store-v1.16.11.mjs';
const pounds=n=>n>0&&n<.01?'<0.01':String(Number(n.toFixed(2)));
export async function openRefill(dialog,{account,car,current,onProfile}){
 const session=dialog.session=Symbol(),live=()=>dialog.open&&dialog.session===session&&current();
 const node=k=>dialog.querySelector('#refill-'+k);
 const buy=node('buy'),fill=node('fill'),note=node('note'),level=node('level');
 const wallet=p=>node('wallet').textContent='Cash $'+p.cash.toLocaleString('en-AU');
 node('close').onclick=()=>dialog.close();
 node('car').textContent=car.name;
 wallet(account.getProfile());
 fill.classList.remove('paid');fill.style.width='0%';
 level.textContent='Checking bottle…';note.textContent='';
 buy.disabled=true;buy.textContent='Refill';buy.onclick=null;
 dialog.showModal();
 try{
  const vehicle=await account.ensureStarterVehicle();
  const fitted=await account.loadFittedUpgrades();
  if(!live())return;
  if(vehicle.modelId!==car.id)throw Error('Car changed');
  node('car').textContent=car.name+' · '+vehicle.plate;
  const bottle=fitted.find(p=>p.slot==='nitrous'&&p.fittedSlot==='nitrous'&&p.fittedPlate===vehicle.plate);
  const profile=account.getProfile();
  wallet(profile);
  if(!bottle){level.textContent='No bottle fitted';note.textContent='Fit a nitrous kit to this car first.';return;}
  const capacity=bottle.physics.bottleLb,remaining=bottle.bottleRemaining??1;
  function gauge(fraction){
   level.textContent=pounds(fraction*capacity)+' / '+capacity+' lb';
   fill.style.width=fraction*100+'%';
  }
  gauge(remaining);
  if(bottle.condition<=0){note.textContent='Replace the damaged bottle first.';return;}
  const offer=refillOffer(bottle);
  if(!offer){note.textContent=remaining===1?'Bottle full':'Check bottle condition.';return;}
  buy.textContent='Refill $'+offer.price;
  note.textContent=pounds(capacity*(1-remaining))+' lb at $18/lb';
  if(profile.cash<offer.price){note.textContent+=' · Not enough cash';return;}
  buy.disabled=false;
  buy.onclick=async()=>{
   if(!live()||dialog.pending||buy.disabled)return;
   dialog.pending=true;buy.disabled=true;buy.textContent='Filling…';
   try{
    const result=await account.purchasePerformanceItem(offer,offer.shopId);
    if(current())onProfile(result.profile);
    if(!live())return;
    wallet(result.profile);fill.classList.add('paid');gauge(1);
    note.textContent='Bottle full · Paid $'+offer.price;buy.textContent='Full';
   }catch{
    if(live()){note.textContent='Reopen the stand to check your balance and bottle.';buy.textContent='Check bottle';}
   }finally{dialog.pending=false;}
  };
 }catch{
  if(live()){level.textContent='Bottle unavailable';note.textContent='Reopen the stand to try again.';}
 }
}
