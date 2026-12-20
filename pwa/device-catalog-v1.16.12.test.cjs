// Run with Playwright and Chromium. The browser has a fresh profile, the
// real device store and only local module routes. No cloud data or services.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');

// Use the actual V1.14.0 storefront to create an existing player's save before
// loading the new code. Keep both the shared r1 and older house receipts.
async function earlierSave(){
 const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
 const {createPerformanceStore}=await import('/pwa/performance-store-v1.13.10.mjs');
 const {createWearStore,currentParts}=await import('/pwa/wear-v1.13.7.mjs');
 const {createShopStore}=await import('/pwa/ripco-v1.13.10.mjs');
 const {sdk,db,uid}=await openTestStore(),plate='TST-001';
 const context={sdk,db,uid,plate,modelId:'01',auth:{currentUser:{uid}}};
 const store=createPerformanceStore(context);
 await sdk.setDoc(sdk.doc(db,'profiles',uid),{id:'01',transmission:'automatic',cash:50000,rep:20});
 const {offers}=await store.load(uid,plate,{includeCatalog:true});
 const orders=[];
 for(const id of ['exhaust-01-bravex-r1','mm7_vanta_01_rods','mm7_overpass_01_intake']){
  const p=offers.find(p=>p.id===id);
  const quote={id,expectedPrice:p.price,shop:p.shopId,instanceId:crypto.randomUUID()};
  await store.purchase(uid,quote);
  if(p.slot!=='intake')await store.fit(uid,plate,quote.instanceId);
  orders.push(quote);
 }
 const wear=createWearStore(context),project={plate,installed:'stock',parts:[]};
 const {fitted}=await store.load(uid,plate,{fittedOnly:true});
 const info=currentParts(await wear.load(project),project,fitted,{},'automatic');
 await wear.save(info,{exhaust:.75432198,rods:.82765432});
 const plugs=await createShopStore(context).purchase(uid,'01','shop-vanta-v6','vanta',85);
 return {uid,plate,orders,cash:plugs.profile.cash};
}

