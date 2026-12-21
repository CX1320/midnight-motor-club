export function standings(uid,storage){
 const scores=[],prefix='mmc-offline-times:'+uid+':',suffix=':mmc-quarter';
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);
  if(!key?.startsWith(prefix)||!key.endsWith(suffix))continue;
  try{
   const {best,latest}=JSON.parse(storage.getItem(key));
   if(best?.valid&&Number.isFinite(best.etS)&&best.etS>0)
    scores.push({...best,plate:key.slice(prefix.length,-suffix.length),last:latest?.valid?latest.etS:null});
  }catch{}
 }
 return scores.sort((a,b)=>a.etS-b.etS);
}
export function openClub(ctx){
 const {dialog,uid,plate,name,inspect}=ctx;
 dialog.innerHTML='<header><b></b><button>Close ×</button></header><nav></nav><main></main>';
 dialog.querySelector('b').textContent=name+'   /   '+plate;
 dialog.querySelector('button').onclick=()=>dialog.close();
 const nav=dialog.querySelector('nav'),main=dialog.querySelector('main');
 let dispose,active;
 function clear(){dispose?.();dispose=null;active=null;main.replaceChildren()}
 dialog.addEventListener('close',function finish(){if(dialog.open&&main.isConnected)return;dialog.removeEventListener('close',finish);clear()});
 function tab(title,run){
  const button=document.createElement('button');nav.append(button);button.textContent=title;
  button.onclick=()=>{
   clear();active=button;
   for(const b of nav.children)b.setAttribute('aria-pressed',String(b===active));
   const page=document.createElement('div');main.append(page);
   function row(text){const el=document.createElement('article');el.textContent=text;page.append(el);return el}
   Promise.resolve().then(()=>run({...ctx,page,row,cleanup:fn=>{if(page.isConnected)dispose=fn;else fn()}})).catch(e=>row(e.message));
  };
 }
 tab('Strip records',({row})=>{
  row('Local quarter-mile • best clean pass per plate, including former cars');
  const entries=standings(uid,localStorage);
  if(!entries.length)row('Complete a clean pass at the strip to set your first time.');
  entries.forEach(({plate:id,etS,last,trapMph},i)=>{
   const delta=Number.isFinite(last)?'   •   Last +'+(last-etS).toFixed(3)+' s':'';
   row('#'+(i+1)+'   '+id+'    /    '+etS.toFixed(3)+' s   •   '+(trapMph*1.609344).toFixed(1)+' km/h'+delta).style.color=id===plate?'#ffce84':'';
  });
 });
 tab('Pre-race check',async({row})=>{
  const line=row('Checking fitted parts…'),info=await inspect();
  if(info.plate!==plate)throw Error('Vehicle changed. Reopen the club.');
  const parts=info.rows.slice().sort((a,b)=>a.health-b.health);
  line.textContent=info.project.emptyBay?'Empty engine bay':parts.some(x=>x.health===0)?'Repairs required':'Fitted parts • lowest condition first';
  row('Track scrutineering still applies.');
  for(const p of parts)row(p.name+'  /  '+(p.missing?'Missing':p.health===0?'Failed':Math.floor(p.health/1e6)+'%'));
 });
 if(ctx.event&&ctx.event!=='club')nav.replaceChildren();
 if(ctx.event==='staging'){
  nav.remove();
  const title=document.createElement('strong');title.textContent='STAGING   /   Choose a lobby';main.append(title);
  for(const [category,label] of [['quarter','1/4 mile • Prep'],['eighth','1/8 mile • Prep'],['dry','1/8 mile • No prep'],['roll','Roll racing • 60 km/h']]){
   const b=document.createElement('button');b.textContent=label;b.dataset.category=category;b.className='staging-choice';main.append(b);
   b.onclick=()=>{
    if(category==='roll'){
     main.replaceChildren();
     const div=document.createElement('div');main.append(div);
     const row=t=>{const el=document.createElement('article');el.textContent=t;div.append(el);return el};
     import('./events-v1.19.0.mjs').then(m=>m.enter('Roll race',{...ctx,page:div,row,cleanup:f=>{if(div.isConnected&&dialog.open)dispose=f;else f()}})).catch(e=>row(e.message));
    }else{dialog.close();ctx.stage(category)}
   };
  }
  main.querySelector('button').focus();return;
 }
 if(['Touge','Practice','Burnout'].includes(ctx.event)){
  const label={Touge:'Vista Heights • Downhill',Practice:"Macca’s • Burnout practice",Burnout:'Racetrack • Burnout competition'}[ctx.event];
  tab(label,async c=>(await import('./events-v1.19.0.mjs')).enter(ctx.event==='Touge'?'Touge':'Burnout',{...c,practice:ctx.event==='Practice'}));
  nav.firstChild.click();return;
 }
 for(const title of ['Circuit','Show','Crew'])tab(title,async c=>(await import('./events-v1.19.0.mjs')).enter(title,c));
 tab('Online',async c=>(await import('./league-v1.19.0.mjs')).openLeague(c));
 // Club extensions
 nav.firstChild.click();
}
