// Fresh isolated IndexedDB careers. Run with Playwright and CHROMIUM_PATH.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
async function start(browser){
 const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+u.pathname);
  return u.origin==='https://mmc.test'&&file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort();
 });
 await page.goto('https://mmc.test/index.html?device=1');
 for(const selector of ['#choices [data-car="01"]','#transmission-manual','#transmission-confirm'])await page.click(selector);
 await page.waitForSelector('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Dealer Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:100000,rep:100}));
 });
 await resume(page);
 return {page,errors};
}
async function resume(page){
 await page.reload();
 await page.waitForSelector('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>{closeWalkthrough(true);show('map')});
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const {page,errors}=await start(browser);
  const click=s=>page.click(s),read=()=>page.evaluate(()=>MMCAccount.fleet());
  page.setDefaultTimeout(20000);
  const setup=await page.evaluate(async()=>{
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.18.mjs');
   const {sdk,db,uid}=await openTestStore(),doc=(...p)=>sdk.doc(db,...p);
   const ledger=await MMCAccount.fleet({action:'buy',id:'05',price:37400,transmission:'automatic'});
   const {plate}=ledger.added;
   await MMCAccount.fleet({action:'select',plate});
   const items=(await Promise.all(['vanta','overpass','rookline','raceworks'].map(shop=>MMCAccount.loadPerformanceShop(shop)))).flatMap(r=>r.items.filter(x=>x.dragUse));
   const {piecesFor}=await import('/graphics-overhaul/physics/kit-pieces-v1.16.18.mjs');
   const ids=[];
   let parts=2000;
   await sdk.runTransaction(db,tx=>{
    tx.set(doc('raceworks',plate),{work:{cage:1}});
    for(const kind of ['turbo','nitrous']){
     const part=range.find(t=>!t.requiredMotor&&t.adderKind===kind&&fits(t,'05','automatic'));
     const id=crypto.randomUUID();ids.push(id);
     tx.set(doc('vehicleBuilds',plate,'slots',part.slot),{instanceId:id});
     tx.set(doc('upgradeStock',uid,'items',id),{catalogId:part.id,pieceHealth:Object.fromEntries(piecesFor(part).map(v=>[v.key,100000000])),paidPrice:part.price,fittedPlate:plate,fittedSlot:part.slot,condition:100});
     parts+=part.price;
    }
   });
   return {plate,ids,parts,small:items.filter(t=>t.type==='Small Tyre').length,count:items.length};
  });
  assert.equal(setup.small,4);assert.equal(setup.count,9);
  await resume(page);
  // Move just the jet set out of a saved assembly. Leave the other
  // components and mount in place. The race snapshot must omit the kit.
  const checkSpray=await page.evaluate(async({ids,plate})=>{
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
   const {raceUpgrades}=await import('/pwa/nitrous-fit-v1.16.18.mjs');
   const {sdk,db,uid}=await openTestStore();
   const stock=sdk.doc(db,'upgradeStock',uid,'items',ids[1]),bin=sdk.doc(db,'kitPieces',uid);
   const kit=(await sdk.getDocFromServer(stock)).data();
   const pieceHealth={...kit.pieceHealth},key=Object.keys(pieceHealth).find(k=>k.includes('jets-'));
   if(!key)throw Error('Missing jet fixture');
   delete pieceHealth[key];
   const active=async()=>raceUpgrades((await MMCAccount.inspectWear({fittedOnly:true})).fitted).some(item=>item.catalogId===kit.catalogId);
   const before=await active();
   await sdk.runTransaction(db,tx=>{
    tx.set(stock,{...kit,pieceHealth});
    tx.set(bin,{parts:{[key]:{health:100000000}}});
   });
   const loose=await active(),dyno=await MMCAccount.dynoOptions(plate);
   await sdk.runTransaction(db,tx=>{tx.set(stock,kit);tx.set(bin,{parts:{}})});
   return [before,loose,dyno.button.both,await active()];
  },setup);
  assert.deepEqual(checkSpray,[true,false,false,true]);
  await click('#shop-map-raceworks');await page.waitForFunction(()=>shopReady);
  await click('#shop-dyno');await click('#dyno-tune');await click('#tune-tab-extras');
  const slot=k=>'#dyno-equipment [data-slot="'+k+'"]';
  assert.match(await page.textContent(slot('race-button')),/Nitrous/);
  await click(slot('race-button'));assert.match(await page.textContent('#dyno-tune-note'),/\+3 psi/);
  await click(slot('psi-down'));await click('#dyno-save');await page.waitForSelector('#dyno-controls',{state:'hidden'});
  await resume(page);
  assert.deepEqual(await page.evaluate(async()=>(await MMCAccount.loadOfflineRaceService()).raceButton),{mode:'boost',psi:2});
  await page.evaluate(()=>show('collection'));
  const sale=()=>click('#collection-sell');
  await sale();await page.waitForSelector('#sale-confirm:visible');
  const amount=Math.round((37400+setup.parts)*.7);
  assert.equal(await page.textContent('#sale-total'),'$'+amount.toLocaleString('en-AU'));
  for(const [width,height] of [[393,852],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   assert(await page.evaluate(()=>['sale-dialog','collection-sell'].every(id=>{
    const el=document.getElementById(id),r=el.getBoundingClientRect();
    return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1;
   })));
   if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'sale'+width+'.png')});
  }
  await click('#sale-cancel');assert.equal((await read()).profile.cash,62600);
  const stale=await page.evaluate(async plate=>{
   const q=await MMCAccount.fleet({action:'quoteSale',plate});
   try{await MMCAccount.fleet({action:'sell',plate,signature:q.quote.signature+'x'});return false}catch{return true}
  },setup.plate);
  assert(stale);
  await sale();await click('#sale-confirm');await page.waitForSelector('#sale-dialog',{state:'hidden'});
  await resume(page);
  const ledger=await read();assert.equal(ledger.profile.cash,62600+amount);
  assert.equal(ledger.cars.length,1);assert.equal(ledger.active.modelId,'01');
  assert(await page.evaluate(async({ids,plate})=>{
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs'),{sdk,db,uid}=await openTestStore();
   for(const id of ids)if((await sdk.getDocFromServer(sdk.doc(db,'upgradeStock',uid,'items',id))).exists())return false;
   try{await MMCAccount.fleet({action:'sell',plate});return false}catch{return true}
  },setup));
  const next=await page.evaluate(async()=>{
   const {added}=await MMCAccount.fleet({action:'buy',id:'07',price:1250,transmission:'manual'});
   const {quote}=await MMCAccount.fleet({action:'quoteSale',plate:added.plate});
   return MMCAccount.fleet({action:'sell',...quote});
  });
  assert.equal(next.active.plate,ledger.active.plate);assert.equal(next.profile.cash,ledger.profile.cash-375);
  const engineSale=await page.evaluate(async()=>{
   const {factoryMotors,SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.16.3.mjs');
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs'),{sdk,db,uid}=await openTestStore();
   const {added,active}=await MMCAccount.fleet({action:'buy',id:'07',price:1250,transmission:'manual'});
   const ref=sdk.doc(db,'engineProjects',uid),motor=Object.keys(factoryMotors)[0],parts=SETS[motor];
   await sdk.setDoc(ref,{plate:active.plate,installed:'stock',parts,spares:{[parts[0]]:2},parked:{[added.plate]:{installed:motor}}});
   const {quote}=await MMCAccount.fleet({action:'quoteSale',plate:added.plate});
   await MMCAccount.fleet({action:'sell',...quote});
   const project=await MMCAccount.engineProject();
   return [quote.total,Math.round(.7*(1250+factoryMotors[motor].price)),project.parts.length,project.spares[parts[0]],Object.keys(project.parked).length];
  });
  assert.deepEqual(engineSale,[engineSale[1],engineSale[1],1,1,0]);
  await resume(page);
  await page.evaluate(()=>show('collection'));
  assert(await page.isDisabled('#collection-sell'));
  await page.evaluate(()=>MMCAccount.fleet({action:'buy',id:'07',price:1250,transmission:'manual'}));
  await resume(page);
  await page.evaluate(()=>show('collection'));
  await sale();await page.waitForSelector('#sale-confirm:visible');
  assert.equal(await page.textContent('#sale-base'),'$2,660');
  await click('#sale-confirm');await page.waitForSelector('#sale-dialog',{state:'hidden'});
  await resume(page);
  const left=await read();
  assert.equal(left.cars.length,1);assert.equal(left.active.modelId,'07');
  assert(await page.evaluate(async plate=>{
   try{await MMCAccount.fleet({action:'quoteSale',plate});return false}catch(e){return /at least one car/.test(e.message)}
  },left.active.plate));
  for(const id of ['08','09','10']){
   const result=await page.evaluate(async id=>{
    const {recover}=await import('/pwa/fleet-v1.16.18.mjs');
    let project;
    for(let step=0;step<recover.length;step++)project=await MMCAccount.fleet({action:'recover',id,step});
    const {quote}=await MMCAccount.fleet({action:'quoteSale',plate:project.added.plate});
    await MMCAccount.fleet({action:'sell',...quote});
    const ledger=await MMCAccount.fleet();
    return [quote.base,quote.parts,quote.total,ledger.profile.cash-project.profile.cash,ledger.active.modelId,ledger.cars.length,ledger.progress[id]??0];
   },id);
   assert.deepEqual(result,[0,0,0,0,'07',1,0]);
  }
  const xy=await page.evaluate(async()=>{
   const {recover}=await import('/pwa/fleet-v1.16.18.mjs');
   let result;
   for(let step=0;step<recover.length;step++)result=await MMCAccount.fleet({action:'recover',id:'10',step});
   return MMCAccount.fleet({action:'select',plate:result.added.plate});
  });
  await resume(page);await page.evaluate(()=>show('collection'));
  await sale();await page.waitForSelector('#sale-confirm:visible');
  assert.equal(await page.textContent('#sale-base-label'),'Found car');
  assert.equal(await page.textContent('#sale-confirm'),'Remove for $0');
  await click('#sale-cancel');
  assert.equal((await read()).cars.length,2);
  await page.evaluate(async()=>{
   const order=await MMCAccount.raceworks(null,'overpass');
   const tubs=order.items.find(p=>p.slot==='tubs'&&p.level===1);
   await MMCAccount.raceworks({...tubs,plate:order.plate},'overpass');
  });
  await sale();await page.waitForSelector('#sale-confirm:visible');
  assert.equal(await page.textContent('#sale-base'),'$0');
  assert.equal(await page.textContent('#sale-parts'),'$2,065');
  assert.equal(await page.textContent('#sale-total'),'$2,065');
  await click('#sale-confirm');await page.waitForSelector('#sale-dialog',{state:'hidden'});
  await resume(page);
  const after=await read();
  assert.equal(after.profile.cash,xy.profile.cash-2950+2065);
  assert.equal(after.cars.length,1);assert.equal(after.active.modelId,'07');
  console.log('All three stock finds paid $0. XY tubs paid $2,065 after reload.');
  assert.deepEqual(errors,[]);
  console.log('Active and parked sales, fitted parts, confirmation, stale/repeated quotes, 9 tyres and saved scramble settings passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
