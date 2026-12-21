import {allCars} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {enter} from './events-v1.19.0.mjs';
export async function openLeague(ctx){
 const {page,row,cleanup}=ctx;
 let ready=false,busy=false,timer,close;
 cleanup(()=>{clearInterval(timer);close?.()});
 const note=row('Connecting to the club…');
 const panel=document.createElement('div');page.append(panel);
 function line(text){
  const node=document.createElement('article');node.textContent=text+' ';panel.append(node);return node;
 }
 function button(parent,text,action,args=()=>({})){
  const b=document.createElement('button');b.textContent=text;parent.append(b);
  b.onclick=()=>send(action,args());
 }
 function field(el,placeholder){
  const f=document.createElement('input');f.placeholder=placeholder;f.maxLength=24;el.append(f);return f;
 }
 async function send(action,args={}){
  if(busy||!page.isConnected)return;
  busy=true;
  try{
   const token=await window.MMCAccount.clubToken();
   if(!ready){const probe=await fetch("/club-api",{redirect:"error",signal:AbortSignal.timeout(5000)});if(!probe.ok||!probe.headers.get("content-type")?.includes("application/json")||(await probe.json()).service!=="mmc-league-1")throw Error("League service offline.");ready=true}
   const response=await fetch('/club-api',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:action==='pulse'?'view':action,ref:crypto.randomUUID(),...args}),signal:AbortSignal.timeout(10000)});
   if(!response.headers.get('content-type')?.includes('application/json'))throw Error('League service unavailable.');
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Unavailable');
   if(!page.isConnected)return;
   if(action==='enter'){
    clearInterval(timer);close?.();panel.replaceChildren();note.textContent='Monthly time trial';
    const area=document.createElement('div');panel.append(area);
    await enter('Touge',{...ctx,page:area,model:'01',plate:'MMC-001',paint:'',pose:ctx.loanPose,
     inspect:async()=>({plate:'MMC-001',project:{},rows:[]}),
     entry:data,cleanup:f=>close=f,row:t=>{const e=document.createElement('article');e.textContent=t;area.append(e);return e},
     submit:inputs=>send('finish',{inputs,ticket:data.ticket})});
    return;
   }
   if(action==='finish')close?.();
   if(action==='pulse'){const n=panel.querySelector('small');if(n)n.textContent=presence(data);return}
   render(data);
  }catch(e){note.textContent=e.message}finally{busy=false}
 }
 function presence(d){return 'At the meet • '+d.drivers.map(x=>'#'+x.id+(x.crew?' ['+x.crew+']':'')).join('  ')}
 function render(d){
  panel.replaceChildren();const m=d.me;
  note.textContent='Driver #'+m.id+' • '+m.credits+' league credits • Separate league garage';
  const lobby=document.createElement('small');lobby.textContent=presence(d);panel.append(lobby);
  const board=line(d.season+' / Touge • +100 credits for a personal best');
  button(board,'Enter','enter');button(board,'Refresh','view');
  d.leaders.forEach((l,i)=>line((i+1)+'. Driver #'+l.driver+' '+(l.crew||'')+' • '+((l.ticks-90)/30).toFixed(2)+' s'));
  if(m.crew)button(line(m.crew),d.crews.some(c=>c.owner===m.id)?'Disband crew':'Leave','leave');
  else{
   const team=line('Crew'),name=field(team,'Crew name');
   button(team,'Create','crew',()=>({name:name.value}));
   for(const c of d.crews)button(team,'Join '+c.name,'join',()=>({name:c.name}));
  }
  const shop=line(m.shop||'Workshop');
  if(m.shop)button(shop,'Produce kit · 40','produce');
  else{const name=field(shop,'Trading name');button(shop,'Open · 300','business',()=>({name:name.value}))}
  line('Garage and market • two bays. List a kit or spare vehicle at your asking price.');
  for(const g of d.goods){
   const el=line(g.title+' • '+(g.owner===m.id?'Yours':g.shop||'#'+g.owner));
   const id=g.id;
   if(g.owner!==m.id)button(el,'Buy · '+g.price,'buy',()=>({id,price:g.price}));
   else if(g.price)button(el,'Withdraw · '+g.price,'sell',()=>({id,price:0}));
   else{
    const price=field(el,'Price');price.type='number';price.min=1;
    button(el,'List','sell',()=>({id,price:+price.value}));
    if(!g.model){
     const select=document.createElement('select');el.append(select);
     for(const c of allCars)select.add(new Option(c.name,c.id));
     button(el,'Assemble · 250','build',()=>({id,model:select.value}));
    }
   }
  }
  clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)send('pulse')},15000);
 }
 await send('view');
}
