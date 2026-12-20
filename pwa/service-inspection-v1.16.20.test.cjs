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
 const result=await page.evaluate(async()=>{
  const a=MMCAccount,ctx=await a.inspectWear(),service=await a.loadOfflineRaceService();
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db}=await openTestStore();
  const read=async()=>{
   await a.loadServiceComponents();
   await a.loadOilService();
   renderServiceInspection(selected);
   const fill=document.getElementById('inspection-coolant-fill');
   return [document.querySelector('#inspection-coolant-gradient stop').getAttribute('stop-color'),Number(fill.getAttribute('height'))];
  };
  const fresh=await read();
  ctx.service=service;ctx.runId='controlled-test';
  const report={coolantLevel:.44,coolantQuality:.05,coolantRevision:service.coolantRevision,rings:.32};
  await a.saveWear(ctx,report,60);
  await a.saveWear(ctx,report,60);
  return {fresh,aged:await read(),inspection:await a.loadOfflineRaceService()};
 });
 assert.deepEqual(result.fresh,['rgb(137,231,94)',40]);
 assert.deepEqual(result.aged,['rgb(161,104,49)',17.6]);
 assert.equal(result.inspection.coolantLevel,.44);
 assert.equal(result.inspection.coolantQuality,.05);
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 const saved=await page.evaluate(async()=>{
  const a=MMCAccount,ctx=await a.inspectWear();
  return {...await a.loadOfflineRaceService(),rings:ctx.conditions.rings};
 });
 assert.equal(saved.rings,.32);
 assert.equal(saved.sparkPlug.appearance,'oil-fouled');
 assert.equal(saved.oilLevel,.9);
 assert.equal(saved.filter.condition,.99);
 assert.equal(saved.coolantQuality,.05);
 console.log('Service inspection, green to brown coolant, level, condition and reload passed.');
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
