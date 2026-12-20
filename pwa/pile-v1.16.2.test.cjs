// Real local engine store, signed test database and UI. Playwright supplies
// only local files, the hold clock and simulated interruptions after commits.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://mmc.test';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
async function mount(){
 const $=id=>document.getElementById(id);
 $('mmc-shell').dataset.scene=$('game').dataset.scene='mechanic';
 $('account-gate').hidden=true;$('game').hidden=$('mechanic').hidden=false;
 Object.defineProperty(navigator,'onLine',{get(){throw Error('Device search checked the network')}});
 const {mountEngineStand}=await import('/pwa/engine-stand-v1.16.2.mjs');
 const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
 const {createEngineStore}=await import('/pwa/engine-store-v1.16.2.mjs');
 const {sdk,db,uid}=await openTestStore(),plate='TST-001',modelId='01';
 window.MMC_ACCOUNT_UID=uid;
 const engine=createEngineStore({sdk,db,auth:{currentUser:{uid}},modelId,random:()=>0});
 const calls=window.calls=[];
 const account=window.MMCAccount={
  fleet:async()=>({progress:{'08':1},find:'Body shell'}),
  ensureStarterVehicle:async()=>({plate,modelId}),
  async engineProject(action='load',id,previous){
   const result=await engine(uid,plate,action,id,previous);
   calls.push({action,id});
   if(window.interrupt===action){window.interrupt=null;throw Error('Closed after commit')}
   return result;
  }
 };
 window.inspectPile=()=>sdk.runTransaction(db,async tx=>{
  const d=(await tx.get(sdk.doc(db,'engineProjects',uid))).data()??{parts:[]};
  const pending=(await tx.get(sdk.doc(db,'localHolds',uid,'vehicles',plate))).data();
  return {parts:d.parts,qty:d.spares?.['ls/block']??0,search:d.search,pending:pending?.id,
   actions:calls.filter(c=>c.action!=='load'),open:$('find-dialog').open,
   status:$('find-status').textContent,heading:$('find-heading').textContent};
 });
 window.ui=mountEngineStand({account,mechanic:()=>true,garage:()=>false,modelId:()=>modelId,carName:()=>'Test car',onTrade:()=>{}});
}
async function run(browser){
 const page=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce'});
 const errors=[],prohibited=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin){
   prohibited.push(url.href);return route.abort();
  }
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
  const file=path.resolve(root,'.'+url.pathname);
  return file.startsWith(root+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
 });
 await page.context().setOffline(true);
 await page.goto(origin);
 const clock=new Date('2026-01-02T00:00:00Z');
 await page.clock.install({time:clock});
 await page.clock.pauseAt(new Date(clock.getTime()+60000));
 await page.evaluate(mount);
 const inspect=()=>page.evaluate(()=>window.inspectPile());
 const wait=async predicate=>{
  for(let i=0;i<150;i++){
   const state=await inspect();
   if(await predicate(state))return state;
   await new Promise(resolve=>setTimeout(resolve,12));
  }
  throw Error('Search did not reach expected state: '+JSON.stringify(await inspect()));
 };
 const event=(name,target='scrap-pile')=>page.locator('#'+target).dispatchEvent('mmc-hold-'+name);
 const hold=async(ms,interrupt=null)=>{
  await page.evaluate(value=>{window.calls.length=0;window.interrupt=value},interrupt);
  await event('start');
  await page.clock.runFor(500);
  await wait(()=>page.evaluate(()=>calls.some(c=>c.action==='load')));
  await page.clock.fastForward(ms-500);
  await event('end');
 };
 await event('start');await page.clock.runFor(300);await event('end');
 assert.deepEqual((await inspect()).actions,[]);
 await event('start','hoist-car');
 await page.clock.fastForward(29999);
 assert(!(await inspect()).open);
 await page.clock.fastForward(1);await event('end','hoist-car');
 const hoist=await wait(s=>s.open);
 assert.equal(hoist.heading,'Hoist find');assert.deepEqual(hoist.actions,[]);
 assert.deepEqual(hoist.parts,[]);assert(!hoist.pending);
 await page.evaluate(()=>document.getElementById('find-ok').click());
 await hold(29999);
 const stopped=await inspect();
 assert.deepEqual(stopped.parts,[]);assert.deepEqual(stopped.actions,[]);assert(!stopped.pending&&!stopped.open);
 await hold(30000);
 const first=await wait(s=>s.open);
 assert.match(first.status,/Blocks at C&S/);
 assert.deepEqual(first.parts,['ls/block']);assert.equal(first.qty,0);
 assert.deepEqual(first.actions.map(c=>c.action),['begin','claim']);assert(!first.pending);
 for(const [index,phase] of ['begin','claim'].entries()){
  await page.evaluate(()=>document.getElementById('find-ok').click());
  await hold(30000,phase);
  const saved=await wait(s=>s.open);
  assert.equal(saved.heading,'Search pending');assert(saved.pending&&saved.pending===saved.search);
  assert.equal(saved.qty,index+(phase==='claim'?1:0));
  await page.reload();await page.evaluate(mount);
  const resumed=await wait(s=>s.open);
  assert.equal(resumed.heading,'Duplicate found');assert.equal(resumed.qty,index+1);
  assert.equal(resumed.search,saved.pending);assert(!resumed.pending);
  assert(resumed.actions.every(c=>c.id===saved.pending));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  assert.equal((await inspect()).qty,index+1);
 }
 await page.reload();await page.evaluate(mount);
 const final=await inspect();
 assert.equal(final.qty,2);assert(!final.open&&!final.pending);assert.deepEqual(final.actions,[]);
 // A delayed retry must not displace a newer search from a different tab.
 await hold(30000,'begin');
 const interrupted=await wait(s=>s.open);
 const newer=await page.evaluate(async previous=>{
  const id=crypto.randomUUID();
  await MMCAccount.engineProject('begin',id,previous);
  return id;
 },interrupted.pending);
 await page.reload();await page.evaluate(mount);
 const stale=await wait(s=>s.open);
 assert.equal(stale.heading,'Search changed');assert.equal(stale.search,newer);
 assert.equal(stale.qty,2);assert(!stale.pending);
 assert.deepEqual((await page.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name))),['mmc-device-test-v1']);
 assert.deepEqual(prohibited,[]);assert.deepEqual(errors,[]);
 console.log('Device pile passed short taps, hoist, full hold, interruption, recovery after both commits and reload isolation');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
