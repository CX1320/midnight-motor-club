// The shop owns each purchase. Only display balances and parts it confirms.
const money=value=>'$'+value.toLocaleString('en-AU');
function add(parent,tag,cls,text){
 const element=document.createElement(tag);
 if(cls)element.className=cls;
 if(text!=null)element.textContent=text;
 if(tag==='button')element.type='button';
 parent.append(element);
 return element;
}

export async function openKit({item,read,buy,install}){
 if(document.getElementById('kit-dialog'))return null;
 const dialog=document.createElement('dialog');
 dialog.id='kit-dialog';
 dialog.setAttribute('aria-labelledby','kit-title');
 dialog.setAttribute('aria-describedby','kit-spec kit-status');
 const head=add(dialog,'header');
 const meta=add(head,'div','kit-meta');
 const heading=add(meta,'span','','Kit parts');
 const cash=add(meta,'strong','','Cash —');
 const close=add(meta,'button','','×');
 close.id='kit-close';close.setAttribute('aria-label','Close kit');
 const [name,...detail]=item.name.split(' · ');
 add(head,'h2','',name).id='kit-title';
 add(head,'p','',detail.join(' · ')).id='kit-spec';
 const progress=add(head,'div','kit-progress');
 progress.setAttribute('aria-hidden','true');
 const list=add(dialog,'ul','kit-parts');
 const footer=add(dialog,'footer');
 const status=add(footer,'p','','Checking parts…');
 status.id='kit-status';status.setAttribute('role','status');
 const retry=add(footer,'button','','Retry');
 const fit=add(footer,'button','','Install');fit.id='kit-install';
 let current=null,pending=false,completed=false;

 function ready(){
  return current&&!current.installed&&current.parts.length>0&&current.parts.every(part=>part.owned);
 }
 function draw(){
  const {parts,installed,profile}=current;
  cash.textContent='Cash '+money(profile.cash);
  const owned=parts.filter(p=>p.owned).length;
  heading.textContent=installed?'Kit fitted':owned+' / '+parts.length+' owned';
  progress.replaceChildren();list.replaceChildren();
  for(const part of parts){
   add(progress,'i',part.owned?'owned':'');
   const row=add(list,'li',part.owned?'owned':'');
   const mark=add(row,'span','kit-mark',part.owned?'✓':'');
   mark.setAttribute('aria-hidden','true');
   const [title,...spec]=part.name.split(' · ');
   const label=add(row,'span','kit-name',title);
   const info=[part.spec||spec.join(' · '),part.group].filter(Boolean).join(' · ');
   if(info)add(label,'small','',info);
   if(part.owned){
    add(row,'span','kit-owned','Owned');
   }else{
    const button=add(row,'button','','Buy '+money(part.price));
    button.dataset.piece=part.key;
    button.setAttribute('aria-label','Buy '+part.name+' for '+money(part.price));
    button.disabled=!!installed||part.price>profile.cash;
    button.onclick=()=>run(()=>buy(part.key),'Buying…',part.key);
   }
  }
  const left=parts.reduce((sum,p)=>sum+(p.owned?0:p.price),0);
  fit.textContent=installed?'Fitted':'Install';
  status.textContent=installed?'Already fitted.':ready()?'Ready to install.':
    left>profile.cash?money(left-profile.cash)+' short for all parts.':money(left)+' in parts left.';
 }
 async function run(action,message,key){
  if(pending||!dialog.open)return;
  pending=true;close.disabled=fit.disabled=true;retry.hidden=true;
  list.inert=true;dialog.setAttribute('aria-busy','true');
  for(const button of list.querySelectorAll('button'))button.disabled=true;
  status.textContent=message;status.removeAttribute('data-error');
  let failed=false;
  try{
   const result=await action();
   if(!result?.profile||!Number.isFinite(result.profile.cash)||!Array.isArray(result.parts))
    throw Error('Check your parts again.');
   current=result;
   if(action===install){
    completed=true;dialog.close();return;
   }
   draw();
   if(key&&ready()&&dialog.open){
    const choice=await askInstall([{id:'kit',label:item.name}],item.plate);
    if(choice&&dialog.open){
     status.textContent='Installing…';
     current=await install();
     if(!current.installed)throw Error('Installation not confirmed.');
     completed=true;dialog.close();return;
    }
   }
  }catch(error){
   failed=true;
   if(current)draw();
   retry.hidden=!!current;
   status.dataset.error='true';
   status.textContent=error?.message||'Unable to confirm. Try again.';
  }finally{
   pending=false;close.disabled=false;list.inert=false;fit.disabled=!ready();
   dialog.removeAttribute('aria-busy');
   if(dialog.open){
    const available=[...list.querySelectorAll('button:enabled')];
    const target=failed&&available.find(b=>b.dataset.piece===key);
    (target||available[0]||(!fit.disabled?fit:!retry.hidden?retry:close)).focus({preventScroll:true});
   }
  }
 }
 const result=new Promise(resolve=>{
  dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault()});
  dialog.addEventListener('close',()=>{
   dialog.remove();
   resolve(current?{installed:completed||!!current.installed,profile:current.profile}:null);
  },{once:true});
 });
 close.onclick=()=>{if(!pending)dialog.close()};
 retry.onclick=()=>run(read,'Checking parts…');
 fit.onclick=()=>{if(ready())run(install,'Installing…')};
 document.body.append(dialog);dialog.showModal();
 retry.onclick();
 return result;
}

