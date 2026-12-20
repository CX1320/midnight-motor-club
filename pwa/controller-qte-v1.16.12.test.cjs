// Simulate standard gamepad polling through the real practice worker.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:800}});
  const root=path.resolve(__dirname,'..');
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,'.'+url.pathname);
   if(url.origin!=='https://review.test'||(file!==root&&!file.startsWith(root+path.sep)))return route.abort();
   return url.pathname==='/'?route.fulfill({body:'<!DOCTYPE html>',contentType:'text/html'}):route.fulfill({path:file});
  });
  await page.goto('https://review.test/index.html?device=1');
  await page.waitForSelector('#choices [data-car="01"]');
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>console.error(e.message));
  await page.evaluate(async()=>{
   const {openOfflineTrack}=await import('/graphics-overhaul/physics/offline-track-ui-v1.16.12.mjs');
   const pad=window.pad={index:0,mapping:'standard',id:'Deck',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
   window.dispatchEvent(new Event('gamepadconnected'));
   window.ack=[];
   // Record controls only once the simulation has replied to their step.
   window.Worker=class extends Worker{
    constructor(...args){
     super(...args);
     this.addEventListener('message',e=>{
      if(e.data.type==='error')throw Error(e.data.message);
      if(e.data.type==='frame'&&this.keys){ack.push(this.keys);this.keys=null}
     });
    }
    postMessage(msg,...args){
     if(msg.type==='step')this.keys=Object.keys(msg.controls.heldDirections).filter(k=>msg.controls.heldDirections[k]);
     super.postMessage(msg,...args);
    }
   };
   const host=document.body.appendChild(document.createElement('main'));
   const player={modelId:'10',plate:'RAF-342',transmission:'manual'};
   window.track=await openOfflineTrack(host,{player,mode:'guest',onPhase:phase=>document.getElementById('mmc-shell').dataset.scene=phase});
   const start=[...host.querySelectorAll('button')].find(b=>b.textContent==='Start'&&b.closest('.offline-overlay'));
   if(!start)throw Error(host.innerText.slice(0,200));
   start.click();
  });
  await page.waitForFunction(()=>ack.length>2);
  for(const [i,key] of ['up','down','left','right'].entries()){
   await page.evaluate(i=>{pad.buttons[12+i].value=1},i);
   await page.waitForFunction(k=>ack.slice(-3).every(a=>a.length===1&&a[0]===k),key);
   await page.evaluate(i=>{pad.buttons[12+i].value=0},i);
   await page.waitForFunction(()=>ack.slice(-2).every(a=>a.length===0));
  }
  const edges=await page.evaluate(()=>ack.filter((a,i)=>a.length&&!ack[i-1]?.length).flat());
  assert.deepEqual(edges,['up','down','left','right']);
  console.log('Controller polling, held input and release through the practice worker passed',edges);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
