// Generate the review sheet with the same canvas renderers as the game.
// Run from the checkout root. This file is outside the offline install.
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
  await page.exposeFunction('saveBooth',async()=>{
   await page.locator('#smash-shop').screenshot({path:path.join(__dirname,'xy-booth-v1.16.10.png')});
  });
  const results=await page.evaluate(async()=>{
   const {openBooth}=await import('/pwa/smash-v1.16.3.mjs');
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.10.mjs');
   const {createOfflineRace}=await import('/graphics-overhaul/physics/offline-race-v1.16.10.mjs');
   const {MACCAS_NPCS}=await import('/graphics-overhaul/physics/maccas-v1.16.10.mjs');
   const {loadOfflineRaceArt,renderOfflineRace}=await import('/graphics-overhaul/physics/offline-race-renderer-v1.16.10.mjs');
   const {createReactionCue,MMC_REACTION_TIMING}=await import('/graphics-overhaul/physics/lane-qte.mjs');
   const id='10',plate='RAF-342',car=cars.find(c=>c.id===id);
   const reflection=await loadImage('/graphics-overhaul/assets/locations/smash-repairs/booth-v1.16.3.webp');
   await art.loadPreviews(loadImage);
   const appearance=art.visibleBuild(id,{}),shop=document.getElementById('smash-shop');
   openBooth(shop,{vehicleArt:art,c:car,plate,appearance,current:()=>true,reflection});
   const preview=shop.querySelector('canvas'),c=preview.getContext('2d');
   function patch(x,y,w,h){
    const data=c.getImageData(x,y,w,h).data;
    const samples=[];
    for(let i=0;i<data.length;i+=4)samples.push(.28*data[i]+.60*data[i+1]+.12*data[i+2]);
    const avg=samples.reduce((a,b)=>a+b,0)/samples.length;
    return {avg,sd:Math.sqrt(samples.reduce((a,b)=>a+(b-avg)**2,0)/samples.length)};
   }
   function choose(name){shop.querySelector('[data-name="'+name+'"]').click()}
   choose('True Blue');
   const wheel=patch(429,380,56,95),stripe=patch(275,278,30,6);
   choose('Ultra White');
   const stats={door:patch(251,310,80,55),upper:patch(268,227,32,32),bonnet:patch(590,248,85,28),
    wheelDrift:Math.abs(wheel.avg-patch(429,380,56,95).avg),stripeDrift:Math.abs(stripe.avg-patch(275,278,30,6).avg)};
   await saveBooth();
   shop.querySelector('footer button').click();
   const paint=art.savedFinish(id,plate);
   const player={plate,modelId:id,transmission:'automatic',paint,driverName:'Nick'};
   const game=createOfflineRace({player,opponentId:MACCAS_NPCS[0].id,mode:'driver',venue:'maccas'});
   const frame=game.view(),own=frame.lanes.find(l=>l.laneId===frame.myLane);
   const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=800;
   const atlas=await loadOfflineRaceArt('maccas');
   renderOfflineRace(canvas,atlas,frame,'automatic','maccas');
   const lane=canvas.toDataURL('image/webp',.94);
   // Layout fixture only. The physics suite separately exercises scoring.
   for(const driver of frame.lanes){
    driver.stagingPopup=false;driver.distanceM=118;driver.speedMps=44;driver.gear=3;driver.rpm=5300;
   }
   own.reaction={grade:'perfect',atS:frame.clockS-.33,index:0};
   own.qte=createReactionCue({secondsToBoundary:1.8,speedMps:20,steeringDemand:1},{...MMC_REACTION_TIMING,seed:3,index:1,nowS:frame.clockS});
   renderOfflineRace(canvas,atlas,frame,'automatic','maccas');
   const hud=canvas.toDataURL('image/webp',.94);
   return {stats,lane,hud,paint:own.paint};
  });
  console.log(results.stats,results.paint);
  for(const key of ['lane','hud'])fs.writeFileSync(path.join(__dirname,'xy-'+key+'-v1.16.10.webp'),Buffer.from(results[key].split(',')[1],'base64'));
  assert.equal(results.paint,'Ultra White');
  for(const key of ['door','upper','bonnet']){
   assert(results.stats[key].avg>175,key+' must be bright');
   assert(results.stats[key].sd<28,key+' must not preserve dark donor blotches');
  }
  assert(results.stats.wheelDrift<.1&&results.stats.stripeDrift<.1);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
