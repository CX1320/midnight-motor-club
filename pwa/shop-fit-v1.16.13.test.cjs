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
   tx.update(sdk.doc(db,'profiles',uid),{cash:447950,rep:57});
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'stock',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'stock/bearings':20e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));

 await page.evaluate(()=>{performanceShop='raceworks';shopOrigin='map';show('shop')});
 await page.waitForFunction(()=>!busy&&shopReady);await page.evaluate(()=>closeWalkthrough(true));
 for(const [id,label] of [['groups','Chassis'],['types','Wheel tubs'],['items','Rear wheel tubs']])await page.locator('#shop-'+id+' button').filter({hasText:label}).first().click();
 assert.equal(await page.textContent('#shop-buy'),'Fit $2,950');
 await press('#shop-buy');
 await page.waitForFunction(()=>!busy);
 console.log(await page.textContent('#shop-status'));
 const snapshot=()=>page.evaluate(async()=>[MMCAccount.getProfile().cash,(await MMCAccount.loadRaceBuild((await MMCAccount.ensureStarterVehicle()).plate)).tubs]);
 console.log(await snapshot());
 assert.deepEqual(await snapshot(),[445000,1]);
 assert.equal(await page.textContent('#shop-buy'),'Fitted');
 await page.reload();await visible('#game[data-licence=issued]');
 assert.deepEqual(await snapshot(),[445000,1]);
 let balance=445000;
 for(const shop of ['rookline','vanta','overpass','raceworks','ripco']){
  await page.evaluate(shop=>{closeWalkthrough(true);performanceShop=shop==='ripco'?'':shop;shopOrigin='map';show('shop')},shop);
  await page.waitForFunction(()=>!busy&&shopReady);await page.evaluate(()=>closeWalkthrough(true));
  const item=await page.evaluate(()=>{
   const item=shopItems.find(p=>p.retail&&p.slot==='bearings')??shopItems.find(p=>p.retail&&p.slot==='intake');
   if(!item)throw Error('No eligible stock');
   shopGroup=item.group;shopType=item.type;shopSelected=item.id;renderShopList();
   return item;
  });
  const total=item.price+Math.ceil(item.price/10);
  for(const [width,height] of [[390,844],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   await page.waitForTimeout(100);
   assert.equal(await page.textContent('#shop-install'),'Buy & Install $'+total.toLocaleString('en-AU'));
   assert(await page.evaluate(()=>['shop-buy','shop-install'].every(id=>{
    const n=document.getElementById(id),b=n.getBoundingClientRect();
    return !n.disabled&&b.width&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1&&n.scrollWidth<=n.clientWidth+1;
   })),shop+' '+width);
  }
  await press('#shop-install');await page.waitForFunction(()=>!busy);
  console.log(shop,await page.textContent('#shop-status'));
  balance-=total;
  assert.equal((await snapshot())[0],balance);
  assert(await page.evaluate(async id=>(await MMCAccount.loadFittedUpgrades()).some(p=>p.catalogId===id),item.id));
 }
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
