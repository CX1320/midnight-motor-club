// Generate the review sheet with the same canvas renderers as the game.
// Run from the checkout root. This file is outside the offline install.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:800}});
  const root=process.cwd();
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,'.'+url.pathname);
   if(url.origin!=='https://review.test'||(file!==root&&!file.startsWith(root+path.sep)))return route.abort();
   return url.pathname==='/'?route.fulfill({body:'<!DOCTYPE html>',contentType:'text/html'}):route.fulfill({path:file});
  });
  await page.goto('https://review.test/index.html?device=1');
  await page.waitForSelector('#choices [data-car="01"]');
  const stock=process.argv.includes('--stock');
  const result=await page.evaluate(async stock=>{
   const roster=cars;
   const {bars}=await import('/graphics-overhaul/physics/track-marks-v1.16.23.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.23.mjs');
   const sprites=await loadRaceCars(loadImage);
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.23.mjs');
   const {drawRaceHardware}=await import('/graphics-overhaul/physics/race-hardware-v1.16.23.mjs');
   function canvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv}
   await art.loadPreviews(loadImage);
   const {CATALOG_BY_ID}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const kits=[...CATALOG_BY_ID.values()].filter(p=>p.slot==='induction'&&p.adderKind);
   const set=[kits.find(p=>p.adderKind==='supercharger'),kits.find(p=>p.adderKind==='turbo'&&!/twin/i.test(p.name)),kits.find(p=>p.adderKind==='turbo'&&/twin/i.test(p.name))];
   const sheet=canvas(1390,1110),g=sheet.getContext('2d');
   g.fillStyle='#101a26';g.fillRect(0,0,1390,1110);g.fillStyle='#ffbb65';g.font='bold 25px sans-serif';g.fillText('MIDNIGHT MOTOR CLUB     /     BONNET HARDWARE',24,48);
   const side=canvas(635,310),lot=canvas(1024,608),track=canvas(1024,680),c=track.getContext('2d');
   let count=0;
   for(const car of roster){
    const id=car.id,plate='MMC-302';
    if(art.visibleBuild(id).induction)throw Error('Factory bonnet');
    for(const [i,kit] of set.entries()){
     const appearance=art.visibleBuild(id,{fitted:[{catalogId:kit.id}]});
     if(!appearance.induction||i===2&&appearance.turbos!==2)throw Error('Missing induction');
     for(const exit of ['standard','hood']){
      appearance.exit=exit;
      art.profile(side,car,appearance);art.preview(lot,{id,plate,appearance});
      for(const laneId of ['right','left']){
       c.clearRect(0,0,1024,680);
       drawRacePose(c,sprites[id].close[laneId],{appearance,laneId,modelId:id,plate,time:1,speedMps:0,engineRunning:true});
      }
      count+=4;
      if(id!=='11'||exit!==(i===2?'hood':'standard'))continue;
      const y=78+i*342;
      const grad=g.createLinearGradient(0,y,0,y+334);grad.addColorStop(0,'#1a283c');grad.addColorStop(.8,'#52637a');grad.addColorStop(1,'#263343');
      g.fillStyle=grad;g.fillRect(12,y,1366,334);g.fillStyle='#fff';g.font='bold 22px sans-serif';g.fillText(['SUPERCHARGER','SINGLE TURBO','TWIN TURBOS  +  BONNET EXITS'][i],28,y+34);
      g.drawImage(side,304,38,330,260,22,y+34,385,294);
      g.drawImage(lot,380,134,615,380,424,y+34,468,292);
      g.drawImage(track,564,151,457,306,907,y+28,456,306);
     }
    }
   }
   return {count,url:sheet.toDataURL('image/jpeg',.97)};
  });
  assert.equal(result.count,408);console.log(result.count,'bonnet renders');
  fs.writeFileSync('development/bonnet-review-v1.16.23.jpg',Buffer.from(result.url.split(',')[1],'base64'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