async function exercise(legacy){
 const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
 const {createPerformanceStore,refillOffer}=await import('/pwa/performance-store-v1.16.11.mjs');
 const {createRaceworks}=await import('/pwa/raceworks-store-v1.16.11.mjs');
 const {createShopStore}=await import('/pwa/ripco-v1.16.11.mjs');
 const {createServiceStore}=await import('/pwa/service-v1.16.11.mjs');
 const {createWearStore,currentParts}=await import('/pwa/wear-v1.16.11.mjs');
 const {newPart}=await import('/pwa/replacements-v1.16.12.mjs');
 const {CATALOG}=await import('/graphics-overhaul/physics/performance-catalog.mjs');
 const {range,SHOPS,fits,pitPrice}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
 const {sdk,db,uid}=await openTestStore(),auth={currentUser:{uid}};
 const modelId='01',plate='TST-001',transmission='automatic',startingCash=legacy.cash;
 const context={uid,plate,modelId,sdk,db,auth},car={plate,modelId};
 const store=createPerformanceStore(context),works=createRaceworks(context);
 const wallet=sdk.doc(db,'profiles',uid);
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const rejects=async(action,pattern)=>{
  try{await action()}catch(e){if(pattern.test(e.message))return;throw e}
  throw Error('Expected failure '+pattern);
 };
 const ids=items=>items.map(p=>p.id).sort().join(',');
 const previous=await store.load(uid,plate);
 check(uid===legacy.uid&&plate===legacy.plate&&previous.profile.cash===startingCash&&previous.profile.rep===20,'Existing profile lost');
 const [headers,rods,intake]=legacy.orders;
 const exhaust=headers.instanceId;
 check(previous.fitted.length===2&&previous.inventory.length===3,'Existing inventory lost');
 check(previous.fitted.find(p=>p.id===exhaust)?.health===75432198,'Legacy header wear');
 check(previous.fitted.find(p=>p.id===rods.instanceId)?.health===82765432,'Legacy rod wear');
 for(const q of legacy.orders){
  const p=previous.inventory.find(p=>p.id===q.instanceId);
  check(p.catalogId===q.id&&p.paidPrice===q.expectedPrice,'Changed receipt '+q.id);
  check((await store.purchase(uid,q)).profile.cash===startingCash,'Legacy duplicate charge');
  await rejects(()=>store.purchase(uid,{...q,instanceId:crypto.randomUUID()}),/range has changed/);
 }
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
   const actual=offers;
   const expected=range.filter(p=>p.shopId===supplier&&fits(p,id,box));
   check(actual.length&&ids(actual)===ids(expected),[supplier,id,box].join(' '));
   if(['rookline','vanta','overpass'].includes(supplier)){
    check(actual.filter(p=>p.revision==='mm10').length===37&&actual.filter(p=>p.revision==='mm11').length===({rookline:4,vanta:6,overpass:5})[supplier],supplier+' incorrect range');
    check(actual.filter(p=>p.requiresTubs).length===2,supplier+' wide pairs');
   }
   for(const item of actual){
    check(item.slot!=='block'||supplier==='raceworks','Block outside C&S');
    seen.add(item.id);
   }
  }
 }
 check(seen.size===range.length,'Active products missing from shop menus');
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
 const old=CATALOG.find(p=>p.id===headers.id);
 const current=offers.find(p=>p.id==='mm10_rookline_01_bravex-exhaust');
 await rejects(()=>store.purchase(uid,{...order(current),expectedPrice:1}),/Offer changed/);
 await rejects(()=>store.purchase(uid,{...order(current),shop:'raceworks'}),/Offer changed/);
 await rejects(()=>store.purchase(uid,{shop:'rookline',id:'mm7_rookline_01_block',expectedPrice:1200}),/only sold/);
 await rejects(()=>store.purchase(uid,{shop:'raceworks',id:'mm7_raceworks_01_cam',expectedPrice:320}),/range has changed/);
 const modern=await buy(current.id);
 const refit=await store.fit(uid,plate,exhaust);
 check(refit.fitted.some(p=>p.id===exhaust&&p.health===75432198),'Legacy refit wear');
 check(refit.inventory.some(p=>p.id===modern&&!p.fittedPlate),'New exhaust not returned');
 await store.fit(uid,plate,intake.instanceId);
 const newRods=await buy('mm10_vanta_01_rods');
 const swapped=await store.fit(uid,plate,rods.instanceId);
 check(swapped.fitted.some(p=>p.id===rods.instanceId&&p.health===82765432),'House range refit wear');
 check(swapped.inventory.some(p=>p.id===newRods&&!p.fittedPlate),'New rods not returned');
 await buy('mm10_vanta_01_veltrix-converter');
 await buy('mm10_overpass_01_front-shocks');
 await buy('mm7_ripco_01_auto');
 await buy('mm7_raceworks_01_race-block');
 const pads=await buy('mm10_overpass_01_korrin-pads');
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
 const {visibleBuild}=await import('/graphics-overhaul/physics/visible-build-v1.16.6.mjs');
 async function verifyWheels(mark){
  const {fitted}=await store.load(uid,plate,{fittedOnly:true});
  const {front,rear}=visibleBuild(modelId,{fitted});
  check(front.mark===mark&&rear.mark===mark&&front.skinny&&!rear.skinny&&front.depth<rear.depth,'Wrong fitted wheels for '+mark);
 }
 const narrow=await buy('mm10_overpass_01_tyres');
 await verifyWheels('OVERPASS');
 const tyres=await buy('mm10_rookline_01_nexholt-tyres',false);
 const raceTyres=await buy('cs161-01-hoo-320-140-15',false);
 await rejects(()=>store.fit(uid,plate,raceTyres),/wheel tubs/);
 await rejects(()=>store.fit(uid,plate,tyres),/wheel tubs/);
 check((await store.load(uid,plate)).fitted.some(p=>p.id===narrow),'Rejected swap displaced narrow pair');
 await verifyWheels('OVERPASS');
 const small=(await works.order(uid,car)).items.find(row=>row.id==='works-tubs-small');
 await works.order(uid,car,{...small,plate});balance-=small.price;
 await store.fit(uid,plate,tyres);
 await rejects(()=>store.fit(uid,plate,raceTyres),/wheel tubs/);
 const tubs=(await works.order(uid,car)).items.find(row=>row.id==='works-tubs');
 check(tubs.price+small.price===2950,'Tub upgrade credit');
 await works.order(uid,car,{...tubs,plate});balance-=tubs.price;
 await store.fit(uid,plate,raceTyres);
 await verifyWheels('HOOSIER');
 await store.fit(uid,plate,tyres);
 await verifyWheels('NEXHOLT');
 const ripco=createShopStore(context);
 await rejects(()=>ripco.purchase(uid,modelId,'shop-vanta-v6','vanta',85),/Offer changed/);
 const plugs=await ripco.purchase(uid,modelId,'shop-vanta-v6','vanta',132);
 balance-=132;
 check(plugs.stock[0].quantity===2&&plugs.profile.cash===balance,'Existing Vanta plug stack and new price');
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
 check((await store.load(uid,plate)).profile.cash===balance,'Balance after replacement');
 // Kits consume compatible pieces. Each piece is paid for once even when
 // it moves straight from an installed assembly into a different size.
 const installed=async()=> (await store.load(uid,plate,{fittedOnly:true})).fitted;
 const fittedSlot=async slot=>(await installed()).find(i=>i.fittedSlot===slot);
 const gas=()=>fittedSlot('nitrous');
 const loose=async()=> (await store.load(uid,plate)).inventory.filter(i=>i.source==='kitPiece');
 const kitArgs=p=>[uid,plate,p.shopId,p.id];
 const inspectKit=p=>store.kit(...kitArgs(p));
 const purchasePiece=(p,key)=>store.buyPiece(...kitArgs(p),key);
 const assemble=p=>store.installKit(...kitArgs(p));
 const has=(parts,key)=>parts.some(p=>p.key===key);
 const kitById=id=>offers.find(p=>p.id===id);
 const turbo=kitById('mm11_overpass_01_willywilly'),larger=kitById('mm11_overpass_01_southerly');
 const blower=kitById('mm11_rookline_01_wallaby');
 const smallShot=kitById('mm11_raceworks_01_flicker'),largeShot=kitById('mm11_raceworks_01_flashpoint');
 const paidKeys=new Set();
 async function complete(p){
  const initial=await inspectKit(p);
  check(!initial.installed&&initial.profile.cash===balance,p.id+' pre-purchase balance');
  check(initial.parts.length===6&&new Set(initial.parts.map(x=>x.key)).size===6,p.id+' six different pieces');
  check(initial.parts.reduce((n,x)=>n+x.price,0)===p.price,p.id+' individual prices do not match total');
  check(initial.parts.every(x=>x.owned===paidKeys.has(x.key)),p.id+' shared inventory mismatch');
  const missing=initial.parts.filter(x=>!x.owned);
  const cost=missing.reduce((n,x)=>n+x.price,0);
  const before=balance;
  for(const piece of missing){
   check(piece.name&&Number.isSafeInteger(piece.price)&&piece.price>0,'Invalid piece '+piece.key);
   const result=await purchasePiece(p,piece.key);
   balance-=piece.price;
   paidKeys.add(piece.key);
   check(result.profile.cash===balance&&result.parts.every(x=>x.owned===paidKeys.has(x.key)),piece.key+' receipt');
   if(piece===missing[0])await rejects(()=>purchasePiece(p,piece.key),/Piece already owned/i);
  }
  if(p===turbo){
   const stock=await loose();
   check(stock.length===6&&initial.parts.every(x=>stock.filter(i=>i.pieceKey===x.key&&!i.fittedPlate).length===1),'Six loose turbo parts missing');
  }
  const result=await assemble(p);
  check(result.installed&&result.profile.cash===balance&&balance===before-cost,p.id+' incorrect installation debit');
  const fitted=await fittedSlot(p.slot);
  check(fitted?.catalogId===p.id,p.id+' missing assembly');
  return fitted;
 }
 const first=(await inspectKit(turbo)).parts,next=(await inspectKit(larger)).parts;
 const incorrect=next.find(x=>!has(first,x.key));
 check(incorrect&&next.some(x=>has(first,x.key)),'Turbo sizes must share some compatible hardware');
 for(const kit of [turbo,blower,smallShot])await rejects(()=>store.purchase(uid,order(kit)),/Buy kit pieces separately/i);
 await rejects(()=>assemble(turbo),/Buy every required piece/i);
 await rejects(()=>purchasePiece(turbo,incorrect.key),/Piece does not fit this kit/i);
 await rejects(()=>store.buyPiece(uid,plate,'rookline',turbo.id,first[0].key),/Wrong kit or supplier/i);
 const firstFit=await complete(turbo);
 await complete(smallShot);
 const contextBefore=currentParts(await wear.load(project),project,await installed(),{},transmission);
 check(!refillOffer(await gas()),'Full bottle cannot be refilled');
 await wear.save(contextBefore,{bottleRemaining:.7,induction:.97,nitrous:.99});
 const available=(await inspectKit(larger)).parts;
 check(available.filter(x=>x.owned).length===2&&available.every(x=>x.owned===has(first,x.key)),'Turbo should reuse intercooler and oil feed');
 await rejects(()=>purchasePiece(larger,available.find(x=>x.owned).key),/Piece already owned/i);
 await rejects(()=>assemble(larger),/Buy every required piece/i);
 check((await fittedSlot('induction')).id===firstFit.id,'Incomplete swap stripped the fitted turbo');
 const secondFit=await complete(larger);
 check(secondFit.condition===97,'Shared turbo hardware lost its wear');
 for(const x of available)check(secondFit.pieceHealth[x.key]===(x.owned?97e6:100e6),'Wrong transferred wear '+x.key);
 const blowerFit=await complete(blower);
 const swappedKits=await store.load(uid,plate);
 check(!swappedKits.inventory.some(p=>p.id===firstFit.id||p.id===secondFit.id),'Displaced assemblies still in stock');
 const returned=await loose();
 for(const x of first){
  const item=returned.find(p=>p.pieceKey===x.key);
  check(item&&!item.fittedPlate&&['Intake & boost','Exhaust & cooling','Engine'].includes(item.category)&&item.condition===97,'Turbo takeoff missing or wear lost '+x.key);
 }
 check(swappedKits.fitted.some(p=>p.id===blowerFit.id)&&(await gas()).bottleRemaining===.7,'Separate induction and nitrous slots');
 const changed=await complete(largeShot);
 check(changed.bottleRemaining===.7&&changed.condition===99,'Shot change replaced the used bottle or reset wear');
 const fill=refillOffer(await gas());
 check(fill.price===54,'Top-up costs $18 per pound');
 await rejects(()=>store.refill(uid,plate,'overpass',fill),/Refill changed/);
 await rejects(()=>store.refill(uid,plate,'raceworks',{...fill,price:1}),/Refill changed/);
 await store.fit(uid,plate,changed.id,true);
 await rejects(()=>store.refill(uid,plate,'raceworks',fill),/Bottle changed/);
 check(!(await gas())&&!(await store.load(uid,plate)).inventory.some(p=>p.id===changed.id),'Removed nitrous assembly still present');
 const unmounted=await inspectKit(largeShot),pieces=await loose();
 check(!unmounted.installed&&unmounted.parts.every(x=>x.owned&&pieces.some(p=>p.pieceKey===x.key&&!p.fittedPlate)),'Nitrous pieces missing after removal');
 const previousBalance=balance,refitted=await complete(largeShot);
 check(balance===previousBalance&&refitted.bottleRemaining===.7,'Reassembly charged cash or refilled bottle');
 await rejects(()=>store.refill(uid,plate,'raceworks',fill),/Bottle changed/);
 const fresh=refillOffer(await gas());
 check(fresh.price===fill.price,'Top-up quote changed on reassembly');
 const beforeRefill=currentParts(await wear.load(project),project,await installed(),{},transmission);
 const paid=await store.refill(uid,plate,'raceworks',fresh);
 balance-=fresh.price;
 check(paid.profile.cash===balance,'Top-up debit');
 await rejects(()=>store.refill(uid,plate,'raceworks',fresh),/Refill changed/);
 await wear.save(contextBefore,{bottleRemaining:.3});
 await wear.save(beforeRefill,{bottleRemaining:.2});
 check((await gas()).bottleRemaining===1&&(await gas()).condition===99,'Refill protected from old reports');
 const stateAfter=currentParts(await wear.load(project),project,await installed(),{},transmission);
 await wear.save(stateAfter,{bottleRemaining:.83});
 const saved=await store.load(uid,plate);
 check(saved.profile.cash===balance&&(await gas()).bottleRemaining===.83,'After refill consumption');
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
 const legacy=await page.evaluate(earlierSave);
 await page.reload();
 const {uid,plate,count,saved}=await page.evaluate(exercise,legacy);
 await page.reload();
 const reopened=await page.evaluate(async plate=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {createPerformanceStore}=await import('/pwa/performance-store-v1.16.11.mjs');
  const {sdk,db,uid}=await openTestStore();
  const store=createPerformanceStore({sdk,db,auth:{currentUser:{uid}}});
  return {uid,saved:await store.load(uid,plate)};
 },plate);
 assert.deepEqual(reopened,{uid,saved});
 assert.deepEqual(external,[]);
 console.log(count+' device offers, V1.14.0 save, all five stores, mixed fitments, brakes, tubs, legacy pit replacement, individual kit purchases, swaps, refills and reload passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const timer=setTimeout(()=>{console.error('Device store test timed out');void browser.close()},30000);
 try{await test(await browser.newPage({serviceWorkers:'block'}))}
 finally{clearTimeout(timer);await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
