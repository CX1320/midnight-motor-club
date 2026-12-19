// Optional Chromium regression test. Run with Playwright and CHROMIUM_PATH.
// Real controls and search timers. No sign-in, live assets or server requests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='https://mmc.test';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
async function fixture(browser,scenario,test){
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto(origin);
  const clock=new Date('2026-01-02T00:00:00Z');
  await page.clock.install({time:clock});
  await page.clock.pauseAt(new Date(clock.getTime()+60000));
  await page.evaluate(async({uid,scenario})=>{
   const $=id=>document.getElementById(id);
   $('mmc-shell').dataset.scene=$('game').dataset.scene='mechanic';
   $('account-gate').hidden=true;$('game').hidden=$('mechanic').hidden=false;
   // Asset-free checkouts still need a pointer target for the real button.
   if(!$('scrap-pile').querySelector('img').naturalWidth)$('scrap-pile').style.minHeight='100px';
   const {mountEngineStand}=await import('/pwa/engine-stand-v1.13.11.mjs');
   const {HOLD_MS}=await import('/graphics-overhaul/physics/engine-projects-v1.11.0.mjs');
   if(HOLD_MS!==30000)throw Error('Mechanic hold duration changed.');
   window.MMC_ACCOUNT_UID=uid;
   const calls=window.calls=[],vehicle={plate:'TST-001',modelId:'01'};
   let search='',started=0,attempts=0,claimed=true;
   const project=()=>({plate:vehicle.plate,installed:'stock',parts:claimed&&search?['ls/crankshaft']:[],
    search,claimed,...(search?{startedAt:{toMillis:()=>started}}:{})});
   const failure=code=>Object.assign(Error('Fixture error'),{code});
   const account=window.MMCAccount={
    ensureStarterVehicle:async()=>vehicle,getProfile:()=>({id:'01',cash:0,rep:0,transmission:'automatic'}),
    async engineProject(method='load',id){
     calls.push({method,id,time:performance.now()});
     if(method==='begin'){
      if(scenario==='denied')throw failure('permission-denied');
      if(scenario==='network'&&!window.reconnected)throw failure('unavailable');
      if(scenario==='quota')throw failure('resource-exhausted');
      if(scenario==='retry'&&attempts++===0)throw failure('unavailable');
      if(!search){search=id;started=Date.now();claimed=false}
      if(scenario==='lost receipt'&&attempts++===0)throw failure('unavailable');
      return;
     }
     if(method==='claim'&&id===search&&id){
      if(Date.now()-started<30000)throw failure('permission-denied');
      claimed=true;return project();
     }
     if(method==='load')return project();
     throw Error('Unexpected engine operation');
    }
   };
   window.engineUI=mountEngineStand({account,mechanic:()=>!$('mechanic').hidden,garage:()=>false,modelId:()=>vehicle.modelId,carName:()=>'Test car',onTrade:()=>{}});
  },{scenario,uid:'fixture-'+randomUUID()});
  const advance=async ms=>{
   // Run through the connection and first retry, then skip repeated
   // progress paints. Keep the real 30-second threshold in the module.
   await page.clock.runFor(Math.min(ms,2000));
   if(ms>2000)await page.clock.fastForward(ms-2000);
  };
  const down=async(id='scrap-pile')=>{
   const hit=await page.evaluate(id=>{
    const target=document.getElementById(id);
    target.scrollIntoView({block:'center'});
    const r=target.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {x,y,ok:target.contains(document.elementFromPoint(x,y))};
   },id);
   assert(hit.ok,id+' must receive pointer input');
   await page.mouse.move(hit.x,hit.y);await page.mouse.down();
  };
  const up=()=>page.mouse.up();
  const inspect=()=>page.evaluate(()=>{
   const $=id=>document.getElementById(id),card=$('find-dialog');
   return {calls:window.calls.filter(c=>c.method!=='load'),open:card.open,saved:card.dataset.saved,empty:card.dataset.empty,
    heading:$('find-heading').textContent,status:$('find-status').textContent,note:$('find-note').textContent,
    part:$('find-part').textContent,feedback:$('scrap-result').textContent,busy:engineUI.isBusy()};
  });
  // IndexedDB and Web Crypto complete independently of the page clock.
  async function until(done){
   for(let i=0;i<200;i++){
    const state=await inspect();
    if(done(state))return state;
    await new Promise(resolve=>setTimeout(resolve,10));
   }
   throw Error('No expected search state. '+JSON.stringify(await inspect()));
  }
  await test({page,advance,down,up,inspect,until});
  assert.deepEqual(errors,[]);
  console.log('Mechanic search passed',scenario);
 }catch(error){throw Error(scenario+' — '+error.message,{cause:error})}
 finally{await page.close()}
}
async function run(browser){
 await fixture(browser,'short taps',async({page,down,advance,up,inspect})=>{
  await down();await advance(349);await up();
  await page.keyboard.down('Enter');await advance(125);await page.keyboard.up('Enter');
  await page.locator('#scrap-pile').dispatchEvent('mmc-hold-start');await advance(100);
  await page.locator('#scrap-pile').dispatchEvent('mmc-hold-end');await advance(35000);
  const s=await inspect();assert.deepEqual(s.calls,[]);assert(!s.open&&!s.busy);
 });
 for(const scenario of ['success','retry','lost receipt'])await fixture(browser,scenario,async({page,down,advance,up,inspect,until})=>{
  await down();await advance(600);await until(s=>s.calls.length);await advance(29399);
  const during=await inspect();
  assert(!during.open&&during.busy);
  assert(!during.calls.some(c=>c.method==='claim'));
  await advance(1);await up();await advance(10000);
  const s=await until(d=>d.open),starts=s.calls.filter(c=>c.method==='begin'),claims=s.calls.filter(c=>c.method==='claim');
  if(scenario==='lost receipt')assert(starts.length>=1);
  else assert.equal(starts.length,scenario==='retry'?2:1);
  assert.equal(claims.length,1);
  assert.match(starts[0].id,/^[A-Za-z0-9_-]{16,80}$/);
  assert(starts.every(c=>c.id===claims[0].id),'One search ID per hold and all retries');
  assert(claims[0].time-starts[0].time>=30000,'Server hold must also last 30 seconds');
  assert(s.open&&s.saved==='true');assert.match(s.heading,/stand unlocked/i);assert.match(s.part,/crankshaft/i);
  await page.keyboard.press('Enter');assert(!(await inspect()).busy);
 });
 for(const scenario of ['denied','network','quota'])await fixture(browser,scenario,async({page,down,advance,up,until})=>{
  await down();await advance(600);await until(s=>s.calls.length);await advance(29400);await up();await advance(20000);
  const s=await until(d=>d.open),starts=s.calls.filter(c=>c.method==='begin');
  assert(starts.length);assert(starts.every(c=>c.id===starts[0].id));assert(!s.calls.some(c=>c.method==='claim'));
  assert(s.open&&s.saved!=='true');
  if(scenario==='denied'){assert.equal(starts.length,1);assert.equal(s.heading,'Search blocked');assert.match(s.status,/permission denied/i)}
  else{assert.notEqual(s.heading,'Search blocked');assert.match(s.heading,/Waiting for server|Search pending/i)}
  if(scenario==='quota')assert.match(s.note,/server limit/i);
  if(scenario==='network'){
   assert.match(s.note,/reconnect/i);
   await page.evaluate(()=>{window.reconnected=true;window.dispatchEvent(new Event('online'))});
   await until(d=>d.heading==='Waiting for server');
   await advance(31000);
   const recovered=await until(d=>d.saved==='true');
   assert.equal(recovered.calls.filter(c=>c.method==='claim').length,1);
   assert(recovered.calls.every(c=>c.id===starts[0].id));
   assert.match(recovered.part,/crankshaft/i);
  }
 });
 await fixture(browser,'interruption',async({down,advance,up,inspect})=>{
  await down();await advance(5000);await up();
  assert.match((await inspect()).feedback,/stopped/i);
  await advance(35000);
  const s=await inspect();assert.deepEqual(s.calls.map(c=>c.method),['begin']);assert(!s.open&&!s.busy);
 });
 await fixture(browser,'hoist',async({down,advance,up,inspect})=>{
  await down('hoist-car');await advance(29999);assert(!(await inspect()).open);
  await advance(1);await up();await advance(1000);
  const s=await inspect();assert.deepEqual(s.calls,[]);assert(s.open&&s.empty==='true');assert.equal(s.heading,'Nothing found');
 });
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
