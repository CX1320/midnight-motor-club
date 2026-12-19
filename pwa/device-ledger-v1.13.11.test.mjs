// Real Web Crypto and IndexedDB in an isolated, local Playwright origin.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=readFileSync(new URL('./device-ledger-v1.13.11.mjs',import.meta.url),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://mmc.test')return route.abort();
  if(url.pathname==='/ledger.mjs')return route.fulfill({contentType:'text/javascript',body:source});
  return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Device ledger</title>'});
 });
 await page.goto('https://mmc.test/');
 const initial={uid:'driver-1',plate:'TST-001',snapshot:{cash:1200,parts:['rod','cam']},queue:[{id:'pass1',track:'Macca’s'}]};
 const first=await page.evaluate(async state=>{
  const {openDeviceLedger}=await import('/ledger.mjs');
  const [a,b]=await Promise.all([openDeviceLedger(),openDeviceLedger()]);
  const empty=await a.read();
  const saved=await a.update(()=>state);
  state.snapshot.cash=0;
  return [empty,saved,await b.read()];
 },initial);
 assert.deepEqual(first,[null,initial,initial]);
 await page.reload();
 const checks=await page.evaluate(async()=>{
  const {openDeviceLedger}=await import('/ledger.mjs');
  const a=await openDeviceLedger(),b=await openDeviceLedger(),before=await a.read();
  const result=await Promise.allSettled([a,b].map((ledger,i)=>ledger.update(state=>({
   ...state,queue:[...state.queue,{id:'next-'+i}]
  }))));
  const winner=result.find(r=>r.status==='fulfilled');
  const loser=result.find(r=>r.status==='rejected');
  const read=await a.read();
  const fails=async fn=>{try{await fn();return ''}catch(e){return e.message}};
  const asyncError=await fails(()=>a.update(async s=>s));
  const thrown=await fails(()=>b.update(()=>{throw Error('no update')}));
  const unchanged=JSON.stringify(await b.read())===JSON.stringify(read);
  const reset=await a.update(()=>null);
  const empty=await b.read();
  await b.update(()=>read);
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('mmc-device-ledger',1);
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
  function raw(action){
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('device','readwrite');
    const req=action(tx.objectStore('device'));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
   });
  }
  const key=await raw(s=>s.get('key')),record=await raw(s=>s.get('record'));
  const exportError=await fails(()=>crypto.subtle.exportKey('raw',key));
  const other=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256',length:256},false,['sign','verify']);
  // A key change between the read and the conditional write must abort.
  const sign=crypto.subtle.sign.bind(crypto.subtle);
  crypto.subtle.sign=async(...args)=>{
   await raw(s=>s.put(other,'key'));
   return sign(...args);
  };
  const swapped=await fails(()=>a.update(()=>null));
  crypto.subtle.sign=sign;
  const untouched=await raw(s=>s.get('record'))===record;
  await raw(s=>s.put(key,'key'));
  const tampering=[];
  for(const change of [
   s=>s.put(record.replace('"cash":1200','"cash":9200'),'record'),
   s=>s.put(record.replace('driver-1','driver-2'),'record'),
   s=>s.put(record.replace('pass1','pass9'),'record'),
   s=>s.delete('record'),
   s=>s.delete('key')
  ]){
   await raw(change);
   let called=false;
   const readError=await fails(async()=>(await openDeviceLedger()).read());
   const writeError=await fails(()=>a.update(()=>{called=true;return null}));
   tampering.push({readError,writeError,called});
   await raw(s=>s.put(record,'record'));
  }
  const missing=await raw(s=>s.get('key'))===undefined;
  await raw(s=>s.put(key,'key'));
  const restored=await b.read();
  db.close();
  return {before,winner:winner?.value,loser:loser?.reason.message,read,asyncError,thrown,unchanged,
   reset,empty,swapped,untouched,tampering,missing,restored,extractable:key.extractable,exportError};
 });
 assert.deepEqual(checks.before,initial);
 assert.equal(checks.read.queue.length,2);
 assert.deepEqual(checks.winner,checks.read);
 assert.match(checks.loser,/changed in another tab/);
 assert.match(checks.asyncError,/synchronously/);
 assert.equal(checks.thrown,'no update');
 assert(checks.unchanged);
 assert.equal(checks.reset,null);assert.equal(checks.empty,null);
 assert.equal(checks.extractable,false);assert(checks.exportError);
 assert.match(checks.swapped,/could not be verified/);assert(checks.untouched);
 for(const result of checks.tampering){
  assert.match(result.readError,/could not be verified/);
  assert.match(result.writeError,/could not be verified/);
  assert(!result.called);
 }
 assert(checks.missing);
 assert.deepEqual(checks.restored,checks.read);
 console.log('Offline device ledger passed persistence, concurrent writes, clear, tampering and missing-key checks.');
}finally{await browser.close()}
