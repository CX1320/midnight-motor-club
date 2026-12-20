import {task} from './field-tasks-v1.16.15.mjs';
const money=n=>'$'+n.toLocaleString('en-AU');
const lessons=['Oil filter','Head bolts','Intake seal','Synchroniser','Flange marks','Front toe','Star pattern','Brake pads','Seat belt'];
export async function openWorkshop(account,plate,name){
 const d=document.createElement('dialog');d.id='car-workshop';d.setAttribute('aria-label','Repair clipboard');
 d.innerHTML='<header><div><small></small><h2></h2></div><button aria-label="Close repairs">×</button></header><section></section><main></main><footer role="status"></footer>';
 const close=d.querySelector('button'),list=d.querySelector('main'),note=d.querySelector('footer'),info=d.querySelector('section');
 d.querySelector('small').textContent='REPAIR CLIPBOARD   /   '+plate;d.querySelector('h2').textContent=name;
 let locked=false;
 const done=new Promise(resolve=>{d.onclose=()=>{d.remove();resolve()}});
 close.onclick=()=>{if(!locked)d.close()};
 d.oncancel=e=>{if(locked)e.preventDefault()};
 document.body.append(d);d.showModal();
 function lock(v){locked=v;close.disabled=v;list.inert=v}
 async function refresh(message=''){
  lock(true);
  try{
   const {plan:p,profile}=await account.fleet({action:'workshop',plate});
   list.replaceChildren();info.replaceChildren();
   const blocked=p.groups.some(g=>g.blocked);
   const stats=[['Cash',money(profile.cash)],['Spent here',money(p.spent)],['To repair',blocked?'Parts needed':money(p.remaining)]];
   if(p.found)stats.push(['Restored sale',money(p.value+p.credit)],['Projected profit',blocked?'—':money(p.value+p.credit-p.spent-p.remaining)]);
   for(const [label,v] of stats){
    const el=document.createElement('div');el.textContent=label;
    const b=document.createElement('strong');b.textContent=v;el.append(b);info.append(el);
   }
   for(const [i,g] of p.groups.entries()){
    const b=document.createElement('button');b.dataset.group=g.id;b.dataset.done=g.condition===100;
    b.style.setProperty('--condition',g.condition+'%');
    b.innerHTML='<span></span><strong></strong><small></small><b></b>';
    b.querySelector('span').textContent=g.name;b.querySelector('strong').textContent=g.condition+'%';
    b.querySelector('small').textContent=g.blocked?'Fit matching parts first':g.items.map(x=>x.name).join(', ')||lessons[i];
    b.querySelector('b').textContent=g.blocked?'Missing':g.cost?money(g.cost):'Practice';
    b.disabled=g.blocked||g.cost>profile.cash;
    b.onclick=async()=>{
     if(locked)return;
     lock(true);
     try{
      const passed=await task('restore',{caption:(g.cost?'REPAIR  '+money(g.cost):'FREE PRACTICE')+'   /   '+g.name,parts:[{...g,slot:g.id}],repair:true});
      if(!passed){note.textContent='Cancelled. No charge.';return}
      if(!g.cost){note.textContent=lessons[i]+' practice completed. No charge.';return}
      await account.fleet({action:'repairGroup',plate,signature:p.signature,group:g.id});
      await refresh(g.name+' repaired for '+money(g.cost)+'. ');
     }catch(e){await refresh(e.message+' ')}
     finally{lock(false)}
    };
    list.append(b);
   }
   note.textContent=message+(p.ready?'100% condition. ':p.found?(p.roadworthy?'Roadworthy. ':'Reach 70% in each category to drive. '):'')+
    (p.found?'Full value at 100%. Upgrade credit '+money(p.credit)+'. Profit counts clipboard repairs only.':'One lesson repairs the listed items. Practise healthy categories for free.');
  }catch(e){list.replaceChildren();note.textContent=e.message}
  finally{lock(false)}
 }
 await refresh();return done;
}
