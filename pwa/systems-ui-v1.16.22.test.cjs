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
 page.setDefaultTimeout(45000);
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
 await press('#car-service');await visible('#service-systems');
 await page.waitForTimeout(500);await press('#service-systems');
 await visible('.sys-panel nav button');
 for(const [width,height] of [[844,390],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});
  const fits=await page.evaluate(()=>[...document.querySelectorAll('.sys-panel,.sys-panel header,.sys-panel section,.sys-panel nav')].every(n=>n.scrollWidth<=n.clientWidth+2));
  if(process.env.SCREENS)await page.screenshot({path:process.env.SCREENS+'/systems'+width+'.jpg'});
  assert(fits,String(width));
 }
 await page.locator('.sys-panel nav button',{hasText:'Adjustments'}).click();
 await page.locator('select[aria-label="Toe °"]').selectOption('0.5');
 await page.waitForFunction(()=>document.querySelector('.sys-panel footer').textContent.includes('saved'));
 await press('.sys-close');
 await page.waitForSelector('#vehicle-systems',{state:'detached'});await page.evaluate(()=>showVehicleSystems('vanta'));
 await page.locator('.sys-panel nav button',{hasText:'Lubrication'}).click();
 const action='[data-action="build-lube-1"]';
 await press(action);await press(action);
 await page.waitForFunction(()=>document.querySelector('.sys-panel footer').textContent.includes('saved'));
 await press('.sys-close');
 await page.reload();await visible('#game[data-scene=garage]');
 const r=await page.evaluate(async()=>{
  const service=await MMCAccount.loadOfflineRaceService();
  const a=await MMCAccount.systems();
  return [service.systems.settings.toe,service.systems.upgrades.lube,a.history.length,a.profile.cash];
 });
 assert.deepEqual(r,[.5,1,2,1999540]);
 console.log('Systems shop, service, settings, payment, reload, three viewport sizes passed');
 const saved=await page.evaluate(async()=>{
  const a=MMCAccount,ctx=await a.inspectWear(),service=await a.loadOfflineRaceService();
  const {buildOfflineStarter}=await import('/graphics-overhaul/physics/offline-starter-build-v1.16.20.mjs');
  const {initialRaceSimulation,advanceRaceSimulation}=await import('/graphics-overhaul/physics/race-simulation-v1.16.20.mjs');
  const {neutral,passCondition}=await import('/graphics-overhaul/physics/offline-race-v1.16.22.mjs');
  const {spec,initial}=buildOfflineStarter({...ctx,service,engineId:ctx.engine,laneId:'left',mode:'driver'});
  let car=initialRaceSimulation(spec,initial);
  for(let i=0;i<12;i++)car=advanceRaceSimulation(spec,car,{...neutral(),footBrake:0,throttle:.55},.05);
  ctx.runId='browser-test';ctx.service=service;
  const report=passCondition({spec,car});
  await a.saveWear(ctx,report,car.clockS);
  const current=await a.loadOfflineRaceService();
  return [current.systems.litres,current.systems.health.oilFilter,report.systems.litres];
 });
 assert(saved[0]<40&&saved[1]<1&&saved[0]===saved[2],JSON.stringify(saved));
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
