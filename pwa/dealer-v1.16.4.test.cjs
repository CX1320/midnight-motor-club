// Fresh isolated IndexedDB careers. Run with Playwright and CHROMIUM_PATH.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
async function start(browser){
 const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(7500);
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
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:100000}));
 });
 await resume(page);
 return {page,errors};
}
async function resume(page){
 await page.reload();
 await page.waitForSelector('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>{closeWalkthrough(true);show('map')});
}
async function dealer(browser){
 const {page,errors}=await start(browser);
 const click=s=>page.click(s),read=()=>page.evaluate(()=>MMCAccount.fleet());
 const startPlate=(await read()).active.plate;
 await click('#dealer-map');await page.waitForSelector('#dealership[open]');
 assert.deepEqual(await page.locator('#lot-list button').evaluateAll(nodes=>nodes.map(b=>b.dataset.car)),['04','05','06','07','11','12','13','14','15','16','17']);
 const groups={Holden:['04','05'],Ford:['06','07','11','15'],Datsun:['12'],Mazda:['13'],Honda:['14'],Suzuki:['16'],Subaru:['17']};
 const chooseMake=make=>click('#lot-makes [data-make="'+make+'"]');
 await click('#lot-buy');
 for(const [brand,models] of Object.entries(groups)){
  await chooseMake(brand);
  assert.deepEqual(await page.locator('#lot-list button:visible').evaluateAll(nodes=>nodes.map(b=>b.dataset.car)),models);
  assert.equal(await page.locator('#lot-list button[aria-pressed=true]:visible').getAttribute('data-car'),models[0]);
  assert.equal(await page.locator('#lot-buy').textContent(),'Review');
 }
 assert.equal((await read()).profile.cash,100000);
 await chooseMake('');
 assert.equal(await page.locator('#lot-list button:visible').count(),11);
 for(const [width,height] of [[393,852],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  await chooseMake('Honda');
  assert.equal(await page.textContent('#lot-name'),'2000 Honda Civic EK9 Type R');
  await chooseMake('Subaru');assert.match(await page.textContent('#lot-name'),/WRX STI MY06/);
  assert.equal(await page.locator('[data-box=automatic]').isVisible(),false);
  await chooseMake('Suzuki');
  await click('#lot-list [data-car="16"]');
  await chooseMake('');
  assert.equal(await page.locator('[data-box=automatic]').isVisible(),false);
  assert(await page.evaluate(()=>['lot-floor','dealership'].every(id=>{
   const el=document.getElementById(id);return el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1
  })));
 }
 await click('#lot-list [data-car="05"]');await click('[data-box=automatic]');
 await click('#lot-buy');await click('#lot-cancel');
 assert.equal((await read()).profile.cash,100000);
 await click('#lot-buy');await click('#lot-buy');
 await page.waitForFunction(()=>document.getElementById('lot-buy').textContent==='In My Cars');
 const ledger=await read();assert.equal(ledger.cars.length,2);assert.equal(ledger.profile.cash,62600);
 const plate=ledger.cars[1].plate;
 assert.notEqual(plate,startPlate);assert.match(plate,/^[A-Z]{3}-[0-9]{3}$/);
 await click('#lot-list [data-car="07"]');await click('#lot-buy');await page.waitForSelector('#mum-phone[open]');
 await click('#phone-close');assert.deepEqual(await read(),ledger);await click('#lot-exit');
 await page.evaluate(()=>{garageBuilds.clear();show('collection')});
 await page.waitForFunction(()=>fleet.length===2&&fleet.every(c=>garageBuilds.has(c.plate)));
 await click('#owned-cars [data-car="05"]');
 assert(await page.evaluate(plate=>{
  const cv=document.getElementById('selected-preview'),copy=cv.cloneNode();
  vehicleArt.preview(copy,{id:'05',plate,appearance:garageBuilds.get(plate)});
  return cv.toDataURL()===copy.toDataURL();
 },plate),'The parked VF preview uses its own registration and fitted equipment');
 assert.deepEqual((await read()).active,ledger.active);
 await click('#collection-select');
 await page.waitForSelector('#game[data-scene=garage]');
 await resume(page);
 assert.deepEqual((await read()).active,{modelId:'05',plate});
 const results=await page.evaluate(async first=>{
  const a=MMCAccount,{cuts}=await a.yardStock();
  for(const cut of cuts){
   await a.yardTrade(await a.yardStock(),'cuts',[cut.id]);
   const d=await a.engineProject();
   if(!d.parts.includes(cut.id+'/block'))throw Error('Donor missing');
   await a.engineProject('fit',cut.id,d.installed);
   const w=await a.inspectWear();
   if(w.engine!==cut.id||w.transmission!=='automatic')throw Error('Bad swap');
  }
  const active=await a.ensureStarterVehicle();
  const one=await a.fleet({action:'select',plate:first});
  if((await a.engineProject()).installed!=='stock')throw Error('Engine followed player');
  const two=await a.fleet({action:'select',plate:active.plate});
  return [cuts.length,one.profile.transmission,two.profile.transmission,(await a.engineProject()).installed,two.profile.cash];
 },startPlate);
 assert.deepEqual(results,[4,'manual','automatic','evo',39100]);
 assert.deepEqual(errors,[]);await page.context().close();
 console.log('All seven makes, review cancellation, dealer, phone, Deck, cancel, full garage, two plates, selection, reload and all four donors passed.');
}
async function paymentGuards(browser){
 const {page,errors}=await start(browser);
 const result=await page.evaluate(async()=>{
  const {sdk,db,uid}=await (await import('/pwa/device-store-v1.14.0.mjs')).openTestStore();
  const setCash=cash=>sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash}));
  const buy=()=>MMCAccount.fleet({action:'buy',id:'06',price:3450,transmission:'manual'});
  await setCash(3449);
  const [attempt]=await Promise.allSettled([buy()]);
  const before=await MMCAccount.fleet();
  await setCash(10000);
  const payments=await Promise.allSettled([buy(),buy()]);
  const after=await MMCAccount.fleet();
  for(let step=0;step<6;step++)await MMCAccount.fleet({action:'recover',id:'08',step});
  const [last]=await Promise.allSettled([MMCAccount.fleet({action:'recover',id:'08',step:6})]);
  const full=await MMCAccount.fleet();
  return [attempt.reason?.message,before.profile.cash,before.cars.length,
   payments.filter(p=>p.status==='fulfilled').length,after.profile.cash,after.cars.length,
   last.reason?.message,full.progress['08'],full.profile.cash,full.cars.length];
 });
 assert.deepEqual(result,['Not enough cash.',3449,1,1,6550,2,'Garage full',6,6550,2]);
 assert.deepEqual(errors,[]);await page.context().close();
 console.log('Insufficient cash, concurrent purchases and full-garage restoration passed.');
}
async function hoist(browser,id){
 const {page,errors}=await start(browser);
 await page.evaluate(async id=>{
  const a=MMCAccount;
  for(const offer of [{id,price:0},{id:'06',price:1},{id:'16',price:1550,transmission:'automatic'}]){
   let rejected=false;
   try{await a.fleet({action:'buy',transmission:'manual',...offer})}catch{rejected=true}
   if(!rejected)throw Error('Invalid sale accepted');
  }
 },id);
 const begin=async()=>{
  await page.click('#mechanic-map');await page.waitForSelector('#hoist-car:visible');
  assert.equal(await page.locator('#hoist-model').count(),0);
  assert.equal(await page.textContent('#hoist-car'),'');
  await page.hover('#hoist-car');
  assert(await page.locator('#hoist-car').evaluate(b=>!b.title&&getComputedStyle(b).cursor==='default'&&getComputedStyle(b).outlineStyle==='none'));
 };
 await begin();
 await page.click('#hoist-car');await page.click('#field-task header button');
 assert.equal(await page.evaluate(async id=>(await MMCAccount.fleet()).progress[id]??0,id),0);
 const find=async roll=>{
  await page.click('#hoist-car');
  await page.waitForSelector('#field-task[data-job=hoist]');
  assert.equal(await page.locator('#recovery-choice').count(),0);
  await page.evaluate(roll=>{
   // Force only the project draw after the puzzle has generated its stops.
   const random=Math.random;
   Math.random=()=>{Math.random=random;return roll};
   for(const col of document.querySelectorAll('.lift')){
    const [n,t]=col.querySelector('output').textContent.split(' / ').map(Number);
    const b=col.querySelectorAll('button')[+(n<t)];
    for(let i=0;i<Math.abs(n-t);i++)b.click();
   }
  },roll);
  await page.waitForSelector('#find-dialog[open]');
  assert.doesNotMatch(await page.textContent('#find-note'),/Next up/);
  const data=await page.evaluate(()=>MMCAccount.fleet());
  await page.click('#find-ok');
  return data;
 };
 for(let n=1;n<=7;n++){
  if(n===4){await resume(page);await begin()}
  const data=await find({'08':0,'09':.5,'10':.99999}[id]);
  assert.equal(data.progress[id],n);assert.equal(data.cars.length,n===7?2:1);assert.equal(data.profile.cash,100000);
  assert.equal(Object.values(data.progress).reduce((a,b)=>a+b,0),n);
 }
 // Full garage. Both remaining projects can still receive a part. The
 // completed project must disappear from the draw, even after a reload.
 await resume(page);await begin();
 const [first,last]=['08','09','10'].filter(x=>x!==id);
 const after=await find(0);assert.equal(after.progress[first],1);
 const both=await find(.99999);
 assert.deepEqual(both.progress,{[id]:7,[first]:1,[last]:1});
 assert.equal(both.cars.length,2);
 const data=await page.evaluate(async id=>{
  const a=MMCAccount,car=(await a.fleet()).cars[1];
  await a.fleet({action:'select',plate:car.plate});
  const ctx=await a.inspectWear();
  return [car.modelId,ctx.engine,ctx.transmission,car.plate===ctx.plate];
 },id);
 assert.deepEqual(data,[id,'stock','manual',true]);assert.deepEqual(errors,[]);
 await page.context().close();console.log('Hoist '+id+' passed cancellation, reload, seven finds, ownership and stock inspection.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await dealer(browser);await paymentGuards(browser);for(const id of ['08','09','10'])await hoist(browser,id)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
