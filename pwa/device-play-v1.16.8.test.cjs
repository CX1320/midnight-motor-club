// Optional Playwright regression. The real HTML, game and device account run
// in a fresh browser. Local routes supply assets, not a service-worker cache.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://mmc.test';

async function localOnly(context,external){
 await context.routeWebSocket('**/*',socket=>{
  external.push(socket.url());
  return socket.close();
 });
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin||/^\/pwa\/(race-device-|offline-racing-|offline\.html)/.test(url.pathname)){
   external.push(url.origin+url.pathname);
   return route.abort();
  }
  if(url.pathname==='/seed')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture</title>'});
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
  if(/\/offline-race-worker-v[.\d]+\.mjs$/.test(url.pathname)){
   // Finish deterministically without changing entry, payout or REP logic.
   const simulation=path.basename(file).replace('-worker','');
   return route.fulfill({contentType:'text/javascript',body:`
    import {createOfflineRace} from './${simulation}';
    self.onmessage=({data})=>{
     if(data.type!=='start')return;
     const frame=createOfflineRace(data.config).view();
     frame.phase='results';frame.underway=true;frame.condition={};
     const slips=frame.lanes.map(({laneId})=>({laneId,finished:true,fouls:[]}));
     frame.result={slips,winnerLaneId:frame.myLane,cancelled:false};
     self.postMessage({type:'frame',frame});
    };`});
  }
  return route.fulfill({path:file});
 });
}

// A pending cloud race and legacy backup from the last release must stay intact.
async function cloudState(seed=false){
 const {openDeviceLedger}=await import('/pwa/device-ledger-v1.13.10.mjs');
 const racing=await openDeviceLedger();
 if(seed){
  const uid='cloud-fixture',plate='TST-002',profile={id:'03',cash:12345,rep:987,transmission:'manual'};
  localStorage.setItem('mmc-garage-mode-v1','cloud');
  localStorage.setItem('mmc-v1-profile:'+uid,JSON.stringify(profile));
  localStorage.setItem('mmc-v1-profile',JSON.stringify(profile));
  await racing.update(()=>({uid,plate,snapshotId:crypto.randomUUID(),profile,rev:1,syncing:false,
   queue:[{kind:'wear',args:[{tyres:.87}]}]}));
 }
 const backups=Object.fromEntries(Object.entries(localStorage).filter(([key])=>key.startsWith('mmc-v1-')));
 return {backups,racing:await racing.read()};
}

async function title(page){
 await page.waitForSelector('#device-play:enabled');
 await page.waitForSelector('#google-login');
 assert.equal(await page.locator('#cloud-play').count(),0);
}

async function freshStart(page,id,transmission){
 await page.locator('#device-play').click();
 await page.waitForSelector('#choices [data-car="01"]');
 assert.deepEqual(await page.evaluate(()=>[navigator.onLine,MMCAccount.deviceOnly,MMCAccount.getProfile()]),[false,true,null]);
 await page.locator('#choices [data-car="'+id+'"]').click();
 await page.locator(transmission==='automatic'?'#transmission-auto':'#transmission-manual').click();
 await page.locator('#transmission-confirm').click();
 await page.waitForSelector('#game[data-scene="garage"][data-licence="locked"]');
 const starter={id,transmission,cash:500,rep:0};
 assert.deepEqual(await page.evaluate(()=>MMCAccount.getProfile()),starter);
 assert.equal((await page.evaluate(()=>MMCAccount.loadLicence())).licensed,false);
 return starter;
}

