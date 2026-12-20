import {fuelSystem} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';
import {stock} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {capacity} from './fleet-v1.16.16.mjs';
const $=id=>document.getElementById(id);
const money=n=>'$'+n.toLocaleString('en-AU');
export function mountDealer({account,render,saving}){
 const dialog=$('dealership'),list=$('lot-list'),buy=$('lot-buy'),cancel=$('lot-cancel'),exit=$('lot-exit');
 const message=$('lot-message'),gears=[...dialog.querySelectorAll('[data-box]')];
 let make='',selected=stock[0],box,ledger,review=false,pending=false;
 const owned=c=>ledger.cars.some(v=>v.modelId===c.id);
 const balance=()=>ledger.profile.cash-selected.price;
 const filters=['',...new Set(stock.map(c=>c.make))].map(value=>{
  const b=document.createElement('button');
  b.dataset.make=value;b.textContent=value||'All makes';
  b.onclick=()=>{
   if(pending||make===value)return;
   make=value;review=false;
   if(make&&selected.make!==make){
    selected=stock.find(c=>c.make===make);
    box=selected.boxes[0];
   }
   paint();list.scrollTop=0;
   rows[stock.indexOf(selected)].scrollIntoView({block:'nearest'});
  };
  $('lot-makes').append(b);
  return b;
 });
 const rows=stock.map(c=>{
  const row=document.createElement('button');
  row.dataset.car=c.id;
  const name=document.createElement('span'),price=document.createElement('b');
  name.textContent=c.name.replace(/^\d{4} /,'');
  row.append(name,price);list.append(row);
  row.onclick=()=>{if(!pending){selected=c;review=false;box=c.boxes[0];paint()}};
  return row;
 });
 function paint(note=''){
  const c=selected;
  for(const b of filters){
   b.setAttribute('aria-pressed',String(b.dataset.make===make));b.disabled=pending;
  }
  rows.forEach((row,i)=>{
   row.hidden=!!make&&stock[i].make!==make;
   row.setAttribute('aria-pressed',String(stock[i]===c));
   row.lastChild.textContent=owned(stock[i])?'Owned':money(stock[i].price);
   row.disabled=pending;
  });
  $('lot-count').textContent=ledger.cars.length+' / '+capacity+' garage spaces';
  $('lot-code').textContent='Stock '+c.id+'   /   '+c.drive+'   /   '+fuelSystem(c.id,'stock');
  $('lot-name').textContent=c.name;
  $('lot-spec').textContent=c.code+'   ·   '+c.spec.engine.powerKW+' kW   ·   '+c.spec.engine.torqueNm+' Nm';
  $('lot-price').textContent=money(c.price);
  render($('lot-car'),c.id);
  for(const b of gears){
   const key=b.dataset.box;b.hidden=!c.boxes.includes(key);
   b.textContent=c.spec[key].ratios.length+'-speed '+(key==='manual'?'manual':'auto');
   b.setAttribute('aria-pressed',String(box===key));b.disabled=pending||owned(c);
  }
  buy.disabled=owned(c)||balance()<0||pending;
  buy.textContent=pending?'Saving…':owned(c)?'In My Cars':review?'Confirm purchase':'Review';
  cancel.hidden=!review;cancel.disabled=exit.disabled=pending;
  message.textContent=note||(owned(c)?'Select this car with the garage keys.':balance()<0?
   money(-balance())+' more needed.':review?(ledger.cars.length===capacity-1?'Last space · ':'')+box+' · '+money(balance())+' left after purchase.':'Includes registration and a complete stock engine.');
 }
 for(const b of gears)b.onclick=()=>{if(!pending){box=b.dataset.box;review=false;paint()}};
 exit.onclick=()=>{if(!pending)dialog.close()};
 dialog.oncancel=e=>{if(pending)e.preventDefault();else if(review){e.preventDefault();review=false;paint()}};
 cancel.onclick=()=>{review=false;paint()};
 buy.onclick=async()=>{
  if(pending||buy.disabled)return;
  if(!window.MMCGarage.requestGarageSpace(ledger.cars.length))return;
  if(!review){review=true;paint();cancel.focus();return}
  const {id,price}=selected;
  pending=true;saving(true);paint();let note;
  try{
   ledger=await account.fleet({action:'buy',id,price,transmission:box});
   note=ledger.added.plate+' · Delivered. Use the garage keys to drive it.';
  }catch(e){
   note=e.message;
   try{ledger=await account.fleet()}catch{}
   if(note==='Garage full')window.MMCGarage.requestGarageSpace(ledger.cars.length);
  }finally{pending=false;saving(false);review=false;paint(note)}
 };
 return {async open(){
  ledger=await account.fleet();review=false;
  box=selected.boxes[0];paint();dialog.showModal();
  rows[stock.indexOf(selected)].focus();
 }};
}
