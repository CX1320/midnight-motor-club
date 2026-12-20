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

 await press('#engine-stand');await press('[data-motor=coyote]');
 const fit='#engine-dialog .engine-gold',cancel='#field-task header button';
 await visible(fit);
 for(const [width,height] of [[390,844],[1280,800],[844,390]]){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(140);
  assert(await page.evaluate(()=>{
   const b=document.querySelector('#engine-dialog .engine-gold').getBoundingClientRect();
   return !document.querySelector('#eng-body .part-copy,#eng-body .engine-list')&&b.bottom<=innerHeight&&b.top>=0&&b.right<=innerWidth;
  }));
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'stand'+width+'.png')});
 }
 const finish=async kind=>{
  await visible('#field-task[data-job="'+kind+'"] .bolt');
  await page.evaluate(()=>{for(const b of [...document.querySelectorAll('#field-task .bolt')].sort((a,b)=>+a.textContent-Number(b.textContent)))b.click()});
  await page.locator('#field-task').waitFor({state:'detached'});
 };
 const installed=()=>page.evaluate(async()=>(await MMCAccount.engineProject()).installed);
 await press(fit);await press(cancel);assert.equal(await installed(),'stock');
 await press(fit);await finish('install');
 await page.waitForFunction(()=>document.querySelector('#eng-body [data-motor=coyote] span')?.textContent==='Fitted');
 assert.equal(await installed(),'coyote');
 await press('#eng-body .engine-actions button');await finish('install');
 await visible(fit);assert.equal(await installed(),'stock');
 await press('#eng-close');await press('#garage-toolbox');await visible('.repair-choice');
 const select=async()=>{
  assert.equal(await page.locator('.repair-choice input:checked').count(),0);
  await page.locator('.repair-choice').filter({hasText:/bearing/i}).first().tap();
 };
 await select();
 const go='#exchange-go';
 assert.match(await page.textContent(go),/\$16$/);
 const balance=()=>page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  return sdk.runTransaction(db,async tx=>(await tx.get(sdk.doc(db,'profiles',uid))).data().cash);
 });
 await press(go);await press(cancel);assert.equal(await balance(),10000);
 await press(go);await finish('engine');
 await page.waitForFunction(()=>document.getElementById('exchange-title').textContent==='Repairs complete');
 assert.equal(await balance(),9984);
 await page.reload();await visible('#engine-stand');
 assert.equal(await page.evaluate(async()=>(await MMCAccount.inspectWear()).conditions.bearings),1);
 assert.equal(await balance(),9984);
 assert.deepEqual(errors,[]);
 console.log('Engine fit and refit, cancelled tasks, empty tote repair, exact price and reload passed.');
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