async function test(page,external){
 const context=page.context();
 const profile=()=>page.evaluate(()=>MMCAccount.getProfile());
 const click=selector=>page.locator(selector).click();
 const closeGuide=()=>page.evaluate(()=>closeWalkthrough(true));
 const checkHud=async expected=>{
  assert.deepEqual(await profile(),expected);
  assert.deepEqual(await page.locator('#money,#rep').allTextContents(),
   ['$'+expected.cash.toLocaleString('en-AU'),'REP '+expected.rep]);
  assert.equal(await page.locator('#sync-progress').isVisible(),false);
 };
 const garage=async()=>{
  await page.waitForSelector('#device-play:enabled:visible,#game[data-scene="garage"][data-licence="issued"]');
  if(await page.locator('#device-play').isVisible())await click('#device-play');
  await page.waitForSelector('#game[data-scene="garage"][data-licence="issued"]');
  await closeGuide();
  assert.equal(await page.evaluate(()=>MMCAccount.deviceOnly),true);
 };
 const stock=()=>page.evaluate(()=>MMCAccount.getOwnedSpareParts().filter(x=>x.source==='upgradeStock'));

 await page.goto(origin+'/seed');
 const untouched=await page.evaluate(cloudState,true);
 await page.goto(origin+'/index.html');
 await title(page);
 assert.deepEqual(external,[],'The title screen must not start sign-in');
 await context.setOffline(true);
 const starter=await freshStart(page,'01','automatic');
 await checkHud(starter);
 const car=await page.evaluate(()=>MMCAccount.ensureStarterVehicle());
 assert.equal(car.modelId,'01');
 assert.match(car.plate,/^[A-Z]{3}-\d{3}$/);
 const licence=await page.evaluate(()=>MMCAccount.issueLicence('Device Driver'));
 assert.equal(licence.licensed,true);
 assert.equal(licence.driver.name,'Device Driver');
 // The normal entry opens the same device save without a query string.
 await page.goto(origin+'/index.html');
 await garage();
 await checkHud(starter);
 assert.deepEqual(await page.evaluate(()=>MMCAccount.loadLicence()),licence);
 assert.deepEqual(await page.evaluate(()=>MMCAccount.ensureStarterVehicle()),car);

 await click('#garage-town-action');
 await page.waitForSelector('#game[data-scene="map"]');
 await closeGuide();
 await click('#maccas-map');
 await page.getByRole('button',{name:/Challenge Nate/}).click();
 await page.evaluate(()=>{
  window.picks=[];
  const post=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(msg,...args){
   if(msg.type==='start')window.picks.push(msg.config.laneChoice);
   return post.call(this,msg,...args);
  };
 });
 const coin=await page.locator('.lane-coin').boundingBox();
 await page.mouse.move(coin.x+coin.width/2,coin.y+coin.height/2);
 await page.mouse.down();await page.mouse.move(coin.x+coin.width/2,coin.y-25,{steps:4});await page.mouse.up();
 await page.locator('[data-flip=landed]').waitFor();
 const drawn=await page.locator('.lane-board').getAttribute('data-aim');
 assert(['left','right'].includes(drawn));
 assert.equal(await page.locator('.lane-result').textContent(),drawn==='left'?'Heads · Left lane':'Tails · Right lane');
 const result=page.locator('.offline-dialog');
 await result.getByText('+$100 won',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.picks),[drawn]);
 const win=await profile();
 assert.equal(win.cash,starter.cash+100);
 assert.ok(win.rep>0);
 await checkHud(win);
 await result.getByRole('button',{name:'Town map'}).click();
 await page.waitForSelector('#game[data-scene="map"]');
 await closeGuide();

 await click('#mechanic-map');
 await page.waitForSelector('#mechanic .mech-jobs');
 await closeGuide();
 const action=key=>click('[data-mech-action="'+key+'"]');
 for(const key of ['start-torque','plus','plus','verify'])await action(key);
 for(let n=0;n<5;n++)await click('.mech-bolt.next');
 await page.evaluate(()=>{const now=Date.now;Date.now=()=>now()+13000});
 await action('claim');
 await page.locator('.mech-receipt').waitFor();
 const earned={...win,cash:win.cash+20};
 await checkHud(earned);
 await click('#mechanic-back');
 await page.waitForSelector('#game[data-scene="map"]');
 await click('#shop-map-raceworks');
 await page.waitForSelector('#shop-groups button');
 await closeGuide();
 await page.locator('#shop-groups').getByText('Short block',{exact:true}).click();
 await page.locator('#shop-types').getByText('Bearings',{exact:true}).click();
 await page.locator('#shop-items').getByText(/Race main & rod bearings/).click();
 await page.locator('#shop-buy').filter({hasText:'Buy $350'}).click();
 await page.locator('#shop-status').filter({hasText:'added to your totes'}).waitFor();
 const paid={...earned,cash:earned.cash-350};
 await checkHud(paid);
 const inventory=await stock();
 assert.equal(inventory.length,1);
 assert.equal(inventory[0].slot,'bearings');
 assert.equal(inventory[0].condition,100);
 assert.deepEqual(await page.evaluate(cloudState),untouched);

 await page.reload();
 await garage();
 await checkHud(paid);
 await page.waitForSelector('#tote-slots [data-category="Engine"]');
 assert.deepEqual(await stock(),inventory);
 await click('#tote-slots [data-category="Engine"]');
 await page.locator('#part-items').getByText(/Race main & rod bearings/).click();
 await click('#part-fit');
 await page.waitForFunction(id=>!MMCAccount.getOwnedSpareParts().some(p=>p.id===id),inventory[0].id);
 assert.equal(await page.evaluate(()=>navigator.onLine),false);

 // Reconnecting and revisiting the garage must neither sync nor import.
 await context.setOffline(false);
 await page.reload();
 await garage();
 await checkHud(paid);
 const fitted=await page.evaluate(()=>MMCAccount.loadFittedUpgrades());
 assert.equal(fitted.length,1);
 assert.equal(fitted[0].id,inventory[0].id);
 assert.equal(fitted[0].fittedPlate,car.plate);
 assert.deepEqual(await stock(),[]);
 await click('#options-toggle');
 assert.equal((await page.locator('#change-garage').textContent()).trim(),'Title screen');
 await click('#change-garage');
 await title(page);
 await click('#device-play');
 await garage();
 await checkHud(paid);
 assert.deepEqual(await page.evaluate(()=>MMCAccount.ensureStarterVehicle()),car);
 assert.deepEqual(await page.evaluate(()=>MMCAccount.loadLicence()),licence);
 assert.deepEqual((await page.evaluate(()=>MMCAccount.loadFittedUpgrades())).map(x=>x.id),[inventory[0].id]);
 // Give this isolated test garage a budget, then use the public shop, wallet,
 // install and reload paths for a complete six-piece kit.
 await page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.updateDoc(sdk.doc(db,'profiles',uid),{cash:7000});
 });
 await page.reload();await garage();await click('#garage-town-action');
 await click('#shop-map-overpass');await page.waitForSelector('#shop-groups button');
 await closeGuide();
 async function visit(column,text){
  const row=page.locator('#shop-'+column+' button').filter({hasText:text}).first();
  for(let i=0;i<10&&!await row.isVisible();i++)await page.locator('#shop-'+column).locator('..').locator('.shop-pages button:last-child').click();
  await row.click();
 }
 await visit('groups','Intake & exhaust');await visit('types','Turbochargers');
 await visit('items','Willywilly');await click('#shop-buy');
 await page.waitForSelector('#kit-dialog li button');
 assert(await page.locator('#kit-install').isDisabled());
 for(let i=1;i<=6;i++){
  await page.locator('#kit-dialog li button').first().click();
  await page.waitForFunction(n=>document.querySelectorAll('#kit-dialog li.owned').length===n,i);
  if(i<6){
   assert(await page.locator('#kit-install').isDisabled());
   assert.equal(await page.locator('#kit-ready').count(),0);
  }else{
   await click('#kit-ready .kit-later');
   await page.waitForSelector('#kit-install:enabled');
  }
 }
 assert.equal((await profile()).cash,1750);
 assert.deepEqual(await page.evaluate(()=>[...new Set(MMCAccount.getOwnedSpareParts().filter(p=>p.source==='kitPiece').map(p=>p.category))].sort()),['Engine','Exhaust & cooling','Intake & boost']);
 await click('#kit-install');await page.waitForFunction(()=>!busy&&!document.querySelector('#kit-dialog'));
 await page.reload();await garage();
 const installed=await page.evaluate(()=>MMCAccount.loadFittedUpgrades());
 assert.equal(installed.filter(p=>p.adderKind==='turbo').length,1);
 assert.equal((await profile()).cash,1750);
 assert.deepEqual(await page.evaluate(cloudState),untouched);
 // Swap from that exact car into a Pro Line block, with a loose turbo and
 // bearings to recover. Both incomplete track checks and pulls must be free.
 await page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.updateDoc(sdk.doc(db,'profiles',uid),{cash:150000});
 });
 await page.reload();await garage();await click('#garage-town-action');
 await click('#shop-map-raceworks');await page.waitForSelector('#shop-groups button');await closeGuide();
 await visit('groups','Short block');await visit('types','Blocks');
 await visit('items','Pro Line Hemi 588');
 await page.locator('#shop-buy').filter({hasText:'Buy $32,300'}).click();
 await page.locator('#shop-status').filter({hasText:'added to your totes'}).waitFor();
 await page.reload();await garage();
 await click('#tote-slots [data-category="Engine"]');
 await page.locator('#part-types button').filter({hasText:'Blocks'}).click();
 await page.locator('#part-items button').filter({hasText:'Pro Line Hemi 588'}).click();
 await click('#part-fit');
 await page.waitForFunction(()=>!busy&&MMCAccount.getFittedMotor()==='hemi');
 const resultBefore=await page.evaluate(async()=>{
  const car=await MMCAccount.ensureStarterVehicle(),info=await MMCAccount.inspectWear();
  const missing=info.rows.filter(r=>r.missing);
  const blocked=async fn=>{try{await fn();return false}catch(e){return /^Missing /.test(e.message)}};
  const stock=MMCAccount.getOwnedSpareParts();
  return [missing.length,stock.filter(p=>p.source==='parked').length,stock.filter(p=>p.source==='kitPiece').length,
   stock.some(p=>p.slot==='bearings'&&p.source==='upgradeStock'),await blocked(()=>MMCAccount.loadTrackInspection()),
   await blocked(()=>MMCAccount.loadTrackInspection({street:true})),await blocked(()=>MMCAccount.dyno(car.plate,crypto.randomUUID()))];
 });
 assert.deepEqual(resultBefore,[9,10,6,true,true,true,true]);
 assert.equal((await profile()).cash,117700);
 await page.reload();await garage();await click('#garage-town-action');
 await click('#shop-map-raceworks');await page.waitForSelector('#shop-groups button');await closeGuide();
 assert.match(await page.locator('#shop-car').textContent(),/0\/9 internals/);
 const after=await page.evaluate(async()=>{
  const car=await MMCAccount.ensureStarterVehicle(),shop=await MMCAccount.loadPerformanceShop('raceworks');
  const internals=shop.items.filter(p=>p.revision==='mm12'&&!p.blockMotor);
  if(internals.length!==9||internals.some(p=>p.requiredMotor!=='hemi'))throw Error('Wrong parts list');
  for(const p of internals)await MMCAccount.purchasePerformanceItem(p,'raceworks');
  const q=await MMCAccount.replacementQuote();
  if(q.rows.filter(r=>r.missing&&r.item).length!==9)throw Error('Missing matching internal replacements');
  const paid=await MMCAccount.replacementQuote(true);
  if(paid.rows.some(r=>r.missing&&r.slot!=='filter'&&r.slot!=='plug'))throw Error('Unexpected bulk purchase of mandatory hardware');
  await MMCAccount.replaceParts(q);
  const info=await MMCAccount.inspectWear();
  const ready=await MMCAccount.loadPerformanceShop('raceworks');
  const pull=await MMCAccount.dyno(car.plate,crypto.randomUUID());
  return [info.engine,info.rows.filter(r=>r.missing).length,ready.swapStatus,pull.sheet.engine];
 });
 assert.deepEqual(after,['hemi',0,'Pro Line 588 Hemi · 9/9 internals','hemi']);
 assert.equal((await profile()).cash,150000-110615-250);
 await page.reload();await garage();
 const refitted=await page.evaluate(async()=>{
  const info=await MMCAccount.inspectWear(),block=info.fitted.find(p=>p.blockMotor);
  await MMCAccount.fitPerformanceItem(block.id,true);
  const old=await MMCAccount.inspectWear();
  return [old.engine,old.fitted.length,MMCAccount.getOwnedSpareParts().filter(p=>p.requiredMotor==='hemi').length];
 });
 assert.deepEqual(refitted,['stock',0,10]);
 assert.deepEqual(await page.evaluate(cloudState),untouched);
 assert.deepEqual(external,[],'Unexpected external or cloud replay requests during device play');
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const external=[],errors=[];
 await localOnly(context,external);
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()});
 try{
  await test(page,external);
  // A different browser profile gets its own unlicensed starter even if
  // opened with the old cloud-selection bookmark.
  const other=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
  await localOnly(other,external);
  const fresh=await other.newPage();
  fresh.setDefaultTimeout(12000);
  fresh.on('pageerror',e=>errors.push(e.message));
  await fresh.goto(origin+'/index.html?device=0');
  await title(fresh);
  await other.setOffline(true);
  await freshStart(fresh,'02','manual');
  assert.deepEqual(await fresh.evaluate(()=>MMCAccount.getOwnedSpareParts().filter(p=>p.source==='upgradeStock')),[]);
  await other.close();
  assert.deepEqual(external,[],'Legacy bookmarks must not resume cloud play');
  assert.deepEqual(errors,[]);
  console.log('Device play passed fresh starts, offline licence, Macca’s, wages, C&S, kit purchase, Pro Line 588 assembly, missing internals, dyno, restoration, title screen, reload and cloud isolation.');
 }catch(e){
  console.error({external,errors,screen:(await page.locator('body').innerText()).slice(-1000)});
  throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
