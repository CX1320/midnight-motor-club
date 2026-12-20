// Compare controlled telemetry samples through the live race compositor.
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
  const result=await page.evaluate(async()=>{
   const {warpSignal}=await import('/graphics-overhaul/physics/warp-v1.16.8.mjs');
   const {renderOfflineRace:render,loadOfflineRaceArt:load}=await import('/graphics-overhaul/physics/offline-race-renderer-v1.16.10.mjs');
   const {createOfflineRace}=await import('/graphics-overhaul/physics/offline-race-v1.16.12.mjs');
   const player={modelId:'10',plate:'RAF-342',transmission:'manual'};
   const frame=createOfflineRace({player,mode:'guest'}).view(),own=frame.lanes[0];
   const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=800;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   const art=await load('maccas');
   frame.track={...frame.track,id:'maccas'};frame.underway=true;
   for(const w of Object.values(own.wheelContacts))w.distanceM+=140-own.distanceM;
   Object.assign(own,{engineRunning:true,throttle:1,hasBoost:true,hasNitrous:true,speedMps:47,distanceM:140,rpm:5300,gear:3,stagingPopup:null});
   const draw=()=>render(canvas,art,frame,player.transmission,'maccas');
   const snap=()=>ctx.getImageData(0,0,1280,800).data;
   draw();const before=snap();
   own.boostPsi=14;
   const boost=warpSignal(frame,own);
   const blocked=[{underway:false},{phase:'results'},{followLaneId:'right'}].map(x=>warpSignal({...frame,...x},own));
   blocked.push(...[{speedMps:0},{speedMps:-12},{slip:{finished:true}},{engineRunning:false}].map(x=>warpSignal(frame,{...own,...x})));
   for(let i=0;i<9;i++){frame.clockS+=.04;draw();}
   own.nitrousActive=true;
   for(let i=0;i<3;i++){frame.clockS+=.04;draw();}
   const after=snap(),url=canvas.toDataURL('image/jpeg',.92);
   let changed=0,centre=0;
   for(let i=0;i<before.length;i+=4){
    const x=i/4%1280,y=Math.floor(i/5120);
    if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2]){
     changed++;
     if(x>460&&x<820&&y>290&&y<615)centre++;
    }
   }
   window.checkReduced=()=>{draw();return snap().every((v,i)=>before[i]===v)};
   return {url,boost,changed,centre,blocked};
  });
  if(process.env.SHOTS)fs.writeFileSync(path.join(process.env.SHOTS,'warp.jpg'),Buffer.from(result.url.split(',')[1],'base64'));
  assert(result.boost.boost>0&&result.boost.spray===0&&result.blocked.every(x=>!x));
  assert(result.changed>4000);assert.equal(result.centre,0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert(await page.evaluate(()=>checkReduced()));
  console.log('Warp gate, edge pixels, clear vanishing point and reduced motion passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
