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
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'barra',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'barra/bearings':20e6,'barra/pistons':100e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));

 const finish=async kind=>{
  await visible('#field-task[data-job="'+kind+'"] .bolt');
  await page.evaluate(()=>{for(const b of [...document.querySelectorAll('#field-task .bolt')].sort((a,b)=>+a.textContent-Number(b.textContent)))b.click()});
  await page.locator('#field-task').waitFor({state:'detached'});
 };

 const before=await page.evaluate(async()=>{
  const ctx=await MMCAccount.inspectWear();
  await MMCAccount.saveWear(ctx,{headGasket:0,gearbox:0,pistons:.8,rods:.95});
  await MMCAccount.loadOilService();
  return MMCAccount.getVehicleInspection(ctx.plate);
 });
 assert.equal(before.oilCondition,0);assert.equal(before.oilPercent,100);assert(before.oilFailure);
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>{closeWalkthrough(true);show('service')});
 await visible('#service-faults .wear-fix');
 await press('#inspect-oil');
 assert.match(await page.textContent('#service-faults'),/Engine failure.*Contaminated/);
 await page.evaluate(()=>show('garage'));
 await press('#garage-toolbox');await visible('#exchange-engine');
 assert.equal(await page.locator('.repair-choice input:checked').count(),2);
 assert.equal(await page.textContent('#exchange-go'),'Repair · $2,535');
 await press('#exchange-engine');
 assert.equal(await page.locator('.repair-choice input:checked').count(),1);
 assert.equal(await page.textContent('#exchange-go'),'Repair · $35');
 await press('#exchange-go');await finish('engine');
 await page.waitForFunction(()=>document.getElementById('exchange-title').textContent==='Repairs complete');
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 const result=await page.evaluate(async()=>{
  const ctx=await MMCAccount.inspectWear();
  const oil=await MMCAccount.loadOilService();
  await MMCAccount.performOilService('drain');
  await MMCAccount.performOilService('fill','garage-entitlement:dad-oil');
  const fresh=await MMCAccount.loadOilService();
  return [ctx.engine,ctx.conditions.headGasket,ctx.conditions.gearbox,ctx.conditions.pistons,ctx.conditions.bearings,ctx.engineBlown,
    oil.source,fresh.source,MMCAccount.getProfile().cash];
 });
 assert.deepEqual(result,['barra',1,0,.8,.2,false,'failure','dad',9965]);
 assert.deepEqual(errors,[]);
 console.log('Barra engine-only repair, separate gearbox failure, oil warning, refill and reload passed.');
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