// One choice per compatible assembly. Confirming is the only path that
// installs anything. Back, outside click and Later leave ownership unchanged.
export function askInstall(choices,plate,bottleOnly=false){
 if(!choices.length)return null;
 const panel=document.createElement('dialog');
 panel.id='kit-ready';panel.setAttribute('aria-labelledby','kit-question');
 add(panel,'span','',plate?(bottleOnly?'Nitrous · ':'Kit complete · ')+plate:'Kit complete');
 add(panel,'h2','',bottleOnly?'Fit this bottle?':'Install full kit?').id='kit-question';
 const buttons=add(panel,'div','kit-actions');
 for(const {label,id} of choices){
  const fit=add(buttons,'button','kit-accept',bottleOnly?'Fit now':'Install');
  add(fit,'small','',label);
  fit.onclick=()=>panel.close(id);
 }
 const later=add(panel,'button','kit-later',bottleOnly?'Keep in tote':'Later');
 later.autofocus=true;later.onclick=()=>panel.close();
 return new Promise(resolve=>{
  panel.onclose=()=>{panel.remove();resolve(choices.find(c=>c.id===panel.returnValue)??null)};
  document.body.prepend(panel);panel.showModal();
 });
}
export function nitrousReady(jobs){
 const has=slot=>jobs.find(p=>p.slot===slot&&p.installed);
 return !!(has('jet')&&has('nozzle')&&has('solenoid')&&jobs.some(p=>p.toggle&&p.level===0)&&
  !(has('solenoid').level==='Dry'&&jobs.some(p=>p.slot?.startsWith('fuel-')&&p.level==='EFI')));
}
export async function offerBottle(account,plate,stockId,complete=true){
 const fitted=await account.loadFittedUpgrades();
 const current=fitted.find(p=>p.slot==='nitrous');
 if(current?.condition>0&&!stockId)return null;
 const bottleOnly=!complete||!!current;
 const choices=account.getOwnedSpareParts().filter(p=>p.modular&&p.slot==='nitrous'&&p.condition>0&&
  !p.fittedPlate&&(!stockId||p.id===stockId)).map(p=>({id:p.id,label:'Nitrous · '+p.physics.bottleLb+' lb bottle · '+Math.round((p.bottleRemaining??1)*100)+'%'+(current?' · Old bottle returns to tote':''),part:p}));
 const choice=await askInstall(choices,plate,bottleOnly);
 if(!choice)return null;
 if((await account.ensureStarterVehicle()).plate!==plate)throw Error('Car changed.');
 await account.installTotePart(choice.part);
 return choice.part;
}
// A supporting piece may finish a different kit from the one printed on
// its receipt. Only check leads compatible with the active engine.
export async function offerShelfKit(items,key,read,plate){
 const {piecesFor}=await import('../graphics-overhaul/physics/kit-pieces-v1.16.16.mjs');
 const {CATALOG_BY_ID}=await import('../graphics-overhaul/physics/workshop-catalog-v1.16.16.mjs');
 const held=new Set(items.filter(p=>p.pieceKey&&p.owned).map(p=>p.pieceKey));
 held.add(key);
 const choices=[];
 for(const lead of items.filter(p=>p.kitLead&&p.owned)){
  const parts=piecesFor(CATALOG_BY_ID.get(lead.kitId));
  if(!parts.some(p=>p.key===key)||!parts.every(p=>held.has(p.key)))continue;
  const status=await read(lead.kitId);
  if(!status.installed&&status.parts.every(p=>p.owned))choices.push({id:lead.kitId,label:lead.kitName});
 }
 return askInstall(choices,plate);
}
