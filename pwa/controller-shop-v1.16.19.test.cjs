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
 await page.addInitScript(()=>localStorage.setItem('mmc-controller-bindings-v1',JSON.stringify({menu:{accept:2,back:1,cursorClick:11,options:9}})));
 await page.goto(base+'/index.html?device=1');
 for(const sel of ['#choices [data-car="01"]','#transmission-auto','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  const car=await MMCAccount.ensureStarterVehicle();
  const {SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.16.3.mjs');
  await sdk.runTransaction(db,tx=>{
   tx.update(sdk.doc(db,'profiles',uid),{cash:2000000,rep:56});
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'stock',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'stock/bearings':20e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 assert.equal(await page.locator('#mmc-menu-pad').count(),0);
 await page.evaluate(()=>{
  const pad={connected:true,index:0,id:'Test controller',mapping:'standard',axes:[1,0,0,0],buttons:Array.from({length:16},()=>({value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  const dialog=document.createElement('dialog');dialog.id='test-controller-dialog';
  dialog.innerHTML='<button>Fit</button><button>Cancel</button>';
  document.body.append(dialog);dialog.showModal();
  dispatchEvent(new Event('gamepadconnected'));
 });
 await visible('#test-controller-dialog #mmc-menu-pad');
 assert.equal(await page.locator('#mmc-menu-pad').textContent(),'X');
 await page.evaluate(()=>{
  delete navigator.getGamepads;dispatchEvent(new Event('gamepaddisconnected'));
  document.getElementById('test-controller-dialog').close();
 });
 assert.equal(await page.locator('#mmc-menu-pad').count(),0);

 await page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  window.setRating=(rep,sc)=>sdk.runTransaction(db,tx=>{
   tx.update(sdk.doc(db,'profiles',uid),{rep});
   tx.update(sdk.doc(db,'driverProfiles',uid),{sc});
  });
  const a=MMCAccount;
  for(const [shop,n] of Object.entries({vanta:25,overpass:50,rookline:75,raceworks:100})){
   await setRating(n-1,n-1);
   try{await a.loadPerformanceShop(shop);throw Error('Unlocked early')}catch(e){if(!/locked/.test(e.message))throw e}
   await setRating(n,0);await a.loadPerformanceShop(shop);
   await setRating(0,n);await a.loadPerformanceShop(shop);
  }
  await setRating(99,99);
  show('map');
 });
 await press('#shop-map-raceworks');
 await page.waitForFunction(()=>document.getElementById('message').textContent.includes('100 REP'));
 await page.evaluate(async()=>{await setRating(100,0);show('garage')});
 await press('#engine-stand');
 await page.locator('#eng-body button').filter({hasText:'Remove engine'}).tap();
 for(let n=1;n<=6;n++)await page.locator('#field-task .bolt').filter({hasText:String(n)}).tap();
 await visible('#eng-body .engine-actions');
 await page.waitForFunction(()=>document.getElementById('eng-body').textContent.includes('Engine bay empty'));
 await press('#eng-close');
 await page.evaluate(async()=>{
  const a=MMCAccount;
  try{await a.loadTrackInspection({street:true});throw Error('Raced empty')}catch(e){if(!/Fit an engine/.test(e.message))throw e}
  await a.engineProject('fit','ls','stock');
  try{await a.engineProject('fit','coyote','ls');throw Error('Swapped twice')}catch(e){if(!/Remove/.test(e.message))throw e}
  await a.engineProject('remove','ls','ls');
  await a.engineProject('fit','stock','stock');
 });
 await page.evaluate(()=>{performanceShop='raceworks';shopOrigin='map';show('shop')});
 await page.waitForFunction(()=>!busy&&shopReady);await page.evaluate(()=>closeWalkthrough(true));
 await page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  const car=await MMCAccount.ensureStarterVehicle();
  const a=MMCAccount;
  const crate=shopItems.find(p=>p.crate&&!p.owned);
  if(!crate)throw Error('No crate');
  try{await a.buyAndInstall(crate,'raceworks');throw Error('Overwrote engine')}catch(e){if(!/Remove/.test(e.message))throw e}
  const block=shopItems.find(p=>p.blockMotor==='hemi');
  if(!block)throw Error('No block');
  const cash=a.getProfile().cash;
  try{await a.buyAndInstall(block,'raceworks');throw Error('Block installed over stock')}catch(e){if(!/Remove/.test(e.message))throw e}
  if(cash!==a.getProfile().cash)throw Error('Charged for rejected swap');
  await a.engineProject('remove','stock','stock');
  for(const slot of ['block','crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket']){
   const {supplier}=await import('/graphics-overhaul/physics/progression-v1.16.19.mjs');
   const store=supplier({shopId:'raceworks',slot,requiredMotor:'hemi'});
   const item=(await a.loadPerformanceShop(store)).items.find(p=>p.requiredMotor==='hemi'&&p.slot===slot);
   if(!item)throw Error(slot);
   await MMCAccount.buyAndInstall(item,store);
   await loadShop();
  }
  await sdk.setDoc(sdk.doc(db,'raceworks',car.plate),{work:{jet:100,solenoid:'Dry',nozzle:'Plate',wot:1,'fuel-hemi':'EFI'}});
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:714363}));
  await loadShop();
 });
 assert.match(await page.textContent('#shop-car'),/Pro Line 588 Hemi · 9\/9 internals/);
 assert.deepEqual(await page.evaluate(async()=>{
  const {nitrousReady}=await import('/pwa/kit-dialog-v1.16.19.mjs');
  return [shopItems.some(p=>!p.slot),nitrousReady(shopItems),nitrousReady([...shopItems,{slot:'fuel-hemi',level:'EFI'}])];
 }),[true,true,false]);
 const tapRow=async(id,label)=>{
  const list=page.locator('#shop-'+id),row=list.locator('button').filter({hasText:label}).first();
  await row.waitFor({state:'attached'});
  for(let tries=0;tries<10&&!await row.isVisible();tries++){
   const next=list.locator('..').locator('.shop-pages button').last();
   if(await next.isDisabled())break;
   await next.tap();
  }
  await row.tap();
 };
 const choose=async(type,item)=>{
  for(const [id,label] of [['groups','Fuel system'],['types',type],['items',item]])await tapRow(id,label);
  await press('#shop-buy');await page.waitForFunction(()=>!busy);
  console.log(await page.textContent('#shop-status'));
 };
 const settings=()=>page.evaluate(async()=>[MMCAccount.getProfile().cash,(await MMCAccount.inspectWear()).controllers]);
 const visit=shop=>page.evaluate(async shop=>{performanceShop=shop;await loadShop()},shop);
 await visit('overpass');
 await choose('Boost controller','Progressive boost');
 assert.deepEqual(await settings(),[713163,{boostRamp:55}]);
 await choose('Boost controller','237.6');
 assert.deepEqual(await settings(),[713163,{boostRamp:66}]);
 await visit('raceworks');
 await choose('Nitrous controller','Progressive nitrous');
 assert.deepEqual(await settings(),[712313,{boostRamp:66,nitrousRamp:55}]);
 await visit('overpass');
 for(const [id,label] of [['groups','Chassis'],['types','Wheel tubs'],['items','Rear wheel tubs']])await tapRow(id,label);
 assert.equal(await page.textContent('#shop-buy'),'Fit $2,950');
 await press('#shop-buy');
 await page.waitForFunction(()=>!busy);
 console.log(await page.textContent('#shop-status'));
 const snapshot=()=>page.evaluate(async()=>[MMCAccount.getProfile().cash,(await MMCAccount.loadRaceBuild((await MMCAccount.ensureStarterVehicle()).plate)).tubs]);
 console.log(await snapshot());
 assert.deepEqual(await snapshot(),[709363,1]);
 assert.equal(await page.textContent('#shop-buy'),'Fitted');
 await page.reload();await visible('#game[data-licence=issued]');
 assert.deepEqual(await snapshot(),[709363,1]);
 assert.deepEqual(await settings(),[709363,{boostRamp:66,nitrousRamp:55}]);
 await page.evaluate(async()=>{
  const a=MMCAccount,p=await a.engineProject();
  const order=await a.raceworks(null,'overpass'),item=order.items.find(i=>i.slot==='boostRamp'&&i.level===0);
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{rep:0}));
  try{await a.raceworks({...item,plate:p.plate},'overpass');throw Error('Stale checkout')}catch(e){if(!/locked/.test(e.message))throw e}
  if(!(await a.loadFittedUpgrades()).some(i=>i.id===p.swapBlock.instanceId))throw Error('Lost fitted part');
  await a.fitPerformanceItem(p.swapBlock.instanceId,true);
  if(!(await a.engineProject()).emptyBay)throw Error('Block removal restored engine');
  await a.fitPerformanceItem(p.swapBlock.instanceId);
  if((await a.engineProject()).swapBlock.instanceId!==p.swapBlock.instanceId)throw Error('Existing part unavailable');
  await a.fitPerformanceItem(p.swapBlock.instanceId,true);
  await a.engineProject('fit','stock','stock');
 });
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
