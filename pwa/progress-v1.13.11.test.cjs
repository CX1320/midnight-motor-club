// Optional Playwright regression. Use a fresh, local-only browser context.
// The account and finish frame are fixtures. The UI, scoring, race wallets,
// IndexedDB ledger and sync/retry path are the production modules.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const version='1.13.11';

async function boot(page){
 await page.addScriptTag({url:'pwa/top-bar-v1.7.0.js'});
 await page.evaluate(async version=>{
  const {openDeviceLedger}=await import('/pwa/device-ledger-v'+version+'.mjs');
  const {currentParts}=await import('/pwa/wear-v1.13.7.mjs');
  const {quote}=await import('/graphics-overhaul/physics/offline-rep-v1.13.4.mjs');
  window.ledger=await openDeviceLedger();
  window.MMC_ACCOUNT_UID='fixture';
  const plate='TST-001',modelId='01',transmission='automatic';
  const project={plate,installed:'stock',parts:[]};
  const info={modelId,transmission,project,plate,work:{},fitted:[],ratings:{},
   safety:{cage:'none',parachutes:0,tyreCondition:100},
   ...currentParts({epoch:0,health:{}},project,[],{},transmission)};
  const inspectWear=async()=>structuredClone(info);
  const loadOfflineRaceService=async()=>({plate});
  const profile={id:modelId,transmission,cash:1500,rep:0};
  const getProfile=()=>({...profile});
  window.server={entries:[],results:[],quota:true};
  window.MMCAccount={
   getProfile,loadLicence:async()=>({licensed:true,driver:{name:'Test'}}),
   ensureStarterVehicle:async()=>({plate,modelId}),getOwnedSpareParts:()=>[],
   engineProject:async()=>project,loadMechanic:async()=>({job:server.job??null,profile:getProfile()}),
   startMechanic:async(id,kind)=>{
    server.job={id,kind,startedAt:Date.now(),status:'active',pay:20};
    return {job:server.job,profile:getProfile()};
   },
   finishMechanic:async(id,claim)=>{
    if(!claim||id!==server.job.id||server.job.status!=='active'||Date.now()-server.job.startedAt<12000)
     throw Error('Invalid or repeated wage claim');
    server.job.status='paid';profile.cash+=20;
    return {job:server.job,profile:getProfile()};
   },
   inspectWear,loadOfflineRaceService,takeFirstInspection:()=>Promise.all([inspectWear(),loadOfflineRaceService()]),
   enterMaccas:async(id,opponentId,pot)=>{
    server.entries.push(id);
    return {race:{status:'active',opponentId,pot,entry:0},profile:getProfile()};
   },
   settleMaccas:async(id,won,report)=>{
    server.results.push({id,won,report});
    if(server.quota)throw Object.assign(Error('Quota exceeded'),{code:'resource-exhausted'});
    const rep=quote(profile,report),payout=won?100:0;
    profile.cash+=payout;profile.rep=rep.after;
    return {race:{status:won?'win':'loss',opponentId:report.opponent},
     rep:{...rep,outcome:report.outcome},payout,profile:getProfile()};
   }
  };
  document.getElementById('account-gate').hidden=true;
  document.getElementById('game').hidden=false;
 },version);
 await page.addScriptTag({url:'pwa/input-v1.13.2.js'});
 await page.addScriptTag({url:'pwa/sound-v1.11.2.js'});
 await page.addScriptTag({url:'graphics-overhaul/game-v'+version+'.js'});
 await page.waitForSelector('#game[data-scene="garage"][data-licence="issued"]');
 await page.evaluate(async()=>{closeWalkthrough(true);await readyDeviceRaces()});
}

