// Exercise the real device store in fresh, offline browser contexts.
// CHROMIUM_PATH=/path/to/chromium node pwa/block-swap-v1.16.7.test.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');

async function exercise({modelId,transmission,motors,previous='stock',saved}){
 const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
 const {createPerformanceStore}=await import('/pwa/performance-store-v1.16.11.mjs');
 const {createEngineStore}=await import('/pwa/engine-store-v1.16.11.mjs');
 const {createWearStore,currentParts,factorySpares}=await import('/pwa/wear-v1.16.11.mjs');
 const {range}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
 const {MOTORS,SETS,discoveries}=await import('/graphics-overhaul/physics/engine-projects-v1.16.3.mjs');
 const {buildOfflineStarter}=await import('/graphics-overhaul/physics/offline-starter-build-v1.16.7.mjs');
 const {initialRaceSimulation,advanceRaceSimulationStep}=await import('/graphics-overhaul/physics/race-simulation-v1.16.7.mjs');
 const {sdk,db,uid}=await openTestStore(),plate='TST-001';
 const context={sdk,db,uid,modelId,plate,auth:{currentUser:{uid}}};
 const store=createPerformanceStore(context),engine=createEngineStore(context),wear=createWearStore(context);
 const load=()=>store.load(uid,plate),fit=(id,remove=false)=>store.fit(uid,plate,id,remove);
 const project=()=>engine(uid,plate),wallet=sdk.doc(db,'profiles',uid);
 const check=(ok,detail)=>{if(!ok)throw Error(modelId+': '+detail)};
 const reject=async(action,pattern)=>{
  try{await action()}catch(e){if(pattern.test(e.message))return;throw e}
  throw Error('Expected rejection '+pattern);
 };
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const slots=['crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket'];
 const stand=previous==='stock'?[]:SETS[previous];
 const receipts=new Map(saved?.receipts);
 let balance=saved?.balance??500000;
 const quote=p=>({id:p.id,shop:p.shopId,expectedPrice:p.price,instanceId:crypto.randomUUID()});
 async function purchase(p){
  if(receipts.has(p.id))return receipts.get(p.id);
  const q=quote(p);
  await store.purchase(uid,q);balance-=p.price;
  check((await store.purchase(uid,q)).profile.cash===balance,'Receipt replay changed balance '+p.id);
  receipts.set(p.id,q.instanceId);
  return q.instanceId;
 }
 // An array describes the remaining pieces of a retail build. A restored
 // factory or salvage motor uses its own components after block removal.
 async function inspect(motor,required){
  const state=await load(),d=await project(),custom=Array.isArray(required);
  check(state.profile.cash===balance&&state.profile.rep===27,'Unexpected debit or REP');
  check(d.installed===motor&&!!d.swapBlock===custom,'Active engine '+motor);
  check(same(d.parts,stand)&&same(discoveries(d.parts),discoveries(stand)),'Changed salvage progress');
  check(state.inventory.length===receipts.size&&new Set(state.inventory.map(p=>p.id)).size===receipts.size&&
   state.inventory.every(p=>receipts.get(p.catalogId)===p.id&&p.price===p.paidPrice),'Lost, duplicated or changed receipt');
  check(state.fitted.length===(custom?10-required.length:0),'Unexpected fitted count '+motor);
  const mounts=await sdk.getDocsFromServer(sdk.collection(db,'vehicleBuilds',plate,'slots'));
  const occupied=mounts.docs.filter(s=>s.data().instanceId);
  check(occupied.length===state.fitted.length&&occupied.every(s=>state.fitted.some(p=>
   p.slot===s.id&&p.id===s.data().instanceId)),'Stale fitted slot '+motor);
  if(custom){
   const block=state.fitted.find(p=>p.slot==='block');
   check(block?.blockMotor===motor&&d.swapBlock.motor===motor&&d.swapBlock.previous===previous&&
    d.swapBlock.instanceId===block.id,'Block and active motor disagree');
   check(state.fitted.every(p=>p.requiredMotor===motor&&p.fittedSlot===p.slot),'Mixed engine families');
  }
  const record=await wear.load(d),info=currentParts(record,d,state.fitted,{},transmission);
  const spares=factorySpares(record,state.fitted,d.installed,d);
  check(!spares.some(p=>p.source==='original'),'A retail casting created a phantom factory spare');
  if(custom){
   const parked=spares.filter(p=>p.source==='parked');
   check(parked.length===slots.length+1&&['block',...slots].every(slot=>{
    const key=previous+'/'+(slot==='cam'?'cams':slot);
    return parked.some(p=>p.slot===slot&&p.id==='parked:'+key&&p.quantity===1&&
     p.health===(record.health[key]??100000000));
   }),'Previous engine was lost, duplicated or repaired');
  }else check(!spares.length,'Restored originals still in tote');
  const missing=info.rows.filter(r=>r.missing);
  const expected=(required??[]).map(slot=>slot==='cam'?'cams':slot);
  check(same(missing.map(r=>r.slot).sort(),expected.sort()),'Missing slots '+motor+': '+missing.map(r=>r.slot));
  check(missing.every(r=>r.health===0&&r.severity==='Missing'&&info.conditions[r.slot]===0),'Missing part marked healthy');
  const build=()=>buildOfflineStarter({modelId,transmission,plate,laneId:'left',engineId:d.installed,
   upgrades:state.fitted,conditions:info.conditions});
  if(expected.length)await reject(build,/matching|missing/i);
  else{
   const {spec,initial}=build();
   if(motor!=='stock')check(Math.round(spec.engine.displacementM3*1e6)===MOTORS[motor].displacementCc,'Wrong displacement '+motor);
   const start=initialRaceSimulation(spec,initial);
   const step=advanceRaceSimulationStep(spec,start,{throttle:.3,footBrake:0,handbrake:0,clutchPedal:0});
   check(step.phase==='running'&&Number.isFinite(step.powertrain.engine.netTorqueNm),'Engine did not run '+motor);
  }
  return {info,state};
 }
 if(saved){
  const motor=motors.at(-1),{state}=await inspect(motor,[]);
  const block=state.fitted.find(p=>p.slot==='block');
  const rods=state.fitted.find(p=>p.slot==='rods');
  check(state.inventory.every(p=>p.slot==='block'?p.health===93456789:p.slot!=='rods'||p.health===81234567),'Swap or reload lost wear');
  await fit(rods.id,true);
  await inspect(motor,['rods']);
  await fit(rods.id);
  check((await inspect(motor,[])).info.conditions.rods===.81234567,'Rod refit reset wear');
  await fit(block.id,true);
  const restored=await inspect(previous);
  check(restored.info.conditions.block===.37&&restored.info.conditions.rods===.35123456,'Original wear not restored');
  check(restored.state.inventory.every(p=>!p.fittedPlate&&!p.fittedSlot),'Takeoff not in tote');
  check(restored.state.inventory.find(p=>p.id===block.id).health===93456789,'Removal reset wear');
  await fit(block.id);
  for(const slot of slots)await fit(receipts.get(state.inventory.find(p=>p.requiredMotor===motor&&p.slot===slot).catalogId));
  const {replacementPlan,newPart}=await import('/pwa/replacements-v1.16.12.mjs');
  const installed=await inspect(motor,[]);
  const repairs=replacementPlan({...installed.info,fitted:installed.state.fitted,plate,engine:motor,modelId,transmission,work:{}},[],{},'garage');
  for(const original of [block,rods]){
   const row=repairs.find(r=>r.slot===original.slot);
   check(row.catalogId===original.catalogId&&row.total===Math.ceil(original.price*(1e8-row.health)/1e8),'Mismatched repair quote');
   await newPart(context,row);balance-=row.total;
   const after=await load(),fresh=after.fitted.find(p=>p.slot===original.slot);
   check(after.profile.cash===balance&&fresh.id===original.id&&fresh.catalogId===original.catalogId&&fresh.condition===100,'Wrong replacement');
   check(!after.inventory.some(p=>p.id===original.id&&!p.fittedPlate),'Duplicate takeoff');
   check((await project()).swapBlock.instanceId===after.fitted.find(p=>p.slot==='block').id,'Block reference was not updated');
  }
  return {motors,receipts:receipts.size};
 }
 await sdk.setDoc(wallet,{id:modelId,transmission,cash:balance,rep:27});
 if(previous!=='stock'){
  await sdk.setDoc(sdk.doc(db,'engineProjects',uid),{plate,parts:stand,installed:'stock'});
  await engine(uid,plate,'fit',previous,'stock');
 }
 // The original engine must return with its own wear even after several swaps.
 await wear.save((await inspect(previous)).info,{block:.37,rods:.35123456});
 const {offers}=await store.load(uid,plate,{includeCatalog:true,supplier:'raceworks'});
 const part=(motor,slot)=>offers.find(p=>p.requiredMotor===motor&&p.slot===slot);
 const blocks=offers.filter(p=>p.blockMotor);
 check(blocks.length===(modelId==='03'?1:7)&&motors.every(m=>part(m,'block')),'Incorrect drivetrain catalogue');
 if(modelId==='03'){
  check(blocks[0].blockMotor==='k24'&&offers.every(p=>!p.requiredMotor||p.requiredMotor==='k24'),'RWD parts offered to Excel');
  for(const p of range.filter(p=>p.blockMotor&&p.blockMotor!=='k24'))await reject(()=>store.purchase(uid,quote(p)),/offer|fit|drivetrain/i);
 }
 let priorRods;
 for(const motor of motors){
  const rods=await purchase(part(motor,'rods'));
  await reject(()=>fit(rods),/fit|match|block/i);
  const block=await purchase(part(motor,'block'));
  await fit(block);
  await inspect(motor,slots);
  await reject(()=>engine(uid,plate,'fit','stock',motor),/block/i);
  if(priorRods)await reject(()=>fit(priorRods),/does not fit this engine/i);
  for(const [i,slot] of slots.entries()){
   const id=await purchase(part(motor,slot));
   await fit(id);
   if(i===slots.length-2)await inspect(motor,['headGasket']);
  }
  priorRods=rods;
  const {info}=await inspect(motor,[]);
  await wear.save(info,{block:.93456789,rods:.81234567});
 }
 return {balance,receipts:[...receipts]};
}

async function test(browser,scenario){
 const page=await browser.newPage({serviceWorkers:'block'}),external=[];
 try{
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://mmc.test'){external.push(url.href);return route.abort()}
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Engine swaps</title>'});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!file.endsWith('.mjs')||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,contentType:'text/javascript'});
  });
  await page.context().setOffline(true);
  await page.goto('https://mmc.test/');
  const saved=await page.evaluate(exercise,scenario);
  await page.reload();
  const result=await page.evaluate(exercise,{...scenario,saved});
  assert.equal(result.receipts,scenario.motors.length*10);
  assert.deepEqual(external,[]);
  console.log(scenario.modelId,scenario.transmission,result.motors.join(', '),result.receipts+' receipts, swaps, diagnosis, simulation and reload passed.');
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  await test(browser,{modelId:'01',transmission:'automatic',motors:['hemi','bbf','sbf','barra','k24','ls60','coyote']});
  await test(browser,{modelId:'02',transmission:'manual',motors:['bbf','sbf'],previous:'ls'});
  await test(browser,{modelId:'03',transmission:'manual',motors:['k24']});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
