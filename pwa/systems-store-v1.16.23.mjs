import {devices,installedGuards} from '../graphics-overhaul/physics/containment-v1.16.23.mjs';
import {groups,parts,channels,settings,weatherAt,fuels} from '../graphics-overhaul/physics/systems-v1.16.23.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.16.23.mjs';
import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {raceUpgrades} from './nitrous-fit-v1.16.20.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';
const keyFor=(category,motor)=>['bottom','timing','lube','water','delivery','spark','air','pipes','wankel'].includes(category)?motor+'/'+category:category;
const field=(id,motor)=>keyFor(parts[id].group,motor)+'/'+id;
const recent=(old,description)=>[{at:Date.now(),description},...(old.history??[])].slice(0,30);
export function snapshot(data={},motor='stock',now=Date.now()){
 const health={},upgrades={};
 for(const id in parts)health[id]=data.health?.[field(id,motor)]??1;
 for(const k in groups)upgrades[k]=data.upgrades?.[keyFor(k,motor)]??0;
 for(const k in devices)if(data.upgrades?.[k])upgrades[k]=1;
 return {rev:data.rev??0,motor,health,upgrades,now,weather:weatherAt(now),settings:data.settings??{},
  litres:data.litres??40,charge:data.charge??1,fuel:data.fuel??'premium',atf:data.atf??1,
  ...Object.fromEntries(['at','temp','water','oil','trans','bottle'].filter(k=>data[k]!=null).map(k=>[k,data[k]]))};
}
export function saveSystems(data={},entry){
 const r=entry.systems;
 if(!r||r.rev!==(data.rev??0)||!entry.service?.run||!Number.isFinite(r.time))return null;
 if(data.run===entry.service.run&&data.time>=r.time)return null;
 if(data.run!==entry.service.run&&(data.previous??[]).includes(entry.service.run))return null;
 const health={...data.health};
 for(const [id,n] of Object.entries(r.health)){
  if(!parts[id]||!Number.isFinite(n)||n<0||n>1)throw Error('Invalid mechanical wear');
  const k=field(id,entry.engine);
  health[k]=Math.min(n,health[k]??1);
 }
 const next={...data,health,corner:r.corner??data.corner??'rearRight',time:r.time,run:entry.service.run,at:Date.now(),gauges:r.gauges,peak:r.peak,events:r.events};
 for(const id of ['litres','charge','atf','temp','water','oil','trans','bottle']){
  if(!Number.isFinite(r[id]))throw Error('Invalid vehicle reading');
  next[id]=r[id];
 }
 if(data.run&&data.run!==next.run)next.previous=[data.run,...(data.previous??[])].slice(0,12);
 const broken=Object.keys(entry.health??{}).filter(k=>entry.health[k]===0).map(k=>k.split('/').at(-1));
 for(const item of Object.values(entry.items??{}))if(item.health===0)broken.push(item.slot);
 if((r.failure||broken.length)&&next.reported!==next.run){
  const failure=r.failure?(parts[r.failure]?.label??(r.failure==='emptyTank'?'Out of fuel':'Battery flat')):'';
  next.history=recent(data,'Stopped · '+[failure,...broken].filter(Boolean).join(', '));
  next.reported=next.run;
 }
 return next;
}
const shops=['vanta','overpass','rookline','raceworks'];
export function serviceMenu(record,fit,shop=''){
 const items=channels(fit),available=new Set(items.map(p=>p.group)),actions=[];
 const add=(id,label,price,section,description,apply)=>actions.push({id,label,price,section,description,apply});
 if(shops.includes(shop)){
  const guards=installedGuards(record);
  for(const [id,[label,price,required,note]] of Object.entries(devices)){
   if(!fit[required]||guards[id]||record.upgrades[id]||id==='suppression'&&record.upgrades.safety===2||id==='diaper'&&record.upgrades.safety)continue;
   add('guard-'+id,label,price,'safety',note,d=>{d.upgrades={...d.upgrades,[id]:1}});
  }
  for(const k of available){
   const group=groups[k],current=record.upgrades[k];
   for(const level of [1,2]){
    if(level<=current)continue;
    const price=Math.ceil(group.price*(level===1?1:2.5)-(current===1?group.price:0));
    add('build-'+k+'-'+level,level===1?group.street:group.race,price,k,
     level===1?'Street package · fitted to this car.':'Competition package · fitted with credit for the street kit.',
     d=>{d.upgrades={...d.upgrades,[keyFor(k,record.motor)]:level}});
   }
  }
  return actions;
 }
 for(const p of items){
  const n=record.health[p.id];
  if(n>=1)continue;
  const cost=Math.ceil(groups[p.group].price*(1-n)*(.2+.055*(p.index%5)));
  add('fix-'+p.id,p.id==='emulsion'?'Flush coolant from oil':p.id==='extinguisher'&&!n?'Recharge fire suppression':(n?'Service ':'Replace ')+p.label,Math.max(4,cost),p.group,p.id==='emulsion'?'Removes contamination. Check for leaks separately.':'Restore this part only.',d=>{
   d.health={...d.health,[field(p.id,record.motor)]:1};
   if(p.id==='atf')d.atf=1;
  });
 }
 for(const [id,[name,,use,price]] of Object.entries(fuels)){
  if(record.fuel===id&&record.litres>=39.999)continue;
  const amount=record.fuel===id?40-record.litres:40;
  add('fuel-'+id,name,Math.ceil(price*amount),'pit',
   (record.fuel===id?'Top up':'Drain and refill')+' to 40 L.'+(use>1&&record.upgrades.delivery!==2?' Requires alcohol-ready hardware for correct flow.':''),
   d=>{d.fuel=id;d.litres=40});
 }
 if(record.charge<1)add('charge','Charge battery',0,'pit','Restore charge. Check the alternator if it runs down again.',d=>{d.charge=1});
 if(fit.auto&&record.atf<1)add('fillAtf','Top up ATF',35,'pit','Top up fluid. Repair any leak separately.',d=>{d.atf=1});
 add('cool','Cool down',0,'pit','Wait in the pits and return to operating temperature.',d=>{d.water=95;d.oil=95;d.temp=record.weather.temp;d.trans=record.weather.temp;d.bottle=record.weather.temp});
 if(fit.nitrous)add('purge','Purge and warm bottle',12,'pit','Clear the line and bring the bottle up to temperature.',d=>{d.bottle=29;d.health={...d.health,[field('purge',record.motor)]:1}});
 for(const [key,[label,choices]] of Object.entries(settings)){
  if(({premix:!fit.rotary,jets:!fit.carb,pulley:!fit.blower,instant:!fit.shaft})[key])continue;
  for(const n of choices)if((record.settings[key]??choices[Math.floor(choices.length/2)])!==n)
   add('tune-'+key+'-'+n,label+' · '+n,0,'tune','Set for this car.',d=>{d.settings={...d.settings,[key]:n}});
 }
 return actions;
}
export async function workshop({sdk,db,auth,ctx,shop='',order=null}){
 const uid=auth.currentUser?.uid,{plate,engine,modelId}=ctx;
 if(!uid||!plate)throw Error('Select your car first.');
 if(shop&&!shops.includes(shop))throw Error('Unknown workshop');
 const profile=sdk.doc(db,'profiles',uid),ref=sdk.doc(db,'vehicleSystems',plate);
 const {spec}=buildOfflineStarter({...ctx,engineId:engine,upgrades:raceUpgrades(ctx.fitted),laneId:'left',mode:'driver'});
 const fit=spec.hardware;
 return sdk.runTransaction(db,async tx=>{
  const [wallet,s,m]=await Promise.all([tx.get(profile),tx.get(ref),tx.get(sdk.doc(db,'engineProjects',uid))]);
  const player=cleanProfile(wallet.data());
  if(auth.currentUser?.uid!==uid||player.id!==modelId||player.transmission!==ctx.transmission||(m.data()?.installed??'stock')!==engine||m.exists()&&m.data().plate!==plate)throw Error('Car changed. Reopen Systems.');
  if(shop)await requireAccess({sdk,db,uid,shop,tx},wallet.data());
  let data=s.data()??{},record=snapshot(data,engine),menu=serviceMenu(record,fit,shop);
  if(order){
   const action=menu.find(x=>x.id===order.id);
   if(!action||record.rev!==order.rev||action.price!==order.price||order.plate!==plate||order.engine!==engine)throw Error('Quote changed. Reopen Systems.');
   if(player.cash<action.price)throw Error('Not enough cash.');
   data={...data,rev:record.rev+1,history:recent(data,action.label+' · $'+action.price)};
   action.apply(data);
   if(action.price){player.cash-=action.price;tx.update(profile,{cash:player.cash})}
   tx.set(ref,data);
   record=snapshot(data,engine);menu=serviceMenu(record,fit,shop);
  }
  return {record,fit,plate,engine,profile:player,history:data.history??[],peak:data.peak??{},gauges:data.gauges??{},
   actions:menu.map(({apply,...x})=>({...x,plate,engine,rev:record.rev}))};
 });
}

