// Local, fresh device profile. No real purchases or saved games.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
const types={'.mp3':'audio/mpeg','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json','.woff':'font/woff'};
const server=require('node:http').createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 const file=path.resolve(root,'.'+url.pathname);
 if(!file.startsWith(root+path.sep)||!require('fs').statSync(file,{throwIfNoEntry:false})?.isFile()){
  res.writeHead(404);res.end();return;
 }
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
 require('fs').createReadStream(file).pipe(res);
});
async function exercise(browser,touch){
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const base='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:844,height:390}:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const press=sel=>touch?page.tap(sel):page.click(sel);
 const visible=sel=>page.locator(sel).first().waitFor({state:'visible'});
 await page.goto(base+'/index.html?device=1');
 for(const sel of ['#choices [data-car="01"]','#transmission-manual','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  const car=await MMCAccount.ensureStarterVehicle();
  const {SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.16.3.mjs');
  await sdk.runTransaction(db,tx=>{
   tx.update(sdk.doc(db,'profiles',uid),{cash:10000});
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'stock',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'stock/bearings':20e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 const open=async()=>{await press('#garage-nitrous');await page.waitForFunction(()=>document.getElementById('nitrous-refill').open&&!document.getElementById('refill-level').textContent.startsWith('Checking'))};
 const close=async()=>{await press('#refill-close');await page.waitForSelector('#nitrous-refill',{state:'hidden'})};
 await open();
 assert.equal(await page.textContent('#refill-level'),'No bottle fitted');await close();
 await page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore(),car=await MMCAccount.ensureStarterVehicle();
  const id='mounted-bottle-001';
  const ref=sdk.doc(db,'upgradeStock',uid,'items',id);
  const slot=sdk.doc(db,'vehicleBuilds',car.plate,'slots','nitrous');
  const wallet=sdk.doc(db,'profiles',uid);
  await sdk.runTransaction(db,tx=>{
   tx.set(ref,{catalogId:'cs16-bottle-10',condition:100,paidPrice:540,purchasedAt:sdk.serverTimestamp(),fittedSlot:'nitrous',fittedPlate:car.plate,bottleRemaining:.4,bottleEpoch:0});
   tx.set(slot,{instanceId:id});
  });
  window.setBottle=changes=>sdk.updateDoc(ref,changes);
  window.setCash=cash=>sdk.updateDoc(wallet,{cash});
 });
 for(const [width,height] of [[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(200);
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'garage'+width+'.png')});
  await open();
  assert.equal(await page.textContent('#refill-buy'),'Refill $108');
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'refill'+width+'.png')});
  assert(await page.locator('#nitrous-refill').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  await close();
 }
 await open();await page.keyboard.press('Escape');await page.waitForSelector('#nitrous-refill',{state:'hidden'});
 await page.evaluate(()=>setCash(10));await open();assert(await page.isDisabled('#refill-buy'));await close();
 await page.evaluate(async()=>{await setCash(10000);await setBottle({condition:0})});
 await open();assert.match(await page.textContent('#refill-note'),/damaged/);await close();
 await page.evaluate(()=>setBottle({condition:100}));await open();
 await page.evaluate(()=>setBottle({bottleEpoch:1}));
 await press('#refill-buy');await page.waitForFunction(()=>document.querySelector('#refill-note').textContent.includes('Reopen'));await close();
 await open();assert.equal(await page.textContent('#refill-wallet'),'Cash $10,000');
 await page.evaluate(()=>{const btn=document.querySelector('#refill-buy');btn.click();btn.click()});
 await page.waitForFunction(()=>document.querySelector('#refill-note').textContent.includes('Paid'));
 assert.equal(await page.textContent('#refill-wallet'),'Cash $9,892');await close();
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));await open();
 assert.equal(await page.textContent('#refill-level'),'10 / 10 lb');
 assert.equal(await page.textContent('#refill-wallet'),'Cash $9,892');
 assert(await page.isDisabled('#refill-buy'));await close();
 assert.deepEqual(errors,[]);
 console.log('Garage refill placement, cancellation, insufficient cash, failed bottle, stale quote, duplicate taps and saved fill passed.');
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
