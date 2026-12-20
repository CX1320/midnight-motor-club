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
  const frames=await page.evaluate(async stock=>{
   const roster=cars;
   const {bars}=await import('/graphics-overhaul/physics/track-marks-v1.16.25.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.25.mjs');
   const sprites=await loadRaceCars(loadImage);
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.25.mjs');
   const {drawRaceHardware}=await import('/graphics-overhaul/physics/race-hardware-v1.16.23.mjs');
   function canvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv}
   await art.loadPreviews(loadImage);
   const result=[],modelId='11',plate='MMC-588',laneId='left';
   const appearance=art.visibleBuild(modelId,{engineId:'hemi',fitted:[{slot:'induction',adderKind:'turbo',name:'Twin turbo'},range.find(p=>p.exit==='hood'&&fits(p,modelId,'automatic'))]});
   if(appearance.banks!==2||appearance.exit!=='hood')throw Error('Missing twin bonnet setup');
   const cv=canvas(680,460),c=cv.getContext('2d',{willReadFrequently:true});
   for(let j=0;j<52;j++){
    const age=(j-10)/24;
    const bg=c.createLinearGradient(0,0,0,460);
    bg.addColorStop(0,'#12203a');bg.addColorStop(.78,'#7188a7');bg.addColorStop(1,'#283345');
    c.fillStyle=bg;c.fillRect(0,0,680,460);
    c.save();c.translate(-355,10);
    drawRacePose(c,sprites[modelId].close[laneId],{appearance,modelId,plate,laneId,stressFailure:age>=0?'fault_shaft':'',turbineAge:age,time:j/24});
    c.restore();
    result.push(cv.toDataURL('image/jpeg',.96));
   }
   if(result[0]===result[21]||result[0]!==result.at(-1))throw Error('Release or lifetime check failed');
   return result;
  },stock);
  console.log('Single shaft failure, twin bonnet outlets, rendered release and expiry');
  if(process.argv[2])frames.forEach((url,i)=>fs.writeFileSync(path.join(process.argv[2],i+'.jpg'),Buffer.from(url.split(',')[1],'base64')));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