// Read before the first write. Record only a job committed by this transaction.
export async function serviceLog(tx,sdk,db,plate){
 const ref=sdk.doc(db,'vehicleSystems',plate);
 const prior=(await tx.get(ref)).data()??{};
 return (description,oilMotor=null)=>{
  const next={...prior,history:recent(prior,description),rev:(prior.rev??0)+1};
  if(oilMotor)next.health={...prior.health,[field('emulsion',oilMotor)]:1};
  tx.set(ref,next);
 };
}

// Derive garage damage from the current wear and installed parts. A
// replacement must clear its own mark without erasing unrelated faults.
export function parkedDamage(data,record,engine,fitted,transmission){
 const sys=snapshot(data,engine),events=Object.keys(sys.health).filter(k=>sys.health[k]===0);
 const slots=new Set(fitted.map(p=>p.fittedSlot??p.slot));
 for(const [key,value] of Object.entries(record?.health??{})){
  const [motor,part]=key.split('/'),id=part??motor;
  if(value!==0||part&&motor!==engine||slots.has(id)||record.removed?.[key])continue;
  events.push(id);
 }
 for(const p of fitted)if((p.health??p.condition)===0)events.push(p.fittedSlot??p.slot);
 return {events,corner:data?.corner??'rearRight',guards:installedGuards(sys),
  blower:fitted.some(p=>p.adderKind==='supercharger'),auto:transmission==='automatic'};
}
