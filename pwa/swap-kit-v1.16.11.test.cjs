// Run with CHROMIUM_PATH=/path/to/chromium node pwa/swap-kit-v1.16.7.test.cjs.
// Each case starts in its own offline profile and exercises real device transactions.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');

async function exercise({modelId,transmission,motor,induction}){
 const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
 const {createPerformanceStore,refillOffer}=await import('/pwa/performance-store-v1.16.11.mjs');
 const {createEngineStore}=await import('/pwa/engine-store-v1.16.11.mjs');
 const {createWearStore,currentParts}=await import('/pwa/wear-v1.16.11.mjs');
 const {powerAdders}=await import('/graphics-overhaul/physics/power-adder-catalog-v1.16.0.mjs');
 const {swapAdders}=await import('/graphics-overhaul/physics/swap-adders-v1.16.0.mjs');
 const {piecesFor}=await import('/graphics-overhaul/physics/kit-pieces-v1.16.3.mjs');
 const {shopPieces}=await import('/graphics-overhaul/physics/kit-shelves-v1.16.3.mjs');
 const {swapParts}=await import('/graphics-overhaul/physics/swap-parts-v1.16.0.mjs');
 const {buildOfflineStarter}=await import('/graphics-overhaul/physics/offline-starter-build-v1.16.7.mjs');
 const {initialRaceSimulation,advanceRaceSimulationStep}=await import('/graphics-overhaul/physics/race-simulation-v1.16.7.mjs');
 const {sdk,db,uid}=await openTestStore(),plate='KIT-001';
 const context={sdk,db,uid,modelId,plate,auth:{currentUser:{uid}}};
 const store=createPerformanceStore(context),wear=createWearStore(context),engine=createEngineStore(context);
 const check=(ok,message)=>{if(!ok)throw Error([modelId,motor,induction,message].join(' / '))};
 const reject=async(action,pattern)=>{
  try{await action()}catch(e){if(pattern.test(e.message))return;throw e}
  check(false,'Expected rejection '+pattern);
 };
 const args=k=>[uid,plate,k.shopId,k.id];
 const read=k=>store.kit(...args(k)),buy=(k,key)=>store.buyPiece(...args(k),key),fit=k=>store.installKit(...args(k));
 const load=()=>store.load(uid,plate),compatible=p=>p.fitmentModelIds.includes(modelId);
 const stock=powerAdders.filter(compatible);
 const custom=swapAdders.filter(p=>compatible(p)&&p.requiredMotor===motor);
 const originals=[stock.find(p=>p.adderKind===induction),stock.filter(p=>p.adderKind==='nitrous').at(-1)];
 const conversions=[custom.find(p=>p.adderKind===induction),
  custom.filter(p=>p.adderKind==='nitrous').at(induction==='turbo'?0:-1)];
 const hardware=swapParts.filter(p=>p.requiredMotor===motor),block=hardware.find(p=>p.blockMotor);
 check(conversions.every(k=>k?.revision==='mm13')&&hardware.length===10,'Missing swap parts');
 const paid=new Map(),full=100000000;
 let cash=1000000,remaining=1;
 await sdk.setDoc(sdk.doc(db,'profiles',uid),{id:modelId,transmission,cash,rep:10});
 async function mount(part){
  const instanceId=crypto.randomUUID();
  const result=await store.purchase(uid,{id:part.id,shop:part.shopId,expectedPrice:part.price,instanceId});
  cash-=part.price;
  check(result.profile.cash===cash,part.id+' charge');
  await store.fit(uid,plate,instanceId);
  return instanceId;
 }
 async function stale(kit){
  const changed=/engine|block/i;
  await reject(()=>read(kit),changed);
  await reject(()=>buy(kit,piecesFor(kit)[0].key),changed);
  await reject(()=>fit(kit),changed);
 }
 async function assemble(kit){
  const {parts}=await read(kit);
  const {inventory}=await load();
  const shelf=shopPieces(kit.shopId,modelId,inventory,kit.requiredMotor);
  const family=kit.requiredMotor?custom:stock;
  check(shelf.every(p=>family.some(k=>k.id===p.kitId)),kit.id+' offered on wrong motor shelf');
  check(parts.every(p=>shelf.some(s=>s.pieceKey===p.key&&s.price===p.price&&s.owned===p.owned)),kit.id+' shelf or ownership mismatch');
  check(parts.length===6&&new Set(parts.map(p=>p.key)).size===6,'Not six pieces for '+kit.id);
  check(parts.every(p=>p.owned===paid.has(p.key)),kit.id+' incompatible inventory');
  check(parts.reduce((n,p)=>n+p.price,0)===kit.price,kit.id+' parts total');
  for(const p of parts){
   if(p.owned)continue;
   await reject(()=>fit(kit),/buy every|required|missing/i);
   const result=await buy(kit,p.key);
   paid.set(p.key,full);cash-=p.price;
   check(result.profile.cash===cash,p.key+' charge');
  }
  const result=await fit(kit);
  check(result.installed&&result.profile.cash===cash,kit.id+' fitting charge');
  const mounted=(await load()).fitted.find(p=>p.catalogId===kit.id);
  check(mounted&&parts.every(p=>mounted.pieceHealth[p.key]===paid.get(p.key)),kit.id+' lost piece wear');
  if(kit.slot==='nitrous')check(mounted.bottleRemaining===remaining,'Assembly refilled the bottle');
  return mounted;
 }
 async function inspection(){
  const project=await engine(uid,plate),{fitted}=await load();
  return {...currentParts(await wear.load(project),project,fitted,{},transmission),fitted};
 }
 // A stripped kit must disappear from both the physical mount and the
 // receipt list. Every purchased piece must have exactly one loose copy.
 async function stripped(){
  const {profile,inventory}=await load(),loose=inventory.filter(p=>p.source==='kitPiece');
  const slots=await sdk.getDocsFromServer(sdk.collection(db,'vehicleBuilds',plate,'slots'));
  check(slots.docs.every(s=>!['induction','nitrous'].includes(s.id)||!s.data().instanceId),'Orphaned kit mount');
  check(profile.cash===cash&&!inventory.some(p=>p.adderKind&&p.source!=='kitPiece'),'Lingering assembly or changed balance');
  check(loose.length===paid.size&&new Set(loose.map(p=>p.pieceKey)).size===paid.size,'Lost or duplicated loose pieces');
  check(loose.every(p=>p.health===paid.get(p.pieceKey)&&!p.fittedPlate&&p.quantity===1),'Loose wear changed');
  const bottles=loose.filter(p=>p.bottle);
  check(bottles.length===1&&bottles[0].bottleRemaining===remaining,'Lost or duplicated gas');
 }
 for(const kit of conversions)await stale(kit);
 for(const kit of originals)await assemble(kit);
 const original=await inspection();
 remaining=.61;
 await wear.save(original,{induction:.93456789,nitrous:.81234567,bottleRemaining:remaining});
 for(const kit of originals)for(const piece of piecesFor(kit))paid.set(piece.key,kit.slot==='nitrous'?81234567:93456789);
 const staleFill=refillOffer((await load()).fitted.find(p=>p.slot==='nitrous'));
 await mount(block);
 await stripped();
 for(const kit of originals)await stale(kit);
 await reject(()=>store.refill(uid,plate,'raceworks',staleFill),/bottle changed/i);
 for(const part of hardware)if(!part.blockMotor)await mount(part);
 for(const kit of conversions)await reject(()=>store.purchase(uid,{
  id:kit.id,expectedPrice:kit.price,shop:kit.shopId,instanceId:crypto.randomUUID()
 }),/kit pieces separately|range has changed/i);
 const shared=conversions.flatMap(k=>piecesFor(k)).filter(p=>paid.has(p.key));
 check(shared.some(p=>p.bottle),'Bottle should carry over');
 const [boost,gas]=[await assemble(conversions[0]),await assemble(conversions[1])];
 const replacement=await mount(block);
 const active=await inspection();
 check(active.fitted.some(p=>p.id===replacement)&&active.fitted.some(p=>p.id===boost.id)&&
  active.fitted.some(p=>p.id===gas.id)&&active.fitted.length===12,'Same-family block stripped working parts');
 // A late result from the original build cannot touch the replacement kit.
 await wear.save(original,{induction:.1,nitrous:.1,bottleRemaining:0});
 const current=await inspection();
 check(current.conditions.induction===active.conditions.induction&&current.conditions.nitrous===active.conditions.nitrous&&
  current.bottleRemaining===remaining,'Late result charged the replacement kit');
 const {spec,initial}=buildOfflineStarter({modelId,plate,transmission,engineId:current.engine,laneId:'left',
  conditions:current.conditions,upgrades:current.fitted});
 check(spec.engine.adders[induction].psi===conversions[0].physics.psi&&
  spec.engine.adders.nitrous.shotHp===conversions[1].physics.shotHp,'Wrong kit reached the solver');
 const speed=10,wheelOmega=Object.fromEntries(Object.entries(spec.tyreDefinitions).map(([key,d])=>[key,speed/(d.referenceUnloadedRadiusM*.97)]));
 const rolling=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:3800,pose:{forwardSpeedMps:speed,wheelOmega}});
 const step=advanceRaceSimulationStep(spec,rolling,{throttle:1,footBrake:0,handbrake:0,clutchPedal:0,nitrous:true});
 check(step.powertrain.boostPsi>0&&step.powertrain.nitrousActive&&step.powertrain.nitrousRemaining<remaining,'Boost or spray inactive');
 await wear.save(current,{bottleRemaining:step.powertrain.nitrousRemaining});
 // Device storage retains eight fractional digits for wear and bottle fill.
 remaining=Math.round(step.powertrain.nitrousRemaining*full)/full;
 await store.fit(uid,plate,replacement,true);
 await stripped();
 for(const kit of conversions)await stale(kit);
 const before=cash;
 for(const kit of originals)await assemble(kit);
 const restored=await inspection();
 check(restored.engine==='stock'&&restored.bottleRemaining===remaining&&cash===before,'Restoring stock kits cost cash or refilled the bottle');
 return {shared:shared.length,paid:paid.size};
}

async function test(browser,scenario){
 const page=await browser.newPage({serviceWorkers:'block'});
 try{
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://mmc.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Kit swap test</title>'});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!file.endsWith('.mjs')||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,contentType:'text/javascript'});
  });
  await page.context().setOffline(true);
  await page.goto('https://mmc.test/');
  const {paid,shared}=await page.evaluate(exercise,scenario);
  assert.equal(paid+shared,24);
  console.log(scenario.motor,scenario.induction,shared+' parts reused, swaps and race passed.');
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  for(const motor of ['hemi','bbf','sbf','barra','k24','ls60','coyote'])for(const induction of ['turbo','supercharger']){
   const modelId=motor==='k24'?'03':induction==='turbo'?'02':'01';
   await test(browser,{modelId,motor,induction,transmission:modelId==='01'?'automatic':'manual'});
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
