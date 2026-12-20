import {SCRAP_PRICE} from './yard-store-v1.16.11.mjs';
import {SALE_PRICE,kgText,wearLabel} from './engine-store-v1.16.11.mjs';
const $=id=>document.getElementById('yard'+(id?'-'+id:''));
const money=n=>'$'+n.toLocaleString('en-AU');
function node(parent,tag,text){
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
}
export function mountYard(account,sync,setBusy){
 const box=$(),min=$('min'),go=$('go'),note=$('note'),list=$('list'),total=$('quote');
 const tabs=[...box.querySelectorAll('[data-yard]')];
 let data,mode='scrap',page=0,chosen=new Set(),confirming=false,saving=false,token=0;
 let prefSave=Promise.resolve(),preference=0;
 const filter=()=>data.worn.filter(r=>r.score<=(100-Number(min.value))*1e6);
 const clear=()=>{page=0;chosen.clear();confirming=false;note.textContent=''};
 const close=()=>{if(!saving)box.close()};
 $('close').onclick=close;
 box.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
 box.addEventListener('close',()=>{if(!box.open){token++;data=null}});
 function lock(value){
  setBusy(value);saving=value;
  for(const n of [...tabs,$('close'),min,$('all'),$('prev'),$('next'),go])n.disabled=value;
  list.inert=value;
 }
 function choices(){
  return mode==='worn'?filter():mode==='cuts'?data.cuts:[];
 }
 function update(){
  const n=chosen.size,cut=data.cuts.find(c=>chosen.has(c.id));
  let caption='',price=0;
  if(mode==='scrap'){
   const qty=data.scrap.length;
   price=qty*SCRAP_PRICE;caption='Sell scrap';
   total.textContent=qty?qty+' pieces · '+money(price):'No scrap to sell';
  }else if(mode==='worn'){
   price=n*SALE_PRICE;caption='Sell selected';
   total.textContent=n+' selected · '+money(price);
   $('all').textContent=n&&n===filter().length?'Clear all':'Select all';
   $('all').disabled=!filter().length;
  }else{
   price=cut?.price??0;caption='Import';
   total.textContent=cut?cut.name+' · '+money(price):data.cuts.length?'Choose a donor':'';
   if(cut)note.textContent=data.profile.cash<price?'Not enough cash.':'Used engine for the stand. '+(cut.duplicates?cut.duplicates+' duplicate parts go to your totes.':'Your gearbox stays fitted.');
  }
  go.hidden=!price;
  go.disabled=saving||!price||(mode==='cuts'&&price>data.profile.cash);
  go.textContent=confirming?'Confirm '+money(price):caption;
 }
 function render(){
  list.replaceChildren();$('filter').hidden=mode!=='worn';$('pages').hidden=true;go.hidden=true;total.textContent='';
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.yard===mode));
  if(!data){$('filter').hidden=true;return}
  $('value').textContent=min.value+'%';
  if(mode==='scrap'){
   const grams=data.scrap.reduce((sum,r)=>sum+r.grams,0);
   const hero=node(list,'div','');hero.className='yard-stock';
   node(hero,'small','SCRAP STOCKPILE');node(hero,'strong',kgText(grams));
   node(hero,'span',data.scrap.length?'Bulk sale · '+money(SCRAP_PRICE)+' per piece':'Scrap a part at 100% wear in your totes to add it here.');
  }else{
   const rows=choices(),limit=matchMedia('(max-height: 480px)').matches?2:5;
   const count=Math.ceil(rows.length/limit);
   page=Math.max(0,Math.min(page,count-1));
   if(!rows.length)node(list,'p',mode==='cuts'?'No compatible donors. Select a RWD or AWD car in My Cars.':'No spare parts at or above '+min.value+'% wear.');
   for(const r of rows.slice(page*limit,page*limit+limit)){
    const b=node(list,'button','');b.className='yard-row';
    const label=mode==='cuts'?r.name:r.item.name;
    b.setAttribute('aria-pressed',String(chosen.has(r.id)));
    node(b,'span',label);
    node(b,'b',mode==='cuts'?r.owned?'On stand':money(r.price):wearLabel(r.score/1e6));
    b.disabled=!!r.owned;
    b.onclick=()=>{
     if(saving)return;
     confirming=false;note.textContent='';
     if(chosen.has(r.id))chosen.delete(r.id);
     else{if(mode==='cuts')chosen.clear();chosen.add(r.id)}
     render();list.querySelectorAll('button')[[...rows].indexOf(r)-page*limit]?.focus({preventScroll:true});
    };
   }
   $('pages').hidden=count<=1;$('page').textContent=(page+1)+' / '+count;
   $('prev').disabled=!page;$('next').disabled=page+1>=count;
  }
  update();
 }
 for(const tab of tabs)tab.onclick=()=>{if(!saving){mode=tab.dataset.yard;clear();render()}};
 $('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};
 $('all').onclick=()=>{
  confirming=false;note.textContent='';
  const rows=filter();chosen=chosen.size===rows.length?new Set():new Set(rows.map(r=>r.id));render();
 };
 min.oninput=()=>{if(data&&!saving){clear();render()}};
 min.onchange=()=>{
  if(!data||saving)return;
  const owner=data.owner,value=Number(min.value),seq=++preference;
  prefSave=prefSave.then(()=>{if(seq===preference)return account.yardMinimum(owner,value)}).catch(()=>{
   if(box.open&&seq===preference)note.textContent='Could not save minimum wear. Try again.';
  });
 };
 async function load(message=''){
  const t=++token;clear();data=null;render();note.textContent='Checking stock…';
  try{
   await prefSave;const next=await account.yardStock();
   if(!box.open||t!==token)return;
   data=next;sync(data.profile);min.value=String(data.minimum);render();note.textContent=message;
  }catch(e){if(t===token&&box.open)note.textContent='Could not refresh inventory. Reopen to check your balance.'}
 }
 go.onclick=async()=>{
  if(!data||saving||go.hidden||go.disabled)return;
  if(!confirming){
   confirming=true;update();
   note.textContent=mode==='scrap'?'Sell the entire stockpile?':mode==='worn'?'Sell the selected spares permanently?':'Send this used engine to your stand?';
   return;
  }
  const count=mode==='scrap'?data.scrap.length:chosen.size;
  lock(true);note.textContent='Saving…';
  let message;
  try{
   const player=await account.yardTrade(data,mode,[...chosen],Number(min.value));sync(player);
   message=mode==='cuts'?'Delivered to your engine stand.':count+' sold · +'+money(count*(mode==='scrap'?SCRAP_PRICE:SALE_PRICE));
  }catch{message='Sale or import interrupted. Check your updated stock before retrying.'}
  finally{lock(false)}
  await load(message);
 };
 window.addEventListener('resize',()=>{if(box.open&&data&&!saving)render()});
 return {open(){mode='scrap';box.showModal();tabs[0].focus();void load()}};
}
