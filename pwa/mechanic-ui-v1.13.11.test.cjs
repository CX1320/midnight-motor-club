// Chromium interaction tests. Only local assets and a fixture wallet are used.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://mmc.test';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
async function test(browser){
 const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block',reducedMotion:'reduce'});
 page.setDefaultTimeout(4000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
  const file=path.resolve(root,'.'+url.pathname);
  return file.startsWith(root+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
 });
 await page.goto(origin);
 await page.addScriptTag({url:'pwa/input-v1.13.2.js'});
 await page.evaluate(async()=>{
  const {mountMechanicWorkshop}=await import('/pwa/mechanic-ui-v1.13.11.mjs');
  const {JOBS,replayJob,MIN_JOB_MS,jobSetup}=await import('/pwa/mechanic-jobs-v1.10.0.mjs');
  const $=id=>document.getElementById(id),root=$('mechanic');
  $('mmc-shell').dataset.scene=$('game').dataset.scene='mechanic';
  $('account-gate').hidden=true;$('game').hidden=false;
  window.MMC_ACCOUNT_UID='mechanic-test';
  const data=window.data={now:100000,error:'resource-exhausted',job:null,cash:50,local:false,starts:[],finishes:[],exits:0,profiles:[]};
  const receipt=()=>({profile:{id:'01',rep:1,transmission:'automatic',cash:data.cash},job:data.job,
   ...(data.local?{local:true,pending:true}:{})});
  function fail(){
   if(!data.error)return;
   const code=data.error;data.error='';
   if(code==='storage')throw new DOMException('Quota exceeded','QuotaExceededError');
   throw Object.assign(Error('Fixture failure'),{code});
  }
  const account={
   loadMechanic:async()=>{fail();return receipt()},
   startMechanic:async(id,kind)=>{
    data.starts.push({id,kind});fail();
    if(data.job?.status!=='active')data.job={id,kind,status:'active',startedAt:data.now,pay:JOBS[kind].pay};
    return receipt();
   },
   finishMechanic:async(id,claim,actions)=>{
    data.finishes.push({id,claim,actions});
    if(data.hold)await new Promise(resolve=>window.release=resolve);
    fail();
    if(data.badReceipt){data.badReceipt=false;return {...receipt(),job:null}}
    const j=data.job;
    if(id!==j?.id)throw Error('Unexpected work order');
    if(claim&&(data.now-j.startedAt<MIN_JOB_MS||!replayJob(id,j.kind,actions).done))throw Error('Invalid work');
    if(j.status==='active'){
     if(claim)data.cash+=j.pay;
     data.job={...j,status:claim?'paid':'cancelled'};
    }
    if(data.loseReceipt){data.loseReceipt=false;throw Error('Connection timed out')}
    return receipt();
   }
  };
  window.spec=()=>jobSetup(data.job.id,data.job.kind);
  const ui=window.ui=mountMechanicWorkshop({root,account,uid:window.MMC_ACCOUNT_UID,clock:()=>data.now,
   onBack:()=>{if(ui.close())data.exits++},onProfile:(profile,result)=>data.profiles.push([profile.cash,!!result.local,!!result.pending])});
  ui.open();
 });
 const action=name=>page.locator('[data-mech-action="'+name+'"]');
 const click=name=>action(name).click();
 const message=()=>page.locator('.mech-message').textContent();
 const status=()=>page.locator('.mech-receipt').textContent();
 const set=values=>page.evaluate(v=>Object.assign(window.data,v),values);
 const reopen=async()=>{await page.evaluate(()=>ui.open());await page.waitForSelector('#mechanic[aria-busy="false"]')};
 const pressB=()=>page.evaluate(async()=>{
  const wait=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(!window.pad){
   window.pad={index:0,id:'Steam Deck',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[window.pad],configurable:true});
   window.dispatchEvent(new Event('gamepadconnected'));await wait();
  }
  window.pad.buttons[1].value=1;await wait();await wait();window.pad.buttons[1].value=0;await wait();
 });
 assert.match(await message(),/quota reached/i);
 for(const [code,text] of [['permission-denied',/access denied/i],['unauthenticated',/same account/i],['storage',/device storage/i],['unavailable',/connection/i]]){
  await set({error:code});await click('reload');assert.match(await message(),text);
 }
 await click('reload');assert.equal(await page.locator('.mech-job').count(),4);
 await set({error:'unavailable'});await click('start-torque');await click('start-torque');
 assert.equal(await page.evaluate(()=>data.starts[0].id===data.starts[1].id),true);
 await click('cancel');await pressB();assert.equal(await action('cancel-confirm').count(),0);
 assert.equal(await page.evaluate(()=>data.exits),0);
 await click('plus');await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>data.exits),1);
 await reopen();await click('plus');await click('verify');
 for(const bolt of await page.evaluate(()=>spec().order))await click('bolt-'+bolt);
 assert(await action('claim').isDisabled());
 await set({now:112000,hold:true,error:'permission-denied'});await click('claim');
 await pressB();await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>data.exits),1);
 assert(await action('claim').isDisabled());
 await page.evaluate(()=>{data.hold=false;window.release()});
 assert.match(await message(),/payment unconfirmed.*access denied/i);
 assert.equal(await page.evaluate(()=>data.cash),50);
 await set({badReceipt:true});await click('claim');
 assert.match(await message(),/receipt missing/i);assert.equal(await page.locator('.mech-receipt').count(),0);
 await pressB();assert.equal(await page.evaluate(()=>data.exits),2);
 await reopen();assert.match(await action('claim').textContent(),/Retry payment \$20/);
 await set({local:true});await click('claim');
 assert.match(await status(),/Paid on device.*Sync pending.*\+\$20/);
 assert.deepEqual(await page.evaluate(()=>data.profiles.at(-1)),[70,true,true]);
 assert.equal(await page.evaluate(()=>new Set(data.finishes.map(c=>c.id)).size),1);
 assert.equal(await page.evaluate(()=>new Set(data.finishes.map(c=>JSON.stringify(c.actions))).size),1);
 assert.equal(await page.evaluate(()=>localStorage.getItem('mmc-mechanic-order:mechanic-test')),null);
 for(const [width,height] of [[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  assert(await page.locator('.mech-receipt').isVisible());
  assert(await page.locator('.mech-receipt').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 }
 await click('start-oil');assert.match(await page.locator('.mech-work-heading').textContent(),/Device order.*Sync pending/);
 await click('cancel');await page.keyboard.press('Escape');assert.equal(await action('cancel-no').count(),0);
 await click('cancel');await click('cancel-confirm');assert.equal(await page.evaluate(()=>data.cash),70);
 assert.equal(await page.locator('.mech-receipt').count(),0);
 // A pre-update online order is already active. Restore its legacy session
 // log, even after a fresh mount, without creating a new order or credit.
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{
  data.job={id:'server-existing-order-1',kind:'torque',startedAt:90000,pay:20,status:'active'};data.local=false;
  sessionStorage.setItem('mmc-mechanic-order:mechanic-test',JSON.stringify({id:data.job.id,actions:['plus','plus','verify',...spec().order.map(i=>'bolt-'+i)]}));
 });
 await reopen();assert.equal(await action('claim').textContent(),'Collect $20');
 await set({loseReceipt:true});await click('claim');
 assert.match(await message(),/Payment unconfirmed/);assert.equal(await page.evaluate(()=>data.cash),90);
 await click('claim');assert.match(await status(),/Last job paid.*\+\$20/);
 assert.deepEqual(await page.evaluate(()=>data.profiles.at(-1)),[90,false,false]);
 assert.equal(await page.evaluate(()=>data.cash),90);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('Mechanic UI passed. Verified quota, storage, permissions, session, retries, payout replay, timer, controller, Escape, local pending pay and server order recovery.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
