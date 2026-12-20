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
async function exercise(browser,touch,bottleFirst){
 if(!server.listening)await new Promise(done=>server.listen(0,'127.0.0.1',done));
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
   tx.update(sdk.doc(db,'profiles',uid),{cash:100000});
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'stock',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'stock/bearings':20e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 await press('#garage-town-action');
 const enter=async id=>{
  await press('#shop-map-'+id);
  await page.waitForFunction(()=>scene==='shop'&&shopReady&&!busy);
  await page.evaluate(()=>closeWalkthrough(true));
 };
 await enter('raceworks');
 const purchase=async ([slot,level],last=false)=>{
  const ok=await page.evaluate(async ([slot,level,last])=>{
   const item=shopItems.find(p=>slot==='bottle'?p.modular&&p.physics.bottleLb===level:p.slot===slot&&p.level===level);
   if(!item)throw Error('Missing '+slot);
   shopSelected=item.id;shopGroup=item.group;shopType=item.type;renderShopList();
   window.purchase=buyShopItem().then(()=>worksConfirm===item.id?buyShopItem():null);
   if(!last)await window.purchase;
   return [shopReady,shopMessage];
  },[slot,level,last]);
  assert(ok[0],ok[1]);
  if(!last)assert.equal(await page.locator('#kit-ready').count(),0);
 };
 // The bottle can be fitted on its own before a single nitrous job.
 if(!bottleFirst){
  await purchase(['bottle',10],true);
  await visible('#kit-ready .kit-accept');
  assert.match(await page.textContent('#kit-ready'),/Fit now/);
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'bottle-fit.jpg'),quality:93});
  const cash=await page.evaluate(()=>MMCAccount.getProfile().cash);
  await press('#kit-ready .kit-accept');await page.evaluate(()=>window.purchase);
  const fitted=await page.evaluate(async()=>{
   const bottle=(await MMCAccount.loadFittedUpgrades()).find(p=>p.modular);
   const result=[bottle.physics.bottleLb,MMCAccount.getProfile().cash,shopMessage];
   await MMCAccount.fitPerformanceItem(bottle.id,true);
   await loadShop();
   return result;
  });
  assert.deepEqual(fitted.slice(0,2),[10,cash]);
  assert.match(fitted[2],/Still needed/);
 }
 const parts=[['jet',50],['solenoid','Wet'],['nozzle','Plate'],['button',1]];
 const bottle=['bottle',15];
 if(bottleFirst)parts.unshift(bottle);
 else parts.push(bottle);
 for(const [slot,level] of parts.slice(0,-1)){
  if(slot==='button'&&!bottleFirst){
   // The earlier loose 10 lb bottle now completes the kit. Decline
   // that exact offer before buying the new 15 lb bottle instead.
   await purchase([slot,level],true);await visible('#kit-ready .kit-later');
   assert.match(await page.textContent('#kit-ready'),/10 lb/);
   await press('#kit-ready .kit-later');await page.evaluate(()=>window.purchase);
   continue;
  }
  await purchase([slot,level],slot==='bottle');
  if(slot==='bottle'){
   await visible('#kit-ready .kit-later');
   assert.equal(await page.textContent('#kit-question'),'Fit this bottle?');
   await press('#kit-ready .kit-later');await page.evaluate(()=>window.purchase);
   assert(await page.evaluate(()=>shopItems.some(p=>p.bottleId&&p.inTote)));
  }
 }
 await page.evaluate(([slot,level])=>{
  const item=shopItems.find(p=>slot==='bottle'?p.modular&&p.physics.bottleLb===level:p.slot===slot&&p.level===level);
  shopSelected=item.id;shopGroup=item.group;shopType=item.type;
  window.purchase=buyShopItem().then(()=>worksConfirm===item.id?buyShopItem():null);
 },parts.at(-1));
 await visible('#kit-ready .kit-accept');
 assert.match(await page.textContent('#kit-ready'),/15 lb/);
 if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'kit'+Number(bottleFirst)+'.jpg'),quality:90});
 const before=await page.evaluate(()=>MMCAccount.getProfile().cash);
 await press('#kit-ready .kit-accept');await page.evaluate(()=>window.purchase);
 const result=await page.evaluate(async()=>[(await MMCAccount.loadFittedUpgrades()).find(p=>p.modular)?.physics.bottleLb,MMCAccount.getProfile().cash,shopMessage]);
 assert.deepEqual(result.slice(0,2),[15,before],result[2]);
 // Replacing a bottle from the shop returns the old one to the tote.
 await purchase(['bottle',5],true);
 await visible('#kit-ready .kit-accept');
 assert.match(await page.textContent('#kit-ready'),/Old bottle returns/);
 await press('#kit-ready .kit-accept');await page.evaluate(()=>window.purchase);
 const paid=await page.evaluate(()=>MMCAccount.getProfile().cash);
 assert.equal(before-paid,360);
 const swapBack=await page.evaluate(()=>{
  const part=shopItems.find(p=>p.bottleId&&p.physics.bottleLb===15);
  shopSelected=part.id;shopType=part.type;shopGroup=part.group;renderShopList();
  return document.getElementById('shop-buy').textContent;
 });
 assert.equal(swapBack,'Fit bottle');
 await press('#shop-buy');await press('#kit-ready .kit-accept');
 await page.waitForFunction(()=>!busy);
 assert.deepEqual(await page.evaluate(async()=>[(await MMCAccount.loadFittedUpgrades()).find(p=>p.modular)?.physics.bottleLb,MMCAccount.getProfile().cash]),[15,paid]);
 await press('#shop-back');await enter('overpass');
 // Leave the last supporting part for a direct purchase from the shelf.
 await page.evaluate(async()=>{
  const {piecesFor}=await import('/graphics-overhaul/physics/kit-pieces-v1.16.3.mjs');
  const {CATALOG_BY_ID}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
  const lead=shopItems.filter(p=>p.kitLead).at(-1);
  const parts=piecesFor(CATALOG_BY_ID.get(lead.kitId));
  for(const p of parts.slice(0,-1))await MMCAccount.kitAction('overpass',lead.kitId,'buyPiece',p.key);
  await loadShop();
  const last=shopItems.find(p=>p.pieceKey===parts.at(-1).key);
  window.expected=lead.kitId;
  window.purchase=manageKit(last);
 });
 await visible('#kit-ready .kit-accept');
 await press('#kit-ready .kit-accept');await page.evaluate(()=>window.purchase);
 assert(await page.evaluate(async()=>(await MMCAccount.loadFittedUpgrades()).some(p=>p.catalogId===window.expected)));
 assert.deepEqual(errors,[]);
 await page.close();
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{
 await exercise(browser,true,true);await exercise(browser,false,false);
 console.log('Nitrous bottle first and last, shared shelf kit completion, immediate fit and no double charge passed.');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
