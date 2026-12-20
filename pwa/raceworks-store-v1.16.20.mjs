import {raceShiftLimit} from '../graphics-overhaul/physics/offline-starter-build-v1.16.20.mjs';
import {jobSupplier,shopCopy} from '../graphics-overhaul/physics/progression-v1.16.20.mjs';
import {drivetrain} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';
import {requireAccess} from '../graphics-overhaul/physics/raceworks-access-v1.16.15.mjs';
import {CATALOG_BY_ID} from '../graphics-overhaul/physics/workshop-catalog-v1.16.20.mjs';
import {controllerJobs,migrateLaunch} from '../graphics-overhaul/physics/controllers-v1.16.20.mjs';
import {raceworksMenu,checkedBuild,validRatios} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
import {effectiveEngine} from './engine-store-v1.16.11.mjs';
import {cleanProfile} from './profile-v1.16.3.mjs';
export function createRaceworks({sdk,db,auth}){
 const ref=(path,key)=>sdk.doc(db,path,key);
 function owner(uid){if(!uid||auth.currentUser?.uid!==uid)throw Error('Account changed')}
 const decode=s=>s.exists()?checkedBuild(s.data().work):{};
 async function read(uid,plate,withSettings=false){
  owner(uid);const snap=await sdk.getDocFromServer(ref('raceworks',plate));owner(uid);return withSettings?{work:decode(snap),controllers:snap.data()?.controllers??{}}:decode(snap);
 }
 async function order(uid,vehicle,quote=null,shop='raceworks'){
  owner(uid);
  const {plate,modelId}=vehicle,job=ref('raceworks',plate),player=ref('profiles',uid),engine=ref('engineProjects',uid);
  const result=await sdk.runTransaction(db,async tx=>{
   const [p,s,m]=await Promise.all([tx.get(player),tx.get(job),tx.get(engine)]);
   owner(uid);
   await requireAccess({sdk,db,uid,tx,shop},p.data());
   const profile=cleanProfile(p.data()),work=decode(s);
   if(profile.id!==modelId||m.exists()&&m.data().plate!==plate)throw Error('Car changed');
   const motor=effectiveEngine(modelId,m.exists()?m.data().installed:'stock');
   const wearRef=ref('vehicleWear',plate),block=motor+'-block';
   // A sold takeoff still marks the casting as detached. Carry its exact
   // receipt through the quote so a stale checkout cannot buy it twice.
   const priorWear=work[block]?await tx.get(wearRef):null;
   const detached=Object.entries(priorWear?.data()?.removed??{}).filter(([,part])=>part.billet===block);
   const marker=detached.length===1&&detached[0][1].sold===true&&detached[0][1].key===motor+'/block'?detached[0][0]:'';
   const controllers=migrateLaunch(s.data()?.controllers);
   const boxId=(await tx.get(sdk.doc(db,'vehicleBuilds',plate,'slots','gearbox'))).data()?.instanceId;
   const boxPart=boxId&&CATALOG_BY_ID.get((await tx.get(sdk.doc(db,'upgradeStock',uid,'items',boxId))).data()?.catalogId);
   const includedBox=(box,build)=>box==='automatic'&&(!!build.autoRatios||controllers.proShift!=null||!!boxPart&&!boxPart.factory);
   function menu(build,box,relist){
    const settings=box==='manual'?{twoStep:3500,...controllers}:controllers;
    const maxShift=raceShiftLimit(modelId,motor);
    return [...baseMenu(build,box,relist),...controllerJobs(settings,maxShift)].filter(item=>{
     if(item.slot==='transCooler')return box==='automatic';
     if(['transLaunch','proShift','coupling','lockup'].includes(item.slot)&&box!=='automatic')return false;
     if(['slipper','biteDelay'].includes(item.slot)&&box!=='manual')return false;
     return jobSupplier(item)===shop;
    }).map(p=>{
     if(p.slot==='proShift'&&p.prior>maxShift&&p.level===0)
      return {...p,description:'Currently shifting at '+maxShift+' RPM (engine limit). Select a lower target or switch off.'};
     if(p.slot==='transLaunch'&&includedBox(box,build))return {...p,price:0,installed:true,name:'Transbrake · Included',description:'Hold TRANSBRAKE in first at stage. Release to launch. Set two-step RPM in Ignition.'};
     if(p.slot.endsWith('-block'))return {...p,art:'block',description:'Machined from a solid billet for builds that have outgrown the factory casting.'};
     return shopCopy(p);
    });
   }
   function baseMenu(build,box,relist){
    if(m.data()?.swapBlock)return raceworksMenu(build,motor,modelId,box)
     .filter(row=>row.slot!==block&&row.slot!==motor+'-head');
    if(!relist)return raceworksMenu(build,motor,modelId,box);
    const active={...build};
    delete active[block];
    const items=raceworksMenu(active,motor,modelId,box);
    items.find(row=>row.slot===block).soldMarker=marker;
    return items;
   }
   const items=menu(work,profile.transmission,marker);
   if(!quote)return {profile,items,motor,plate};
   const item=items.find(x=>x.id===quote.id);
   if(!item||item.installed||item.soldMarker!==quote.soldMarker||item.price!==quote.price||item.slot!==quote.slot||item.level!==quote.level||quote.plate!==plate)throw Error('Order changed');
   if(item.controller){
    if(['slipper','biteDelay'].includes(item.slot)&&profile.transmission!=='manual')throw Error('Manual transmission required.');
    const required={lockup:'coupling',boostMode:'boostRamp',nitrousStart:'nitrousRamp',nitrousTime:'nitrousRamp'}[item.slot];
    if(required&&controllers[required]==null)throw Error('Fit the '+({coupling:'race converter',boostRamp:'boost controller',nitrousRamp:'nitrous controller'})[required]+' first.');
    if(['transCooler','transLaunch','proShift','coupling','lockup'].includes(item.slot)&&profile.transmission!=='automatic')throw Error('Automatic transmission required.');

   }
   if(profile.cash<item.price)throw Error('Insufficient funds');
   const swap=item.slot==='swap',cash=profile.cash-item.price;
   const transmission=swap?item.level:profile.transmission;
   if(item.transmission&&item.transmission!==quote.transmission)throw Error('Transmission changed');
   if((item.controller||item.id.startsWith('cs16-'))&&JSON.stringify(item.prior)!==JSON.stringify(quote.prior))throw Error('Setting changed. Reopen the shop.');
   if(item.editor){
    if(!validRatios(item.slot,quote.ratios)||quote.ratios.length!==(['diff','stall','delay'].includes(item.editor)?1:item.editor)
      ||JSON.stringify(item.prior)!==JSON.stringify(quote.prior)||JSON.stringify(item.prior??item.factory)===JSON.stringify(quote.ratios))
     throw Error(item.editor==='stall'?'Stall RPM changed or invalid':'Gear ratios changed or invalid');
   }
   if(item.controller)controllers[item.slot]=item.level;
   const next=item.controller?work:{...work,[item.slot]:item.preset??(item.editor?[...quote.ratios]:item.level)};
   if(item.slot==='autoRatios'){
    if(item.preset)delete next.customBox;else next.customBox=1;
   }
   let returned=null;
   const newParts=swap?['gearbox','coupler']:item.slot.endsWith('-head')?[motor+'/cylinder-head']:item.slot.endsWith('-block')?[motor+'/block']:[];
   const wear=newParts.length?(priorWear??await tx.get(wearRef)):null;
   if(swap){delete next.customBox;delete next.autoRatios;delete next.manualRatios;delete next.stallRpm}
   const returnedIds=[];
   // A conversion replaces the box and coupler. Billet work replaces the
   // corresponding casting. Finish every read before writing the swaps.
   const displaced=await Promise.all(newParts.map(async key=>{
    const physical=key.split('/').at(-1),slot=sdk.doc(db,'vehicleBuilds',plate,'slots',physical);
    const id=(await tx.get(slot)).data()?.instanceId;
    if(!id)return null;
    const stock=sdk.doc(db,'upgradeStock',uid,'items',id),part=await tx.get(stock);
    if(part.data()?.fittedPlate!==plate||part.data().fittedSlot!==physical)throw Error('Fitted part changed');
    return {id,slot,stock};
   }));
   for(const part of displaced)if(part){
    tx.update(part.stock,{fittedPlate:'',fittedSlot:''});
    tx.set(part.slot,{instanceId:''});returnedIds.push(part.id);returned=part.id;
   }
   owner(uid);
   if(wear){
    const {health,epoch,removed:prior}=wear.exists()?wear.data():{health:{},epoch:0};
    const nextHealth={...health},removed={...prior},output=crypto.randomUUID();
    const receipt=item.soldMarker?{marker:item.soldMarker}:{};
    if(item.soldMarker)delete removed[item.soldMarker];
    for(const [index,key] of newParts.entries()){
     const id=index?output+'-b':output,marker='vacant-'+key;
     if(removed[marker])delete removed[marker];
     else removed[id]={key,health:health[key]??100000000,billet:'',...(swap?{transmission:profile.transmission}:{})};
     nextHealth[key]=100000000;
    }
    tx.set(wearRef,{...receipt,health:nextHealth,removed,output,epoch:epoch+1,job:'replace',at:sdk.serverTimestamp()});
   }
   tx.set(job,{controllers,work:next,slot:item.slot,paid:item.price,at:sdk.serverTimestamp()});
   tx.update(player,{cash,...(swap?{transmission}:{}),raceworksPlate:plate,raceworksAt:sdk.serverTimestamp()});
   return {profile:{...profile,cash,transmission},items:menu(next,transmission,marker&&!item.soldMarker),motor,plate,returned,returnedIds};
  });
  owner(uid);return result;
 }
 return {read,order};
}
