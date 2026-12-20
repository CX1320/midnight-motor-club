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
 for(const sel of ['#choices [data-car="01"]','#transmission-auto','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  const car=await MMCAccount.ensureStarterVehicle();
  const {SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.16.3.mjs');
  await sdk.runTransaction(db,tx=>{
   tx.update(sdk.doc(db,'profiles',uid),{cash:2000000,rep:25});
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'stock',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'stock/bearings':20e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 for(const shop of ['vanta','overpass','rookline','raceworks']){
  const before=await page.evaluate(async shop=>{
   const a=MMCAccount;
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
   const {sdk,db,uid}=await openTestStore();
   await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{rep:100,cash:2000000}));
   await a.engineProject('remove','stock','stock');
   for(const slot of ['block','crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket']){
    const choices=(await a.loadPerformanceShop(shop)).items.filter(p=>p.requiredMotor==='hemi'&&p.slot===slot);
    if(choices.length<2)throw Error('Insufficient choices '+slot);
    const item=choices.find(p=>p.house)??choices[0];
    if(slot==='rods')await a.purchasePerformanceItem(item,shop);
    else await a.buyAndInstall(item,shop);
   }
   const ctx=await a.inspectWear();
   if(!ctx.rows.some(p=>p.missing&&p.slot==='rods'))throw Error('Missing rods not detected');
   return a.getProfile().cash;
  },shop);
  await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
  await page.evaluate(()=>{closeWalkthrough(true);return openClipboard()});
  const btn=page.locator('#clipboard button[data-fit$="/rods"]');
  if(!await btn.count())throw Error('Missing clipboard action '+await page.innerText('#clipboard'));
  await btn.tap();
  await page.waitForFunction(()=>!document.querySelector('#clipboard [data-fit]')&&!document.querySelector('#clipboard-dyno').disabled);
  await page.evaluate(async before=>{
   const a=MMCAccount,ctx=await a.inspectWear();
   if(ctx.rows.some(p=>p.missing)||!ctx.fitted.some(p=>p.slot==='rods')||before!==a.getProfile().cash)throw Error('Incorrect fit or charge');
   document.getElementById('clipboard').close();
   const p=await a.engineProject();
   await a.fitPerformanceItem(p.swapBlock.instanceId,true);
   await a.engineProject('fit','stock','stock');
  },before);
  console.log(shop,'single-shop build and free clipboard install after reload passed');
 }
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
