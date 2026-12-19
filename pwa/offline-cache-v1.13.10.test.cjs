// Real service worker, module worker, Web Crypto and IndexedDB. The origin
// is loopback only, mounted in a project subdirectory as on Pages.
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),root=path.resolve(__dirname,'..');
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.png':'image/png'};
let disconnected=false;
const server=http.createServer((req,res)=>{
 const relative=new URL(req.url,'http://127.0.0.1').pathname.slice('/mmc/'.length);
 if(disconnected){req.socket.destroy();return}
 if(!relative||relative==='index.html'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<title>Live</title>');return}
 const file=path.resolve(root,relative),type=types[path.extname(file)];
 if(!type||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':type});fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 const origin='http://127.0.0.1:'+server.address().port+'/mmc/';
 try{
  const context=await browser.newContext({viewport:{width:844,height:390}});
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  const seed=await page.evaluate(async()=>{
   await navigator.serviceWorker.register('./sw.js',{scope:'./'});
   await navigator.serviceWorker.ready;
   window.MMC_ACCOUNT_UID='demo';
   const {createRaceDevice,downloadRaces}=await import('./pwa/race-device-v1.13.10.mjs');
   const {currentParts}=await import('./pwa/wear-v1.13.7.mjs');
   const plate='TST-001',project={plate,installed:'stock',parts:[]};
   let reads=0;
   const info={...currentParts({health:{tyres:90000000},epoch:0,removed:{}},project,[],{},'automatic'),plate,project,modelId:'01',transmission:'automatic',
    fitted:[],work:{},ratings:{},safety:{plate,cage:'none',parachutes:0,tyreCondition:90,flag:null}};
   const account={inspectWear:async()=>{reads++;return info},ensureStarterVehicle:async()=>({plate}),
    getProfile:()=>({id:'01',transmission:'automatic',cash:500,rep:7}),loadOfflineRaceService:async()=>({plate})};
   const app=createRaceDevice({uid:'demo',account,driverName:'Tester'});
   await app.prepare();
   account.inspectWear=async()=>{reads++;throw Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'})};
   const device=await app.begin();
   await device.readService();await device.readService();await device.saveCondition({tyres:.89});
   const other=createRaceDevice({uid:'demo',account,driverName:'Tester'});
   await other.prepare();
   await other.begin().then(()=>{throw Error('Second window stole a race')},e=>{if(e.code!=='race/busy')throw e});
   await app.leave();
   await app.beforeChange().then(()=>{throw Error('Unsynced wear was discarded')},e=>{if(!/Sync before/.test(e.message))throw e});
   const second=await app.begin();
   const eventId=second.cashDaysWallet.makeId();
   await second.cashDaysWallet.enter(eventId,0,100);
   const resume={eventId,venue:'cash-days',localCareer:true,plate,paid:true,pendingWin:null};
   await app.saveHandoff(resume);
   await app.leave();
   await app.begin({resume:{...resume,pendingWin:true}}).then(()=>{throw Error('Unexpected altered result')},e=>{
    if(!/saved race/.test(e.message))throw e;
   });
   const restored=await app.begin({resume});
   await restored.cashDaysWallet.result(eventId,0,false);
   return [await downloadRaces(),reads,restored.player.tyreCondition];
  });
  assert.deepEqual(seed,[true,2,89]);
  await page.reload();assert.equal(await page.title(),'Live');
  await context.setOffline(true);disconnected=true;
  await page.goto(origin+'index.html');
  const menu=page.locator('#venues');
  await menu.waitFor();assert.equal(await page.locator('#money').textContent(),'$400');
  assert.match(await page.locator('#car-details').textContent(),/89%/);
  for(const venue of ['maccas','cash-days','solo']){
   if(venue!=='maccas'){await page.goto(origin);await menu.waitFor()}
   await page.locator('[data-venue="'+venue+'"]').click();
   if(venue==='maccas'){
    await page.locator('.maccas-car').first().click();
    await page.getByRole('button',{name:'Left lane',exact:true}).click();
   }else if(venue==='solo')await page.getByRole('button',{name:'Start',exact:true}).click();
   else {await page.locator('.cd-tiers').waitFor();continue}
   await page.waitForFunction(()=>document.querySelector('.mmc-offline-track')?.dataset.phase==='racing'||document.querySelector('#mmc-shell')?.dataset.scene==='race');
   await page.waitForTimeout(900);
   assert(!await page.locator('.offline-overlay:not([hidden])').count(),await page.locator('body').innerText());
  }
  assert.deepEqual(errors,[]);
  disconnected=false;await context.setOffline(false);await page.goto(origin);
  assert.equal(await page.title(),'Live');
  assert(await page.evaluate(async()=>{const {openDeviceLedger}=await import('./pwa/device-ledger-v1.13.10.mjs');return (await (await openDeviceLedger()).read()).queue.some(r=>r.kind==='maccasEnter')}));
  console.log('Offline restart passed with quota fallback, signed wear and race entry, Macca’s and solo race workers, Cash Days menu and online return.');
 }finally{await browser.close();server.close()}
})().catch(e=>{server.close();console.error(e);process.exitCode=1});
