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

 const open=async()=>{await press('#engine-stand');await press('[data-motor=coyote]');await press('.restore-open');await visible('.restore-list')};
 const quote=()=>page.evaluate(async()=>(await MMCAccount.engineProject('stand','coyote')).quote);
 const balance=()=>page.evaluate(()=>MMCAccount.getProfile().cash);
 await open();
 const first=await quote();assert.equal(first.rows.length,11);assert(!first.ready&&first.remaining>0);
 assert.equal(await page.locator('.restore-sell').count(),0);
 await press('.restore-list button:enabled');await press('#field-task header button');await page.waitForSelector('#field-task',{state:'detached'});
 assert.equal(await balance(),10000);
 let spent=0;
 for(const [i,r] of first.rows.entries()){
  if(i===4){
   await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
   await page.evaluate(()=>closeWalkthrough(true));await open();assert.equal((await quote()).spent,spent);
  }
  const [width,height]=[[844,390],[390,844],[1280,800]][i%3];
  await page.setViewportSize({width,height});
  const sel='.restore-list [data-slot="'+r.slot+'"]';
  await press(sel);await visible('#field-task');
  await page.evaluate(()=>{
   const d=document.querySelector('#field-task'),all=s=>Array.from(d.querySelectorAll(s));
   if(d.scrollWidth>d.clientWidth+2)throw Error('Lesson too wide');
   const checks=all('.lesson-rack button');
   checks.forEach(b=>b.click());
   const bad=checks.find(b=>/High|Low/.test(b.getAttribute("aria-label"))||/wider|out of round|too wide|\/ 8|too narrow|excess gap|worn nose|low force|too tight|seep|stalled/i.test(b.textContent));
   if(!bad)throw Error(d.textContent);
   checks.find(b=>b!==bad).click();
   if(!d.querySelector('.retry'))throw Error('Missing hint');
   bad.click();
   const choices=all('.lesson-rack button');
   choices[0].click();
   if(choices[1].isConnected)choices[1].click();
   d.querySelector('.lesson-tools button').click();
   if(!d.querySelector('.verified'))throw Error('Missing retest');
   d.querySelector('.lesson-tools button').click();
  });
  await visible(sel+'[data-ready=true]');spent+=r.cost;assert.equal(await balance(),10000-spent);
 }
 const final=await quote();assert(final.ready&&final.spent===spent&&final.price-spent>=350);
 const replay=await page.evaluate(async()=>{const d=await MMCAccount.engineProject('stand','coyote');return {plate:d.plate,revision:d.quote.revision,price:d.quote.price}});
 await press('.restore-sell');await press('.restore-sell');await visible('#find-dialog');
 assert.equal(await balance(),10000+final.price-spent);
 await assert.rejects(page.evaluate(q=>MMCAccount.engineProject('sellEngine','coyote',q),replay));
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 assert.equal(await balance(),10000+final.price-spent);
 const state=await page.evaluate(()=>MMCAccount.engineProject());
 assert(!state.parts.some(k=>k.startsWith('coyote/'))&&state.parts.length===33);
 assert.deepEqual(errors,[]);console.log({spent,sale:final.price,profit:final.price-spent});
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
