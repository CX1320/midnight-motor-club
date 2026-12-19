// Browser test with real IndexedDB/Web Crypto, two tabs, and no network.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
 const context=await browser.newContext();
 const unexpected=[];
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin==='https://mmc.test'){
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Device store</title>'});
   if(/^\/(pwa|graphics-overhaul\/physics)\/[\w.-]+\.mjs$/.test(url.pathname))
    return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('..'+url.pathname,import.meta.url))});
  }
  unexpected.push(url.href);return route.abort();
 });
 const pages=await Promise.all([context.newPage(),context.newPage()]);
 const [page,second]=pages;
 async function open(tab){
  return tab.evaluate(async()=>{
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
   const {createMechanicStore}=await import('/pwa/mechanic-store-v1.10.0.mjs');
   const {sdk,db,uid}=await openTestStore();
   const profile=sdk.doc(db,'profiles',uid);
   const jobs=createMechanicStore({sdk,db,auth:{currentUser:{uid}}});
   Object.assign(window,{sdk,db,uid,profile,jobs,openTestStore});
   return [uid,(await sdk.getDocFromServer(profile)).exists()];
  });
 }
 await Promise.all(pages.map(p=>p.goto('https://mmc.test/')));
 assert.deepEqual(await Promise.all(pages.map(open)),[['mmc-local-tester',false],['mmc-local-tester',false]]);
 const created=await page.evaluate(async()=>{
  const {sdk,db,profile}=window;
  await sdk.setDoc(profile,{id:'01',transmission:'manual',cash:100,rep:3,settings:{sound:true,units:'km'},createdAt:sdk.serverTimestamp()});
  await sdk.setDoc(profile,{settings:{sound:false}},{merge:true});
  const stock=sdk.collection(db,'upgradeStock',uid,'items');
  const item=sdk.doc(stock);
  await sdk.runTransaction(db,async tx=>{
   tx.set(item,{fittedPlate:'TEST01',tags:['cam'],at:sdk.serverTimestamp()});
   tx.set(sdk.doc(stock,'spare'),{fittedPlate:''});
   tx.set(sdk.doc(item,'history','first'),{fittedPlate:'TEST01'});
   tx.update(profile,{'settings.brightness':5,modAt:sdk.serverTimestamp()});
  });
  const ss=await sdk.getDocsFromServer(sdk.query(stock,sdk.where('fittedPlate','==','TEST01')));
  const snap=await sdk.getDocFromServer(profile);
  const data=snap.data();
  data.settings.units='changed';
  ss.docs[0].data().tags.push('rod');
  return [snap.get('settings'),ss.size,ss.docs[0].id===item.id,ss.docs[0].data().tags,
   data.modAt.toMillis()===ss.docs[0].data().at.toMillis(),data.createdAt.toMillis()];
 });
 assert.deepEqual(created.slice(0,5),[{sound:false,units:'km',brightness:5},1,true,['cam'],true]);
 assert.ok(created[5]>0);
 await page.reload();
 assert.deepEqual(await open(page),['mmc-local-tester',true]);
 assert.deepEqual(await page.evaluate(async()=>{
  const time=(await sdk.getDocFromServer(profile)).data().createdAt;
  return [time.toDate().getTime(),time.toMillis(),time.seconds*1000+time.nanoseconds/1e6];
 }),[created[5],created[5],created[5]]);
 const rollback=await page.evaluate(async()=>{
  const stock=sdk.collection(db,'upgradeStock',uid,'items');
  const spare=sdk.doc(stock,'spare');
  const rejected=async action=>{try{await action();return false}catch{return true}};
  const results=await Promise.all([
   rejected(()=>sdk.runTransaction(db,async tx=>{
    tx.update(profile,{cash:0});tx.delete(spare);throw Error('Abort this purchase.');
   })),
   rejected(()=>sdk.runTransaction(db,async tx=>{
    tx.delete(spare);tx.update(sdk.doc(stock,'missing'),{value:1});
   })),
   rejected(()=>sdk.setDoc(profile,{cash:NaN})),
   rejected(()=>sdk.setDoc(sdk.doc(db,'partsCatalog','new'),{price:0}))
  ]);
  const balance=(await sdk.getDocFromServer(profile)).get('cash');
  // This nested read also occurs when finding the opposite brake axle to fit.
  const count=await sdk.runTransaction(db,async tx=>{
   const list=await sdk.getDocsFromServer(stock);
   tx.delete(spare);return list.size;
  });
  return [...results,balance,count,(await sdk.getDocsFromServer(stock)).size];
 });
 assert.deepEqual(rollback,[true,true,true,true,100,2,1]);
 const job=await page.evaluate(()=>jobs.start(uid,'device_job_0123456789','oil'));
 assert.equal(job.job.status,'active');
 await page.reload();await open(page);
 assert.deepEqual(await page.evaluate(()=>jobs.load(uid)),job);
 await assert.rejects(page.evaluate(()=>jobs.finish(uid,'device_job_0123456789',true)),/minimum work period/);
 const paid=await Promise.all(pages.map(tab=>tab.evaluate(async start=>{
  const {MIN_JOB_MS}=await import('/pwa/mechanic-jobs-v1.10.0.mjs');
  Date.now=()=>start+MIN_JOB_MS;
  return jobs.finish(uid,'device_job_0123456789',true);
 },job.job.startedAt)));
 assert.deepEqual(paid.map(r=>[r.job.status,r.profile.cash]),[['paid',125],['paid',125]]);
 // Without Web Locks, force two tabs to work from the exact same revision.
 // Losing the IndexedDB compare-and-swap must retry the whole callback.
 await Promise.all(pages.map(tab=>tab.evaluate(()=>{
  Object.defineProperty(navigator,'locks',{value:undefined});
  window.attempts=0;
  window.gate=new Promise(resolve=>{window.resume=resolve});
  window.committed=sdk.runTransaction(db,async tx=>{
   const p=(await tx.get(profile)).data();
   window.attempts++;
   await gate;
   tx.update(profile,{cash:p.cash+1,rep:p.rep+2});
  });
 })));
 await Promise.all(pages.map(tab=>tab.waitForFunction(()=>window.attempts===1)));
 const attempts=await Promise.all(pages.map(tab=>tab.evaluate(async()=>{
  resume();await committed;return window.attempts;
 })));
 assert.deepEqual(attempts.sort(),[1,2]);
 await second.reload();await open(second);
 const after=await second.evaluate(async()=>{
  const p=(await sdk.getDocFromServer(profile)).data();
  return [p.cash,p.rep,(await indexedDB.databases()).map(d=>d.name)];
 });
 assert.deepEqual(after,[127,7,['mmc-device-test-v1']]);
 const tamper=await page.evaluate(async()=>{
  const raw=await new Promise((resolve,reject)=>{
   const req=indexedDB.open(db.name);
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  await new Promise((resolve,reject)=>{
   const tx=raw.transaction('device','readwrite'),store=tx.objectStore('device');
   const req=store.get('record');
   req.onsuccess=()=>store.put(req.result.replace('"cash":127','"cash":129'),'record');
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  });
  raw.close();
  const rejected=await Promise.allSettled([openTestStore(),sdk.getDocFromServer(profile),sdk.setDoc(profile,{cash:0})]);
  return rejected.every(r=>r.status==='rejected'&&r.reason.message.includes('could not be verified'));
 });
 assert.equal(tamper,true);assert.deepEqual(unexpected,[]);
 console.log('Device saves passed. Isolated storage, atomic updates, nested reads, timestamp reload, concurrent jobs, retry and integrity verified.');
}finally{await browser.close()}
