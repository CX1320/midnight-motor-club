// Run with Node, Playwright and Chromium. Every test origin and save is isolated.
// The real tester store and game stores run in the browser, including after reload.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
const root=new URL('../',import.meta.url);
const origin='https://mmc.test';
async function exercise({modelId,transmission,phase,saved}){
 const {openTestStore}=await import('./device-store-v1.14.0.mjs');
 const {createProfileStore}=await import('./profile-v1.16.3.mjs');
 const {createPlateStore}=await import('./plates-v1.16.3.mjs');
 const {createShopStore,plugOffer}=await import('./ripco-v1.16.11.mjs');
 const {createOilStore,DAD_OIL_ID}=await import('./oil-v1.16.11.mjs');
 const {createServiceStore}=await import('./service-v1.16.11.mjs');
 const {createPerformanceStore}=await import('./performance-store-v1.16.11.mjs');
 const {createWearStore,currentParts}=await import('./wear-v1.16.11.mjs');
 const {createRaceworks}=await import('./raceworks-store-v1.16.11.mjs');
 const {dynoStore,dynoMeasurement,DYNO_FEE}=await import('./dyno-store-v1.16.11.mjs');
 const {normalizeServiceInputs}=await import('../graphics-overhaul/physics/service-inputs-v1.16.7.mjs');
 const {createCashDaysStore}=await import('./cash-days-store-v1.16.11.mjs');
 const {sdk,db,uid}=await openTestStore(),auth={currentUser:{uid}};
 const check=(value,label)=>{if(!value)throw Error(modelId+' phase '+phase+' · '+label)};
 const reject=async(promise,reason)=>{
  try{await promise}catch(error){if(reason.test(error.message))return;throw error}
  throw Error('Unexpectedly allowed '+reason);
 };
 const ctx={sdk,db,auth,uid,modelId,deadline:p=>p,storage:localStorage};
 const get=async(...path)=>(await sdk.getDocFromServer(sdk.doc(db,...path))).data();
 const wallet=()=>get('profiles',uid);
 const startingCash=50000;
 if(phase===0){
  check(!(await wallet()),'Unexpected initial profile');
  await createProfileStore(ctx).createOnce(uid,{id:modelId,transmission,cash:startingCash,rep:0});
 }else{
  check(uid===saved.uid,'Changed player ID');
  check((await wallet()).cash===saved.cash,'Balance lost on reload');
 }
 const car=await createPlateStore(ctx).ensureStarter(uid,modelId),{plate}=car;
 if(saved)check(plate===saved.plate,'New plate on reload');
 const oil=createOilStore(ctx),service=createServiceStore(ctx),shop=createShopStore(ctx);
 const parts=createPerformanceStore(ctx),works=createRaceworks(ctx),tournament=createCashDaysStore(ctx);
 const wear=createWearStore({...ctx,plate}),dyno=dynoStore({...ctx,plate});
 const ids=[uid,plate,modelId],project={installed:'stock',parts:[],plate};
 const supplier={'01':'rookline','02':'vanta','03':'overpass'}[modelId];
 const tune={timing:32,gap:90,heatRange:6};
 const report=n=>({opponent:'cd-'+(n+1),outcome:'win',events:[],rivalEvents:[]});
 const inspect=async()=>{
  const work=await works.read(uid,plate);
  const {fitted}=await parts.load(uid,plate,{fittedOnly:true});
  const record=await wear.load(project,83,work);
  return {...currentParts(record,project,fitted,work,transmission),modelId,transmission,plate,project,work,fitted};
 };
 if(phase===0){
  let cash=startingCash;
  const pack=(await shop.load(uid,modelId)).items.find(p=>p.contents);
  const receipt=await shop.purchase(uid,modelId,pack.id,'town',pack.price);
  check(receipt.stock.length===5&&receipt.profile.cash===(cash-=pack.price),'Service pack');
  const bottle=receipt.stock.find(p=>p.source==='oilStock').id;
  const supply=kind=>receipt.stock.find(p=>p.kind===kind).stockId;
  await reject(oil.operate(uid,plate,'fill',bottle),/Drain/);
  await oil.operate(uid,plate,'drain');
  await oil.operate(uid,plate,'fill',DAD_OIL_ID);
  check((await oil.load(uid,plate)).inspection.oilCondition===0,'Free oil condition');
  await oil.operate(uid,plate,'drain');
  await oil.operate(uid,plate,'fill',bottle);
  await service.operate(...ids,'coolant','drain');
  await service.operate(...ids,'coolant','fill',supply('coolant'));
  await service.operate(...ids,'filter','remove');
  await service.operate(...ids,'filter','fit',supply('filter'));
  const plugs=plugOffer(modelId,project,supplier);
  check(plugs.price===({'01':108,'02':88,'03':104})[modelId],'Plug price');
  await shop.purchase(uid,modelId,plugs.id,supplier,plugs.price);
  cash-=plugs.price;
  await service.operate(...ids,'plug','fit',plugs.id);
  await reject(service.operate(...ids,'plug','fit',plugs.id),/stock/);
  await reject(dyno.tune(tune),/ECU/);
  await reject(service.saveTiming(...ids,tune.timing),/ECU/);
  check((await service.loadTiming(...ids))===0,'Unpaid tune persisted');
  const {offers}=await parts.load(uid,plate,{includeCatalog:true,supplier});
  const wide=offers.find(p=>p.requiresTubs);
  check(wide?.shopId===supplier&&wide.revision==='mm10','Missing wide pair');
  check(wide?.axle===(modelId==='03'?'front':'rear'),'Wrong driven axle');
  const instanceId=crypto.randomUUID();
  await parts.purchase(uid,{id:wide.id,shop:supplier,expectedPrice:wide.price,instanceId});
  cash-=wide.price;
  await reject(parts.fit(uid,plate,instanceId),/wheel tubs/);
  check(!(await inspect()).fitted.length,'Wheels fitted before tubs');
  for(const slot of ['tubs','ecu']){
   const item=(await works.order(uid,car)).items.find(row=>row.slot===slot);
   const order={...item,plate};
   await works.order(uid,car,order);
   cash-=item.price;
   await reject(works.order(uid,car,order),/changed/);
  }
  await parts.fit(uid,plate,instanceId);
  const shock=offers.find(p=>p.slot==='rear-shocks'),shockId=crypto.randomUUID();
  await parts.purchase(uid,{id:shock.id,shop:supplier,expectedPrice:shock.price,instanceId:shockId});
  cash-=shock.price;
  await parts.fit(uid,plate,shockId);
  await dyno.tune(tune);
  const info=await inspect();
  check(info.fitted.length===2&&info.bindings.tyres.id===instanceId&&info.bindings['rear-shocks'].id===shockId,'Fitted wheels');
  await wear.save(info,{tyres:.78451234,'rear-shocks':.86234121,gearbox:.9354321,block:.98});
  await wear.save(info,{tyres:.95,gearbox:.99,block:1});
  check((await wallet()).cash===cash,'Unexpected service debit');
  return {uid,plate,cash,instanceId,shockId};
 }
 const [fluid,components,settings,timing,info]=await Promise.all([
  oil.load(uid,plate),service.load(...ids),service.loadPlugSettings(...ids),service.loadTiming(...ids),inspect()
 ]);
 check(fluid.inspection.source==='stock'&&fluid.inspection.oilCondition===100&&!fluid.stock.length,'Oil stock or service');
 check(components.inspection.coolantPercent===100&&components.inspection.filter.installed&&
  components.inspection.sparkPlug.iridium,'Service state');
 check(components.stock.filter(p=>p.stockId.startsWith('returned-')).length===2,'Old filter or plugs lost');
 check(info.work.ecu===1&&info.work.tubs===1&&info.bindings.tyres.id===saved.instanceId,'Work or wheels lost');
 check(timing===tune.timing&&settings.gap===tune.gap&&settings.heatRange===tune.heatRange,'Tune lost');
 check(info.conditions.tyres===.78451234&&info.conditions.gearbox===.9354321&&info.conditions.block===.98,'Stored wear');
 check(info.bindings['rear-shocks']?.id===saved.shockId&&info.conditions['rear-shocks']===.86234121,'Suspension wear');
 if(phase===1){
  const removed=await parts.fit(uid,plate,saved.shockId,true);
  check(removed.inventory.some(p=>p.id===saved.shockId&&!p.fittedPlate&&p.health===86234121),'Shock pair missing from tote');
  check(!(await inspect()).bindings['rear-shocks'],'Aftermarket shocks still installed');
  await parts.fit(uid,plate,saved.shockId);
  check((await inspect()).conditions['rear-shocks']===.86234121,'Wear changed on refit');
  const inputs=normalizeServiceInputs(plate,{...fluid.inspection,...components.inspection},settings,timing);
  const pull=dynoMeasurement(info,inputs);
  check(pull.points.length>=5&&pull.points.every(p=>p.nm>0),'Failed dyno run');
  let cash=saved.cash;
  const run=crypto.randomUUID(),event=crypto.randomUUID();
  await dyno.save(run,pull);
  await dyno.save(run,pull);
  cash-=DYNO_FEE;
  await tournament.enter(uid,event,0,1250);
  await tournament.enter(uid,event,0,1250);
  cash-=1250;
  await reject(tournament.result(uid,event,1,true,report(1)),/sequence/);
  for(let n=0;n<3;n++){
   const heat=await tournament.result(uid,event,n,true,report(n));
   if(n===2)cash+=10000;
   check(heat.payout===(n===2?10000:0)&&heat.profile.cash===cash,'Heat payment '+n);
  }
  const {rep}=await wallet();
  check(rep>0,'REP missing');
  return {...saved,cash,rep,run,event,points:pull.points.length};
 }
 const history=await dyno.read();
 check(history.length===1&&history[0].id===saved.run&&history[0].points.length===saved.points,'Dyno history lost');
 const retry=await tournament.result(uid,saved.event,2,true,report(2));
 check(retry.event.status==='champion'&&retry.profile.rep===saved.rep&&retry.profile.cash===saved.cash,'Tournament replay');
 const final=await wallet();
 check(final.cash===saved.cash&&final.rep===saved.rep,'Incorrect persisted payment');
 return {plate,cash:final.cash,rep:final.rep};
}
try{
 for(const [modelId,transmission] of [['01','automatic'],['02','manual'],['03','automatic']]){
  const page=await browser.newPage();
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/pwa/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local economy</title>'});
   const path=new URL('.'+url.pathname,root);
   if(!path.href.startsWith(root.href)||!path.pathname.endsWith('.mjs'))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:readFileSync(fileURLToPath(path))});
  });
  await page.goto(origin+'/pwa/');
  let saved;
  for(let phase=0;phase<3;phase++){
   if(phase)await page.reload();
   saved=await page.evaluate(exercise,{modelId,transmission,phase,saved});
  }
  assert.match(saved.plate,/^[A-Z]{3}-[0-9]{3}$/);
  assert(saved.rep>0&&saved.cash>0);
  await page.close();
 }
 console.log('All starters and three suppliers passed local service, suspension refits, wear, ECU, tubs, dyno, Cash Days and two reloads each.');
}finally{await browser.close()}
