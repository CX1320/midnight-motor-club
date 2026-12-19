// Run with Playwright and Chromium. The browser has a fresh profile, the
// real device store and only local module routes. No cloud data or services.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');

async function exercise(){
 const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
 const {createPerformanceStore}=await import('/pwa/performance-store-v1.13.10.mjs');
 const {createRaceworks}=await import('/pwa/raceworks-store-v1.13.10.mjs');
 const {createShopStore}=await import('/pwa/ripco-v1.13.10.mjs');
 const {createServiceStore}=await import('/pwa/service-v1.13.10.mjs');
 const {createWearStore,currentParts}=await import('/pwa/wear-v1.13.7.mjs');
 const {newPart}=await import('/pwa/replacements-v1.13.10.mjs');
 const {CATALOG}=await import('/graphics-overhaul/physics/performance-catalog.mjs');
 const {range,SHOPS,fits,pitPrice}=await import('/graphics-overhaul/physics/workshop-catalog-v1.13.10.mjs');
 const {sdk,db,uid}=await openTestStore(),auth={currentUser:{uid}};
 const modelId='01',plate='TST-001',transmission='automatic',startingCash=50000;
 const context={uid,plate,modelId,sdk,db,auth},car={plate,modelId};
 const store=createPerformanceStore(context),works=createRaceworks(context);
 const wallet=sdk.doc(db,'profiles',uid);
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const rejects=async(action,pattern)=>{
  try{await action()}catch(e){if(pattern.test(e.message))return;throw e}
  throw Error('Expected failure '+pattern);
 };
 const ids=items=>items.map(p=>p.id).sort().join(',');
 const catalogue=sdk.collection(db,'partsCatalog');
 const all=await sdk.getDocsFromServer(catalogue);
 check(ids(all.docs)===ids(CATALOG),'Missing or duplicate supplier products');
 const sample=sdk.doc(catalogue,CATALOG[0].id);
 const copy=(await sdk.getDocFromServer(sample)).data();
 copy.price=1;
 await rejects(()=>sdk.setDoc(sample,copy),/read-only/);
 check((await sdk.getDocFromServer(sample)).data().price===CATALOG[0].price,'Supplier price changed');
 for(const supplier of Object.keys(SHOPS)){
  const rows=await sdk.getDocsFromServer(sdk.query(catalogue,sdk.where('shopId','==',supplier)));
  check(ids(rows.docs)===ids(CATALOG.filter(p=>p.shopId===supplier)),supplier+' supplier query');
 }
 // Compare exactly what each shop presents across all starter combinations.
 const seen=new Set();
 for(const id of ['03','02','01'])for(const box of ['manual','automatic']){
  await sdk.setDoc(wallet,{id,transmission:box,cash:startingCash,rep:20});
  for(const supplier of Object.keys(SHOPS)){
   const {offers}=await store.load(uid,plate,{includeCatalog:true,supplier});
   const actual=offers.filter(p=>p.shopId===supplier);
   const expected=[...CATALOG,...range].filter(p=>p.shopId===supplier&&fits(p,id,box));
   check(actual.length&&ids(actual)===ids(expected),[supplier,id,box].join(' '));
   for(const item of actual){
    check(item.slot!=='block'||supplier==='raceworks','Block outside C&S');
    seen.add(item.id);
   }
  }
 }
 check(seen.size===CATALOG.length+range.length,'Active products missing from shop menus');
 const {offers}=await store.load(uid,plate,{includeCatalog:true});
 let balance=startingCash;
 const order=part=>({shop:part.shopId,id:part.id,expectedPrice:part.price,instanceId:crypto.randomUUID()});
 async function buy(id,fit=true){
  const quote=order(offers.find(p=>p.id===id));
  const receipt=await store.purchase(uid,quote);
  balance-=quote.expectedPrice;
  check(receipt.profile.cash===balance,id+' purchase price');
  check((await store.purchase(uid,quote)).profile.cash===balance,id+' repeated debit');
  if(fit)await store.fit(uid,plate,quote.instanceId);
  return quote.instanceId;
 }
 const old=offers.find(p=>p.id==='exhaust-01-bravex-r1');
 await rejects(()=>store.purchase(uid,{...order(old),expectedPrice:1}),/Offer changed/);
 await rejects(()=>store.purchase(uid,{...order(old),shop:'raceworks'}),/Offer changed/);
 await rejects(()=>store.purchase(uid,{shop:'rookline',id:'mm7_rookline_01_block',expectedPrice:1200}),/only sold/);
 await rejects(()=>store.purchase(uid,{shop:'raceworks',id:'mm7_raceworks_01_cam',expectedPrice:320}),/range has changed/);
 const exhaust=await buy(old.id);
 await buy('converter-01-veltrix-r1');
 await buy('mm7_ripco_01_auto');
 await buy('mm7_raceworks_01_race-block');
 const pads=await buy('pads-01-korrin-r1');
 // Simulate a prior owner selling the two factory takeoffs. Fitting one
 // axle must find the other in the tote before displacing a complete kit.
 await sdk.setDoc(sdk.doc(db,'vehicleWear',plate),{epoch:1,health:{'front-brake':0,'rear-brake':0},
  removed:{'vacant-front-brake':{sold:true},'vacant-rear-brake':{sold:true}}});
 const front=await buy('mm9_raceworks_01_front-brake',false);
 await rejects(()=>store.fit(uid,plate,front),/working rear brakes/);
 const rear=await buy('mm9_raceworks_01_rear-brake',false);
 const split=await store.fit(uid,plate,front);
 check(split.pairedBrake&&split.fitted.some(p=>p.id===rear)&&split.fitted.some(p=>p.id===front),'Brake swap');
 check(split.inventory.find(p=>p.id===pads).fittedPlate==='','Old brake kit still fitted');
 const tyres=await buy('mm9_raceworks_01_tyres',false);
 await rejects(()=>store.fit(uid,plate,tyres),/wheel tubs/);
 const tubs=(await works.order(uid,car)).items.find(row=>row.slot==='tubs');
 await works.order(uid,car,{...tubs,plate});balance-=tubs.price;
 await store.fit(uid,plate,tyres);
 const ripco=createShopStore(context);
 const pack=await ripco.purchase(uid,modelId,'shop-pack-v6','town',120);
 check(pack.stock.length===5,'Ripco service pack');
 await createServiceStore(context).operate(uid,plate,modelId,'plug','fit','shop-plug-v6');
 balance-=120;
 // Unlike a retail upgrade, replacing a legacy part in the pits reads the
 // supplier document again inside the replacement transaction.
 const wear=createWearStore(context),project={plate,installed:'stock',parts:[]};
 const {fitted}=await store.load(uid,plate,{fittedOnly:true});
 const inspection=currentParts(await wear.load(project),project,fitted,await works.read(uid,plate),transmission);
 await wear.save(inspection,{exhaust:0});
 const {replacements}=await store.load(uid,plate,{pits:true});
 check(replacements.length===1&&replacements[0].id===exhaust&&replacements[0].price===pitPrice(old.price),'Pit offer');
 await newPart(context,{plate,transmission,engine:'stock',key:old.slot,slot:old.slot,
  fittedId:exhaust,catalogId:old.id,health:0,total:replacements[0].price},true);
 balance-=pitPrice(old.price);
 const saved=await store.load(uid,plate);
 check(saved.profile.cash===balance,'Balance after replacement');
 check(saved.fitted.some(p=>p.catalogId===old.id&&p.id!==exhaust&&p.condition===100),'Replacement not fitted');
 check(saved.inventory.some(p=>p.id===exhaust&&!p.fittedPlate&&p.condition===0),'Failed part missing from tote');
 return {uid,plate,count:seen.size,saved};
}

async function test(page){
 const external=[];
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://mmc.test'){external.push(url.href);return route.abort()}
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Device shop test</title>'});
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!file.endsWith('.mjs')||!fs.existsSync(file))return route.abort();
  return route.fulfill({path:file,contentType:'text/javascript'});
 });
 await page.context().setOffline(true);
 await page.goto('https://mmc.test/');
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 const {uid,plate,count,saved}=await page.evaluate(exercise);
 await page.reload();
 const reopened=await page.evaluate(async plate=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {createPerformanceStore}=await import('/pwa/performance-store-v1.13.10.mjs');
  const {sdk,db,uid}=await openTestStore();
  const store=createPerformanceStore({sdk,db,auth:{currentUser:{uid}}});
  return {uid,saved:await store.load(uid,plate)};
 },plate);
 assert.deepEqual(reopened,{uid,saved});
 assert.deepEqual(external,[]);
 console.log(count+' device offers, all five stores, mixed fitments, brakes, tubs, legacy pit replacement and reload passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const timer=setTimeout(()=>{console.error('Device store test timed out');void browser.close()},30000);
 try{await test(await browser.newPage({serviceWorkers:'block'}))}
 finally{clearTimeout(timer);await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
