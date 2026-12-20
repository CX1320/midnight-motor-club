// Local, fresh device profile. No real purchases or saved games.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
async function exercise(browser,touch){
 const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:844,height:390}:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+u.pathname);
  return u.origin==='https://mmc.test'&&file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort();
 });
 const tap=(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const press=sel=>touch?page.tap(sel):page.click(sel);
 const visible=sel=>page.locator(sel).waitFor({state:'visible'});
 const gone=sel=>page.locator(sel).waitFor({state:'hidden'});
 await page.goto('https://mmc.test/index.html?device=1');
 for(const sel of ['#choices [data-car="01"]','#transmission-manual','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:100000}));
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 await press('#options-toggle');await visible('#options-panel');
 // Options must swallow the tap instead of also selecting My Cars.
 const button=await page.locator('#garage-cars-action').boundingBox();
 await tap(button.x+button.width/2,button.y+button.height/2);
 await gone('#options-panel');assert.equal(await page.getAttribute('#game','data-scene'),'garage');
 await press('#options-toggle');await press('#controls-toggle');await visible('#controls-dialog');
 await press('#controller-keybinds-toggle');await visible('#keybind-dialog');
 await tap(1,1);await gone('#keybind-dialog');await visible('#controls-dialog');
 const box=await page.locator('#controls-dialog').boundingBox();
 await tap(box.x+box.width/2,box.y+5);assert(await page.isVisible('#controls-dialog'));
 await tap(1,1);await gone('#controls-dialog');
 await press('#garage-cars-action');await visible('#collection');
 const r=await page.locator('#collection').boundingBox();
 await tap(r.x+4,r.y+6);await gone('#collection');
 await page.evaluate(()=>openClipboard());await visible('#clipboard');
 await press('#clipboard-dyno');await visible('#dyno');
 await tap(1,1);await gone('#dyno');await visible('#clipboard');
 await tap(1,1);await gone('#clipboard');
 await page.evaluate(()=>{busy=true;document.getElementById('exchange').showModal()});
 await tap(1,1);assert(await page.isVisible('#exchange'));
 await page.evaluate(()=>{busy=false});await tap(1,1);await gone('#exchange');
 await page.evaluate(()=>{show('map');closeWalkthrough(true)});
 await press('#dealer-map');await visible('#dealership');
 await press('#lot-buy');await visible('#lot-cancel');
 await tap(1,1);await gone('#lot-cancel');await visible('#dealership');
 await tap(1,1);await gone('#dealership');
 await press('#maccas-map');await visible('.maccas-car:first-of-type');
 const first=page.locator('.maccas-car').first();
 const field=await page.locator('.maccas-driver-tag').allTextContents();
 if(touch)await first.tap();else await first.click();
 await visible('.maccas-specs');
 await press('.maccas-specs');assert(await page.isVisible('.maccas-specs'));
 await tap(4,120);await gone('.maccas-specs');
 assert.deepEqual(await page.locator('.maccas-driver-tag').allTextContents(),field);
 assert.equal(await page.evaluate(()=>MMCAccount.getProfile().cash),100000);
 assert.deepEqual(errors,[]);
 await page.context().close();
 console.log((touch?'Touch':'Mouse')+' outside dismissal, nested menus, busy guards and dealer cancellation passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const touch of [false,true])await exercise(browser,touch)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