async function test(page){
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://mmc.test')return route.abort();
  if(url.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
  if(url.pathname==='/release.json')return route.fulfill({json:{version}});
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
  if(/\/offline-race-worker-v[.\d]+\.mjs$/.test(url.pathname)){
   // Use a real frame with a deterministic clean finish, independent of input timing.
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
 const hud=async({cash,rep},where)=>{
  assert.deepEqual(await page.locator('#money, #rep').allTextContents(),
   ['$'+cash.toLocaleString('en-AU'),'REP '+rep],where);
 };
 const pending=async(withWork=false)=>{
  await page.waitForFunction(()=>server.results.length>0&&!deviceRaces.isSyncing());
  const saved=await page.evaluate(()=>ledger.read());
  assert.equal(saved.syncing,false);
  assert.deepEqual(saved.queue.map(x=>x.kind),withWork?['maccasResult','mechanic']:['maccasResult']);
  return saved;
 };
 await page.goto('https://mmc.test/');
 await boot(page);
 await hud({cash:1500,rep:0},'fresh garage');
 await page.locator('#garage-town-action').click();
 await page.waitForSelector('#game[data-scene="map"]');
 await page.evaluate(()=>closeWalkthrough(true));
 await page.locator('#maccas-map').click();
 await page.getByRole('button',{name:/Challenge Nate/}).click();
 await page.getByRole('button',{name:'Left lane'}).click();
 const result=page.locator('.offline-dialog');
 await result.getByText('+$100 won',{exact:true}).waitFor();
 const {profile}=await page.evaluate(()=>ledger.read());
 assert.equal(profile.cash,1600);
 assert.ok(profile.rep>0);
 assert.match(await result.innerText(),new RegExp('Total '+profile.rep+'\\b'));
 await hud(profile,'Macca’s result');
 await result.getByRole('button',{name:'Town map'}).click();
 await page.waitForSelector('#game[data-scene="map"]');
 const saved=await pending();
 const [id,won,report]=saved.queue[0].args;
 assert.ok(won);assert.equal(report.outcome,'win');
 assert.deepEqual(await page.evaluate(()=>server.entries),[id]);
 await hud(profile,'map after the server accepted entry but rejected settlement');
 await page.evaluate(()=>closeWalkthrough(true));
 await page.locator('#mechanic-map').click();
 await page.waitForSelector('#mechanic .mech-jobs');
 await hud(profile,'mechanic while the server still has the old balance');

 // Queue a completed wheel job behind the failed race settlement.
 await page.evaluate(()=>closeWalkthrough(true));
 const action=key=>page.locator('[data-mech-action="'+key+'"]').click();
 await action('start-torque');
 for(const key of ['plus','plus','verify'])await action(key);
 for(let n=0;n<5;n++)await page.locator('.mech-bolt.next').click();
 await page.evaluate(()=>{const before=Date.now;Date.now=()=>before()+13000});
 await action('claim');
 await page.locator('.mech-receipt').waitFor();
 const earned={...profile,cash:profile.cash+20};
 await hud(earned,'mechanic wages added to the race balance');
 const combined=await pending(true);
 assert.deepEqual(combined.profile,earned);
 assert.deepEqual(combined.queue[0],saved.queue[0]);

 // Both the new account fixture and the server still have the pre-race balance.
 await page.reload();
 await boot(page);
 const restored=await pending(true);
 assert.deepEqual(restored.queue,combined.queue);
 assert.deepEqual(restored.profile,earned);
 await hud(earned,'garage after reload with a pending result');
 assert.equal(await page.evaluate(()=>MMCAccount.getProfile().cash),1500);
 await page.locator('#options-toggle').click();
 await page.evaluate(()=>{server.quota=false});
 await page.locator('#sync-progress').click();
 await page.waitForFunction(()=>server.results.length>=2&&!deviceRaces.isSyncing());
 await hud(earned,'race settled while wage awaits server timer');
 assert.equal((await page.evaluate(()=>ledger.read())).queue.length,1);
 await page.evaluate(()=>{const before=Date.now;Date.now=()=>before()+13000});
 await page.locator('#sync-progress').click();
 await page.waitForFunction(()=>server.job?.status==='paid'&&!deviceRaces.isSyncing());
 const settled=await page.evaluate(()=>ledger.read());
 assert.deepEqual(settled.queue,[]);
 assert.equal(settled.profile.cash,earned.cash);
 assert.equal(settled.profile.rep,profile.rep);
 assert.equal(await page.locator('#hud').getAttribute('data-pending'),null);
 assert.equal(await page.locator('#sync-progress').isHidden(),true);
 const calls=await page.evaluate(()=>server);
 assert.deepEqual(calls.entries,[]);
 assert.deepEqual(calls.results,[{id,won,report},{id,won,report}]);
 await hud(earned,'after successful retry, paid once');
 assert.deepEqual(errors,[]);
 console.log('Macca’s cash, REP and mechanic wages survive quota failure, map, mechanic, reload and retry.');
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(12000);
 try{await test(page)}
 catch(e){console.error((await page.locator('body').innerText()).slice(-1000));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
