// Fresh isolated IndexedDB careers. Run with Playwright and CHROMIUM_PATH.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
async function start(browser){
 const page=await browser.newPage({hasTouch:true,viewport:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(7500);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+u.pathname);
  return u.origin==='https://mmc.test'&&file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort();
 });
 await page.goto('https://mmc.test/index.html?device=1');
 for(const selector of ['#choices [data-car="01"]','#transmission-manual','#transmission-confirm'])await page.click(selector);
 await page.waitForSelector('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Dealer Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:100000,rep:100}));
 });
 await resume(page);
 return {page,errors};
}
async function resume(page){
 await page.reload();
 await page.waitForSelector('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>{closeWalkthrough(true);show('map')});
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 const {page,errors}=await start(browser);
 const api=(action,plate,data={})=>page.evaluate(r=>MMCAccount.fleet(r),{action,plate,...data});
 const plan=async plate=>(await api('workshop',plate)).plan;
 const own=(await api()).active.plate;
 const recover=async id=>{
  let result;for(let step=0;step<7;step++)result=await api('recover',null,{step,id});
  return result.added.plate;
 };
 const repair=(p,g)=>api('repairGroup',p.plate,{group:g.id,signature:p.signature});
 const init=await plan(own);assert.equal(init.groups.length,9);
 await page.evaluate(async plate=>{
  const {sdk,db}=await (await import('/pwa/device-store-v1.14.0.mjs')).openTestStore();
  await sdk.setDoc(sdk.doc(db,'vehicleWear',plate),{epoch:0,removed:{},health:{'stock/bearings':40000000,tyres:60000000}});
 },own);
 const w=await plan(own);assert.equal(w.groups[1].condition,40);
 await repair(w,w.groups[1]);await assert.rejects(repair(w,w.groups[1]));
 assert.equal((await plan(own)).groups[1].condition,100);
 const xy=await recover('10'),first=await plan(xy);assert(first.groups.every(g=>g.cost>0));
 const cash=(await api()).profile.cash;
 await page.evaluate(()=>show('collection'));
 await page.tap('#owned-cars [data-car="10"]');await page.tap('#collection-repair');
 const rows='#car-workshop main button';
 await page.waitForSelector(rows);
 const cdp=await page.context().newCDPSession(page);
 const moves=[[100,100,0],[100,100,100,100,100,100],[0,25,100],[70,100],[65,100,100,100,100],[60,35],[100,100,100,100,100],[100,0],[100,100,0]];
 for(const [i,steps] of moves.entries()){
  const [width,height]=[[1280,800],[844,390],[390,844]][i%3];
  await page.setViewportSize({width,height});await page.waitForTimeout(300);
  const row=page.locator(rows).nth(i);
  if(i===0){
   await row.tap();await page.tap('#field-task header button');await page.waitForSelector('#field-task',{state:'detached'});
   assert.equal((await api()).profile.cash,cash);
  }
  await row.tap();await page.waitForSelector('#field-task .bench-rail');
  for(const end of steps){
   const rail=page.locator('.bench-rail'),box=await rail.boundingBox(),v=Number(await rail.locator('input').inputValue());
   const move=(type,n)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+8+(box.width-16)*n/100,y:box.y+box.height/2}]});
   await move('touchStart',v);
   for(let j=1;j<=5;j++)await move('touchMove',v+(end-v)*j/5);
   await move('touchEnd');
   await page.waitForTimeout(70);
  }
  await page.waitForSelector('#field-task',{state:'detached',timeout:4500});
  await page.waitForSelector(rows+'[data-group="'+first.groups[i].id+'"][data-done=true]');
  console.log(i+1,first.groups[i].name);
 }
 await page.tap('#car-workshop header button');await resume(page);
 const finished=await plan(xy);
 assert(finished.ready&&finished.roadworthy&&finished.spent===first.remaining);
 assert.equal((await plan(own)).groups[6].condition,60);
 await api('select',xy);await page.evaluate(plate=>MMCAccount.checkRoadworthy(plate),xy);
 const info=await page.evaluate(()=>MMCAccount.inspectWear());
 assert.equal(info.rows.length,0);
 const {quote}=await api('quoteSale',xy);assert.equal(quote.base,15000);
 await api('sell',xy,quote);await resume(page);
 assert.equal((await api()).profile.cash,cash-first.remaining+15000);
 for(const [id,base] of [['08',8000],['09',12000]]){
  const plate=await recover(id);const initial=await plan(plate);
  for(const g of initial.groups)await repair(await plan(plate),g);
  const {quote}=await api('quoteSale',plate);assert.equal(quote.total,base);
  await api('sell',plate,quote);
 }
 // Boundary checks after a sale and a second find. A single worn item
 // removes the restored offer even if the other eight jobs are perfect.
 const again=await recover('10');await api('select',again);
 for(const g of (await plan(again)).groups)await repair(await plan(again),g);
 const setHealth=async health=>page.evaluate(async({plate,health})=>{
  const {sdk,db}=await (await import('/pwa/device-store-v1.14.0.mjs')).openTestStore();
  const ref=sdk.doc(db,'vehicleWear',plate);
  await sdk.runTransaction(db,async tx=>{
   const data=(await tx.get(ref)).data();
   tx.update(ref,{health:{...data.health,tyres:health}});
  });
 },{plate:again,health});
 const check=()=>page.evaluate(plate=>MMCAccount.checkRoadworthy(plate),again);
 await setHealth(69999999);await assert.rejects(check(),/70%/);
 await setHealth(70000000);await check();
 const partial=await plan(again);
 assert.equal((await api('quoteSale',again)).quote.base,0);
 await setHealth(95000000);const minor=await plan(again);
 assert(minor.remaining>0&&minor.remaining<partial.remaining);
 await assert.rejects(repair(partial,partial.groups[6]),/changed/);
 await repair(minor,minor.groups[6]);
 const jobs=await page.evaluate(()=>MMCAccount.raceworks());
 await page.evaluate(q=>MMCAccount.raceworks(q),{...jobs.items.find(v=>v.slot==='tubs'&&v.level===1),plate:again});
 assert.equal((await api('quoteSale',again)).quote.total,17065);
 console.log('Roadworthy boundary, subsequent wear, damage quotes and restored upgrade credit passed.');
 assert.deepEqual(errors,[]);console.log('Starter repair, all touch lessons, parked XY, all three restored offers, balances and replay passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
