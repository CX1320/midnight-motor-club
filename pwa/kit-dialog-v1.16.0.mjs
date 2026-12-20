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
